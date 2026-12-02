/* Round 2. The host screen only ever holds anonymous photo tokens; the owner is
   fetched from the server when Reveal is pressed, so the host can play too. */
import { S } from '../state.js';
import { esc, shuffle } from '../lib/dom.js';
import { PH, ensurePhoto, isLoading, withPhoto } from '../photos.js';
import { P_, byName, setCutest } from '../scoring.js';
import { api, hostKey } from '../api.js';
import { bus } from '../bus.js';
import { vhead, pgrid, stepper } from './shared.js';

const step = stepper('b', 'bi', 'bshown', () => (S.bo || []).length);
let tokens = null; // latest token list from the server; null = not loaded yet
let loading = false;
let error = '';

function load() {
  if (loading) return;
  loading = true;
  error = '';
  api.photos()
    .then((list) => { tokens = list; })
    .catch((e) => { error = e.status === 401 ? 'The host key is missing or wrong. Set it in the Lobby.' : e.message; })
    .finally(() => { loading = false; bus.render(); });
}

/* Keep the existing order, drop photos that are gone, append new ones shuffled. */
function sync() {
  const o = (S.bo || []).filter((t) => tokens.includes(t));
  S.bo = o.concat(shuffle(tokens.filter((t) => !o.includes(t))));
  if (S.bi >= S.bo.length) S.bi = Math.max(0, S.bo.length - 1);
}

let revealing = false;
function reveal() {
  const t = S.bo?.[S.bi];
  if (!t || revealing) return;
  if (S.bown[t] != null) { S.bshown = !S.bshown; bus.render(); return; }
  revealing = true;
  api.reveal(t)
    .then((r) => { S.bown[t] = r.id; S.bshown = true; })
    .catch((e) => { error = "Couldn't reveal: " + e.message; })
    .finally(() => { revealing = false; bus.render(); });
}

function render() {
  const head = vhead('Round 2 of 3 · about 8 min', 'Who is this baby?',
    'Keep it quick, about 30 seconds per photo. Show the photo, let everyone guess in the call, then reveal. Each correct guess is +1. At the end, the room votes for the cutest baby, worth +3.');
  const box = (inner) => head + `<div class="panel">${inner}</div>`;

  if (!hostKey.get()) return box('<p class="empty">Set the host key in the Lobby first. It unlocks the photos.</p><button class="btn primary" data-a="go" data-v="lobby">Go to lobby</button>');
  if (error && !tokens) return box(`<p class="notice">${esc(error)}</p><button class="btn" data-a="b-load">Try again</button>`);
  if (!tokens) { load(); return box('<p class="empty">Loading photos…</p>'); }

  sync();
  if (!S.bo.length) return box('<p class="empty">No baby photos yet. Share the join link from the Lobby.</p><button class="btn primary" data-a="go" data-v="lobby">Go to lobby</button>');

  const t = S.bo[S.bi];
  ensurePhoto(t);
  ensurePhoto(S.bo[S.bi + 1]); // prefetch the next one
  const ownerId = S.bown[t];
  const owner = ownerId != null ? P_(ownerId) : null;
  const img = PH[t]
    ? `<img src="${PH[t]}" alt="A baby photo of one of the team">`
    : `<div class="ph-wait">${isLoading(t) ? 'Loading photo…' : "Couldn't load this photo"}</div>`;
  const cap = S.bshown && owner ? esc(owner.name) : revealing ? 'Revealing…' : 'Who is this?';

  const cut = withPhoto().sort(byName).map((p) =>
    `<button class="pbtn b3${S.cutest === p.id ? ' on' : ''}" data-a="cutest" data-id="${esc(p.id)}" aria-pressed="${S.cutest === p.id}"><span>${esc(p.name)}</span></button>`
  ).join('');

  return head +
    `<div class="sheet"><div class="lab mono"><span>Photo ${S.bi + 1} of ${S.bo.length}</span><span>Guess who</span></div>` +
    `<div class="polaroid">${img}<div class="cap${S.bshown && owner ? ' on' : ''}">${cap}</div></div></div>` +
    (error ? `<p class="notice">${esc(error)}</p>` : '') +
    step.controls({ show: 'Reveal name', hide: 'Hide name', nextLabel: 'Next photo', onward: 'trivia', onwardLabel: 'On to Round 3' }) +
    '<div class="panel"><div class="paneltop"><h3>Who guessed it?</h3><span class="hint">+1 each. The baby in the photo cannot score.</span></div>' +
    (owner ? pgrid('b', t, ownerId) : '<p class="empty">Reveal the name first, then tap everyone who guessed right.</p>') + '</div>' +
    `<div class="panel"><div class="paneltop"><h3>Bonus vote: cutest baby</h3><span class="hint">+3 to the winner. Run it after the last photo.</span></div><div class="pgrid">${cut}</div></div>`;
}

export default {
  id: 'baby',
  label: 'Baby Photos',
  n: 2,
  render,
  onEnter: () => { tokens = null; error = ''; }, // re-fetch: late sign-ups get included
  actions: {
    ...step.actions,
    'b-reveal': () => { reveal(); return false; },
    'b-load': () => { tokens = null; error = ''; },
    cutest: (b, id) => setCutest(id),
  },
  keys: (k) => {
    if (k === 'r' || k === 'R') { reveal(); return false; }
    return step.keys(k);
  },
};
