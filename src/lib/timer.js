/* Countdown shared by the host screen and the player app.
   The server stamps when a timed question opened; each client turns that into a local
   deadline using the server's clock (so a laptop clock that's off doesn't matter). */
import { esc } from './dom.js';

/* Local time (ms) at which a question ends, from the server's endsAt and its "now". */
export const localDeadline = (endsAt, serverNow) => endsAt - (serverNow - Date.now());

export const remainingMs = (deadline) => Math.max(0, deadline - Date.now());

export function timerHTML(key, seconds) {
  return `<div class="qtimer" id="qtimer" data-key="${esc(key)}" role="timer" aria-live="off">` +
    `<div class="qbar"><i style="width:100%"></i></div><span class="qsecs">${seconds}</span></div>`;
}

/* Update the countdown in place (no re-render). Returns the seconds left. */
export function paintTimer(deadline, limitMs) {
  const el = document.getElementById('qtimer');
  const left = remainingMs(deadline);
  if (!el) return left;
  const secs = Math.ceil(left / 1000);
  el.querySelector('.qsecs').textContent = secs;
  el.querySelector('.qbar i').style.width = (100 * left / limitMs).toFixed(1) + '%';
  el.classList.toggle('low', secs <= 10 && secs > 5);
  el.classList.toggle('crit', secs <= 5);
  el.classList.toggle('done', left === 0);
  return left;
}
