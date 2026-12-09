/* The single game-state object `S`, persisted to localStorage.
   `ui` holds transient host-screen state that is not saved. */
import { STORAGE_KEY } from './config.js';

const newGid = () => Math.random().toString(36).slice(2, 8);

function fresh() {
  return {
    gid: newGid(), // game id: answers from an earlier game never count in a new one
    players: [], // { id, name, hasPhoto, score } synced from /api/players
    view: 'lobby',
    eo: null, ei: 0, eopts: {}, // emoji: order, index, multiple-choice options per clue
    est: {}, // emoji and trivia: question key -> true once its timer has been started
    bo: null, bi: 0, // baby photos: order of anonymous photo tokens
    bown: {}, // photo token -> player id, filled only when a photo is revealed
    bvote: null, vtally: {}, // cutest-baby vote: null | 'open' | 'done', and its vote counts
    to: null, ti: 0, // trivia
    rev: {}, // question key -> true once revealed (answers are locked from then on)
    after: null, // standings screen: { round just finished, next view }
    base: null, // leaderboard snapshot when the current round first scored: { round, label, rank, score }
    aw: { e: {}, b: {}, t: {}, c: {} }, // awards per round: key -> [playerId]
    awp: { e: {}, b: {}, t: {}, c: {} }, // points each awarded player got: key -> { playerId: points }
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
['e', 'b', 't', 'c'].forEach((k) => { S.aw[k] = S.aw[k] || {}; });
delete S.bg; // Party Bingo was removed; drop it from games saved before then
S.bown = S.bown || {};
S.rev = S.rev || {};
S.eopts = S.eopts || {};
S.est = S.est || {};
S.awp = S.awp || {};
['e', 'b', 't', 'c'].forEach((k) => { S.awp[k] = S.awp[k] || {}; });
S.gid = S.gid || newGid();

export const ui = { drumMuted: false, podium: false, stAnim: false, timer: null, adjust: false, keyOk: null, syncError: '', notice: '', live: null, answered: { key: null, n: 0 }, err: '' };

export function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(S)); } catch (e) { /* ignore */ }
}

/* Question key shared with the server: answers are stored under it. */
export const qkey = (prefix, id) => `${S.gid}-${prefix}${id}`;

/* "New game": zero the scores and reshuffle every round, keep players and photos. */
export function resetGame() {
  S.players.forEach((p) => { p.score = 0; });
  Object.assign(S, {
    gid: newGid(),
    aw: { e: {}, b: {}, t: {}, c: {} },
    awp: { e: {}, b: {}, t: {}, c: {} },
    eo: null, ei: 0, eopts: {}, est: {},
    bo: null, bi: 0, bvote: null, vtally: {},
    to: null, ti: 0,
    rev: {},
    base: null,
    view: 'lobby',
  });
}

/* After "Delete everything": no players, no photos, nothing remembered. */
export function wipeLocal() {
  resetGame();
  S.players = [];
  S.bown = {};
}
