/* Players come from the join page (/api/players). The host screen only keeps scores. */
import { S, ui } from './state.js';
import { give, recomputeBingo, P_ } from './scoring.js';
import { api } from './api.js';

/* Take a player out of the local game and undo anything that depended on them. */
export function removePlayer(id) {
  S.players = S.players.filter((p) => p.id !== id);

  // Their baby photo is gone, so take back the points others got for guessing it.
  Object.keys(S.bown).filter((t) => S.bown[t] === id).forEach((t) => {
    (S.aw.b[t] || []).forEach((pid) => give(pid, -1));
    delete S.aw.b[t];
    delete S.bown[t];
  });

  // Clear their bingo squares and lines, then re-check lines that may have broken.
  Object.keys(S.bg.hits).forEach((k) => { if (S.bg.hits[k] === id) delete S.bg.hits[k]; });
  Object.keys(S.bg.lines).forEach((k) => { if (S.bg.lines[k].p === id) delete S.bg.lines[k]; });
  recomputeBingo(null);

  [S.aw.e, S.aw.b, S.aw.t].forEach((m) => {
    Object.keys(m).forEach((k) => { m[k] = m[k].filter((x) => x !== id); });
  });
  if (S.cutest === id) S.cutest = null;
}

/* Merge the server list in: new players join with 0 points, names update, deleted ones leave.
   Returns true if anything changed. */
export function syncPlayers(list) {
  const before = JSON.stringify(S.players.map((p) => [p.id, p.name, p.hasPhoto]));
  const ids = new Set(list.map((p) => p.id));
  S.players.filter((p) => !ids.has(p.id)).forEach((p) => removePlayer(p.id));
  list.forEach((r) => {
    const p = P_(r.id);
    if (p) { p.name = r.name; p.hasPhoto = r.hasPhoto; }
    else S.players.push({ id: r.id, name: r.name, hasPhoto: r.hasPhoto, score: 0 });
  });
  return JSON.stringify(S.players.map((p) => [p.id, p.name, p.hasPhoto])) !== before;
}

export async function refreshPlayers() {
  try {
    const changed = syncPlayers(await api.players());
    const hadError = !!ui.syncError;
    ui.syncError = '';
    return changed || hadError;
  } catch (e) {
    ui.syncError = "Couldn't reach the server: " + e.message;
    return true;
  }
}
