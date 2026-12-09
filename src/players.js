/* Players come from the join page (/api/players). The host screen only keeps scores. */
import { S, ui } from './state.js';
import { give, P_, POINTS } from './scoring.js';
import { api } from './api.js';

/* Take a player out of the local game and undo anything that depended on them. */
export function removePlayer(id) {
  S.players = S.players.filter((p) => p.id !== id);

  // Their baby photo is gone, so take back the points others got for guessing it.
  Object.keys(S.bown).filter((t) => S.bown[t] === id).forEach((t) => {
    (S.aw.b[t] || []).forEach((pid) => give(pid, -POINTS.b));
    delete S.aw.b[t];
    delete S.bown[t];
  });

  [S.aw.e, S.aw.b, S.aw.t, S.aw.c].forEach((m) => {
    Object.keys(m).forEach((k) => { m[k] = m[k].filter((x) => x !== id); });
  });
}

/* Merge the server list in: new players join with 0 points, names update, deleted ones leave.
   Returns true if anything changed. */
export function syncPlayers(list) {
  const sig = () => JSON.stringify(S.players.map((p) => [p.id, p.name, p.hasPhoto, p.photoOnly]));
  const before = sig();
  const ids = new Set(list.map((p) => p.id));
  S.players.filter((p) => !ids.has(p.id)).forEach((p) => removePlayer(p.id));
  list.forEach((r) => {
    const p = P_(r.id);
    if (p) { p.name = r.name; p.hasPhoto = r.hasPhoto; p.photoOnly = !!r.photoOnly; }
    else S.players.push({ id: r.id, name: r.name, hasPhoto: r.hasPhoto, photoOnly: !!r.photoOnly, score: 0 });
  });
  return sig() !== before;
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
