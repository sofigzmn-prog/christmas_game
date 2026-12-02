/* Baby photos for the host screen, fetched by anonymous token.
   PH maps token -> object URL. The host never gets the owner's name until Reveal. */
import { S } from './state.js';
import { api } from './api.js';
import { bus } from './bus.js';

export const PH = {};
const pending = new Set();

/* Start loading a photo if we don't have it yet; re-renders when it arrives. */
export function ensurePhoto(t) {
  if (!t || PH[t] || pending.has(t)) return;
  pending.add(t);
  api.photoBlob(t)
    .then((b) => { PH[t] = URL.createObjectURL(b); })
    .catch(() => { /* shown as "couldn't load" by the view */ })
    .finally(() => { pending.delete(t); bus.render(); });
}
export const isLoading = (t) => pending.has(t);

export function clearPhotos() {
  Object.keys(PH).forEach((t) => { URL.revokeObjectURL(PH[t]); delete PH[t]; });
}

export const withPhoto = () => S.players.filter((p) => p.hasPhoto);
