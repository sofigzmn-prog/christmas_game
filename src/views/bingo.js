/* Party Bingo runs all game long, on the side. It isn't a round: the host opens it as a
   drawer over whatever screen is up (button bottom-right, or B), taps the square that just
   happened on the call and who spotted it, and closes it again. Players see the card
   on their own screen the whole time, so they know what to look out for. */
import { S, ui } from '../state.js';
import { esc, shuffle } from '../lib/dom.js';
import { BINGO, contentReady } from '../content.js';
import { BINGO_N } from '../config.js';
import { P_, byName, give, LINES, recomputeBingo, clearBingo } from '../scoring.js';
import { confetti } from '../fx.js';
import { api } from '../api.js';

/* Card positions 0-8; 4 is the FREE centre. Returns the square texts (null = FREE). */
function cells() {
  if (!S.bg.o || S.bg.o.length !== BINGO_N || S.bg.o.some((i) => BINGO[i] == null)) {
    clearBingo();
    S.bg.o = shuffle(BINGO.map((_, i) => i)).slice(0, BINGO_N);
  }
  if (!S.bg.cid) S.bg.cid = Math.random().toString(36).slice(2, 10); // players claim against this card
  const c = [];
  let k = 0;
  for (let pos = 0; pos < 9; pos++) c.push(pos === 4 ? null : BINGO[S.bg.o[k++]]);
  return c;
}

const lineCells = () => {
  const done = {};
  LINES.forEach(([key, idx]) => { if (S.bg.lines[key]) idx.forEach((i) => { done[i] = 1; }); });
  return done;
};

function spotter(sq) {
  if (ui.bsel == null || sq[ui.bsel] == null) {
    return '<p class="empty">Tap a square when it happens on the call, then tap who spotted it.</p>';
  }
  const h = S.bg.hits[ui.bsel], hp = h != null ? P_(h) : null;
  return `<p style="margin:0 0 4px"><strong>${esc(sq[ui.bsel])}</strong></p>` +
    `<p class="hint" style="margin:0">${hp ? 'Spotted by ' + esc(hp.name) + '. Tap another name to change it, or the same name to undo.' : 'Who spotted it?'}</p>` +
    '<div class="pgrid">' + S.players.slice().sort(byName).map((p) =>
      `<button class="pbtn${h === p.id ? ' on' : ''}" data-a="bpick" data-id="${esc(p.id)}"><span>${esc(p.name)}</span></button>`
    ).join('') + '</div>';
}

const spottedCount = () => Object.keys(S.bg.hits).length;

/* The floating button plus, when open, the drawer. Rendered on every host screen. */
export function bingoHTML() {
  const count = contentReady ? `${spottedCount()}/${BINGO_N}` : '';
  const fab = `<button class="bfab${ui.bingoOpen ? ' on' : ''}" data-a="bingo-toggle" aria-expanded="${!!ui.bingoOpen}" title="Party Bingo (B)">🎄 Party Bingo${count ? ` <span class="mono">${count}</span>` : ''}</button>`;
  if (!ui.bingoOpen) return fab;
  let body;
  if (!contentReady) {
    body = '<p class="empty">Set the host key in the Lobby to load the bingo card.</p>';
  } else {
    const sq = cells(), done = lineCells();
    const grid = sq.map((t, pos) => {
      if (t === null) return `<div class="cell free${done[pos] ? ' ln' : ''}"><span>FREE</span></div>`;
      const h = S.bg.hits[pos], p = h != null ? P_(h) : null;
      return `<button class="cell${h != null ? ' hit' : ''}${done[pos] ? ' ln' : ''}${ui.bsel === pos ? ' sel' : ''}" data-a="bcell" data-i="${pos}" aria-pressed="${h != null}"><span>${esc(t)}</span>${p ? '<em>' + esc(p.name) + '</em>' : ''}</button>`;
    }).join('');
    body = `<div class="lab mono"><span>Spotted: ${spottedCount()} of ${BINGO_N}</span><span>Lines: ${Object.keys(S.bg.lines).length}</span></div>` +
      `<div class="bgrid">${grid}</div>` +
      `<div class="bspot"><div class="paneltop"><h3>Who spotted it?</h3><button class="btn sm ghost" data-a="bnew">New card</button></div>${spotter(sq)}</div>`;
  }
  return fab + `<div class="bdrawer" role="dialog" aria-label="Party Bingo">
    <div class="paneltop"><div><div class="mono" style="color:var(--gold)">Side game · all night</div><h3>Party Bingo</h3></div><button class="btn sm ghost" data-a="bingo-toggle">Close (B)</button></div>
    <p class="hint" style="margin:4px 0 12px">Players claim squares on their own screen: first to tap gets +1, and +2 for completing a row, column or diagonal. Tap a square here to fix or undo one. The round on screen carries on underneath.</p>
    ${body}</div>`;
}

/* What players see: the card with who spotted what, never anything secret. */
export function bingoLive() {
  if (!contentReady) return null;
  const sq = cells(), done = lineCells();
  return {
    cid: S.bg.cid,
    cells: sq.map((t, pos) => ({ t, by: S.bg.hits[pos] != null ? P_(S.bg.hits[pos])?.name || '' : null, ln: !!done[pos] })),
    spotted: spottedCount(), total: BINGO_N,
  };
}

/* Players claim squares from their own screen. The host screen polls for new claims and
   scores each one once: +1 to the first claimer, +2 more if it completes a line.
   Returns true if anything changed. */
export async function pullBingoClaims() {
  if (!contentReady || !S.bg.cid) return false;
  const cid = S.bg.cid;
  const claims = await api.bingoClaims(cid);
  if (cid !== S.bg.cid) return false; // new card while we were asking
  let changed = false, line = false;
  claims.sort((a, b) => a.at - b.at).forEach((c) => {
    if (S.bg.seen[c.pos] || S.bg.hits[c.pos] != null || c.pos === 4 || !P_(c.id)) return;
    S.bg.seen[c.pos] = c.at;
    S.bg.hits[c.pos] = c.id; give(c.id, 1);
    if (recomputeBingo(c.id)) line = true;
    changed = true;
  });
  if (line) confetti();
  return changed;
}

/* Global actions: available from every screen. */
export const bingoActions = {
  'bingo-toggle': () => { ui.bingoOpen = !ui.bingoOpen; if (!ui.bingoOpen) ui.bsel = null; },
  bcell: (b) => { const ci = +b.dataset.i; ui.bsel = ui.bsel === ci ? null : ci; },
  bpick: (b, id) => {
    if (ui.bsel == null) return false;
    const prev = S.bg.hits[ui.bsel];
    if (prev === id) {
      delete S.bg.hits[ui.bsel]; give(id, -1); recomputeBingo(null);
      // Undo a player's claim on the server too, so the square can be claimed again.
      if (S.bg.seen[ui.bsel]) { delete S.bg.seen[ui.bsel]; api.bingoUnclaim(S.bg.cid, ui.bsel).catch(() => {}); }
    } else {
      if (prev != null) give(prev, -1);
      S.bg.hits[ui.bsel] = id; give(id, 1);
      if (recomputeBingo(id)) confetti();
    }
    ui.bsel = null; // done with that square: back to the card
  },
  bnew: () => {
    if (spottedCount() && !confirm('Start a new bingo card? Points from this card are taken back.')) return false;
    clearBingo(); ui.bsel = null;
  },
};
