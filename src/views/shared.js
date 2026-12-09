import { S, ui } from '../state.js';
import { esc } from '../lib/dom.js';
import { byName, playing, setAwards, awardPoints, markRoundStart } from '../scoring.js';
import { api } from '../api.js';
import { bus } from '../bus.js';

export const vhead = (eyebrow, title, rule) =>
  `<div class="vhead"><div class="mono">${eyebrow}</div><h2>${title}</h2><p>${rule}</p></div>`;

export const notice = (msg) => (msg ? `<p class="notice">${esc(msg)}</p>` : '');

export const needContent = (head) => head +
  '<div class="panel"><p class="empty">Set the host key in the Lobby to load the questions. They are kept on the server so players can\'t peek at the answers.</p><button class="btn primary" data-a="go" data-v="lobby">Go to lobby</button></div>';

/* One tap-to-award button per player (host override). kind: 'e' | 'b' | 't' | 'c'. */
export function pgrid(kind, key, disabledId, extraClass = '') {
  const aw = S.aw[kind][key] || [];
  // The cutest baby can be anyone with a photo; every other award goes to players only.
  return '<div class="pgrid">' + (kind === 'c' ? S.players.slice() : playing()).sort(byName).map((p) => {
    const on = aw.includes(p.id);
    const pts = on ? ` data-pts="${awardPoints(kind, key, p.id)}"` : '';
    return `<button class="pbtn${extraClass}${on ? ' on' : ''}"${pts} data-a="award" data-k="${kind}" data-key="${esc(key)}" data-id="${esc(p.id)}"${p.id === disabledId ? ' disabled' : ''} aria-pressed="${on}"><span>${esc(p.name)}</span></button>`;
  }).join('') + '</div>';
}

/* "7 of 16 answered", kept up to date by host.js while the question is open. */
export function answeredHTML(key) {
  const n = ui.answered.key === key ? ui.answered.n : 0;
  return `<span class="hint" id="answered" data-key="${esc(key)}">${n} of ${playing().length} answered</span>`;
}

const L = ['A', 'B', 'C', 'D'];
export function optsHTML(labels, correctIdx, revealed) {
  return '<div class="opts">' + labels.map((t, i) =>
    `<div class="opt${revealed ? (i === correctIdx ? ' right' : ' dim') : ''}"><span class="ol">${L[i]}</span><span>${esc(t)}</span></div>`
  ).join('') + '</div>';
}

/* Reveal = lock the question, fetch everyone's answers, award points. One at a time. */
let revealing = false;
export const isRevealing = () => revealing;
export function runReveal(fn) {
  if (revealing) return;
  revealing = true;
  markRoundStart();
  ui.err = '';
  bus.render();
  Promise.resolve().then(fn)
    .catch((e) => { ui.err = "Couldn't reveal: " + e.message + (e.status === 401 ? ' (check the host key in the Lobby)' : ''); })
    .finally(() => { revealing = false; bus.render(); });
}
/* ptsOf(answer), optional: points for one right answer (e.g. by speed). */
export async function scoreFromAnswers(qk, kind, awardKey, isRight, ptsOf) {
  const ans = await api.answers(qk);
  const right = ans.filter(isRight);
  const byId = new Map(right.map((a) => [a.id, a]));
  setAwards(kind, awardKey, right.map((a) => a.id), ptsOf ? (id) => ptsOf(byId.get(id)) : undefined);
  S.rev[qk] = true;
  return ans;
}

/* Back / Reveal / Next shared by the rounds. idx: key on S, len: () => number of items. */
export function stepper(prefix, idx, len) {
  const next = () => { if (S[idx] < len() - 1) S[idx]++; };
  const prev = () => { if (S[idx] > 0) S[idx]--; };
  return {
    actions: { [prefix + '-next']: next, [prefix + '-prev']: prev },
    /* Arrow keys to move, R to reveal. Returns true if the screen should re-render. */
    keys(k, reveal) {
      if (!len()) return false;
      if (k === 'ArrowRight' && S[idx] < len() - 1) { next(); return true; }
      if (k === 'ArrowLeft' && S[idx] > 0) { prev(); return true; }
      if (k === 'r' || k === 'R') { reveal(); return false; }
      return false;
    },
    controls({ revealed, nextLabel, onward, onwardLabel }) {
      const i = S[idx], last = i >= len() - 1;
      const rv = revealed ? 'Revealed' : revealing ? 'Revealing…' : 'Reveal answer';
      return '<div class="row">' +
        `<button class="btn" data-a="${prefix}-prev"${i === 0 ? ' disabled' : ''}>Back</button>` +
        `<button class="btn primary" data-a="${prefix}-reveal"${revealed || revealing ? ' disabled' : ''}>${rv}</button>` +
        `<button class="btn" data-a="${prefix}-next"${last ? ' disabled' : ''}>${nextLabel}</button>` +
        (last ? `<button class="btn gold" data-a="round-end" data-r="${S.view}" data-v="${onward}">${onwardLabel}</button>` : '') +
        '</div>';
    },
  };
}
