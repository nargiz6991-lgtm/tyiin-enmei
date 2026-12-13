'use strict';
/**
 * Маалымат базасы катмары.
 *  - DATABASE_URL берилсе → PostgreSQL (Render'де ушул колдонулат).
 *  - Берилбесе → data/db.json файлы (жергиликтүү текшерүү үчүн).
 * Экөөнүн тең API'си бирдей.
 */
const fs = require('fs');
const path = require('path');
const { builtinQuestions } = require('./questions-data');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS questions (
  id SERIAL PRIMARY KEY,
  topic TEXT NOT NULL,
  text TEXT NOT NULL,
  options JSONB NOT NULL,
  correct INT NOT NULL DEFAULT 0,
  custom BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS questions_topic_idx ON questions(topic);
CREATE TABLE IF NOT EXISTS races (
  id SERIAL PRIMARY KEY,
  code TEXT,
  class_name TEXT,
  topics TEXT,
  question_count INT,
  players INT,
  winner_name TEXT,
  winner_class TEXT,
  winner_horse TEXT,
  finished_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS race_results (
  id SERIAL PRIMARY KEY,
  race_id INT REFERENCES races(id) ON DELETE CASCADE,
  place INT,
  name TEXT,
  class_name TEXT,
  horse TEXT,
  correct INT,
  answered INT,
  total INT
);
CREATE INDEX IF NOT EXISTS race_results_race_idx ON race_results(race_id);
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);
`;

/* ---------------------------- PostgreSQL ---------------------------- */
function createPg(url) {
  const { Pool } = require('pg');
  const local = /localhost|127\.0\.0\.1/.test(url);
  const pool = new Pool({
    connectionString: url,
    ssl: local || process.env.PGSSL === 'false' ? false : { rejectUnauthorized: false },
    max: 5,
  });
  const q = (sql, params) => pool.query(sql, params);
  const rowQ = (r) => ({ id: r.id, topic: r.topic, text: r.text, options: r.options, correct: r.correct, custom: r.custom });

  return {
    kind: 'postgres',
    async init() {
      await q(SCHEMA);
      const seeded = await q("SELECT value FROM meta WHERE key='seeded'");
      if (!seeded.rowCount) {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          for (const it of builtinQuestions()) {
            await client.query('INSERT INTO questions(topic,text,options,correct,custom) VALUES($1,$2,$3,$4,false)',
              [it.topic, it.text, JSON.stringify(it.options), it.correct]);
          }
          await client.query("INSERT INTO meta(key,value) VALUES('seeded','1')");
          await client.query('COMMIT');
        } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
      }
    },
    async topicCounts() {
      const r = await q('SELECT topic, COUNT(*)::int AS n FROM questions GROUP BY topic');
      return Object.fromEntries(r.rows.map((x) => [x.topic, x.n]));
    },
    async getQuestions(topic) {
      const r = await q('SELECT * FROM questions WHERE topic=$1 ORDER BY custom DESC, id DESC', [topic]);
      return r.rows.map(rowQ);
    },
    async getQuestionsByTopics(topics) {
      const r = await q('SELECT * FROM questions WHERE topic = ANY($1)', [topics]);
      return r.rows.map(rowQ);
    },
    async addQuestion({ topic, text, options, correct }) {
      const r = await q('INSERT INTO questions(topic,text,options,correct,custom) VALUES($1,$2,$3,$4,true) RETURNING *',
        [topic, text, JSON.stringify(options), correct]);
      return rowQ(r.rows[0]);
    },
    async updateQuestion(id, { topic, text, options, correct }) {
      const r = await q('UPDATE questions SET topic=$2,text=$3,options=$4,correct=$5 WHERE id=$1 RETURNING *',
        [id, topic, text, JSON.stringify(options), correct]);
      return r.rows[0] ? rowQ(r.rows[0]) : null;
    },
    async deleteQuestion(id) {
      const r = await q('DELETE FROM questions WHERE id=$1', [id]);
      return r.rowCount > 0;
    },
    async restoreTopic(topic) {
      await q('DELETE FROM questions WHERE topic=$1 AND custom=false', [topic]);
      for (const it of builtinQuestions(topic)) {
        await q('INSERT INTO questions(topic,text,options,correct,custom) VALUES($1,$2,$3,$4,false)',
          [it.topic, it.text, JSON.stringify(it.options), it.correct]);
      }
    },
    async saveRace(race, results) {
      const r = await q(`INSERT INTO races(code,class_name,topics,question_count,players,winner_name,winner_class,winner_horse)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
      [race.code, race.className, race.topics, race.questionCount, results.length, race.winnerName, race.winnerClass, race.winnerHorse]);
      const id = r.rows[0].id;
      for (const x of results) {
        await q('INSERT INTO race_results(race_id,place,name,class_name,horse,correct,answered,total) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
          [id, x.place, x.name, x.className, x.horse, x.correct, x.answered, x.total]);
      }
      return id;
    },
    async leaderboard(className) {
      const params = [];
      let where = '';
      if (className) { params.push(className); where = 'WHERE class_name=$1'; }
      const r = await q(`SELECT name, class_name AS "className", COUNT(*)::int AS races,
          SUM(CASE WHEN place=1 THEN 1 ELSE 0 END)::int AS wins,
          COALESCE(SUM(correct),0)::int AS correct, COALESCE(SUM(answered),0)::int AS answered
        FROM race_results ${where} GROUP BY name, class_name
        ORDER BY wins DESC, correct DESC, races DESC LIMIT 50`, params);
      return r.rows;
    },
    async recentRaces(limit = 20) {
      const r = await q(`SELECT id, code, class_name AS "className", topics, question_count AS "questionCount", players,
        winner_name AS "winnerName", winner_class AS "winnerClass", winner_horse AS "winnerHorse", finished_at AS "finishedAt"
        FROM races ORDER BY id DESC LIMIT $1`, [limit]);
      return r.rows;
    },
    async raceResults(id) {
      const r = await q(`SELECT place, name, class_name AS "className", horse, correct, answered, total
        FROM race_results WHERE race_id=$1 ORDER BY place`, [id]);
      return r.rows;
    },
    async classes() {
      const r = await q('SELECT DISTINCT class_name FROM race_results WHERE class_name IS NOT NULL ORDER BY class_name');
      return r.rows.map((x) => x.class_name);
    },
  };
}

/* ---------------------------- JSON файл ---------------------------- */
function createJson(file) {
  let data = { questions: [], races: [], results: [], seq: { q: 0, r: 0 }, seeded: false };
  let timer = null;
  const save = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFile(file + '.tmp', JSON.stringify(data), (err) => {
        if (!err) fs.rename(file + '.tmp', file, () => {});
      });
    }, 300);
  };
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const addBuiltin = (topic) => {
    for (const it of builtinQuestions(topic)) data.questions.push({ id: ++data.seq.q, ...it, custom: false });
  };

  return {
    kind: 'json',
    async init() {
      try { data = { ...data, ...JSON.parse(fs.readFileSync(file, 'utf8')) }; } catch { /* жаңы файл */ }
      if (!data.seeded) { addBuiltin(); data.seeded = true; save(); }
    },
    async topicCounts() {
      const c = {};
      for (const x of data.questions) c[x.topic] = (c[x.topic] || 0) + 1;
      return c;
    },
    async getQuestions(topic) {
      return clone(data.questions.filter((x) => x.topic === topic).sort((a, b) => (b.custom - a.custom) || (b.id - a.id)));
    },
    async getQuestionsByTopics(topics) { return clone(data.questions.filter((x) => topics.includes(x.topic))); },
    async addQuestion(qq) {
      const it = { id: ++data.seq.q, ...qq, custom: true };
      data.questions.push(it); save(); return clone(it);
    },
    async updateQuestion(id, qq) {
      const it = data.questions.find((x) => x.id === id);
      if (!it) return null;
      Object.assign(it, qq); save(); return clone(it);
    },
    async deleteQuestion(id) {
      const n = data.questions.length;
      data.questions = data.questions.filter((x) => x.id !== id); save();
      return data.questions.length < n;
    },
    async restoreTopic(topic) {
      data.questions = data.questions.filter((x) => !(x.topic === topic && !x.custom));
      addBuiltin(topic); save();
    },
    async saveRace(race, results) {
      const id = ++data.seq.r;
      data.races.push({ id, code: race.code, className: race.className, topics: race.topics, questionCount: race.questionCount,
        players: results.length, winnerName: race.winnerName, winnerClass: race.winnerClass, winnerHorse: race.winnerHorse,
        finishedAt: new Date().toISOString() });
      for (const x of results) data.results.push({ raceId: id, ...x });
      save(); return id;
    },
    async leaderboard(className) {
      const m = new Map();
      for (const x of data.results) {
        if (className && x.className !== className) continue;
        const k = x.name + '|' + x.className;
        const e = m.get(k) || { name: x.name, className: x.className, races: 0, wins: 0, correct: 0, answered: 0 };
        e.races++; if (x.place === 1) e.wins++; e.correct += x.correct || 0; e.answered += x.answered || 0;
        m.set(k, e);
      }
      return [...m.values()].sort((a, b) => b.wins - a.wins || b.correct - a.correct || b.races - a.races).slice(0, 50);
    },
    async recentRaces(limit = 20) { return clone(data.races.slice(-limit).reverse()); },
    async raceResults(id) {
      return clone(data.results.filter((x) => x.raceId === id).sort((a, b) => a.place - b.place))
        .map(({ raceId, ...rest }) => rest);
    },
    async classes() { return [...new Set(data.results.map((x) => x.className).filter(Boolean))].sort(); },
  };
}

const db = process.env.DATABASE_URL
  ? createPg(process.env.DATABASE_URL)
  : createJson(process.env.DATA_FILE || path.join(__dirname, '..', 'data', 'db.json'));

module.exports = db;
