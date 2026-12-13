'use strict';
/**
 * Жарыш бөлмөлөрү жана оюн логикасы. Сервер — бирден-бир «чындык булагы»:
 * аттардын аралыгы, ылдамдыгы, суроолор жана жеңүүчү ушул жерде эсептелет.
 */
const crypto = require('crypto');
const { HORSE_NAMES, OUTFIT_NAMES } = require('./constants');
const { TOPICS } = require('./questions-data');

const TICK_MS = 100;
const COUNTDOWN_MS = 4000; // 3 · 2 · 1 · БАШТА!
const FIRST_QUESTION_DELAY = 1800;
const REVEAL_MS = 2800;
const MIN_PLAYERS = 2;
const MAX_PLAYERS = 8;
const MIN_MULT = 0.45;
const MAX_MULT = 2.6;
// Ылдамдыктын масштабы (секунд). Жеңүүчү болжол менен ушул убакыттын ~70%ында финишке жетет.
// auto — суроолордун санына жана убактысына жараша (бардык суроолор дээрлик берилет).
const DURATIONS = { auto: 0, short: 130, medium: 215, long: 340 };
const TYPICAL_MULT = 1.45;
const ROOM_TTL_MS = 4 * 60 * 60 * 1000;

const topicName = (id) => (TOPICS.find((t) => t.id === id) || {}).name || id;
const clean = (s, max) => String(s ?? '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
const intIn = (v, min, max, def) => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) && n >= min && n <= max ? n : def;
};
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

class RoomManager {
  constructor(io, db) {
    this.io = io;
    this.db = db;
    this.rooms = new Map();
    setInterval(() => this.tick(), TICK_MS);
    setInterval(() => this.cleanup(), 60 * 1000);
  }

  /* --------------------------- жардамчылар --------------------------- */
  genCode() {
    let code;
    do { code = String(crypto.randomInt(100000, 1000000)); } while (this.rooms.has(code));
    return code;
  }

  publicPlayer(p) {
    return { id: p.id, name: p.name, className: p.className, horse: p.horse, outfit: p.outfit, online: p.online, lane: p.lane };
  }

  roomInfo(room) {
    return {
      code: room.code,
      state: room.state,
      className: room.className,
      topics: room.topics,
      topicNames: room.topics.map(topicName),
      qCount: room.qCount,
      qTime: room.qTime,
      duration: room.duration,
      players: [...room.players.values()].map((p) => this.publicPlayer(p)),
      minPlayers: MIN_PLAYERS,
      maxPlayers: MAX_PLAYERS,
    };
  }

  broadcastRoom(room) {
    this.io.to(room.code).emit('room:update', this.roomInfo(room));
  }

  touch(room) { room.lastActivity = Date.now(); }

  assignLanes(room) {
    const list = [...room.players.values()];
    const start = Math.floor((MAX_PLAYERS - list.length) / 2);
    list.forEach((p, i) => { p.lane = start + i; });
  }

  getRoom(code) { return this.rooms.get(String(code || '').trim()); }

  playerOf(socket) {
    const { code, playerId } = socket.data || {};
    const room = this.getRoom(code);
    const player = room && room.players.get(playerId);
    return { room, player };
  }

  teacherRoom(socket, code) {
    const room = this.getRoom(code);
    if (!room) return null;
    if (room.teacherKey !== socket.data.teacherKey) return null;
    return room;
  }

  /* ----------------------------- мугалим ----------------------------- */
  async create(socket, d, teacherKey) {
    const topics = Array.isArray(d.topics) ? d.topics.filter((t) => TOPICS.some((x) => x.id === t)) : [];
    if (!topics.length) return { ok: false, error: 'Жок дегенде бир теманы тандаңыз' };
    const available = await this.db.getQuestionsByTopics(topics);
    if (!available.length) return { ok: false, error: 'Тандалган темаларда суроо жок' };

    const room = {
      code: this.genCode(),
      teacherKey,
      className: clean(d.className, 20) || 'Аралаш',
      topics,
      qCount: intIn(d.qCount, 3, 40, 10),
      qTime: intIn(d.qTime, 5, 60, 15),
      duration: Object.hasOwn(DURATIONS, String(d.duration)) ? String(d.duration) : 'auto',
      state: 'lobby',
      phase: null,
      players: new Map(),
      questions: [],
      qIndex: -1,
      answers: new Map(),
      timers: [],
      createdAt: Date.now(),
      lastActivity: Date.now(),
      raceNo: 0,
    };
    this.rooms.set(room.code, room);
    socket.data = { role: 'teacher', code: room.code, teacherKey };
    socket.join(room.code);
    socket.join('t:' + room.code);
    return { ok: true, room: this.roomInfo(room), available: available.length };
  }

  teacherRejoin(socket, d, teacherKey) {
    socket.data = { ...(socket.data || {}), teacherKey };
    const room = this.teacherRoom(socket, d.code);
    if (!room) return { ok: false, error: 'Бөлмө табылган жок' };
    socket.data = { role: 'teacher', code: room.code, teacherKey };
    socket.join(room.code);
    socket.join('t:' + room.code);
    this.touch(room);
    return { ok: true, room: this.roomInfo(room), race: this.raceSnapshot(room, null) };
  }

  kick(socket, d) {
    const room = this.teacherRoom(socket, d.code);
    if (!room) return { ok: false, error: 'Бөлмө табылган жок' };
    const p = room.players.get(d.playerId);
    if (!p) return { ok: false, error: 'Оюнчу табылган жок' };
    room.players.delete(p.id);
    if (p.socketId) {
      const s = this.io.sockets.sockets.get(p.socketId);
      if (s) { s.emit('player:kicked'); s.leave(room.code); s.data = {}; }
    }
    if (room.state === 'lobby') this.assignLanes(room);
    this.broadcastRoom(room);
    if (room.state === 'racing' && room.phase === 'question') this.checkAllAnswered(room);
    if (room.state === 'racing' && room.players.size === 0) this.toLobby(room);
    return { ok: true };
  }

  async start(socket, d) {
    const room = this.teacherRoom(socket, d.code);
    if (!room) return { ok: false, error: 'Бөлмө табылган жок' };
    if (room.state !== 'lobby') return { ok: false, error: 'Жарыш азыр жүрүп жатат' };
    if (room.players.size < MIN_PLAYERS) return { ok: false, error: `Жарыш үчүн кеминде ${MIN_PLAYERS} оюнчу керек` };

    const pool = await this.db.getQuestionsByTopics(room.topics);
    if (!pool.length) return { ok: false, error: 'Суроолор табылган жок' };
    room.questions = shuffle(pool).slice(0, room.qCount).map((q) => {
      const idx = shuffle([0, 1, 2, 3]);
      return { text: q.text, options: idx.map((i) => q.options[i]), correct: idx.indexOf(q.correct) };
    });

    room.raceNo++;
    room.qIndex = -1;
    room.answers = new Map();
    room.winner = null;
    room.standings = null;
    room.saved = false;
    const qFlow = FIRST_QUESTION_DELAY / 1000 + room.questions.length * (room.qTime * 0.55 + 0.6 + REVEAL_MS / 1000);
    const scale = room.duration === 'auto' ? qFlow * 1.29 : DURATIONS[room.duration];
    room.v0 = 1 / (scale * TYPICAL_MULT);
    room.maxRaceMs = scale * 3 * 1000;
    this.assignLanes(room);
    for (const p of room.players.values()) {
      Object.assign(p, { dist: 0, mult: 1, correct: 0, answered: 0, streak: 0 });
    }
    room.state = 'countdown';
    room.phase = null;
    room.countdownEnds = Date.now() + COUNTDOWN_MS;
    this.touch(room);
    this.broadcastRoom(room);
    this.io.to(room.code).emit('race:countdown', { ms: COUNTDOWN_MS, room: this.roomInfo(room), total: room.questions.length });
    this.later(room, COUNTDOWN_MS, () => {
      room.state = 'racing';
      room.phase = 'warmup';
      room.raceStartAt = Date.now();
      room.lastTick = Date.now();
      this.io.to(room.code).emit('race:go');
      this.broadcastRoom(room);
      this.later(room, FIRST_QUESTION_DELAY, () => this.nextQuestion(room));
    });
    return { ok: true };
  }

  stop(socket, d) {
    const room = this.teacherRoom(socket, d.code);
    if (!room) return { ok: false, error: 'Бөлмө табылган жок' };
    this.toLobby(room, 'race:stopped');
    return { ok: true };
  }

  reset(socket, d) {
    const room = this.teacherRoom(socket, d.code);
    if (!room) return { ok: false, error: 'Бөлмө табылган жок' };
    this.toLobby(room, 'race:reset');
    return { ok: true };
  }

  close(socket, d) {
    const room = this.teacherRoom(socket, d.code);
    if (!room) return { ok: true };
    this.clearTimers(room);
    this.io.to(room.code).emit('room:closed');
    for (const p of room.players.values()) {
      const s = p.socketId && this.io.sockets.sockets.get(p.socketId);
      if (s) { s.leave(room.code); s.data = {}; }
    }
    this.rooms.delete(room.code);
    return { ok: true };
  }

  toLobby(room, event) {
    this.clearTimers(room);
    room.state = 'lobby';
    room.phase = null;
    for (const p of room.players.values()) { p.dist = 0; p.mult = 1; }
    this.assignLanes(room);
    if (event) this.io.to(room.code).emit(event);
    this.broadcastRoom(room);
  }

  /* ------------------------------ окуучу ------------------------------ */
  check(code) {
    const room = this.getRoom(code);
    if (!room) return { ok: false, error: 'Мындай коду бар жарыш табылган жок' };
    if (room.state !== 'lobby') return { ok: false, error: 'Бул жарыш башталып кеткен. Мугалимге кайрылыңыз.' };
    if (room.players.size >= MAX_PLAYERS) return { ok: false, error: 'Бөлмө толук (8 оюнчу)' };
    return { ok: true, room: this.roomInfo(room) };
  }

  join(socket, d) {
    const chk = this.check(d.code);
    if (!chk.ok) return chk;
    const room = this.getRoom(d.code);
    const name = clean(d.name, 24);
    if (name.length < 2) return { ok: false, error: 'Атыңызды толук жазыңыз' };
    const p = {
      id: crypto.randomBytes(6).toString('hex'),
      secret: crypto.randomBytes(16).toString('hex'),
      name,
      className: clean(d.className, 12) || '—',
      horse: intIn(d.horse, 0, HORSE_NAMES.length - 1, 0),
      outfit: intIn(d.outfit, 0, OUTFIT_NAMES.length - 1, 0),
      socketId: socket.id,
      online: true,
      dist: 0, mult: 1, correct: 0, answered: 0, streak: 0,
      joinedAt: Date.now(),
    };
    room.players.set(p.id, p);
    this.assignLanes(room);
    socket.data = { role: 'player', code: room.code, playerId: p.id };
    socket.join(room.code);
    this.touch(room);
    this.broadcastRoom(room);
    return { ok: true, playerId: p.id, secret: p.secret, room: this.roomInfo(room) };
  }

  rejoin(socket, d) {
    const room = this.getRoom(d.code);
    const p = room && room.players.get(d.playerId);
    if (!p || p.secret !== d.secret) return { ok: false, error: 'Сессия табылган жок' };
    if (p.socketId && p.socketId !== socket.id) {
      const old = this.io.sockets.sockets.get(p.socketId);
      if (old) { old.leave(room.code); old.data = {}; }
    }
    p.socketId = socket.id;
    p.online = true;
    socket.data = { role: 'player', code: room.code, playerId: p.id };
    socket.join(room.code);
    this.touch(room);
    this.broadcastRoom(room);
    return { ok: true, playerId: p.id, room: this.roomInfo(room), race: this.raceSnapshot(room, p) };
  }

  leave(socket) {
    const { room, player } = this.playerOf(socket);
    if (!room || !player) return { ok: true };
    room.players.delete(player.id);
    socket.leave(room.code);
    socket.data = {};
    if (room.state === 'lobby') this.assignLanes(room);
    this.broadcastRoom(room);
    if (room.state === 'racing' && room.phase === 'question') this.checkAllAnswered(room);
    return { ok: true };
  }

  disconnect(socket) {
    const { room, player } = this.playerOf(socket);
    if (!room || !player || player.socketId !== socket.id) return;
    player.online = false;
    player.socketId = null;
    this.broadcastRoom(room);
    if (room.state === 'racing' && room.phase === 'question') this.checkAllAnswered(room);
  }

  answer(socket, d) {
    const { room, player } = this.playerOf(socket);
    if (!room || !player) return { ok: false, error: 'Бөлмө табылган жок' };
    if (room.state !== 'racing' || room.phase !== 'question' || d.index !== room.qIndex) {
      return { ok: false, error: 'Убакыт бүттү' };
    }
    if (room.answers.has(player.id)) return { ok: false, error: 'Жооп берилген' };
    const q = room.questions[room.qIndex];
    const choice = intIn(d.choice, 0, 3, -1);
    const correct = choice === q.correct;
    const left = Math.max(0, room.qEndsAt - Date.now()) / (room.qTime * 1000);
    room.answers.set(player.id, { choice, correct });
    player.answered++;
    if (correct) {
      player.correct++;
      player.streak++;
      player.mult = Math.min(MAX_MULT, player.mult + 0.3 + 0.3 * left + Math.min(player.streak - 1, 3) * 0.05);
    } else {
      player.streak = 0;
      player.mult = Math.max(MIN_MULT, player.mult - 0.35);
    }
    this.io.to('t:' + room.code).emit('teacher:answers', { index: room.qIndex, answered: room.answers.size, total: this.onlineCount(room) });
    this.checkAllAnswered(room);
    return { ok: true, correct, mult: +player.mult.toFixed(2), streak: player.streak };
  }

  /* --------------------------- жарыш агымы --------------------------- */
  later(room, ms, fn) {
    const t = setTimeout(() => {
      room.timers = room.timers.filter((x) => x !== t);
      try { fn(); } catch (e) { console.error(e); }
    }, ms);
    room.timers.push(t);
  }

  clearTimers(room) {
    room.timers.forEach(clearTimeout);
    room.timers = [];
  }

  onlineCount(room) {
    let n = 0;
    for (const p of room.players.values()) if (p.online) n++;
    return n;
  }

  nextQuestion(room) {
    if (room.state !== 'racing') return;
    room.qIndex++;
    if (room.qIndex >= room.questions.length) {
      room.phase = 'sprint';
      this.io.to(room.code).emit('race:sprint');
      return;
    }
    const q = room.questions[room.qIndex];
    room.phase = 'question';
    room.answers = new Map();
    room.qEndsAt = Date.now() + room.qTime * 1000;
    room.qToken = {};
    const token = room.qToken;
    this.io.to(room.code).emit('race:question', {
      index: room.qIndex, total: room.questions.length, text: q.text, options: q.options, ms: room.qTime * 1000,
    });
    this.io.to('t:' + room.code).emit('teacher:answers', { index: room.qIndex, answered: 0, total: this.onlineCount(room) });
    this.later(room, room.qTime * 1000 + 200, () => { if (room.qToken === token) this.endQuestion(room); });
  }

  checkAllAnswered(room) {
    if (room.phase !== 'question') return;
    for (const p of room.players.values()) {
      if (p.online && !room.answers.has(p.id)) return;
    }
    const token = room.qToken;
    this.later(room, 600, () => { if (room.qToken === token) this.endQuestion(room); });
  }

  endQuestion(room) {
    if (room.state !== 'racing' || room.phase !== 'question') return;
    room.qToken = null;
    const q = room.questions[room.qIndex];
    for (const p of room.players.values()) {
      if (!room.answers.has(p.id)) { p.mult = Math.max(MIN_MULT, p.mult - 0.25); p.streak = 0; }
    }
    room.phase = 'reveal';
    let right = 0;
    for (const a of room.answers.values()) if (a.correct) right++;
    this.io.to(room.code).emit('race:reveal', { index: room.qIndex, correct: q.correct, right, answered: room.answers.size });
    this.later(room, REVEAL_MS, () => this.nextQuestion(room));
  }

  tick() {
    const now = Date.now();
    for (const room of this.rooms.values()) {
      if (room.state !== 'racing') continue;
      const dt = Math.min(0.5, (now - room.lastTick) / 1000);
      room.lastTick = now;
      const list = [...room.players.values()];
      if (!list.length) continue;
      for (const p of list) {
        // Ылдамдык акырындык менен «орточо» абалга кайтат — ошондуктан ар бир суроо маанилүү
        p.mult += (1 - p.mult) * Math.min(1, 0.015 * dt);
        if (room.phase === 'sprint') p.mult = Math.max(p.mult, 1.2);
        p.dist += room.v0 * p.mult * dt;
      }
      const done = list.filter((p) => p.dist >= 1);
      if (done.length) {
        done.sort((a, b) => b.dist - a.dist);
        this.finishRace(room, done[0]);
        continue;
      }
      if (now - room.raceStartAt > room.maxRaceMs) {
        list.sort((a, b) => b.dist - a.dist);
        this.finishRace(room, list[0]);
        continue;
      }
      this.io.to(room.code).emit('race:state', {
        p: list.map((p) => [p.id, +p.dist.toFixed(5), +(room.v0 * p.mult).toFixed(6), +p.mult.toFixed(2)]),
      });
    }
  }

  finishRace(room, winner) {
    this.clearTimers(room);
    room.state = 'finished';
    room.phase = 'done';
    const asked = Math.min(room.questions.length, Math.max(0, room.qIndex + 1));
    const list = [...room.players.values()].sort((a, b) => (b === winner) - (a === winner) || b.dist - a.dist);
    const standings = list.map((p, i) => ({
      id: p.id, name: p.name, className: p.className, horse: p.horse, horseName: HORSE_NAMES[p.horse],
      outfit: p.outfit, place: i + 1, correct: p.correct, answered: p.answered, total: asked,
      dist: +Math.min(1, p.dist).toFixed(4),
    }));
    room.winner = standings[0];
    room.standings = standings;
    const payload = {
      winner: room.winner,
      standings,
      final: list.map((p) => [p.id, +p.dist.toFixed(5), +(room.v0 * p.mult).toFixed(6), +p.mult.toFixed(2)]),
    };
    this.io.to(room.code).emit('race:finish', payload);
    this.broadcastRoom(room);

    const raceNo = room.raceNo;
    this.db.saveRace({
      code: room.code,
      className: room.className,
      topics: room.topics.map(topicName).join(', '),
      questionCount: asked,
      winnerName: room.winner.name,
      winnerClass: room.winner.className,
      winnerHorse: room.winner.horseName,
    }, standings.map((s) => ({
      place: s.place, name: s.name, className: s.className, horse: s.horseName, correct: s.correct, answered: s.answered, total: s.total,
    }))).then((id) => {
      if (room.raceNo === raceNo) { room.saved = id; }
      this.io.to('t:' + room.code).emit('teacher:saved', { raceId: id });
    }).catch((e) => {
      console.error('Жыйынтыкты сактоодо ката:', e.message);
      this.io.to('t:' + room.code).emit('teacher:saved', { error: 'Жыйынтык сакталган жок: ' + e.message });
    });
  }

  /** Кайра кошулганда толук абалды берет */
  raceSnapshot(room, player) {
    if (room.state === 'lobby') return null;
    const snap = {
      state: room.state,
      phase: room.phase,
      total: room.questions.length,
      qIndex: room.qIndex,
      players: [...room.players.values()].map((p) => [p.id, +p.dist.toFixed(5), +(room.v0 * p.mult).toFixed(6), +p.mult.toFixed(2)]),
    };
    if (room.state === 'countdown') snap.countdownMs = Math.max(0, room.countdownEnds - Date.now());
    if (room.state === 'racing' && room.phase === 'question') {
      const q = room.questions[room.qIndex];
      snap.question = { index: room.qIndex, total: room.questions.length, text: q.text, options: q.options, ms: Math.max(0, room.qEndsAt - Date.now()) };
      const a = player && room.answers.get(player.id);
      if (a) snap.myAnswer = a;
      snap.answered = room.answers.size;
    }
    if (player) snap.me = { correct: player.correct, answered: player.answered, mult: +player.mult.toFixed(2) };
    if (room.state === 'finished') { snap.winner = room.winner; snap.standings = room.standings; snap.saved = room.saved; }
    return snap;
  }

  cleanup() {
    const now = Date.now();
    for (const [code, room] of this.rooms) {
      if (now - room.lastActivity > ROOM_TTL_MS && room.state !== 'racing') {
        this.clearTimers(room);
        this.io.to(code).emit('room:closed');
        this.rooms.delete(code);
      }
    }
  }
}

module.exports = { RoomManager, MIN_PLAYERS, MAX_PLAYERS, DURATIONS };
