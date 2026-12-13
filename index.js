'use strict';
/**
 * «ТЫЙЫН ЭҢМЕЙ — ТАРЫХ ЖАРЫШЫ» — сервер
 * Express (HTTP API + статикалык файлдар) + Socket.IO (реалдуу убакыт)
 */
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const express = require('express');
const { Server } = require('socket.io');
const db = require('./db');
const { TOPICS } = require('./questions-data');
const { RoomManager, DURATIONS } = require('./game');

const PORT = process.env.PORT || 3000;
const TEACHER_PASSWORD = process.env.TEACHER_PASSWORD || 'mugalim2025';
const SECRET = process.env.SESSION_SECRET || 'tyiyn-enmei-local-secret';

/* Мугалимдин токени — сырсөздөн жана сервердин сырынан жасалат (сервер кайра жүргүзүлсө да иштей берет) */
const teacherToken = () => crypto.createHmac('sha256', SECRET).update('teacher:' + TEACHER_PASSWORD).digest('hex');
function isTeacher(token) {
  if (typeof token !== 'string' || !token) return false;
  const a = Buffer.from(token);
  const b = Buffer.from(teacherToken());
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '200kb' }));

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const auth = (req, res, next) => (isTeacher(req.get('x-teacher-token'))
  ? next()
  : res.status(401).json({ ok: false, error: 'Мугалим катары кайра кириңиз' }));

function validQuestion(b) {
  if (!b || !TOPICS.some((t) => t.id === b.topic)) return 'Тема туура эмес';
  const text = String(b.text || '').trim();
  if (text.length < 3 || text.length > 400) return 'Суроонун тексти 3–400 белгиден турушу керек';
  if (!Array.isArray(b.options) || b.options.length !== 4) return '4 жооп варианты керек';
  const options = b.options.map((o) => String(o || '').trim());
  if (options.some((o) => !o || o.length > 160)) return 'Бардык жооп варианттарын толтуруңуз (160 белгиге чейин)';
  if (new Set(options).size !== 4) return 'Жооп варианттары кайталанбашы керек';
  const correct = parseInt(b.correct, 10);
  if (!(correct >= 0 && correct <= 3)) return 'Туура жоопту белгилеңиз';
  return { topic: b.topic, text, options, correct };
}

/* ------------------------------- API ------------------------------- */
app.get('/healthz', (req, res) => res.json({ ok: true, db: db.kind }));

app.get('/api/topics', wrap(async (req, res) => {
  const counts = await db.topicCounts();
  res.json(TOPICS.map((t) => ({ ...t, count: counts[t.id] || 0 })));
}));

app.get('/api/config', (req, res) => res.json({ durations: DURATIONS }));

app.post('/api/teacher/login', (req, res) => {
  const pass = String((req.body && req.body.password) || '');
  const a = crypto.createHash('sha256').update(pass).digest();
  const b = crypto.createHash('sha256').update(TEACHER_PASSWORD).digest();
  if (crypto.timingSafeEqual(a, b)) return res.json({ ok: true, token: teacherToken() });
  res.status(401).json({ ok: false, error: 'Сырсөз туура эмес' });
});
app.get('/api/teacher/check', auth, (req, res) => res.json({ ok: true }));

app.get('/api/questions', auth, wrap(async (req, res) => {
  const topic = String(req.query.topic || '');
  if (!TOPICS.some((t) => t.id === topic)) return res.status(400).json({ ok: false, error: 'Тема туура эмес' });
  res.json(await db.getQuestions(topic));
}));
app.post('/api/questions', auth, wrap(async (req, res) => {
  const v = validQuestion(req.body);
  if (typeof v === 'string') return res.status(400).json({ ok: false, error: v });
  res.json({ ok: true, question: await db.addQuestion(v) });
}));
app.put('/api/questions/:id', auth, wrap(async (req, res) => {
  const v = validQuestion(req.body);
  if (typeof v === 'string') return res.status(400).json({ ok: false, error: v });
  const q = await db.updateQuestion(parseInt(req.params.id, 10), v);
  if (!q) return res.status(404).json({ ok: false, error: 'Суроо табылган жок' });
  res.json({ ok: true, question: q });
}));
app.delete('/api/questions/:id', auth, wrap(async (req, res) => {
  const ok = await db.deleteQuestion(parseInt(req.params.id, 10));
  res.status(ok ? 200 : 404).json({ ok });
}));
app.post('/api/questions/restore', auth, wrap(async (req, res) => {
  const topic = String((req.body && req.body.topic) || '');
  if (!TOPICS.some((t) => t.id === topic)) return res.status(400).json({ ok: false, error: 'Тема туура эмес' });
  await db.restoreTopic(topic);
  res.json({ ok: true });
}));

app.get('/api/leaderboard', wrap(async (req, res) => {
  const cls = req.query.class ? String(req.query.class).slice(0, 20) : '';
  res.json({ rows: await db.leaderboard(cls), classes: await db.classes() });
}));
app.get('/api/races', wrap(async (req, res) => res.json(await db.recentRaces(30))));
app.get('/api/races/:id', wrap(async (req, res) => res.json(await db.raceResults(parseInt(req.params.id, 10)))));

/* -------------------------- статикалык файлдар -------------------------- */
app.use('/vendor/three', express.static(path.join(__dirname, '..', 'node_modules', 'three', 'build'), { maxAge: '7d' }));
app.use(express.static(path.join(__dirname, '..', 'public'), { maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0 }));
app.get(/^\/(?!api|socket\.io|vendor).*/, (req, res) => res.sendFile(path.join(__dirname, '..', 'public', 'index.html')));

app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  console.error(err);
  res.status(500).json({ ok: false, error: 'Сервердик ката' });
});

/* ------------------------------ Socket.IO ------------------------------ */
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: true },
  pingInterval: 10000,
  pingTimeout: 15000,
  connectionStateRecovery: { maxDisconnectionDuration: 60 * 1000 },
});
const rooms = new RoomManager(io, db);

io.on('connection', (socket) => {
  socket.data = socket.data || {};
  const on = (event, handler) => socket.on(event, async (payload, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {};
    try {
      reply((await handler(payload && typeof payload === 'object' ? payload : {})) || { ok: true });
    } catch (e) {
      console.error(event, e);
      reply({ ok: false, error: 'Сервердик ката' });
    }
  });
  const teacherOnly = (fn) => (d) => (isTeacher(d.token) ? fn(d) : { ok: false, error: 'Мугалим катары кайра кириңиз', auth: false });
  const key = () => teacherToken().slice(0, 16);

  on('room:check', (d) => rooms.check(d.code));
  on('player:join', (d) => rooms.join(socket, d));
  on('player:rejoin', (d) => rooms.rejoin(socket, d));
  on('player:answer', (d) => rooms.answer(socket, d));
  on('player:leave', () => rooms.leave(socket));

  on('teacher:create', teacherOnly((d) => rooms.create(socket, d, key())));
  on('teacher:rejoin', teacherOnly((d) => rooms.teacherRejoin(socket, d, key())));
  on('teacher:kick', teacherOnly((d) => rooms.kick(socket, d)));
  on('teacher:start', teacherOnly((d) => rooms.start(socket, d)));
  on('teacher:stop', teacherOnly((d) => rooms.stop(socket, d)));
  on('teacher:reset', teacherOnly((d) => rooms.reset(socket, d)));
  on('teacher:close', teacherOnly((d) => rooms.close(socket, d)));

  socket.on('disconnect', () => rooms.disconnect(socket));
});

db.init()
  .then(() => {
    server.listen(PORT, () => {
      console.log(`🐎 Тыйын эңмей сервери иштеп жатат: http://localhost:${PORT}  (база: ${db.kind})`);
      if (!process.env.TEACHER_PASSWORD) console.log(`ℹ️  Мугалимдин демейки сырсөзү: ${TEACHER_PASSWORD}  (TEACHER_PASSWORD менен өзгөртүңүз)`);
    });
  })
  .catch((e) => {
    console.error('Маалымат базасына туташуу мүмкүн болгон жок:', e);
    process.exit(1);
  });
