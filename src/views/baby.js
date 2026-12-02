/* Round 2. The host screen only holds anonymous photo tokens; the owner is fetched
   on Reveal. Players guess on their own screen and vote for the cutest baby there too. */
import { S, ui, qkey } from '../state.js';
import { esc, shuffle } from '../lib/dom.js';
import { PH, ensurePhoto, isLoading, withPhoto } from '../photos.js';
import { P_, byName, setAwards } from '../scoring.js';
import { api, hostKey } from '../api.js';
import { bus } from '../bus.js';
import { vhead, pgrid, stepper, notice, answeredHTML, runReveal, isRevealing, scoreFromAnswers } from './shared.js';

const step = stepper('b', 'bi', () => (S.bo || []).length);
let tokens = null; // latest token list from the server; null = not loaded yet
let loading = false;
let loadError = '';

function load() {
  if (loading) return;
  loading = true;
  loadError = '';
  api.photos()
    .then((list) => { tokens = list; })
    .catch((e) => { loadError = e.status === 401 ? 'The host key is missing or wrong. Set it in the Lobby.' : e.message; })
    .finally(() => { loading = false; bus.render(); });
}

/* Keep the existing order, drop photos that are gone, append new ones shuffled. */
function sync() {
  const o = (S.bo || []).filter((t) => tokens.includes(t));
  S.bo = o.concat(shuffle(tokens.filter((t) => !o.includes(t))));
  if (S.bi >= S.bo.length) S.bi = Math.max(0, S.bo.length - 1);
}

const nameOptions = () => withPhoto().sort(byName).map((p) => ({ id: p.id, label: p.name }));
const VOTE_KEY = () => qkey('c', 'vote');

function reveal() {
  const t = S.bo?.[S.bi];
  if (!t || S.rev[qkey('b', t)]) return;
  runReveal(async () => {
    if (S.bown[t] == null) S.bown[t] = (await api.reveal(t)).id;
    const owner = S.bown[t];
    await scoreFromAnswers(qkey('b', t), 'b', t, (a) => a.choice === owner && a.id !== owner);
  });
}

function revealVote() {
  runReveal(async () => {
    const ans = await api.answers(VOTE_KEY());
    const tally = {};
    ans.forEach((a) => { if (a.choice !== a.id) tally[a.choice] = (tally[a.choice] || 0) + 1; });
    const max = Math.max(0, ...Object.values(tally));
    setAwards('c', 'vote', max > 0 ? Object.keys(tally).filter((id) => tally[id] === max) : []);
    S.vtally = tally;
    S.bvote = 'done';
    S.rev[VOTE_KEY()] = true;
  });
}

function votePanel() {
  const vk = VOTE_KEY();
  let body;
  if (!S.bvote) {
    body = '<p class="empty">Run it after the last photo. Everyone votes on their own screen, and nobody can vote for themselves.</p><button class="btn gold" data-a="vote-open">Open the vote</button>';
  } else if (S.bvote === 'open') {
    body = `<p style="margin:10px 0">${answeredHTML(vk)}</p><button class="btn primary" data-a="vote-reveal"${isRevealing() ? ' disabled' : ''}>Close the vote and reveal</button>`;
  } else {
    const tally = S.vtally || {};
    const rows = withPhoto().sort((a, b) => (tally[b.id] || 0) - (tally[a.id] || 0) || byName(a, b))
      .filter((p) => tally[p.id]).map((p) => `<li><span>${esc(p.name)}</span><span class="d">${tally[p.id]} vote${tally[p.id] > 1 ? 's' : ''}</span></li>`).join('');
    body = `<ol class="tally">${rows || '<li>No votes came in.</li>'}</ol><p class="hint" style="margin:12px 0 0">The winner gets +3 (a tie gives +3 to each). Tap a name to correct it.</p>` + pgrid('c', 'vote', null, ' b3');
  }
  return `<div class="panel"><div class="paneltop"><h3>Bonus vote: cutest baby</h3><span class="hint">+3 to the winner</span></div>${body}</div>`;
}

const head = () => vhead('Round 2 of 3 · about 8 min', 'Who is this baby?',
  'About 30 seconds per photo. Everyone picks a name on their own screen; you can\'t guess your own photo. Reveal locks the guesses and gives +1 to everyone who got it right. Finish with the cutest-baby vote, worth +3.');

function render() {
  const box = (inner) => head() + `<div class="panel">${inner}</div>`;
  if (!hostKey.get()) return box('<p class="empty">Set the host key in the Lobby first. It unlocks the photos.</p><button class="btn primary" data-a="go" data-v="lobby">Go to lobby</button>');
  if (loadError && !tokens) return box(`${notice(loadError)}<button class="btn" data-a="b-load">Try again</button>`);
  if (!tokens) { load(); return box('<p class="empty">Loading photos…</p>'); }

  sync();
  if (!S.bo.length) return box('<p class="empty">No baby photos yet. Share the join link from the Lobby.</p><button class="btn primary" data-a="go" data-v="lobby">Go to lobby</button>');

  const t = S.bo[S.bi], k = qkey('b', t), revealed = !!S.rev[k];
  ensurePhoto(t);
  ensurePhoto(S.bo[S.bi + 1]); // prefetch the next one
  const ownerId = S.bown[t];
  const owner = revealed && ownerId != null ? P_(ownerId) : null;
  const img = PH[t]
    ? `<img src="${PH[t]}" alt="A baby photo of one of the team">`
    : `<div class="ph-wait">${isLoading(t) ? 'Loading photo…' : "Couldn't load this photo"}</div>`;
  const cap = owner ? esc(owner.name) : isRevealing() ? 'Revealing…' : 'Who is this?';

  return head() +
    `<div class="sheet"><div class="lab mono"><span>Photo ${S.bi + 1} of ${S.bo.length}</span><span>Guess who</span></div>` +
    `<div class="polaroid">${img}<div class="cap${owner ? ' on' : ''}">${cap}</div></div></div>` +
    notice(ui.err) +
    step.controls({ revealed, nextLabel: 'Next photo', onward: 'trivia', onwardLabel: 'On to Round 3' }) +
    `<div class="panel"><div class="paneltop"><h3>Who guessed it?</h3>${revealed ? '<span class="hint">Scored automatically. The baby in the photo can\'t score.</span>' : answeredHTML(k)}</div>` +
    (owner ? pgrid('b', t, ownerId) : '<p class="empty">Guesses come in on everyone\'s screen. Press Reveal when you\'re ready.</p>') + '</div>' +
    votePanel();
}

function live() {
  if (S.bvote) {
    const done = S.bvote === 'done';
    return {
      v: 'question', kind: 'vote', key: VOTE_KEY(),
      round: 'Round 2 · Bonus vote', label: 'Cutest baby', chip: '+3',
      prompt: 'Which baby photo was the cutest?',
      options: nameOptions(),
      phase: done ? 'revealed' : 'open',
      correct: done ? S.aw.c.vote || [] : [],
      tally: done ? S.vtally || {} : null,
    };
  }
  if (!tokens || !S.bo?.length) return { v: 'info', title: 'Baby Photos', text: 'Get ready to guess who is who…' };
  const t = S.bo[S.bi], k = qkey('b', t), revealed = !!S.rev[k];
  const owner = revealed ? P_(S.bown[t]) : null;
  return {
    v: 'question', kind: 'baby', key: k, photo: t,
    round: 'Round 2 · Baby Photos', label: `Photo ${S.bi + 1} of ${S.bo.length}`, chip: 'Guess who',
    prompt: 'Who is this baby?',
    options: nameOptions(),
    phase: revealed ? 'revealed' : 'open',
    correct: owner ? [owner.id] : [],
    note: owner ? `It's ${owner.name}!` : '',
  };
}

export default {
  id: 'baby', label: 'Baby Photos', n: 2, render, live,
  onEnter: () => { tokens = null; loadError = ''; }, // re-fetch: late sign-ups get included
  actions: {
    ...step.actions,
    'b-reveal': () => { reveal(); return false; },
    'b-load': () => { tokens = null; loadError = ''; },
    'vote-open': () => { S.bvote = 'open'; },
    'vote-reveal': () => { revealVote(); return false; },
  },
  keys: (k) => step.keys(k, reveal),
};
