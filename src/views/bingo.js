import { S, ui } from '../state.js';
import { esc, shuffle } from '../lib/dom.js';
import { BINGO, contentReady } from '../content.js';
import { BINGO_N } from '../config.js';
import { P_, byName, give, LINES, recomputeBingo, clearBingo } from '../scoring.js';
import { confetti } from '../fx.js';
import { vhead, needContent } from './shared.js';

/* Card positions 0-8; 4 is the FREE centre. Returns the square texts (null = FREE). */
function cells() {
  if (!S.bg.o || S.bg.o.length !== BINGO_N || S.bg.o.some((i) => BINGO[i] == null)) {
    clearBingo();
    S.bg.o = shuffle(BINGO.map((_, i) => i)).slice(0, BINGO_N);
  }
  const c = [];
  let k = 0;
  for (let pos = 0; pos < 9; pos++) c.push(pos === 4 ? null : BINGO[S.bg.o[k++]]);
  return c;
}

function spotter(sq) {
  if (ui.bsel == null || sq[ui.bsel] == null) {
    return '<p class="empty">Tap a square when it happens on the call, then tap who spotted it.</p>';
  }
  const h = S.bg.hits[ui.bsel], hp = h != null ? P_(h) : null;
  return `<p style="margin:0 0 4px"><strong>${esc(sq[ui.bsel])}</strong></p>` +
    `<p class="hint" style="margin:0">${hp ? 'Spotted by ' + esc(hp.name) + '. Tap another name to change it, or the same name to undo.' : 'Who spotted it?'}</p>` +
    '<div class="pgrid">' + S.players.slice().sort(byName).map((p) =>
      `<button class="pbtn${h === p.id ? ' on' : ''}" data-a="bpick" data-id="${p.id}"><span>${esc(p.name)}</span></button>`
    ).join('') + '</div>';
}

const head = () => vhead('Side game · all night', 'Party Bingo',
  'A quick 3x3 card of things that happen on a festive video call. When one happens, tap the square and the person who spotted it first. +1 per square, and +2 to whoever completes a row, column or diagonal. Hit New card for a fresh mix.');

function render() {
  if (!contentReady) return needContent(head());
  const sq = cells();
  const done = {};
  LINES.forEach(([key, idx]) => { if (S.bg.lines[key]) idx.forEach((i) => { done[i] = 1; }); });
  const grid = sq.map((t, pos) => {
    if (t === null) return `<div class="cell free${done[pos] ? ' ln' : ''}"><span>FREE</span></div>`;
    const h = S.bg.hits[pos], p = h != null ? P_(h) : null;
    return `<button class="cell${h != null ? ' hit' : ''}${done[pos] ? ' ln' : ''}${ui.bsel === pos ? ' sel' : ''}" data-a="bcell" data-i="${pos}" aria-pressed="${h != null}"><span>${esc(t)}</span>${p ? '<em>' + esc(p.name) + '</em>' : ''}</button>`;
  }).join('');
  const spotted = Object.keys(S.bg.hits).length, lines = Object.keys(S.bg.lines).length;
  return head() +
    `<div class="sheet"><div class="lab mono"><span>Squares spotted: ${spotted} of ${BINGO_N}</span><span>Lines: ${lines}</span></div><div class="bgrid">${grid}</div></div>` +
    `<div class="panel"><div class="paneltop"><h3>Who spotted it?</h3><button class="btn sm ghost" data-a="bnew">New card</button></div>${spotter(sq)}</div>`;
}

export default {
  id: 'bingo',
  label: 'Party Bingo',
  render,
  live: () => ({ v: 'info', title: 'Party Bingo', text: 'The host is tracking bingo on the shared screen. Spot something from the card happening on the call? Shout it first to get the point!' }),
  actions: {
    bcell: (b) => { const ci = +b.dataset.i; ui.bsel = ui.bsel === ci ? null : ci; },
    bpick: (b, id) => {
      if (ui.bsel == null) return false;
      const prev = S.bg.hits[ui.bsel];
      if (prev === id) {
        delete S.bg.hits[ui.bsel]; give(id, -1); recomputeBingo(null);
      } else {
        if (prev != null) give(prev, -1);
        S.bg.hits[ui.bsel] = id; give(id, 1);
        if (recomputeBingo(id)) confetti();
      }
    },
    bnew: () => { clearBingo(); ui.bsel = null; },
  },
};
