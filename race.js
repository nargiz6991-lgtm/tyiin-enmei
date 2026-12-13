// Жарыш учурундагы интерфейс: эсептөө, HUD, суроолор, финал (окуучу жана мугалим үчүн)
import { app, $, $$, el, show, toast, emit, session } from './ui.js';
import { HORSES } from './models.js';
import { sfx } from './sfx.js';

const LETTERS = ['А', 'Б', 'В', 'Г'];
let q = null; // учурдагы суроо
let qTimer = null;
let lastState = [];
let myMult = 1;
let countdownTimers = [];
let lastStandings = null;
let finishShown = false;

/* -------------------------------- жалпы -------------------------------- */
export function initRace() {
  const s = app.socket;
  s.on('race:countdown', (d) => { app.room = d.room; startCountdown(d.ms, d.total); });
  s.on('race:go', () => { hideBanner(); });
  s.on('race:state', (d) => { lastState = d.p; app.world.updateState(d.p); updateHud(); });
  s.on('race:question', (d) => showQuestion(d));
  s.on('race:reveal', (d) => reveal(d));
  s.on('race:sprint', () => { banner('Суроолор бүттү — финишке чейин чап! 🏇', 3500); $('#hud-qcount').textContent = 'Акыркы чабуул!'; });
  s.on('race:finish', (d) => onFinish(d));
  s.on('race:stopped', () => { cleanupRace(); toast('Мугалим жарышты токтотту'); backAfterRace(); });
  s.on('race:reset', () => { cleanupRace(); backAfterRace(); });
  s.on('teacher:answers', (d) => {
    $('#t-answered').textContent = `Жооп берди: ${d.answered} / ${d.total}`;
  });
  s.on('teacher:saved', (d) => {
    $('#f-saved').textContent = d.error ? '⚠ ' + d.error : '✓ Жыйынтыктар маалымат базасына сакталды';
  });

  $('#btn-cam').addEventListener('click', () => {
    const st = app.world.toggleCam();
    toast({ behind: 'Камера: артынан', side: 'Камера: капталдан', wide: 'Камера: жалпы көрүнүш' }[st], 1400);
  });
  $('#t-standings').addEventListener('click', (e) => {
    const li = e.target.closest('li[data-id]');
    if (li) { app.world.setFocus(li.dataset.id); updateHud(); }
  });
}

function backAfterRace() {
  $('#finish').classList.add('hidden');
  if (app.role === 'teacher') show('teacher');
  else if (app.role === 'player') show('lobby');
  else show('home');
}

function cleanupRace() {
  countdownTimers.forEach(clearTimeout);
  countdownTimers = [];
  $('#countdown').classList.add('hidden');
  hideQuestion();
  hideBanner();
  finishShown = false;
  app.world.resetRace();
}

let bannerTimer;
function banner(text, ms = 2500) {
  const b = $('#race-banner');
  b.textContent = text;
  b.classList.remove('hidden');
  b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
  clearTimeout(bannerTimer);
  if (ms) bannerTimer = setTimeout(hideBanner, ms);
}
function hideBanner() { $('#race-banner').classList.add('hidden'); }

/** Жарыш экранына өтүү жана аттарды жайгаштыруу */
export function enterRace(players) {
  const w = app.world;
  w.setRacers(players || app.room.players, app.myId);
  w.setFocus(app.role === 'player' ? app.myId : null);
  w.camStyle = app.role === 'teacher' ? 'wide' : 'behind';
  $('#teacher-race').classList.toggle('hidden', app.role !== 'teacher');
  $('#btn-cam').classList.toggle('hidden', false);
  $('#finish').classList.add('hidden');
  show('race');
  w.setMode('race');
  buildProgress(players || app.room.players);
  updateHud();
}

function buildProgress(players) {
  const box = $('#hud-progress');
  $$('.pdot', box).forEach((d) => d.remove());
  for (const p of players) {
    const h = HORSES[p.horse] || HORSES[0];
    box.append(el('div', { class: 'pdot' + (p.id === app.myId ? ' me' : ''), 'data-id': p.id, style: `background:${h.css};left:0%`, title: p.name }));
  }
}

/* ------------------------------- эсептөө ------------------------------- */
function startCountdown(ms, total) {
  cleanupRace();
  lastState = [];
  myMult = 1;
  enterRace(app.room.players);
  app.world.resetRace();
  $('#hud-qcount').textContent = total ? `Суроолор: ${total}` : '';
  const cd = $('#countdown');
  const span = $('span', cd);
  const showTxt = (t, go) => {
    cd.classList.remove('hidden');
    span.className = go ? 'go' : '';
    span.textContent = t;
    span.style.animation = 'none'; void span.offsetWidth; span.style.animation = '';
    go ? sfx.go() : sfx.beep();
  };
  const steps = [['3', 4000], ['2', 3000], ['1', 2000], ['БАШТА!', 1000]];
  for (const [t, at] of steps) {
    const delay = ms - at;
    if (delay >= -200) countdownTimers.push(setTimeout(() => showTxt(t, t === 'БАШТА!'), Math.max(0, delay)));
  }
  countdownTimers.push(setTimeout(() => cd.classList.add('hidden'), ms + 700));
}

/* --------------------------------- HUD --------------------------------- */
function updateHud() {
  if (!lastState.length) return;
  const sorted = [...lastState].sort((a, b) => b[1] - a[1]);
  const box = $('#hud-progress');
  for (const [id, dist] of lastState) {
    const d = box.querySelector(`.pdot[data-id="${id}"]`);
    if (d) d.style.left = `calc(${Math.min(1, dist) * 100}% * 0.94 + 3%)`;
  }
  if (app.role === 'player') {
    const idx = sorted.findIndex((x) => x[0] === app.myId);
    $('#hud-place').textContent = idx >= 0 ? `${idx + 1} / ${sorted.length}` : '—';
    const me = lastState.find((x) => x[0] === app.myId);
    if (me) setSpeed(me[3]);
  } else {
    $('#hud-place').textContent = '👁';
    const players = new Map((app.room?.players || []).map((p) => [p.id, p]));
    const focus = app.world.focusId;
    const ol = $('#t-standings');
    ol.innerHTML = '';
    for (const [id, dist, , mult] of sorted) {
      const p = players.get(id);
      if (!p) continue;
      ol.append(el('li', { 'data-id': id, class: id === focus ? 'focus' : '' },
        el('b', { text: p.name }), ` · ${Math.round(dist * 1000)} м `, el('small', { text: `⚡×${mult.toFixed(1)}` })));
    }
    const lead = sorted[0];
    $('#hud-speed').textContent = lead ? `🏁 ${Math.round(lead[1] * 1000)} м` : '';
  }
}

function setSpeed(m) {
  const chip = $('#hud-speed');
  chip.textContent = `⚡ ×${m.toFixed(1)}`;
  if (Math.abs(m - myMult) > 0.15) {
    chip.classList.remove('up', 'down');
    chip.classList.add(m > myMult ? 'up' : 'down');
    setTimeout(() => chip.classList.remove('up', 'down'), 1200);
    myMult = m;
  }
}

/* ------------------------------- суроолор ------------------------------- */
function showQuestion(d, myAnswer) {
  q = { ...d, answered: !!myAnswer, choice: myAnswer ? myAnswer.choice : -1, endsAt: performance.now() + d.ms };
  $('#hud-qcount').textContent = `Суроо ${d.index + 1} / ${d.total}`;
  if (app.role === 'teacher') {
    $('#t-question').textContent = `${d.index + 1}. ${d.text}`;
    $('#t-answered').textContent = 'Жооп берди: 0';
    return;
  }
  sfx.question();
  const panel = $('#qpanel');
  panel.classList.remove('hidden');
  panel.style.animation = 'none'; void panel.offsetWidth; panel.style.animation = '';
  $('#q-num').textContent = `Суроо ${d.index + 1} / ${d.total}`;
  $('#q-text').textContent = d.text;
  const fb = $('#q-feedback');
  fb.textContent = ''; fb.className = 'qfeedback';
  const box = $('#q-answers');
  box.innerHTML = '';
  d.options.forEach((opt, i) => {
    const b = el('button', { class: 'ans', onclick: () => answer(i) }, el('b', { text: LETTERS[i] }), el('span', { text: opt }));
    if (q.answered) { b.disabled = true; if (i === q.choice) b.classList.add(myAnswer.correct ? 'right' : 'wrong'); }
    box.append(b);
  });
  if (q.answered) feedback(myAnswer.correct);
  // Таймер
  const bar = $('#qtimer-bar');
  const total = d.ms;
  bar.style.transition = 'none';
  bar.style.transform = `scaleX(${Math.min(1, d.ms / ((app.room && app.room.qTime * 1000) || d.ms))})`;
  void bar.offsetWidth;
  bar.style.transition = `transform ${total}ms linear`;
  bar.style.transform = 'scaleX(0)';
  clearInterval(qTimer);
  const sec = $('#q-sec');
  const upd = () => {
    const left = Math.max(0, Math.ceil((q.endsAt - performance.now()) / 1000));
    sec.textContent = `⏱ ${left} сек`;
    if (left <= 3 && left > 0 && !q.answered) sfx.tick();
    if (left <= 0) clearInterval(qTimer);
  };
  upd();
  qTimer = setInterval(upd, 1000);
}

async function answer(i) {
  if (!q || q.answered) return;
  q.answered = true;
  q.choice = i;
  const btns = $$('#q-answers .ans');
  btns.forEach((b, k) => { b.disabled = true; if (k === i) b.classList.add('chosen'); });
  const res = await emit('player:answer', { index: q.index, choice: i });
  if (!res.ok) { $('#q-feedback').textContent = res.error || 'Жооп кабыл алынган жок'; return; }
  btns[i].classList.remove('chosen');
  btns[i].classList.add(res.correct ? 'right' : 'wrong');
  feedback(res.correct, res.streak);
  setSpeed(res.mult);
}

function feedback(correct, streak) {
  const fb = $('#q-feedback');
  if (correct) {
    fb.textContent = streak >= 3 ? `🔥 Туура! ${streak} катары менен — күлүгүң учуп баратат!` : '✅ Туура! Күлүгүң ылдамдады ⚡';
    fb.className = 'qfeedback good';
    sfx.correct();
    sfx.hoof();
  } else {
    fb.textContent = '❌ Туура эмес — атың жайлады 🐢';
    fb.className = 'qfeedback bad';
    sfx.wrong();
  }
}

function reveal(d) {
  if (app.role === 'teacher') {
    const optText = q && q.options ? q.options[d.correct] : '';
    $('#t-question').textContent = `${d.index + 1}. ${q ? q.text : ''}  ✔ ${optText}`;
    $('#t-answered').textContent = `Туура жооп бергендер: ${d.right} / ${app.room?.players.length || 0}`;
    return;
  }
  if (!q || q.index !== d.index) return;
  clearInterval(qTimer);
  const btns = $$('#q-answers .ans');
  btns.forEach((b, k) => {
    b.disabled = true;
    if (k === d.correct) { b.classList.remove('wrong', 'chosen'); b.classList.add('right'); }
  });
  if (!q.answered) {
    const fb = $('#q-feedback');
    fb.textContent = '⏰ Убакыт бүттү — атың жайлады';
    fb.className = 'qfeedback bad';
    sfx.wrong();
  }
  const bar = $('#qtimer-bar');
  bar.style.transition = 'none';
  bar.style.transform = 'scaleX(0)';
  const idx = d.index;
  setTimeout(() => { if (q && q.index === idx) hideQuestion(); }, 2300);
}

function hideQuestion() {
  clearInterval(qTimer);
  $('#qpanel').classList.add('hidden');
}

/* -------------------------------- финал -------------------------------- */
function onFinish(d) {
  hideQuestion();
  hideBanner();
  lastStandings = d.standings;
  finishShown = false;
  $('#f-saved').textContent = '';
  $('#hud-qcount').textContent = '🏁 Финиш!';
  const w = app.world;
  banner(`🏁 ${d.winner.name} финишке биринчи жетти!`, 2600);
  w.startFinish(d.winner.id, d.final, {
    onGrab: () => { sfx.coin(); sfx.cheer(); banner('🪙 ТЫЙЫНДЫ ЭҢИП АЛДЫ!', 2200); },
    onShow: () => showFinish(d),
  });
  // Камдык: анимация кандайдыр бир себеп менен бүтпөсө да жыйынтык көрүнсүн
  setTimeout(() => showFinish(d), 14000);
}

export function showFinish(d) {
  if (finishShown) return;
  finishShown = true;
  const wn = d.winner;
  $('#f-name').textContent = wn.name;
  $('#f-meta').textContent = `${wn.className} · күлүгү: ${wn.horseName}`;
  const me = d.standings.find((s) => s.id === app.myId);
  const meBox = $('#f-me');
  if (app.role === 'player' && me) {
    meBox.textContent = me.place === 1
      ? `🎉 Куттуктайбыз! Сиз жеңдиңиз! Туура жооптор: ${me.correct} / ${me.total}`
      : `Сиздин орун: ${me.place}. Туура жооптор: ${me.correct} / ${me.total}. Кийинкиде сөзсүз утасыз!`;
  } else meBox.textContent = '';
  const tb = $('#f-table');
  tb.innerHTML = '';
  for (const s of d.standings) {
    const medal = ['🥇', '🥈', '🥉'][s.place - 1] || s.place;
    tb.append(el('tr', { class: s.id === app.myId ? 'me' : '' },
      el('td', { text: medal }), el('td', {}, el('b', { text: s.name }), el('br'), el('small', { text: s.className })),
      el('td', { text: s.horseName }), el('td', { text: `${s.correct}/${s.total}` })));
  }
  const acts = $('#f-actions');
  acts.innerHTML = '';
  if (app.role === 'teacher') {
    acts.append(
      el('button', { class: 'btn btn-gold', onclick: () => emit('teacher:reset', { token: localStorage.getItem('te_teacher_token'), code: app.room.code }) }, '🔁 Кайра жарыш'),
      el('button', { class: 'btn btn-blue', onclick: () => downloadCsv(d) }, '⬇ CSV'),
      el('button', { class: 'btn btn-ghost', onclick: () => { $('#finish').classList.add('hidden'); show('teacher'); } }, 'Панелге'),
    );
  } else {
    acts.append(
      el('button', { class: 'btn btn-gold', onclick: () => { $('#finish').classList.add('hidden'); show('lobby'); } }, 'Күтүү залына'),
      el('button', { class: 'btn btn-ghost', onclick: () => leaveToHome() }, 'Башкы бет'),
    );
  }
  $('#finish').classList.remove('hidden');
  confetti();
}

export async function leaveToHome() {
  if (app.role === 'player') await emit('player:leave');
  session.clear();
  app.role = null; app.room = null; app.myId = null;
  $('#finish').classList.add('hidden');
  cleanupRace();
  show('home');
}

function downloadCsv(d) {
  const rows = [['Орун', 'Аты', 'Классы', 'Ат', 'Туура', 'Жооп берген', 'Бардык суроо']];
  for (const s of d.standings) rows.push([s.place, s.name, s.className, s.horseName, s.correct, s.answered, s.total]);
  const csv = '﻿' + rows.map((r) => r.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(';')).join('\n');
  const a = el('a', { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), download: `tyiyn-enmei-${app.room.code}-${new Date().toISOString().slice(0, 10)}.csv` });
  document.body.append(a); a.click(); a.remove();
}

function confetti() {
  const box = $('#confetti');
  box.innerHTML = '';
  const colors = ['#e9b949', '#b3122e', '#1f4e9c', '#2e7d32', '#fff6c2'];
  for (let i = 0; i < 110; i++) {
    box.append(el('i', { style: `left:${Math.random() * 100}%;background:${colors[i % 5]};animation-duration:${2.5 + Math.random() * 3}s;animation-delay:${Math.random() * 1.5}s;transform:rotate(${Math.random() * 360}deg)` }));
  }
}

/* ------------------------- кайра кошулганда абал ------------------------- */
export function applySnapshot(snap) {
  if (!snap) return false;
  cleanupRace();
  lastState = snap.players;
  enterRace(app.room.players);
  app.world.snapState(snap.players);
  if (snap.state === 'countdown') startCountdown(snap.countdownMs, snap.total);
  if (snap.state === 'racing') {
    $('#hud-qcount').textContent = snap.qIndex >= 0 ? `Суроо ${snap.qIndex + 1} / ${snap.total}` : '';
    if (snap.question) showQuestion(snap.question, snap.myAnswer);
    if (snap.me) myMult = snap.me.mult;
    updateHud();
  }
  if (snap.state === 'finished' && snap.standings) {
    showFinish({ winner: snap.winner, standings: snap.standings });
    if (snap.saved) $('#f-saved').textContent = '✓ Жыйынтыктар маалымат базасына сакталды';
  }
  return true;
}

export function isFinishOpen() { return !$('#finish').classList.contains('hidden'); }
export { lastStandings };
