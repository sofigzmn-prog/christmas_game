import { $, esc } from './lib/dom.js';
import { ui } from './state.js';
import { ranked } from './scoring.js';

export function renderBoard() {
  const rows = ranked().map((p) => {
    const adj = ui.adjust
      ? `<div class="adj"><button class="btn sm" data-a="adj" data-id="${p.id}" data-d="-1" aria-label="Take 1 point from ${esc(p.name)}">−1</button><button class="btn sm" data-a="adj" data-id="${p.id}" data-d="1" aria-label="Give 1 point to ${esc(p.name)}">+1</button></div>`
      : '';
    return `<div class="lrow${p.rank === 1 && p.score > 0 ? ' top1' : ''}"><span class="rk">${p.rank}</span><span class="nm">${esc(p.name)}</span><span class="sc">${p.score}</span>${adj}</div>`;
  }).join('');
  $('#board').innerHTML =
    `<div class="hd"><h3>Leaderboard</h3><button class="btn sm ghost" data-a="adjust" aria-pressed="${ui.adjust}">${ui.adjust ? 'Done' : 'Adjust'}</button></div>` +
    (rows || '<div class="empty">Add players in the lobby.</div>');
}
