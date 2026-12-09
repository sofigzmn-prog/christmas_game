/* The final podium, shared by the host screen and the player app. It rises 3rd, then 2nd,
   then (after a beat) 1st, and the winner's name follows. The times match finale.css.
   lagMs starts the animation part-way through, so a screen that got the reveal late
   catches up with everyone else. */
import { esc } from './dom.js';

export const WINNER_LANDS_MS = 4900;
export const PODIUM_MS = 6500; // the whole reveal, winner's name included

/* list: ranked rows { id, name, score, rank }. */
export function winTitle(list) {
  const top = list.length ? list[0].score : 0;
  if (top <= 0) return 'No points yet';
  const w = list.filter((p) => p.score === top);
  return w.length > 1 ? 'A tie at the top: ' + w.map((x) => esc(x.name)).join(' and ') : esc(w[0].name) + ' wins';
}

export function podiumHTML(list, { play = false, lagMs = 0, me = null, after = '' } = {}) {
  const pod = list.slice(0, 3).map((p, i) =>
    `<div class="pod p${i + 1}${p.id === me ? ' me' : ''}"><div class="who"><div class="medal">${['🥇', '🥈', '🥉'][i]}</div>` +
    `<div class="pn">${esc(p.name)}${p.id === me ? ' (you)' : ''}</div><div class="ps">${p.score} pts</div></div>` +
    `<div class="bar"><span>${i + 1}</span></div></div>`
  ).join('');
  const cls = play ? ' play' : '';
  return `<div class="reveal" style="--lag:${(Math.max(0, lagMs) / 1000).toFixed(2)}s">` +
    `<div class="podium${cls}">${pod}</div>` +
    `<div class="after${cls}"><div class="wintitle">${winTitle(list)}</div>${after}</div></div>`;
}
