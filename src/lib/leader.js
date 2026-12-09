/* Leaderboard rows, shared by the host screen and the player app.
   When scores change, everyone who scored lights up and their number counts up to the new
   total; then the rows slide into their new order. */
import { esc, reduced } from './dom.js';

/* One row. p: { id, name, score, rank }. opts: { me, extra } */
export function rowHTML(p, { me = null, extra = '', cls = '' } = {}) {
  const you = p.id === me;
  return `<div class="lrow${cls ? ' ' + cls : ''}${you ? ' me' : ''}${p.rank === 1 && p.score > 0 ? ' top1' : ''}" data-pid="${esc(p.id)}" data-score="${p.score}">` +
    `<span class="rk">${p.rank}</span><span class="nm">${esc(p.name)}${you ? ' (you)' : ''}</span><span class="sc">${p.score}</span>${extra}</div>`;
}

const COUNT_MS = 1100; // numbers counting up, with the scorer highlighted
const HOLD_MS = 350; // a beat before the rows move
const SLIDE_MS = 800;

function countUp(el, from, to, ms) {
  const t0 = performance.now();
  const step = (t) => {
    if (!el.isConnected) return;
    const f = Math.min(1, (t - t0) / ms);
    el.textContent = Math.round(from + (to - from) * (1 - Math.pow(1 - f, 3)));
    if (f < 1) requestAnimationFrame(step);
  };
  el.textContent = from;
  requestAnimationFrame(step);
}

/* Re-render a list, then animate the change: scorers glow while their numbers count up,
   then each row slides from where it was to where it is now. */
export function animateRows(container, update) {
  const rows = () => container.querySelectorAll('[data-pid]');
  const before = new Map([...rows()].map((el) => [el.dataset.pid, { top: el.getBoundingClientRect().top, score: Number(el.dataset.score) }]));
  update();
  if (reduced) return;
  const start = (id) => before.get(id);
  const anyGain = [...rows()].some((el) => { const b = start(el.dataset.pid); return b && Number(el.dataset.score) > b.score; });
  const wait = anyGain ? COUNT_MS + HOLD_MS : 0;
  rows().forEach((el) => {
    const b = start(el.dataset.pid);
    if (!b) return;
    const now = Number(el.dataset.score);
    if (now > b.score) {
      el.classList.add('gain');
      countUp(el.querySelector('.sc'), b.score, now, COUNT_MS);
      setTimeout(() => el.classList.remove('gain'), wait + SLIDE_MS + 900);
    }
    const was = before.get(el.dataset.pid);
    if (!was) return;
    const d = was.top - el.getBoundingClientRect().top;
    if (Math.abs(d) < 2) return;
    const hold = wait / (wait + SLIDE_MS);
    el.animate(
      [
        { transform: `translateY(${d}px)` },
        { transform: `translateY(${d}px)`, offset: hold, easing: 'cubic-bezier(.2,.8,.2,1)' },
        { transform: 'none' },
      ],
      { duration: wait + SLIDE_MS },
    );
  });
}
