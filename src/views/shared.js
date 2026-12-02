import { S } from '../state.js';
import { esc } from '../lib/dom.js';
import { byName } from '../scoring.js';

export const vhead = (eyebrow, title, rule) =>
  `<div class="vhead"><div class="mono">${eyebrow}</div><h2>${title}</h2><p>${rule}</p></div>`;

/* One tap-to-award button per player. kind: 'e' | 'b' | 't'. */
export function pgrid(kind, key, disabledId) {
  const aw = S.aw[kind][key] || [];
  return '<div class="pgrid">' + S.players.slice().sort(byName).map((p) => {
    const on = aw.includes(p.id);
    return `<button class="pbtn${on ? ' on' : ''}" data-a="award" data-k="${kind}" data-key="${key}" data-id="${p.id}"${p.id === disabledId ? ' disabled' : ''} aria-pressed="${on}"><span>${esc(p.name)}</span></button>`;
  }).join('') + '</div>';
}

/* Back / Reveal / Next navigation shared by the three rounds.
   prefix: action prefix ('e'), idx/shown: keys on S, len: () => number of items. */
export function stepper(prefix, idx, shown, len) {
  const next = () => { if (S[idx] < len() - 1) { S[idx]++; S[shown] = false; } };
  const prev = () => { if (S[idx] > 0) { S[idx]--; S[shown] = false; } };
  const reveal = () => { S[shown] = !S[shown]; };
  return {
    actions: { [prefix + '-next']: next, [prefix + '-prev']: prev, [prefix + '-reveal']: reveal },
    /* Arrow keys to move, R to reveal. Returns true if it handled the key. */
    keys(k) {
      if (!len()) return false;
      if (k === 'ArrowRight' && S[idx] < len() - 1) { next(); return true; }
      if (k === 'ArrowLeft' && S[idx] > 0) { prev(); return true; }
      if (k === 'r' || k === 'R') { reveal(); return true; }
      return false;
    },
    controls({ show, hide, nextLabel, onward, onwardLabel }) {
      const i = S[idx], last = i >= len() - 1;
      return '<div class="row">' +
        `<button class="btn" data-a="${prefix}-prev"${i === 0 ? ' disabled' : ''}>Back</button>` +
        `<button class="btn primary" data-a="${prefix}-reveal">${S[shown] ? hide : show}</button>` +
        `<button class="btn" data-a="${prefix}-next"${last ? ' disabled' : ''}>${nextLabel}</button>` +
        (last ? `<button class="btn gold" data-a="go" data-v="${onward}">${onwardLabel}</button>` : '') +
        '</div>';
    },
  };
}
