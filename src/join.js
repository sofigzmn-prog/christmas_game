/* Player join page: name + one baby photo. Each person's photo stays secret until Round 2. */
import './styles/index.css';
import './styles/join.css';
import { $, esc } from './lib/dom.js';
import { startSnow } from './fx.js';
import { NAME_MAX } from './config.js';

const ME_KEY = 'sbn-me';
const root = $('#join');
let me = null; // { id, edit, name } once registered on this device
let preview = null; // object URL of the picked photo (own phone only)
let busy = false;
let msg = '';
let editing = false;

try { me = JSON.parse(localStorage.getItem(ME_KEY) || 'null'); } catch (e) { me = null; }
const saveMe = () => { try { localStorage.setItem(ME_KEY, JSON.stringify(me)); } catch (e) { /* ignore */ } };

/* Shrink to max 1200px JPEG in the browser: fast uploads, EXIF rotation applied, no metadata. */
async function shrink(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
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
      ${preview ? `<img src="${preview}" alt="Your chosen photo">` : '<span>Tap to choose a photo</span>'}
    </label>
    <input id="jp" type="file" accept="image/*" hidden>
    ${msg ? `<p class="jmsg" role="alert">${esc(msg)}</p>` : ''}
    <div class="row"><button class="btn primary" type="submit"${busy ? ' disabled' : ''}>${busy ? 'Uploading…' : updating ? 'Save changes' : "I'm in"}</button>
    ${updating ? '<button class="btn ghost dark" type="button" data-a="cancel">Cancel</button>' : ''}</div>
  </form>`;
}

function doneHTML() {
  return `<div class="sheet jdone">
    <div class="lab mono"><span>You're registered</span><span class="chip gold">✓</span></div>
    <h2>See you at the party, ${esc(me.name)}!</h2>
    <p>Your baby photo is in and hidden. On the day, just join the call. The host runs the game on screen.</p>
    <div class="row"><button class="btn dark" data-a="edit">Change my name or photo</button></div>
  </div>`;
}

function render() {
  root.innerHTML = me && !editing ? doneHTML() : formHTML();
}

let file = null;

root.addEventListener('change', async (ev) => {
  if (ev.target.id !== 'jp' || !ev.target.files[0]) return;
  const name = $('#jn')?.value || '';
  msg = '';
  try {
    file = await shrink(ev.target.files[0]);
  } catch (e) {
    file = null;
    msg = "Couldn't read that photo. Please pick a JPG or PNG.";
  }
  if (preview) URL.revokeObjectURL(preview);
  preview = file ? URL.createObjectURL(file) : null;
  render();
  if ($('#jn')) $('#jn').value = name;
});

root.addEventListener('click', (ev) => {
  const a = ev.target.closest('[data-a]')?.dataset.a;
  if (a === 'edit') { editing = true; msg = ''; render(); }
  if (a === 'cancel') { editing = false; file = null; preview = null; msg = ''; render(); }
});

root.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  if (busy) return;
  const name = $('#jn').value.trim();
  if (!name) { msg = 'Please enter your name.'; render(); return; }
  if (!me && !file) { msg = 'Please choose a baby photo.'; render(); $('#jn').value = name; return; }

  const fd = new FormData();
  fd.append('name', name);
  if (file) fd.append('photo', file, 'baby.jpg');
  if (me) { fd.append('id', me.id); fd.append('edit', me.edit); }

  busy = true; msg = ''; render(); $('#jn').value = name;
  try {
    const r = await fetch('/api/register', { method: 'POST', body: fd });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      if (r.status === 403 && me) { me = null; saveMe(); }
      throw new Error(d.error || 'Something went wrong. Please try again.');
    }
    me = d; saveMe();
    editing = false; file = null; preview = null;
  } catch (e) {
    msg = e.message;
  }
  busy = false;
  render();
  if (msg && $('#jn')) $('#jn').value = name;
});

startSnow();
render();
