/* Player web app (the join link). Before the party: sign up with a name and one baby photo.
   During the party: keep it open; whatever the host shows appears here to answer. */
import './styles/index.css';
import './styles/join.css';
import './styles/player.css';
import { $, esc } from './lib/dom.js';
import { startSnow, confetti } from './fx.js';
import { NAME_MAX } from './config.js';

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
async function shrink(f) {
  const bmp = await createImageBitmap(f, { imageOrientation: 'from-image' });
  const scale = Math.min(1, 1200 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('encode'))), 'image/jpeg', 0.85));
}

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
    <h2>You're in, ${esc(me.name)}!</h2>
    <p>Your baby photo is in and hidden. During the party, keep this page open: the questions appear here and you answer here. Scores are counted automatically.</p>
    <p class="fl small">Playing on a different computer on the day?</p>
    <p class="hint dark">Open your personal link there. Keep it to yourself: it lets anyone answer as you.</p>
    <div class="linkrow"><input type="text" readonly value="${esc(personalLink())}" aria-label="Your personal game link"><button class="btn primary" type="button" data-a="copy">${copied ? 'Copied' : 'Get ready to play'}</button></div>
    <div class="row"><button class="btn ghost dark" data-a="edit">Change my name or photo</button></div>
  </div>`;
}

function questionHTML(q) {
  const mine = myAns[q.key];
  const open = q.phase === 'open';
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

  let prompt;
  if (q.kind === 'emoji') prompt = `<div class="bigemoji">${esc(q.prompt)}</div>`;
  else if (q.kind === 'baby') prompt = `<div class="polaroid small"><img src="/api/live-photo?k=${encodeURIComponent(q.key)}" alt="The baby photo on screen"></div><div class="q center">${esc(q.prompt)}</div>`;
  else prompt = `<div class="q">${esc(q.prompt)}</div>`;

  let status;
  if (open) {
    status = answerMsg ? `<p class="pstatus warn">${esc(answerMsg)}</p>`
      : mine != null ? '<p class="pstatus">Answer saved. You can change it until the host reveals.</p>'
      : `<p class="pstatus">${q.kind === 'vote' ? 'Pick your favourite (not yourself!).' : 'Pick your answer.'}</p>`;
  } else {
    const win = mine != null && correct.includes(mine);
    if (q.kind === 'vote') status = `<p class="pstatus">${correct.length ? 'Cutest baby: ' + esc(q.options.filter((o) => correct.includes(o.id)).map((o) => o.label).join(' and ')) + ' (+3)' : 'No votes came in.'}</p>`;
    else status = `<p class="pstatus ${win ? 'good' : 'bad'}">${win ? '✓ Correct! +1' : mine != null ? '✗ Not this time.' : "You didn't answer this one."}${q.note ? ' ' + esc(q.note) : ''}</p>`;
  }

  return `<div class="sheet psheet">
    <div class="lab mono"><span>${esc(q.round)} · ${esc(q.label)}</span>${q.chip ? `<span class="chip">${esc(q.chip)}</span>` : ''}</div>
    ${prompt}
    <div class="popts${many ? ' names' : ''}">${opts}</div>
    ${status}
  </div>`;
}

function finaleHTML(f) {
  const lb = f.leaderboard || [];
  const meRow = lb.find((r) => r.id === me.id);
  const top = lb.length ? lb[0].score : 0;
  const winners = lb.filter((r) => r.score === top && top > 0).map((r) => esc(r.name));
  return `<div class="sheet jdone">
    <div class="lab mono"><span>Final standings</span><span class="chip gold">🎉</span></div>
    <h2>${winners.length ? winners.join(' and ') + (winners.length > 1 ? ' win!' : ' wins!') : 'Thanks for playing!'}</h2>
    ${meRow ? `<p>You finished <strong>#${meRow.rank}</strong> with <strong>${meRow.score}</strong> points.</p>` : ''}
    ${f.cutest && f.cutest.length ? `<p><span class="chip gold">Cutest baby</span> ${esc(f.cutest.join(' and '))}</p>` : ''}
    <p>Merry Christmas from Santa's Brief Night!</p>
  </div>`;
}

function infoHTML(i) {
  return `<div class="sheet jdone"><div class="lab mono"><span>Now playing</span><span>Hosted on screen</span></div>
    <h2>${esc(i.title || 'Hang tight')}</h2><p>${esc(i.text || 'Watch the shared screen.')}</p></div>`;
}

function boardHTML() {
  const lb = live?.leaderboard || [];
  if (!lb.length) return '';
  return '<div class="hd"><h3>Leaderboard</h3></div>' + lb.map((p) =>
    `<div class="lrow${p.id === me.id ? ' me' : ''}${p.rank === 1 && p.score > 0 ? ' top1' : ''}"><span class="rk">${p.rank}</span><span class="nm">${esc(p.name)}${p.id === me.id ? ' (you)' : ''}</span><span class="sc">${p.score}</span></div>`
  ).join('');
}

/* ---------- render ---------- */
function render() {
  const signUp = !me || editing;
  const showBoard = !signUp && live && live.v !== 'lobby' && (live.leaderboard || []).length;
  layout.classList.toggle('solo', !showBoard);
  board.hidden = !showBoard;
  if (showBoard) board.innerHTML = boardHTML();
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
  stage.innerHTML = v === 'question' ? questionHTML(live) : v === 'finale' ? finaleHTML(live) : v === 'info' ? infoHTML(live) : waitingHTML();
}

/* ---------- polling ---------- */
let lastV = null;
async function poll() {
  if (me) {
    try {
      const r = await fetch('/api/live', { cache: 'no-store' });
      const text = await r.text();
      if (text !== liveText) {
        const prevKey = live?.key;
        liveText = text;
        live = JSON.parse(text);
        if (live.key !== prevKey) answerMsg = '';
        if (live.v === 'finale' && lastV !== 'finale') confetti();
        lastV = live.v;
        render();
      }
    } catch (e) { /* offline for a moment: keep the last screen */ }
  }
  setTimeout(poll, document.hidden ? 5000 : 1500);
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
  if (a === 'ans' && live?.v === 'question' && live.phase === 'open') {
    const key = live.key, choice = b.dataset.c, before = myAns[key];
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
});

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
      if (r.status === 403 && me) { me = null; store(ME_KEY, null); }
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
