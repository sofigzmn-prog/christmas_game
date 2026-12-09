// The whole backend: one function, routed by path, storing everything in Netlify Blobs.
//
// Public (players):
//   POST /api/register    form: name, photo, [id, edit]        -> { id, edit, name }
//   GET  /api/players                                          -> [{ id, name, hasPhoto }]
//   GET  /api/live                                             -> what the host is showing right now
//   POST /api/answer      json: { id, edit, key, choice }      -> { ok }
//   GET  /api/live-photo                                       -> the baby photo currently on screen
//   POST /api/bingo-claim json: { id, edit, card, pos }        -> { ok } first to claim a square gets it
// Host only (header x-host-key must equal the HOST_KEY env var):
//   GET    /api/check                                          -> { ok }
//   GET    /api/content                                        -> emoji, trivia, bingo (with answers)
//   PUT    /api/live                                           -> publish the current screen
//   GET    /api/answers?k=KEY                                  -> [{ id, choice, ms }]
//   GET    /api/photos                                         -> { photos: [token] }   (no names!)
//   GET    /api/photo?t=TOKEN                                  -> image bytes
//   GET    /api/reveal?t=TOKEN                                 -> { id, name }
//   GET    /api/bingo-claims?c=CARD                            -> [{ pos, id, at }]
//   DELETE /api/bingo-claim?c=CARD&p=POS                       -> { ok }  (host undid a claim)
//   DELETE /api/player?id=ID                                   -> { ok }
//   POST   /api/wipe                                           -> { ok, deleted }
//
// Photos are stored under a random token unrelated to the player id, and questions
// reach players without their answers, so nothing is given away before Reveal.
import { getStore } from '@netlify/blobs';
import game from '../../src/content/game.json' with { type: 'json' };
import emoji from '../../src/content/emoji.json' with { type: 'json' };
import trivia from '../../src/content/trivia.json' with { type: 'json' };
import bingo from '../../src/content/bingo.json' with { type: 'json' };

const MAX_PLAYERS = game.maxPlayers ?? 24;
const NAME_MAX = 28;
const MAX_BYTES = 3 * 1024 * 1024;
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const store = () => getStore({ name: 'santas-brief-night', consistency: 'strong' });
const rid = (n = 12) => crypto.randomUUID().replace(/-/g, '').slice(0, n);
const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } });
const fail = (error, status = 400) => json({ error }, status);

async function allPlayers(s) {
  const { blobs } = await s.list({ prefix: 'players/' });
  const recs = await Promise.all(blobs.map((b) => s.get(b.key, { type: 'json' })));
  return recs.filter(Boolean);
}

async function authPlayer(s, id, edit) {
  if (!id || !edit) return null;
  const p = await s.get('players/' + id, { type: 'json' });
  return p && p.edit === edit ? p : null;
}

const getLive = (s) => s.get('live/state', { type: 'json' });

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

async function answer(req, s) {
  let body;
  try { body = await req.json(); } catch { return fail('Expected JSON'); }
  const p = await authPlayer(s, body.id, body.edit);
  if (!p) return fail('We could not find your registration. Sign up again from the join link.', 403);
  const st = await getLive(s);
  if (!st || st.v !== 'question' || st.key !== body.key) return fail('This question is no longer on screen', 409);
  if (st.phase !== 'open') return fail('Answers are closed for this one', 409);
  const now = Date.now();
  // Timed questions: a second of grace for answers still in flight when the clock hits zero.
  if (st.endsAt && now > st.endsAt + 1000) return fail("Time's up! Answers are locked.", 409);
  const choice = String(body.choice);
  if (!(st.options || []).some((o) => o.id === choice)) return fail('Unknown answer');
  if (st.kind === 'baby') {
    const owner = (await allPlayers(s)).find((x) => x.photo && x.photo === st.photo);
    if (owner && owner.id === p.id) return fail("That's your own baby photo! Sit this one out.", 409);
  }
  if (st.kind === 'vote' && choice === p.id) return fail('No voting for yourself!', 409);
  // ms = time from the question opening to this (latest) pick; changing your answer restarts nothing.
  await s.setJSON(`answers/${st.key}/${p.id}`, { choice, at: now, ms: st.start ? now - st.start : null });
  return json({ ok: true });
}

/* Party Bingo: a player taps a square they just saw happen. First claim wins; the host
   screen picks claims up within a couple of seconds and scores them. */
async function bingoClaim(req, s) {
  let body;
  try { body = await req.json(); } catch { return fail('Expected JSON'); }
  const p = await authPlayer(s, body.id, body.edit);
  if (!p) return fail('We could not find your registration. Sign up again from the join link.', 403);
  const st = await getLive(s);
  const b = st && st.bingo;
  const pos = Number(body.pos);
  if (!b || !b.cid || b.cid !== body.card) return fail('That bingo card has changed. Have another look.', 409);
  const cell = Number.isInteger(pos) ? b.cells?.[pos] : null;
  if (!cell || cell.t == null) return fail('Unknown square');
  if (cell.by != null) return fail(`Already spotted by ${cell.by}!`, 409);
  const key = `bingo/${b.cid}/${pos}`;
  const prev = await s.get(key, { type: 'json' });
  if (prev) return fail(prev.id === p.id ? 'You already claimed this one.' : 'Someone beat you to it!', 409);
  await s.setJSON(key, { id: p.id, at: Date.now() });
  return json({ ok: true });
}

async function sendPhoto(s, token, maxAge) {
  const res = await s.getWithMetadata('photos/' + token, { type: 'arrayBuffer' });
  if (!res) return fail('Photo not found', 404);
  return new Response(res.data, {
    headers: { 'content-type': res.metadata?.type || 'image/jpeg', 'cache-control': `private, max-age=${maxAge}` },
  });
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
  const GET = req.method === 'GET';

  try {
    // ---------- public ----------
    if (route === 'register' && req.method === 'POST') return await register(req, s);
    if (route === 'players' && GET) {
      const list = (await allPlayers(s))
        .map((p) => ({ id: p.id, name: p.name, hasPhoto: !!p.photo }))
        .sort((a, b) => a.name.localeCompare(b.name));
      return json(list);
    }
    // x-now lets players line their countdown up with the server's clock.
    if (route === 'live' && GET) return json((await getLive(s)) || { v: 'lobby' }, 200, { 'x-now': String(Date.now()) });
    if (route === 'answer' && req.method === 'POST') return await answer(req, s);
    if (route === 'bingo-claim' && req.method === 'POST') return await bingoClaim(req, s);
    if (route === 'live-photo' && GET) {
      const st = await getLive(s);
      if (!st || st.kind !== 'baby' || !st.photo) return fail('No photo on screen', 404);
      return await sendPhoto(s, st.photo, 600);
    }

    // ---------- host only ----------
    const key = process.env.HOST_KEY;
    if (!key) return fail('HOST_KEY is not set on the server. Add it in Netlify > Site configuration > Environment variables, then redeploy.', 500);
    if (req.headers.get('x-host-key') !== key) return fail('Wrong host key', 401);

    if (route === 'check') return json({ ok: true });
    if (route === 'content' && GET) return json({ emoji, trivia, bingo });

    if (route === 'live' && req.method === 'PUT') {
      const text = await req.text();
      if (text.length > 100000) return fail('Too large');
      const st = { ...JSON.parse(text), at: Date.now() };
      // Timed question: the clock starts the first time it's published open, and going
      // back to it later doesn't restart it.
      if (st.v === 'question' && st.phase === 'open' && st.limit > 0 && st.key) {
        const tk = 'timers/' + st.key;
        let t = await s.get(tk, { type: 'json' });
        if (!t) { t = { start: Date.now(), limit: Math.min(300, Math.max(5, Number(st.limit))) * 1000 }; await s.setJSON(tk, t); }
        st.start = t.start;
        st.endsAt = t.start + t.limit;
      }
      await s.setJSON('live/state', st);
      return json({ ok: true, now: Date.now(), start: st.start || null, endsAt: st.endsAt || null });
    }

    if (route === 'answers' && GET) {
      const k = url.searchParams.get('k') || '';
      const { blobs } = await s.list({ prefix: `answers/${k}/` });
      const rows = await Promise.all(blobs.map(async (b) => {
        const a = await s.get(b.key, { type: 'json' });
        return a ? { id: b.key.split('/').pop(), choice: a.choice, ms: a.ms ?? null } : null;
      }));
      return json(rows.filter(Boolean));
    }

    if (route === 'photos' && GET) {
      const tokens = (await allPlayers(s)).map((p) => p.photo).filter(Boolean);
      return json({ photos: shuffle(tokens) });
    }
    if (route === 'photo' && GET) return await sendPhoto(s, url.searchParams.get('t') || '', 3600);

    if (route === 'reveal' && GET) {
      const t = url.searchParams.get('t') || '';
      const p = (await allPlayers(s)).find((x) => x.photo && x.photo === t);
      if (!p) return fail('Photo not found', 404);
      return json({ id: p.id, name: p.name });
    }

    if (route === 'bingo-claims' && GET) {
      const c = url.searchParams.get('c') || '';
      const { blobs } = await s.list({ prefix: `bingo/${c}/` });
      const rows = await Promise.all(blobs.map(async (b) => {
        const v = await s.get(b.key, { type: 'json' });
        return v ? { pos: Number(b.key.split('/').pop()), id: v.id, at: v.at } : null;
      }));
      return json(rows.filter(Boolean));
    }
    if (route === 'bingo-claim' && req.method === 'DELETE') {
      await s.delete(`bingo/${url.searchParams.get('c') || ''}/${Number(url.searchParams.get('p'))}`);
      return json({ ok: true });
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
