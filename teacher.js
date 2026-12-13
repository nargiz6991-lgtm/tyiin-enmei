// Мугалимдин админ панели: кирүү, жарыш түзүү/башкаруу, суроолор, рейтинг
import { app, $, $$, el, show, toast, emit, api, playerItem, fillClassSelects, classOf } from './ui.js';
import { enterRace, applySnapshot, isFinishOpen } from './race.js';
import { renderLeaderboard } from './leaderboard.js';

const token = () => localStorage.getItem('te_teacher_token');
const LETTERS = ['А', 'Б', 'В', 'Г'];
let editing = null; // түзөтүлүп жаткан суроо

export function initTeacher() {
  fillClassSelects($('#c-grade'), $('#c-letter'), true);

  $('#tlogin-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const res = await api('/api/teacher/login', { method: 'POST', body: { password: $('#t-pass').value } });
    if (!res.ok) { $('#tlogin-err').textContent = res.error; return; }
    localStorage.setItem('te_teacher_token', res.token);
    $('#t-pass').value = '';
    $('#tlogin-err').textContent = '';
    openPanel();
  });
  $('#btn-logout').addEventListener('click', () => {
    localStorage.removeItem('te_teacher_token');
    if (app.role === 'teacher') { app.role = null; app.room = null; }
    show('home');
  });

  $$('.tab').forEach((t) => t.addEventListener('click', () => selectTab(t.dataset.tab)));

  // Жарыш түзүү
  for (const id of ['#c-count', '#c-time', '#c-duration']) $(id).addEventListener('change', estimate);
  $('#create-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const topics = $$('#c-topics input:checked').map((i) => i.value);
    if (!topics.length) { $('#create-err').textContent = 'Жок дегенде бир теманы тандаңыз'; return; }
    const res = await emit('teacher:create', {
      token: token(), className: classOf($('#c-grade'), $('#c-letter')), topics,
      qCount: +$('#c-count').value, qTime: +$('#c-time').value, duration: $('#c-duration').value,
    });
    if (!res.ok) return authFail(res) || ($('#create-err').textContent = res.error);
    $('#create-err').textContent = '';
    app.role = 'teacher';
    app.myId = null;
    app.room = res.room;
    localStorage.setItem('te_teacher_room', res.room.code);
    renderRoom();
    show('teacher');
    if (res.available < res.room.qCount) toast(`Эскертүү: тандалган темаларда ${res.available} гана суроо бар`);
  });

  $('#btn-start').addEventListener('click', async () => {
    $('#room-err').textContent = '';
    const res = await emit('teacher:start', { token: token(), code: app.room.code });
    if (!res.ok) { authFail(res) || ($('#room-err').textContent = res.error); }
  });
  $('#btn-watch').addEventListener('click', () => enterRace(app.room.players));
  $('#btn-stop').addEventListener('click', async () => {
    if (!confirm('Жарышты токтотосузбу? Жыйынтык сакталбайт.')) return;
    await emit('teacher:stop', { token: token(), code: app.room.code });
  });
  $('#btn-close-room').addEventListener('click', async () => {
    if (!confirm('Бөлмөнү жабасызбы? Бардык окуучулар чыгып калат.')) return;
    await emit('teacher:close', { token: token(), code: app.room.code });
    localStorage.removeItem('te_teacher_room');
    app.room = null;
    app.world.setRacers([], null);
    renderRoom();
    show('teacher');
  });

  app.socket.on('room:update', (room) => {
    if (app.role !== 'teacher' || !app.room || room.code !== app.room.code) return;
    app.room = room;
    renderRoom();
    if (app.screen === 'teacher' || (app.screen === 'race' && room.state !== 'lobby')) app.world.setRacers(room.players, null);
  });
  app.socket.on('race:countdown', () => { if (app.role === 'teacher') $('#room-err').textContent = ''; });

  // Суроолор
  $('#q-topic').addEventListener('change', loadQuestions);
  $('#btn-q-new').addEventListener('click', () => openForm(null));
  $('#btn-q-cancel').addEventListener('click', () => $('#q-form').classList.add('hidden'));
  $('#btn-q-restore').addEventListener('click', async () => {
    if (!confirm('Бул теманын баштапкы суроолорун калыбына келтиресизби? (Өзүңүз кошкон суроолор сакталат, баштапкы суроолордогу өзгөртүүлөр жоголот.)')) return;
    const r = await api('/api/questions/restore', { method: 'POST', body: { topic: $('#q-topic').value } });
    if (!r.ok) return authFail(r) || toast(r.error);
    toast('Баштапкы суроолор калыбына келтирилди');
    loadQuestions();
  });
  const opts = $('#q-f-opts');
  for (let i = 0; i < 4; i++) {
    opts.append(el('label', { class: 'q-opt' },
      el('input', { type: 'radio', name: 'qcorrect', value: i, checked: i === 0 }),
      el('input', { type: 'text', maxlength: 160, placeholder: `${LETTERS[i]} варианты`, 'data-opt': i })));
  }
  $('#q-form').addEventListener('submit', saveQuestion);
}

function authFail(res) {
  if (res.auth === false || res.status === 401) {
    localStorage.removeItem('te_teacher_token');
    toast('Мугалим катары кайра кириңиз');
    show('tlogin');
    return true;
  }
  return false;
}

/** «МУГАЛИМ БӨЛҮМҮ» баскычы */
export async function openTeacher() {
  if (!token()) { show('tlogin'); return; }
  const r = await api('/api/teacher/check');
  if (!r.ok) { localStorage.removeItem('te_teacher_token'); show('tlogin'); return; }
  openPanel();
}

async function openPanel() {
  await loadTopics();
  if (app.role !== 'teacher') await resumeTeacher(false);
  renderRoom();
  selectTab('race');
  show('teacher');
}

/** Мугалимдин бөлмөсүнө кайра туташуу (барак жаңыланганда же байланыш үзүлгөндө) */
export async function resumeTeacher(navigate = true) {
  const code = localStorage.getItem('te_teacher_room');
  if (!code || !token()) return false;
  const res = await emit('teacher:rejoin', { token: token(), code });
  if (!res.ok) {
    if (res.auth === false) localStorage.removeItem('te_teacher_token');
    localStorage.removeItem('te_teacher_room');
    if (app.role === 'teacher') { app.role = null; app.room = null; }
    return false;
  }
  app.role = 'teacher';
  app.myId = null;
  app.room = res.room;
  renderRoom();
  if (res.race && (navigate || app.screen === 'race')) {
    if (!(res.race.state === 'finished' && isFinishOpen())) applySnapshot(res.race);
  } else if (navigate && app.screen === 'teacher') {
    app.world.setRacers(res.room.players, null);
  }
  return true;
}

async function loadTopics() {
  const r = await api('/api/topics');
  if (!r.ok) return;
  app.topics = r.list;
  const box = $('#c-topics');
  const checked = new Set($$('#c-topics input:checked').map((i) => i.value));
  box.innerHTML = '';
  for (const t of r.list) {
    box.append(el('label', { class: 'topic' },
      el('input', { type: 'checkbox', value: t.id, checked: checked.has(t.id) }), `${t.icon} ${t.name}`, el('small', { text: `${t.count} суроо` })));
  }
  const sel = $('#q-topic');
  const cur = sel.value;
  sel.innerHTML = '';
  for (const t of r.list) sel.append(el('option', { value: t.id }, `${t.icon} ${t.name} (${t.count})`));
  if (cur) sel.value = cur;
  estimate();
}

function estimate() {
  const n = +$('#c-count').value, t = +$('#c-time').value;
  const sec = n * (t * 0.55 + 3.4);
  const dur = $('#c-duration').value;
  const durTxt = { auto: 'суроолорго жараша', short: '~1,5 мүнөт', medium: '~2,5 мүнөт', long: '~4 мүнөт' }[dur];
  $('#c-estimate').textContent = `ℹ ${n} суроого болжол менен ${Math.max(1, Math.round(sec / 60))} мүнөт кетет. Жарыштын узактыгы: ${durTxt}. Жеңүүчү финишке жеткенде жарыш бүтөт.`;
}

function selectTab(name) {
  $$('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === name));
  $$('.tabpane').forEach((p) => p.classList.toggle('hidden', p.id !== 'tab-' + name));
  if (name === 'questions') loadQuestions();
  if (name === 'rating') renderLeaderboard($('#tab-rating [data-leaderboard]'));
}

const STATE_TXT = { lobby: '🟢 Окуучулар кошулуп жатат', countdown: '⏳ Эсептөө…', racing: '🏇 Жарыш жүрүп жатат', finished: '🏁 Жарыш бүттү' };

function renderRoom() {
  const room = app.role === 'teacher' ? app.room : null;
  $('#create-form').classList.toggle('hidden', !!room);
  $('#room-box').classList.toggle('hidden', !room);
  if (!room) return;
  $('#t-code').textContent = room.code;
  $('#t-roominfo').innerHTML = '';
  $('#t-roominfo').append(
    el('div', {}, el('b', { text: 'Класс: ' }), room.className),
    el('div', {}, el('b', { text: 'Темалар: ' }), room.topicNames.join(', ')),
    el('div', {}, el('b', { text: 'Суроолор: ' }), `${room.qCount} × ${room.qTime} сек`),
    el('div', { class: 'muted' }, 'Шилтеме: ', el('b', { text: `${location.host}/?code=${room.code}` })),
  );
  $('#t-pcount').textContent = `(${room.players.length} / ${room.maxPlayers})`;
  $('#t-state').textContent = STATE_TXT[room.state] || '';
  const ul = $('#t-players');
  ul.innerHTML = '';
  if (!room.players.length) ul.append(el('li', { class: 'muted' }, 'Азырынча эч ким кошула элек. Окуучулар «ОЮНГА КИРҮҮ» баскычын басып, кодду жазышат.'));
  for (const p of room.players) {
    ul.append(playerItem(p, {
      kick: async () => {
        if (!confirm(`${p.name} жарыштан чыгарылсынбы?`)) return;
        await emit('teacher:kick', { token: token(), code: room.code, playerId: p.id });
      },
    }));
  }
  const enough = room.players.length >= room.minPlayers;
  const btn = $('#btn-start');
  btn.disabled = room.state !== 'lobby' || !enough;
  btn.textContent = room.state === 'lobby'
    ? (enough ? '🏁 ЖАРЫШТЫ БАШТОО' : `🏁 Кеминде ${room.minPlayers} оюнчу керек`)
    : (room.state === 'finished' ? '🏁 Жыйынтык чыкты' : '🏇 Жарыш жүрүп жатат');
  $('#btn-watch').classList.toggle('hidden', !(room.state === 'racing' || room.state === 'countdown'));
}

/* ------------------------------- суроолор ------------------------------- */
async function loadQuestions() {
  const topic = $('#q-topic').value || (app.topics[0] && app.topics[0].id);
  if (!topic) { await loadTopics(); return; }
  const ul = $('#q-list');
  ul.innerHTML = '<li class="muted">Жүктөлүүдө…</li>';
  const r = await api('/api/questions?topic=' + topic);
  if (!r.ok) { if (!authFail(r)) ul.innerHTML = ''; return; }
  ul.innerHTML = '';
  $('#q-count').textContent = `Бул темада ${r.list.length} суроо бар`;
  r.list.forEach((q, n) => {
    ul.append(el('li', {},
      el('div', { class: 'qt' }, `${n + 1}. ${q.text} `, q.custom ? el('span', { class: 'tag', text: 'мугалимдики' }) : null),
      el('div', { class: 'qo' }, ...q.options.map((o, i) => el('span', { class: i === q.correct ? 'ok' : '', text: `${LETTERS[i]}) ${o}${i === q.correct ? ' ✔' : ''}` }))),
      el('div', { class: 'qa' },
        el('button', { class: 'btn btn-ghost small', onclick: () => openForm(q) }, '✏ Өзгөртүү'),
        el('button', {
          class: 'btn btn-ghost small',
          onclick: async () => {
            if (!confirm('Бул суроону өчүрөсүзбү?')) return;
            const d = await api('/api/questions/' + q.id, { method: 'DELETE' });
            if (!d.ok) return authFail(d) || toast(d.error);
            toast('Суроо өчүрүлдү');
            loadQuestions(); loadTopics();
          },
        }, '🗑 Өчүрүү'))));
  });
}

function openForm(q) {
  editing = q;
  $('#q-form-title').textContent = q ? 'Суроону өзгөртүү' : 'Жаңы суроо';
  $('#q-f-text').value = q ? q.text : '';
  $$('#q-f-opts [data-opt]').forEach((inp, i) => { inp.value = q ? q.options[i] : ''; });
  $$('#q-f-opts input[type=radio]').forEach((r, i) => { r.checked = i === (q ? q.correct : 0); });
  $('#q-err').textContent = '';
  $('#q-form').classList.remove('hidden');
  $('#q-f-text').focus();
}

async function saveQuestion(e) {
  e.preventDefault();
  const body = {
    topic: $('#q-topic').value,
    text: $('#q-f-text').value,
    options: $$('#q-f-opts [data-opt]').map((i) => i.value),
    correct: +($('#q-f-opts input[type=radio]:checked') || { value: 0 }).value,
  };
  const r = editing
    ? await api('/api/questions/' + editing.id, { method: 'PUT', body })
    : await api('/api/questions', { method: 'POST', body });
  if (!r.ok) { if (!authFail(r)) $('#q-err').textContent = r.error; return; }
  $('#q-form').classList.add('hidden');
  toast(editing ? 'Суроо өзгөртүлдү' : 'Суроо кошулду');
  editing = null;
  loadQuestions();
  loadTopics();
}
