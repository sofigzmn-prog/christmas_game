/* Scoring rules. Every point change goes through give() so it can be undone. */
import { S } from './state.js';

export const P_ = (id) => S.players.find((p) => p.id === id) || null;
export const byName = (a, b) => a.name.localeCompare(b.name);

export function give(pid, d) {
  const p = P_(pid);
  if (p) p.score += d;
}

/* Points per award. e: emoji, b: baby photo guess, t: trivia, c: cutest baby */
export const POINTS = { e: 1, b: 1, t: 1, c: 3 };

/* Host override: tap a name to add or remove an award; tapping again undoes it. */
export function toggleAward(kind, key, pid) {
  const m = S.aw[kind];
  const l = m[key] || (m[key] = []);
  const i = l.indexOf(pid);
  if (i >= 0) { l.splice(i, 1); give(pid, -POINTS[kind]); }
  else { l.push(pid); give(pid, POINTS[kind]); }
}

/* Auto-scoring: replace the award list for a question, adjusting scores by the difference. */
export function setAwards(kind, key, ids) {
  const pts = POINTS[kind];
  (S.aw[kind][key] || []).forEach((id) => give(id, -pts));
  const list = [...new Set(ids)].filter((id) => P_(id));
  list.forEach((id) => give(id, pts));
  S.aw[kind][key] = list;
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
  S.bg = { o: null, hits: {}, lines: {} };
}
