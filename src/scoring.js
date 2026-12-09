/* Scoring rules. Every point change goes through give() so it can be undone. */
import { S } from './state.js';
import { EMOJI_MAX, EMOJI_MIN, TRIVIA_MIN } from './config.js';

export const P_ = (id) => S.players.find((p) => p.id === id) || null;
export const byName = (a, b) => a.name.localeCompare(b.name);

export function give(pid, d) {
  const p = P_(pid);
  if (p) p.score += d;
}

/* Points per award. e: emoji, b: baby photo guess, t: trivia, c: cutest baby.
   Emoji and trivia answers are scored by speed (speedPoints); a name the host adds by hand gets the minimum. */
export const POINTS = { e: EMOJI_MIN, b: 1, t: TRIVIA_MIN, c: 3 };

/* Max points for an instant answer, down to min at the buzzer. */
export function speedPoints(ms, limitMs, max = EMOJI_MAX, min = EMOJI_MIN) {
  const f = Math.min(1, Math.max(0, (ms ?? limitMs) / limitMs));
  return Math.round(max - (max - min) * f);
}

/* What each awarded player actually got for a question (speed scoring makes this vary). */
const awp = (kind, key) => ((S.awp[kind] || (S.awp[kind] = {}))[key] || (S.awp[kind][key] = {}));
export const awardPoints = (kind, key, pid) => S.awp[kind]?.[key]?.[pid] ?? POINTS[kind];

/* Host override: tap a name to add or remove an award; tapping again undoes it. */
export function toggleAward(kind, key, pid) {
  const m = S.aw[kind];
  const l = m[key] || (m[key] = []);
  const pm = awp(kind, key);
  const i = l.indexOf(pid);
  if (i >= 0) { l.splice(i, 1); give(pid, -(pm[pid] ?? POINTS[kind])); delete pm[pid]; }
  else { l.push(pid); pm[pid] = POINTS[kind]; give(pid, POINTS[kind]); }
}

/* Auto-scoring: replace the award list for a question, adjusting scores by the difference.
   ptsOf(id) gives a player's points (defaults to the round's flat value). */
export function setAwards(kind, key, ids, ptsOf = () => POINTS[kind]) {
  const pm = awp(kind, key);
  (S.aw[kind][key] || []).forEach((id) => give(id, -(pm[id] ?? POINTS[kind])));
  const list = [...new Set(ids)].filter((id) => P_(id));
  const next = {};
  list.forEach((id) => { next[id] = ptsOf(id); give(id, next[id]); });
  S.aw[kind][key] = list;
  S.awp[kind][key] = next;
}

/* Leaderboard movement. The first time a round scores anything, we snapshot everyone's
   rank and score; the leaderboard then shows who climbed or dropped during that round.
   The previous round's moves stay up until the next round's first reveal. */
const ROUND_LABEL = { emoji: 'Emoji Decode', baby: 'Baby Photos', trivia: 'Holiday Trivia' };
export function markRoundStart() {
  if (!ROUND_LABEL[S.view] || S.base?.round === S.view) return;
  const r = ranked();
  S.base = {
    round: S.view, label: ROUND_LABEL[S.view],
    rank: Object.fromEntries(r.map((p) => [p.id, p.rank])),
    score: Object.fromEntries(r.map((p) => [p.id, p.score])),
  };
}
/* { move, gain } for a ranked player, or null if they weren't on the board at the snapshot. */
export function movement(p) {
  if (!S.base || S.base.rank[p.id] == null) return null;
  return { move: S.base.rank[p.id] - p.rank, gain: p.score - S.base.score[p.id] };
}

/* Sorted by score, ties share a rank (1, 2, 2, 4). */
export function ranked() {
  const s = S.players.slice().sort((a, b) => b.score - a.score || byName(a, b));
  let r = 0, prev = null;
  s.forEach((p, i) => {
    if (p.score !== prev) { r = i + 1; prev = p.score; }
    p.rank = r;
  });
  return s;
}

/* ---------- bingo ---------- */
export const LINES = (() => {
  const L = [];
  for (let i = 0; i < 3; i++) L.push(['r' + i, [0, 1, 2].map((c) => i * 3 + c)]);
  for (let i = 0; i < 3; i++) L.push(['c' + i, [0, 1, 2].map((r) => r * 3 + i)]);
  L.push(['d0', [0, 4, 8]], ['d1', [2, 4, 6]]);
  return L;
})();

const marked = (i) => i === 4 || S.bg.hits[i] != null;

/* Award +2 for newly completed lines to lastPid; take +2 back from lines that broke.
   Returns true if a new line was completed. */
export function recomputeBingo(lastPid) {
  let won = false;
  LINES.forEach(([key, cells]) => {
    const full = cells.every(marked);
    const has = S.bg.lines[key];
    if (full && !has) { S.bg.lines[key] = { p: lastPid }; give(lastPid, 2); won = true; }
    else if (!full && has) { give(has.p, -2); delete S.bg.lines[key]; }
  });
  return won;
}

/* Take back every bingo point and blank the card. */
export function clearBingo() {
  Object.values(S.bg.hits).forEach((pid) => give(pid, -1));
  Object.values(S.bg.lines).forEach((l) => give(l.p, -2));
  S.bg = { o: null, hits: {}, lines: {}, cid: null, seen: {} };
}
