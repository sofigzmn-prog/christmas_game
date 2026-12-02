/* Leaderboard rows with movement, shared by the host screen and the player app.
   A row: { id, name, score, rank, mv?: { move, gain } } where move = places climbed
   (negative = dropped) and gain = points won since the current round began. */
import { esc, reduced } from './dom.js';

export function moveHTML(mv) {
  if (!mv) return '<span class="mv"></span>';
  const { move, gain } = mv;
  const cls = move > 0 ? 'up' : move < 0 ? 'down' : 'same';
  const arrow = move > 0 ? `▲${move}` : move < 0 ? `▼${-move}` : '–';
  const pts = gain ? `<small>${gain > 0 ? '+' : ''}${gain}</small>` : '';
  const what = move > 0 ? `up ${move}` : move < 0 ? `down ${-move}` : 'no change';
  return `<span class="mv ${cls}" title="${what}${gain ? `, ${gain > 0 ? '+' : ''}${gain} pts` : ''} this round">${arrow}${pts}</span>`;
}

export const moveCaption = (label) =>
  label ? `<p class="mvcap">▲▼ moves since ${esc(label)} began</p>` : '';

/* Re-render a list, then slide each row from where it was to where it is now. */
export function flip(container, update) {
  const rows = () => container.querySelectorAll('[data-pid]');
  const before = new Map([...rows()].map((el) => [el.dataset.pid, el.getBoundingClientRect().top]));
  update();
  if (reduced || !before.size) return;
  rows().forEach((el) => {
    const was = before.get(el.dataset.pid);
    if (was == null) return;
    const d = was - el.getBoundingClientRect().top;
    if (Math.abs(d) < 2) return;
    el.animate(
      [{ transform: `translateY(${d}px)`, background: d > 0 ? 'rgba(111,211,154,.22)' : 'rgba(255,107,128,.18)' }, { transform: 'none', background: 'transparent' }],
      { duration: 900, easing: 'cubic-bezier(.2,.8,.2,1)' },
    );
  });
}
