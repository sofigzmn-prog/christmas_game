import { $, esc } from './lib/dom.js';
import { ui } from './state.js';
import { ranked } from './scoring.js';
import { rowHTML, animateRows } from './lib/leader.js';

export function renderBoard() {
  const rows = ranked().map((p) => rowHTML(p, {
    extra: ui.adjust
      ? `<div class="adj"><button class="btn sm" data-a="adj" data-id="${p.id}" data-d="-1" aria-label="Take 1 point from ${esc(p.name)}">−1</button><button class="btn sm" data-a="adj" data-id="${p.id}" data-d="1" aria-label="Give 1 point to ${esc(p.name)}">+1</button></div>`
      : '',
  })).join('');
  const el = $('#board');
  const html =
    `<div class="hd"><h3>Leaderboard</h3><button class="btn sm ghost" data-a="adjust" aria-pressed="${ui.adjust}">${ui.adjust ? 'Done' : 'Adjust'}</button></div>` +
    (ui.live === 'ok'
      ? '<p class="livebadge on">● Live on players\' screens</p>'
      : `<p class="livebadge">○ ${ui.live === 'key' ? 'Players can\'t see the game yet: set the host key in the Lobby' : ui.live === 'error' ? 'Can\'t reach the server, retrying…' : 'Connecting…'}</p>`) +
    (rows || '<div class="empty">Add players in the lobby.</div>');
  // Unchanged: leave it alone, so a count-up or slide that's still running isn't cut short.
  if (el.dataset.html === html) return;
  el.dataset.html = html;
  animateRows(el, () => { el.innerHTML = html; });
}
