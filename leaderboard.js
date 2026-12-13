// Рейтинг жана акыркы жарыштар (башкы беттеги «ЖЫЙЫНТЫКТАР» жана мугалимдин панели үчүн)
import { el, api } from './ui.js';

export async function renderLeaderboard(container, cls = '') {
  container.innerHTML = '<p class="muted">Жүктөлүүдө…</p>';
  const [lb, races] = await Promise.all([api('/api/leaderboard' + (cls ? '?class=' + encodeURIComponent(cls) : '')), api('/api/races')]);
  container.innerHTML = '';
  if (!lb.ok) { container.append(el('p', { class: 'err', text: lb.error })); return; }

  const sel = el('select', { onchange: () => renderLeaderboard(container, sel.value) }, el('option', { value: '' }, 'Бардык класстар'));
  for (const c of lb.classes || []) sel.append(el('option', { value: c, selected: c === cls }, c));
  container.append(el('div', { class: 'lb-filter' }, el('b', { text: 'Класс:' }), sel,
    el('button', { class: 'btn btn-ghost small', onclick: () => renderLeaderboard(container, sel.value) }, '↻ Жаңыртуу')));

  const grid = el('div', { class: 'lb-grid' });
  container.append(grid);

  // Жеңүүчүлөрдүн рейтинги
  const left = el('div', {}, el('h3', { text: '🏆 Жеңүүчүлөрдүн рейтинги' }));
  if (!lb.rows.length) left.append(el('p', { class: 'muted', text: 'Азырынча жарыш өткөрүлө элек. Биринчи жарышты баштаңыз!' }));
  else {
    const tb = el('tbody');
    lb.rows.forEach((r, i) => {
      const pct = r.answered ? Math.round((r.correct / r.answered) * 100) : 0;
      tb.append(el('tr', {}, el('td', { class: 'medal', text: ['🥇', '🥈', '🥉'][i] || i + 1 }),
        el('td', {}, el('b', { text: r.name }), el('br'), el('small', { text: r.className })),
        el('td', { text: r.wins }), el('td', { text: r.races }), el('td', { text: `${r.correct} (${pct}%)` })));
    });
    left.append(el('table', { class: 'table' },
      el('thead', {}, el('tr', {}, el('th', { text: '#' }), el('th', { text: 'Окуучу' }), el('th', { text: 'Жеңиш' }), el('th', { text: 'Жарыш' }), el('th', { text: 'Туура жооп' }))), tb));
  }
  grid.append(left);

  // Акыркы жарыштар
  const right = el('div', {}, el('h3', { text: '📜 Акыркы жарыштар' }));
  const list = races.list || [];
  if (!list.length) right.append(el('p', { class: 'muted', text: 'Жарыштар жок.' }));
  else {
    const ul = el('ul', { class: 'races' });
    for (const r of list) {
      const d = new Date(r.finishedAt);
      const rd = el('div', { class: 'rd' });
      const li = el('li', {
        onclick: async () => {
          li.classList.toggle('open');
          if (rd.childElementCount) return;
          const res = await api('/api/races/' + r.id);
          (res.list || []).forEach((x) => rd.append(el('div', { text: `${x.place}. ${x.name} (${x.className}) — ${x.horse}, туура: ${x.correct}/${x.total}` })));
        },
      },
      el('div', {}, '🥇 ', el('b', { text: r.winnerName }), ` (${r.winnerClass}) — ${r.winnerHorse}`),
      el('small', { class: 'muted', text: `${d.toLocaleDateString('ky-KG')} ${d.toLocaleTimeString('ky-KG', { hour: '2-digit', minute: '2-digit' })} · ${r.className} · ${r.players} оюнчу · ${r.topics}` }),
      rd);
      ul.append(li);
    }
    right.append(ul);
  }
  grid.append(right);
}
