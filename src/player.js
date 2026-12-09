/* Player web app (the join link). Before the party: sign up with a name and one baby photo.
   During the party: keep it open; whatever the host shows appears here to answer. */
import './styles/index.css';
import './styles/join.css';
import './styles/player.css';
import { $, esc, reduced } from './lib/dom.js';
import { startSnow, confetti } from './fx.js';
import { NAME_MAX } from './config.js';
import { shrink } from './lib/image.js';
import { remainingMs, paintTimer, timerHTML } from './lib/timer.js';
import { rowHTML, animateRows } from './lib/leader.js';
import { podiumHTML, WINNER_LANDS_MS, PODIUM_MS } from './lib/podium.js';

const ME_KEY = 'sbn-me';
const ANS_KEY = 'sbn-answers';
const stage = $('#stage');
const board = $('#board');
const layout = $('#layout');

let me = null; // { id, edit, name } once registered
let live = null; // latest /api/live
let liveText = '';
let myAns = {}; // question key -> my choice (on this device)
let answerMsg = ''; // feedback on the current question (e.g. "that's your own photo")
let deadline = null; // local time the current timed question closes
let clockSkew = 0; // server clock minus this device's clock
let editing = false, busy = false, msg = '', file = null, preview = null, copied = false;

const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch (e) { return d; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } };
me = load(ME_KEY, null);
myAns = load(ANS_KEY, {});

/* Personal link (#p=id.edit) lets someone play on a different computer than the one they signed up on. */
async function claimFromHash() {
  const m = location.hash.match(/^#p=([a-z0-9]+)\.([a-z0-9]+)$/i);
  if (!m) return;
  history.replaceState(null, '', location.pathname);
  const players = await fetch('/api/players').then((r) => r.json()).catch(() => []);
  const p = players.find((x) => x.id === m[1]);
  if (p) { me = { id: m[1], edit: m[2], name: p.name }; store(ME_KEY, me); }
}
const personalLink = () => `${location.origin}/#p=${me.id}.${me.edit}`;

/* ---------- sign-up ---------- */
function formHTML() {
  const updating = !!me;
  return `<form class="sheet jform" id="jf" novalidate>
    <div class="lab mono"><span>${updating ? 'Update your entry' : 'Join the game'}</span><span>1 photo each</span></div>
    <label class="fl" for="jn">Your name</label>
    <p class="hint dark">Use the name the team knows you by. It shows on the leaderboard.</p>
    <input id="jn" name="name" type="text" maxlength="${NAME_MAX}" autocomplete="name" required value="${esc(me ? me.name : '')}">
    <label class="fl" for="jp">${updating ? 'New baby photo (optional)' : 'A photo of you as a baby'}</label>
    <p class="hint dark">Nobody, not even the host, sees whose photo is whose until it's revealed in Round 2.</p>
    <label class="pick${preview ? ' has' : ''}" for="jp">
      ${preview ? `<img src="${preview}" alt="Your chosen photo">` : '<span>Click or tap to choose a photo</span>'}
    </label>
    <input id="jp" type="file" accept="image/*" hidden>
    ${msg ? `<p class="jmsg" role="alert">${esc(msg)}</p>` : ''}
    <div class="row"><button class="btn primary" type="submit"${busy ? ' disabled' : ''}>${busy ? 'Uploading…' : updating ? 'Save changes' : "I'm in"}</button>
    ${updating ? '<button class="btn ghost dark" type="button" data-a="cancel">Cancel</button>' : ''}</div>
  </form>`;
}

/* ---------- playing ---------- */
const L = ['A', 'B', 'C', 'D'];

function waitingHTML() {
  return `<div class="sheet jdone">
    <div class="lab mono"><span>You're registered</span><span class="chip gold">✓</span></div>
    <h2>The Holiday Huddle</h2>
    <p>Your baby photo is safely tucked under the tree. Hang tight on this screen while the rest of the marketing elves join the room. As soon as we start, questions will pop up right here and scores will tally automatically.</p>
    <p class="fl small">Playing on a different computer on the day?</p>
    <p class="hint dark">Open your personal link there. Keep it to yourself: it lets anyone answer as you.</p>
    <div class="linkrow"><input type="text" readonly value="${esc(personalLink())}" aria-label="Your personal game link"><button class="btn dark" type="button" data-a="copy">${copied ? 'Copied' : 'Copy'}</button></div>
    <div class="row"><button class="btn ghost dark" data-a="edit">Change my name or photo</button></div>
  </div>`;
}

const timeUp = (q) => q.phase === 'open' && deadline != null && remainingMs(deadline) === 0;

function questionHTML(q) {
  const mine = myAns[q.key];
  const open = q.phase === 'open' && !timeUp(q);
  const correct = q.correct || [];
  const many = q.options.length > 4; // names: show as a grid, no letters
  const opts = q.options.map((o, i) => {
    const cls = ['popt'];
    if (mine === o.id) cls.push('sel');
    if (!open) { if (correct.includes(o.id)) cls.push('right'); else if (mine === o.id) cls.push('wrong'); else cls.push('dim'); }
    if (o.id === me.id && (q.kind === 'vote')) cls.push('self');
    const tally = q.tally && q.tally[o.id] ? `<span class="cnt">${q.tally[o.id]}</span>` : '';
    return `<button class="${cls.join(' ')}" data-a="ans" data-c="${esc(o.id)}"${open ? '' : ' disabled'}>${many ? '' : `<span class="ol">${L[i]}</span>`}<span class="lbl">${esc(o.label)}</span>${tally}</button>`;
  }).join('');

  /* Baby photos: one dropdown with every name (minus your own) instead of buttons. */
  let optsBlock = '';
  if (q.kind === 'baby') {
    const names = q.options.filter((o) => o.id !== me.id);
    const right = !open && correct.length ? correct[0] : null;
    const cls = right == null ? '' : mine === right ? ' right' : mine != null ? ' wrong' : '';
    const picked = names.find((o) => o.id === mine);
    // Once closed, a phone keeps no use for the list: show the pick as plain text.
    optsBlock = open
      ? `<label class="fl small" for="bsel">Pick a name</label><select id="bsel" class="bsel${mine != null ? ' sel' : ''}" data-a="ans-sel">` +
        `<option value=""${mine == null ? ' selected' : ''} disabled>Choose a name…</option>` +
        names.map((o) => `<option value="${esc(o.id)}"${mine === o.id ? ' selected' : ''}>${esc(o.label)}</option>`).join('') + '</select>'
      : `<div class="bpick${cls}">${picked ? 'Your guess: <strong>' + esc(picked.label) + '</strong>' : 'No guess'}</div>`;
  }

  let prompt;
  if (q.kind === 'emoji') prompt = `<div class="bigemoji">${esc(q.prompt)}</div>`;
  else if (q.kind === 'baby') prompt = `<div class="polaroid small"><img src="/api/live-photo?k=${encodeURIComponent(q.key)}" alt="The baby photo on screen"></div><div class="q center">${esc(q.prompt)}</div>`;
  else prompt = `<div class="q">${esc(q.prompt)}</div>`;

  let status;
  if (timeUp(q)) {
    status = `<p class="pstatus">⏱ Time's up! ${mine != null ? 'Your answer is locked in.' : "You didn't get an answer in."} Waiting for the reveal…</p>`;
  } else if (open) {
    status = answerMsg ? `<p class="pstatus warn">${esc(answerMsg)}</p>`
      : mine != null ? (q.limit ? '<p class="pstatus">Answer saved. You can still change it, but the clock counts your last pick.</p>' : '<p class="pstatus">Answer saved. You can change it until the host reveals.</p>')
      : q.limit ? '<p class="pstatus">Pick your answer. The faster, the more points!</p>'
      : `<p class="pstatus">${q.kind === 'vote' ? 'Pick your favourite (not yourself!).' : 'Pick your answer.'}</p>`;
  } else {
    const win = mine != null && correct.includes(mine);
    if (q.kind === 'vote') status = `<p class="pstatus">${correct.length ? 'Cutest baby: ' + esc(q.options.filter((o) => correct.includes(o.id)).map((o) => o.label).join(' and ')) + ' (+3)' : 'No votes came in.'}</p>`;
    else status = `<p class="pstatus ${win ? 'good' : 'bad'}">${win ? `✓ Correct! +${q.points?.[me.id] ?? 1}` : mine != null ? '✗ Not this time.' : "You didn't answer this one."}${q.note ? ' ' + esc(q.note) : ''}</p>`;
  }

  return `<div class="sheet psheet">
    <div class="lab mono"><span>${esc(q.round)} · ${esc(q.label)}</span>${q.chip ? `<span class="chip">${esc(q.chip)}</span>` : ''}</div>
    ${q.phase === 'open' && deadline != null ? timerHTML(q.key, Math.ceil(remainingMs(deadline) / 1000)) : ''}
    ${prompt}
    ${q.kind === 'baby' ? optsBlock : `<div class="popts${many ? ' names' : ''}">${opts}</div>`}
    ${status}
  </div>`;
}

/* The finale: the same podium as the shared screen, rising 3rd, 2nd, 1st in step with it. */
let finaleStart = 0; // local time the host pressed Reveal
const revealing = () => !reduced && Date.now() < finaleStart + PODIUM_MS;
function finaleHTML(f) {
  const lb = f.leaderboard || [];
  const meRow = lb.find((r) => r.id === me.id);
  const after =
    (meRow ? `<p class="you">You finished <strong>#${meRow.rank}</strong> with <strong>${meRow.score}</strong> points.</p>` : '') +
    (f.cutest && f.cutest.length ? `<p><span class="chip gold">Cutest baby</span> ${esc(f.cutest.join(' and '))}</p>` : '') +
    '<p>Merry Christmas from Jingle &amp; Mingle!</p>';
  return `<div class="sheet jdone pfinale"><div class="lab mono"><span>Final standings</span><span class="chip gold">🎉</span></div>` +
    podiumHTML(lb, { play: revealing(), lagMs: Date.now() - finaleStart, me: me.id, after }) + '</div>';
}

function infoHTML(i) {
  return `<div class="sheet jdone"><div class="lab mono"><span>Now playing</span><span>Hosted on screen</span></div>
    <h2>${esc(i.title || 'Hang tight')}</h2><p>${esc(i.text || 'Watch the shared screen.')}</p></div>`;
}

const lrows = (list) => list.map((p) => rowHTML(p, { me: me.id })).join('');

function boardHTML() {
  const lb = live?.leaderboard || [];
  if (!lb.length) return '';
  return `<div class="plead"><div class="hd"><h3>Leaderboard</h3></div>${lrows(lb)}</div>`;
}

/* Between rounds: the round's results. They open on the scores from before the round, then
   whoever scored lights up, their points count up, and everyone slides into the new order. */
let stSeen = null, stAnim = false;
function standingsHTML(s) {
  if (s.key !== stSeen) {
    stSeen = s.key; stAnim = true;
    setTimeout(() => { stAnim = false; animateRows(stage, render); }, 900);
  }
  const byId = new Map(s.rows.map((r) => [r.id, r]));
  const list = stAnim ? s.before.map((b) => byId.get(b.id) && { ...byId.get(b.id), rank: b.rank, score: b.score }).filter(Boolean) : s.rows;
  const mine = byId.get(me.id);
  const you = mine ? `You're <strong>#${mine.rank}</strong> with ${mine.score} points${mine.mv?.move > 0 ? ' 🎉' : ''}.` : '';
  return `<div class="panel standings"><h2 style="margin:0">${esc(s.title)}</h2><p class="vsub">Results</p>` +
    (you ? `<p class="you">${you}</p>` : '') + `<div class="slist">${lrows(list)}</div></div>`;
}

/* The last moment before the winner: a drumroll, here and on the shared screen. */
const drumrollHTML = () => `<div class="sheet jdone drumcard">
    <div class="lab mono"><span>The finale</span><span class="chip gold">✨</span></div>
    <div class="drum" aria-hidden="true">🥁</div>
    <h2>Drumroll, please…</h2>
    <p>The final scores are about to be revealed on the shared screen.</p>
  </div>`;

/* ---------- render ---------- */
function render() {
  const signUp = !me || editing;
  // On the standings screen the leaderboard is the main event, so it isn't repeated beside it.
  // Nor during the drumroll, or before the winner is revealed: no spoilers.
  const hideFor = ['lobby', 'standings', 'drumroll'];
  const showBoard = !signUp && live && !hideFor.includes(live.v) && !(live.v === 'finale' && revealing()) && (live.leaderboard || []).length;
  layout.classList.toggle('solo', !showBoard);
  board.hidden = !showBoard;
  if (showBoard) {
    const html = boardHTML();
    if (board.dataset.html !== html) { board.dataset.html = html; animateRows(board, () => { board.innerHTML = html; }); }
  } else board.dataset.html = '';
  if (signUp) {
    // Never rebuild the form while someone is typing in it.
    if (!stage.querySelector('#jf') || busy || msg || preview !== stage.dataset.preview) {
      const name = $('#jn')?.value;
      stage.innerHTML = formHTML();
      stage.dataset.preview = preview || '';
      if (name != null && $('#jn')) $('#jn').value = name;
    }
    return;
  }
  stage.dataset.preview = '';
  const v = live?.v || 'lobby';
  // A poll that only changed the leaderboard mustn't close a dropdown someone has open.
  const qk = v === 'question' ? `${live.key}|${live.phase}|${answerMsg}|${myAns[live.key] ?? ''}` : '';
  if (qk && document.activeElement?.id === 'bsel' && stage.dataset.qk === qk) return;
  stage.dataset.qk = qk;
  stage.innerHTML = v === 'question' ? questionHTML(live) : v === 'standings' ? standingsHTML(live) : v === 'finale' ? finaleHTML(live) : v === 'drumroll' ? drumrollHTML() : v === 'info' ? infoHTML(live) : waitingHTML();
  if (v === 'question' && deadline != null) paintTimer(deadline, live.limit * 1000);
}

/* Tick the countdown; when it hits zero, lock the buttons. */
let wasUp = false;
setInterval(() => {
  if (!live || live.v !== 'question' || deadline == null || live.phase !== 'open') return;
  paintTimer(deadline, live.limit * 1000);
  const up = remainingMs(deadline) === 0;
  if (up !== wasUp) { wasUp = up; render(); }
}, 250);

function syncDeadline() {
  deadline = live && live.v === 'question' && live.endsAt ? live.endsAt - clockSkew : null;
  wasUp = deadline != null && remainingMs(deadline) === 0;
}

/* ---------- polling ---------- */
let lastV = null;
async function poll() {
  if (me) {
    try {
      const r = await fetch('/api/live', { cache: 'no-store' });
      const text = await r.text();
      const sn = Number(r.headers.get('x-now'));
      if (sn) clockSkew = sn - Date.now();
      if (text !== liveText) {
        const prevKey = live?.key;
        liveText = text;
        live = JSON.parse(text);
        if (live.key !== prevKey) answerMsg = '';
        syncDeadline();
        if (live.v === 'finale' && lastV !== 'finale') {
          // Start where the shared screen is (it began when the host pressed Reveal).
          finaleStart = Math.min(Date.now(), live.at ? live.at - clockSkew : Date.now());
          const left = finaleStart + WINNER_LANDS_MS - Date.now();
          setTimeout(confetti, Math.max(0, left));
          // When it's over, show the leaderboard beside it again.
          setTimeout(render, Math.max(0, finaleStart + PODIUM_MS - Date.now()));
        }
        lastV = live.v;
        render();
      }
    } catch (e) { /* offline for a moment: keep the last screen */ }
  }
  // Poll a little faster while a timed question is running, so nobody starts late.
  setTimeout(poll, document.hidden ? 5000 : live?.limit && live.phase === 'open' ? 1000 : 1500);
}

/* ---------- events ---------- */
stage.addEventListener('change', async (ev) => {
  if (ev.target.id !== 'jp' || !ev.target.files[0]) return;
  msg = '';
  try { file = await shrink(ev.target.files[0]); } catch (e) { file = null; msg = "Couldn't read that photo. Please pick a JPG or PNG."; }
  if (preview) URL.revokeObjectURL(preview);
  preview = file ? URL.createObjectURL(file) : null;
  render();
});

stage.addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-a]');
  if (!b) return;
  const a = b.dataset.a;
  if (a === 'edit') { editing = true; msg = ''; stage.innerHTML = ''; render(); }
  if (a === 'cancel') { editing = false; file = null; preview = null; msg = ''; render(); }
  if (a === 'copy') {
    navigator.clipboard?.writeText(personalLink()).then(() => { copied = true; render(); setTimeout(() => { copied = false; render(); }, 1500); });
  }
  if (a === 'ans') sendAnswer(b.dataset.c);
});

/* The baby-photo dropdown answers as soon as a name is picked. */
stage.addEventListener('change', (ev) => {
  if (ev.target.id === 'bsel' && ev.target.value) sendAnswer(ev.target.value);
});

async function sendAnswer(choice) {
  if (live?.v === 'question' && live.phase === 'open' && !timeUp(live)) {
    const key = live.key, before = myAns[key];
    myAns[key] = choice; answerMsg = ''; render();
    try {
      const r = await fetch('/api/answer', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: me.id, edit: me.edit, key, choice }) });
      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        throw new Error(d.error || 'Could not save your answer, try again.');
      }
      store(ANS_KEY, myAns);
    } catch (e) {
      if (before == null) delete myAns[key]; else myAns[key] = before;
      answerMsg = e.message;
      render();
    }
  }
}

stage.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  if (busy) return;
  const name = $('#jn').value.trim();
  if (!name) { msg = 'Please enter your name.'; render(); return; }
  if (!me && !file) { msg = 'Please choose a baby photo.'; render(); return; }

  const fd = new FormData();
  fd.append('name', name);
  if (file) fd.append('photo', file, 'baby.jpg');
  if (me) { fd.append('id', me.id); fd.append('edit', me.edit); }

  busy = true; msg = ''; render();
  try {
    const r = await fetch('/api/register', { method: 'POST', body: fd });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      if (r.status === 410 && me) { me = null; store(ME_KEY, null); }
      throw new Error(d.error || 'Something went wrong. Please try again.');
    }
    me = d; store(ME_KEY, me);
    editing = false; file = null; preview = null;
  } catch (e) {
    msg = e.message;
  }
  busy = false;
  render();
});

startSnow();
await claimFromHash();
render();
poll();
