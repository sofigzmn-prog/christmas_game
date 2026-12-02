/* The single game-state object `S`, persisted to localStorage.
   `ui` holds transient host-screen state that is not saved. */
import { STORAGE_KEY } from './config.js';

function fresh() {
  return {
    players: [], // { id, name, hasPhoto, score } synced from /api/players
    view: 'lobby',
    eo: null, ei: 0, eshown: false, // emoji: order, index, answer shown
    bo: null, bi: 0, bshown: false, // baby photos: order of anonymous photo tokens
    bown: {}, // photo token -> player id, filled only when a photo is revealed
    to: null, ti: 0, tshown: false, // trivia
    bg: { o: null, hits: {}, lines: {} }, // bingo: card, square -> player, line -> {p}
    aw: { e: {}, b: {}, t: {} }, // awards per round: key -> [playerId]
    cutest: null,
  };
}

export const S = fresh();

try {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw) {
    const p = JSON.parse(raw);
    if (p && Array.isArray(p.players)) Object.assign(S, p);
  }
} catch (e) { /* private mode or corrupt data: start fresh */ }

S.aw = S.aw || {};
S.aw.e = S.aw.e || {};
S.aw.b = S.aw.b || {};
S.aw.t = S.aw.t || {};
S.bg = S.bg || { o: null, hits: {}, lines: {} };
S.bown = S.bown || {};

export const ui = { adjust: false, bsel: null, keyOk: null, syncError: '', notice: '' };

export function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(S)); } catch (e) { /* ignore */ }
}

/* "New game": zero the scores and reshuffle every round, keep players and photos. */
export function resetGame() {
  S.players.forEach((p) => { p.score = 0; });
  Object.assign(S, {
    bg: { o: null, hits: {}, lines: {} },
    aw: { e: {}, b: {}, t: {} },
    cutest: null,
    eo: null, ei: 0, eshown: false,
    bo: null, bi: 0, bshown: false,
    to: null, ti: 0, tshown: false,
    view: 'lobby',
  });
  ui.bsel = null;
}

/* After "Delete everything": no players, no photos, nothing remembered. */
export function wipeLocal() {
  resetGame();
  S.players = [];
  S.bown = {};
}
