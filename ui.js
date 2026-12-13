// Жалпы абал жана UI жардамчылары
import { HORSES, OUTFITS } from './models.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/** Колдонмонун жалпы абалы */
export const app = {
  socket: null,
  world: null,
  role: null, // 'player' | 'teacher' | null
  room: null,
  myId: null,
  screen: 'home',
  topics: [],
};

export function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k === 'style') e.style.cssText = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k.nodeType ? k : document.createTextNode(String(k)));
  return e;
}

let toastTimer;
export function toast(msg, ms = 3200) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

const WORLD_MODE = { home: 'home', join: 'home', tlogin: 'home', teacher: 'lobby', results: 'home', pick: 'preview', lobby: 'lobby', race: 'race' };
const hooks = {};
export function onShow(name, fn) { (hooks[name] ||= []).push(fn); }

export function show(name) {
  app.screen = name;
  $$('.screen').forEach((s) => s.classList.toggle('active', s.id === 'screen-' + name));
  const w = app.world;
  if (w) {
    let mode = WORLD_MODE[name] || 'home';
    if (name === 'teacher' && !app.room) mode = 'home';
    if (w.mode !== 'finish' || name !== 'race') w.setMode(mode);
    // Ат тандоодо моделди бош жерге жылдыруу
    const portrait = innerHeight > innerWidth;
    const homeLike = mode === 'home';
    if (name === 'pick') w.setViewShift(portrait ? 0 : 0.2, portrait ? 0.24 : 0);
    else if (homeLike) w.setViewShift(portrait || innerWidth < 700 ? 0 : 0.22, portrait ? 0.17 : 0);
    else if (name === 'lobby' && portrait) w.setViewShift(0, 0.12);
    else w.setViewShift(0, 0);
  }
  (hooks[name] || []).forEach((fn) => fn());
}

export function horseSwatch(horseId, outfitId) {
  const h = HORSES[horseId] || HORSES[0];
  const o = OUTFITS[outfitId] || OUTFITS[0];
  return el('span', { class: 'sw', style: `background:${h.css}` }, el('i', { style: `background:${o.css}` }));
}

export function playerItem(p, { me = false, kick = null } = {}) {
  const h = HORSES[p.horse] || HORSES[0];
  const o = OUTFITS[p.outfit] || OUTFITS[0];
  return el('li', { class: me ? 'me' : '' },
    horseSwatch(p.horse, p.outfit),
    el('span', { class: 'pn' }, p.name + (me ? ' (сиз)' : ''), el('small', { text: `${p.className} · ${h.name} · ${o.name}` })),
    el('span', { class: 'dot' + (p.online ? '' : ' off'), title: p.online ? 'Онлайн' : 'Байланыш үзүлгөн' }),
    kick ? el('button', { class: 'kick', title: 'Чыгарып салуу', onclick: kick }, '✕') : null);
}

export function emit(event, data = {}) {
  return new Promise((resolve) => {
    let done = false;
    const t = setTimeout(() => { if (!done) { done = true; resolve({ ok: false, error: 'Сервер жооп бербей жатат. Интернетти текшериңиз.' }); } }, 9000);
    app.socket.emit(event, data, (res) => {
      if (done) return;
      done = true; clearTimeout(t);
      resolve(res || { ok: false });
    });
  });
}

export async function api(path, opts = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const tok = localStorage.getItem('te_teacher_token');
  if (tok) headers['x-teacher-token'] = tok;
  try {
    const res = await fetch(path, { ...opts, headers: { ...headers, ...(opts.headers || {}) }, body: opts.body ? JSON.stringify(opts.body) : undefined });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, status: res.status, error: data.error || 'Ката кетти', ...data };
    return Array.isArray(data) ? { ok: true, list: data } : { ok: true, ...data };
  } catch {
    return { ok: false, error: 'Сервер менен байланыш жок' };
  }
}

export function fillClassSelects(gradeSel, letterSel, withMixed = false) {
  gradeSel.innerHTML = '';
  letterSel.innerHTML = '';
  if (withMixed) gradeSel.append(el('option', { value: '' }, 'Аралаш'));
  for (let g = 5; g <= 11; g++) gradeSel.append(el('option', { value: g }, `${g}-класс`));
  if (!withMixed) gradeSel.value = '7';
  for (const l of ['А', 'Б', 'В', 'Г', 'Д']) letterSel.append(el('option', { value: l }, l));
  if (withMixed) letterSel.prepend(el('option', { value: '' }, '—'));
  letterSel.value = withMixed ? '' : 'А';
}
export const classOf = (gradeSel, letterSel) => (gradeSel.value ? `${gradeSel.value}-${letterSel.value || ''}`.replace(/-$/, '') : 'Аралаш');

export const session = {
  get() { try { return JSON.parse(localStorage.getItem('te_session') || 'null'); } catch { return null; } },
  set(s) { localStorage.setItem('te_session', JSON.stringify(s)); },
  clear() { localStorage.removeItem('te_session'); },
};
