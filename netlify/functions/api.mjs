// The whole backend: one function, routed by path, storing everything in Netlify Blobs.
//
// Public (players):
//   POST   /api/register   form: name, photo, [id, edit]  -> { id, edit, name }
//   GET    /api/players                                   -> [{ id, name, hasPhoto }]
// Host only (header x-host-key must equal the HOST_KEY env var):
//   GET    /api/check                                     -> { ok }
//   GET    /api/photos                                    -> { photos: [token] }   (no names!)
//   GET    /api/photo?t=TOKEN                             -> image bytes
//   GET    /api/reveal?t=TOKEN                            -> { id, name }
//   DELETE /api/player?id=ID                              -> { ok }
//   POST   /api/wipe                                      -> { ok, deleted }
//
// Photos are stored under a random token that has nothing to do with the player id,
// so the host screen can show them without knowing whose they are until Reveal.
import { getStore } from '@netlify/blobs';
import game from '../../src/content/game.json' with { type: 'json' };

const MAX_PLAYERS = game.maxPlayers ?? 24;
const NAME_MAX = 28;
const MAX_BYTES = 3 * 1024 * 1024;
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const store = () => getStore({ name: 'santas-brief-night', consistency: 'strong' });
const rid = (n = 12) => crypto.randomUUID().replace(/-/g, '').slice(0, n);
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const fail = (error, status = 400) => json({ error }, status);

async function allPlayers(s) {
  const { blobs } = await s.list({ prefix: 'players/' });
  const recs = await Promise.all(blobs.map((b) => s.get(b.key, { type: 'json' })));
  return recs.filter(Boolean);
}

async function register(req, s) {
  let form;
  try { form = await req.formData(); } catch { return fail('Expected a form upload'); }
  const name = String(form.get('name') || '').trim().replace(/\s+/g, ' ').slice(0, NAME_MAX);
  const file = form.get('photo');
  const id = form.get('id');
  const edit = form.get('edit');
  if (!name) return fail('Please enter your name');

  const players = await allPlayers(s);
  let me = null;
  if (id) {
    me = players.find((p) => p.id === id);
    if (!me || me.edit !== edit) return fail('This registration is no longer valid. Please register again.', 403);
  }
  if (players.some((p) => p !== me && p.name.toLowerCase() === name.toLowerCase())) {
    return fail('That name is already taken. Add your surname or an initial.', 409);
  }

  const hasFile = file && typeof file === 'object' && file.size > 0;
  if (!me && !hasFile) return fail('Please pick a baby photo');
  if (hasFile) {
    if (!TYPES.includes(file.type)) return fail('Please use a JPG, PNG or WebP photo');
    if (file.size > MAX_BYTES) return fail('That photo is too big, please pick a smaller one');
  }
  if (!me && players.length >= MAX_PLAYERS) return fail('The game is full', 403);

  const rec = me ? { ...me, name } : { id: rid(), edit: rid(24), name, photo: null, at: Date.now() };
  if (hasFile) {
    const token = rid(16);
    await s.set('photos/' + token, await file.arrayBuffer(), { metadata: { type: file.type } });
    if (rec.photo) await s.delete('photos/' + rec.photo);
    rec.photo = token;
  }
  await s.setJSON('players/' + rec.id, rec);
  return json({ id: rec.id, edit: rec.edit, name: rec.name });
}

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export default async (req) => {
  const url = new URL(req.url);
  const route = url.pathname.replace(/^\/api\/?/, '').replace(/\/$/, '');
  const s = store();

  try {
    if (route === 'register' && req.method === 'POST') return await register(req, s);
    if (route === 'players' && req.method === 'GET') {
      const list = (await allPlayers(s))
        .map((p) => ({ id: p.id, name: p.name, hasPhoto: !!p.photo }))
        .sort((a, b) => a.name.localeCompare(b.name));
      return json(list);
    }

    // Everything below is for the host screen only.
    const key = process.env.HOST_KEY;
    if (!key) return fail('HOST_KEY is not set on the server. Add it in Netlify > Site configuration > Environment variables.', 500);
    if (req.headers.get('x-host-key') !== key) return fail('Wrong host key', 401);

    if (route === 'check') return json({ ok: true });

    if (route === 'photos' && req.method === 'GET') {
      const tokens = (await allPlayers(s)).map((p) => p.photo).filter(Boolean);
      return json({ photos: shuffle(tokens) });
    }

    if (route === 'photo' && req.method === 'GET') {
      const t = url.searchParams.get('t') || '';
      const res = await s.getWithMetadata('photos/' + t, { type: 'arrayBuffer' });
      if (!res) return fail('Photo not found', 404);
      return new Response(res.data, {
        headers: { 'content-type': res.metadata?.type || 'image/jpeg', 'cache-control': 'private, max-age=3600' },
      });
    }

    if (route === 'reveal' && req.method === 'GET') {
      const t = url.searchParams.get('t') || '';
      const p = (await allPlayers(s)).find((x) => x.photo && x.photo === t);
      if (!p) return fail('Photo not found', 404);
      return json({ id: p.id, name: p.name });
    }

    if (route === 'player' && req.method === 'DELETE') {
      const id = url.searchParams.get('id') || '';
      const p = await s.get('players/' + id, { type: 'json' });
      if (p) {
        if (p.photo) await s.delete('photos/' + p.photo);
        await s.delete('players/' + id);
      }
      return json({ ok: true });
    }

    if (route === 'wipe' && req.method === 'POST') {
      const { blobs } = await s.list();
      await Promise.all(blobs.map((b) => s.delete(b.key)));
      return json({ ok: true, deleted: blobs.length });
    }

    return fail('Not found', 404);
  } catch (e) {
    console.error(e);
    return fail('Server error, please try again', 500);
  }
};

export const config = { path: '/api/*' };
