/* Host-screen client for /api. The host key lives in this browser only. */
import { HOST_KEY_STORAGE } from './config.js';

export const hostKey = {
  get() { try { return localStorage.getItem(HOST_KEY_STORAGE) || ''; } catch (e) { return ''; } },
  set(v) { try { localStorage.setItem(HOST_KEY_STORAGE, v); } catch (e) { /* ignore */ } },
};

async function req(path, opts = {}) {
  const r = await fetch('/api/' + path, { ...opts, headers: { 'x-host-key': hostKey.get(), ...(opts.headers || {}) } });
  if (!r.ok) {
    const d = await r.json().catch(() => ({}));
    const e = new Error(d.error || `Request failed (${r.status})`);
    e.status = r.status;
    throw e;
  }
  return r;
}

export const api = {
  players: () => req('players').then((r) => r.json()),
  // The host's own baby photo, in the game without them playing. fd: name, photo, [id, edit].
  hostPhoto: (fd) => { fd.append('photoOnly', '1'); return req('register', { method: 'POST', body: fd }).then((r) => r.json()); },
  check: () => req('check').then((r) => r.json()),
  content: () => req('content').then((r) => r.json()),
  publish: (state) => req('live', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(state) }).then((r) => r.json()),
  answers: (k) => req('answers?k=' + encodeURIComponent(k)).then((r) => r.json()),
  photos: () => req('photos').then((r) => r.json()).then((d) => d.photos),
  photoBlob: (t) => req('photo?t=' + encodeURIComponent(t)).then((r) => r.blob()),
  reveal: (t) => req('reveal?t=' + encodeURIComponent(t)).then((r) => r.json()),
  removePlayer: (id) => req('player?id=' + encodeURIComponent(id), { method: 'DELETE' }),
  wipe: () => req('wipe', { method: 'POST' }).then((r) => r.json()),
};
