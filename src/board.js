import { $, esc } from './lib/dom.js';
import { S, ui } from './state.js';
import { ranked, movement } from './scoring.js';
import { moveHTML, moveCaption, flip } from './lib/leader.js';

export function renderBoard() {
  const rows = ranked().map((p) => {
    const adj = ui.adjust
      ? `<div class="adj"><button class="btn sm" data-a="adj" data-id="${p.id}" data-d="-1" aria-label="Take 1 point from ${esc(p.name)}">−1</button><button class="btn sm" data-a="adj" data-id="${p.id}" data-d="1" aria-label="Give 1 point to ${esc(p.name)}">+1</button></div>`
      : '';
    return `<div class="lrow${p.rank === 1 && p.score > 0 ? ' top1' : ''}" data-pid="${esc(p.id)}"><span class="rk">${p.rank}</span><span class="nm">${esc(p.name)}</span>${moveHTML(movement(p))}<span class="sc">${p.score}</span>${adj}</div>`;
  }).join('');
  const el = $('#board');
  flip(el, () => { el.innerHTML =
    `<div class="hd"><h3>Leaderboard</h3><button class="btn sm ghost" data-a="adjust" aria-pressed="${ui.adjust}">${ui.adjust ? 'Done' : 'Adjust'}</button></div>` +
    (ui.live === 'ok'
      ? '<p class="livebadge on">● Live on players\' screens</p>'
      : `<p class="livebadge">○ ${ui.live === 'key' ? 'Players can\'t see the game yet: set the host key in the Lobby' : ui.live === 'error' ? 'Can\'t reach the server, retrying…' : 'Connecting…'}</p>`) +
    (rows ? moveCaption(S.base?.label) + rows : '<div class="empty">Add players in the lobby.</div>'); });
}
