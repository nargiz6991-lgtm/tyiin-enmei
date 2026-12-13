// Тыйын эңмей — Тарых жарышы: кардар колдонмосунун кирүү чекити
import { World } from './world.js';
import { HORSES, OUTFITS } from './models.js';
import { app, $, $$, el, show, onShow, toast, emit, playerItem, fillClassSelects, classOf, session } from './ui.js';
import { initRace, applySnapshot, leaveToHome, isFinishOpen } from './race.js';
import { initTeacher, openTeacher, resumeTeacher } from './teacher.js';
import { renderLeaderboard } from './leaderboard.js';
import { unlock, toggleMute, isMuted } from './sfx.js';

/* ------------------------------ баштоо ------------------------------ */
let world;
try {
  world = new World($('#world'));
} catch (e) {
  console.error(e);
  $('#loader p').textContent = 'Бул түзмөк 3D графиканы (WebGL) колдобойт. Башка браузер менен ачып көрүңүз.';
  throw e;
}
app.world = world;
app.socket = io({ transports: ['websocket', 'polling'], reconnectionDelayMax: 4000 });
window.__app = app; // мүчүлүштүктөрдү текшерүү үчүн

setTimeout(() => $('#loader').classList.add('done'), 700);
document.addEventListener('pointerdown', unlock, { once: true });

const pending = { name: '', className: '', code: '', horse: 0, outfit: 1 };

/* ------------------------------ навигация ------------------------------ */
document.addEventListener('click', (e) => {
  const go = e.target.closest('[data-go]');
  if (go) {
    const to = go.dataset.go;
    if (to === 'teacher') openTeacher();
    else show(to);
  }
  const act = e.target.closest('[data-action]');
  if (act && act.dataset.action === 'rules') $('#rules').classList.remove('hidden');
  if (e.target.closest('[data-close]')) e.target.closest('.overlay').classList.add('hidden');
});

$('#btn-sound').textContent = isMuted() ? '🔇' : '🔊';
$('#btn-sound').addEventListener('click', () => { $('#btn-sound').textContent = toggleMute() ? '🔇' : '🔊'; });

onShow('home', () => {
  const s = session.get();
  $('#btn-resume').classList.toggle('hidden', !(s || (localStorage.getItem('te_teacher_room') && localStorage.getItem('te_teacher_token'))));
});
onShow('results', () => renderLeaderboard($('#screen-results [data-leaderboard]')));

$('#btn-resume').addEventListener('click', async () => {
  if (session.get()) { if (!(await resumePlayer(true))) toast('Мурунку жарыш табылган жок'); return; }
  if (await resumeTeacher(true)) { if (app.screen !== 'race') await openTeacher(); } else toast('Мурунку жарыш табылган жок');
});

/* ------------------------------ катталуу ------------------------------ */
fillClassSelects($('#j-grade'), $('#j-letter'));
const saved = JSON.parse(localStorage.getItem('te_profile') || '{}');
if (saved.name) $('#j-name').value = saved.name;
if (saved.grade) $('#j-grade').value = saved.grade;
if (saved.letter) $('#j-letter').value = saved.letter;
if (Number.isInteger(saved.horse)) pending.horse = saved.horse;
if (Number.isInteger(saved.outfit)) pending.outfit = saved.outfit;
const urlCode = new URLSearchParams(location.search).get('code');
if (urlCode && /^\d{6}$/.test(urlCode)) $('#j-code').value = urlCode;

$('#j-code').addEventListener('input', (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6); });
$('#join-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = $('#j-name').value.trim();
  const code = $('#j-code').value.trim();
  const err = $('#join-err');
  if (name.length < 2) { err.textContent = 'Атыңызды жазыңыз'; return; }
  if (!/^\d{6}$/.test(code)) { err.textContent = 'Оюн коду 6 сандан турат'; return; }
  const res = await emit('room:check', { code });
  if (!res.ok) { err.textContent = res.error; return; }
  err.textContent = '';
  Object.assign(pending, { name, code, className: classOf($('#j-grade'), $('#j-letter')) });
  localStorage.setItem('te_profile', JSON.stringify({ ...saved, name, grade: $('#j-grade').value, letter: $('#j-letter').value, horse: pending.horse, outfit: pending.outfit }));
  show('pick');
});

/* --------------------------- ат жана кийим --------------------------- */
function renderPick() {
  const hg = $('#horse-grid');
  hg.innerHTML = '';
  for (const h of HORSES) {
    hg.append(el('button', { class: 'opt' + (h.id === pending.horse ? ' sel' : ''), type: 'button', onclick: () => { pending.horse = h.id; renderPick(); } },
      el('span', { class: 'sw', style: `background:${h.css}` }), h.name));
  }
  const og = $('#outfit-grid');
  og.innerHTML = '';
  for (const o of OUTFITS) {
    og.append(el('button', { class: 'opt' + (o.id === pending.outfit ? ' sel' : ''), type: 'button', onclick: () => { pending.outfit = o.id; renderPick(); } },
      el('span', { class: 'sw', style: `background:${o.css}` }), o.name));
  }
  $('#pick-horse-name').textContent = `${HORSES[pending.horse].name} — ${HORSES[pending.horse].desc}`;
  $('#pick-outfit-name').textContent = `${OUTFITS[pending.outfit].name} — ${OUTFITS[pending.outfit].desc}`;
  world.setHero(pending.horse, pending.outfit);
}
onShow('pick', renderPick);

$('#btn-join').addEventListener('click', async () => {
  const btn = $('#btn-join');
  btn.disabled = true;
  const res = await emit('player:join', pending);
  btn.disabled = false;
  if (!res.ok) { $('#pick-err').textContent = res.error; return; }
  $('#pick-err').textContent = '';
  const prof = JSON.parse(localStorage.getItem('te_profile') || '{}');
  localStorage.setItem('te_profile', JSON.stringify({ ...prof, horse: pending.horse, outfit: pending.outfit }));
  session.set({ code: pending.code, playerId: res.playerId, secret: res.secret });
  app.role = 'player';
  app.myId = res.playerId;
  app.room = res.room;
  show('lobby');
  toast('Сиз жарышка кошулдуңуз! 🐎');
});

/* ------------------------------ күтүү залы ------------------------------ */
function renderLobby() {
  const room = app.room;
  if (!room || app.role !== 'player') return;
  $('#lobby-code').textContent = room.code;
  $('#lobby-meta').innerHTML = '';
  $('#lobby-meta').append(
    el('div', {}, el('b', { text: room.className })),
    el('div', { text: room.topicNames.join(', ') }),
    el('div', { text: `${room.qCount} суроо · ${room.qTime} сек` }),
  );
  const ul = $('#lobby-players');
  ul.innerHTML = '';
  for (const p of room.players) ul.append(playerItem(p, { me: p.id === app.myId }));
  $('.wait-msg').lastChild.textContent = room.state === 'finished'
    ? ' Мугалим жаңы жарышты баштаганча күтө туруңуз'
    : ` Мугалим жарышты баштаганча күтө туруңуз (${room.players.length}/${room.maxPlayers})`;
  if (app.screen === 'lobby') world.setRacers(room.players, app.myId);
}
onShow('lobby', renderLobby);
$('#btn-leave').addEventListener('click', () => leaveToHome());

/* ------------------------------ сокет ------------------------------ */
const sock = app.socket;
const net = $('#net');
sock.on('connect', async () => {
  net.className = 'net on';
  net.title = 'Байланыш бар';
  if (session.get()) await resumePlayer(!app.role || app.screen === 'home');
  else if (app.role === 'teacher' || localStorage.getItem('te_teacher_room')) await resumeTeacher(app.role === 'teacher' && app.screen === 'race');
});
sock.on('disconnect', () => {
  net.className = 'net off';
  net.title = 'Байланыш үзүлдү — кайра туташууда…';
  toast('Байланыш үзүлдү. Кайра туташууда…', 2500);
});

sock.on('room:update', (room) => {
  if (app.role !== 'player' || !app.room || room.code !== app.room.code) return;
  const wasIn = room.players.some((p) => p.id === app.myId);
  app.room = room;
  if (!wasIn) return;
  renderLobby();
  if (app.screen === 'race' && room.state === 'racing') world.setRacers(room.players, app.myId);
});
sock.on('player:kicked', () => {
  session.clear();
  app.role = null; app.room = null; app.myId = null;
  $('#finish').classList.add('hidden');
  show('home');
  toast('Мугалим сизди жарыштан чыгарды');
});
sock.on('room:closed', () => {
  if (app.role === 'teacher') return;
  session.clear();
  app.role = null; app.room = null; app.myId = null;
  $('#finish').classList.add('hidden');
  show('home');
  toast('Мугалим жарыш бөлмөсүн жапты');
});

async function resumePlayer(navigate) {
  const s = session.get();
  if (!s) return false;
  const res = await emit('player:rejoin', s);
  if (!res.ok) {
    session.clear();
    if (app.role === 'player') { app.role = null; app.room = null; show('home'); toast('Жарыш табылган жок'); }
    return false;
  }
  app.role = 'player';
  app.myId = res.playerId;
  app.room = res.room;
  const inRace = res.race && res.race.state !== 'finished';
  if (inRace) { applySnapshot(res.race); toast('Жарышка кайра кошулдуңуз! 🐎'); } else if (res.race && res.race.state === 'finished' && navigate && !isFinishOpen()) {
    applySnapshot(res.race);
  } else if (navigate || app.screen === 'race') show('lobby');
  else renderLobby();
  return true;
}

/* ------------------------------ модулдар ------------------------------ */
initRace();
initTeacher();
show('home');
