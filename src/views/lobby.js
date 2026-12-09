import { S, ui } from '../state.js';
import { $, esc } from '../lib/dom.js';
import { withPhoto } from '../photos.js';
import { refreshPlayers, removePlayer } from '../players.js';
import { api, hostKey } from '../api.js';
import { bus } from '../bus.js';
import { P_, playing } from '../scoring.js';
import { loadContent } from '../content.js';
import { EMOJI_N, TRIVIA_N, NAME_MAX, HOST_PHOTO_STORAGE } from '../config.js';
import { shrink } from '../lib/image.js';
import { vhead } from './shared.js';

const joinUrl = () => location.origin + '/';

function keyPanel() {
  const status = ui.keyOk === true
    ? '<span class="chip gold">Host key OK</span>'
    : ui.keyOk === false ? '<span class="chip berry">Wrong key</span>' : '';
  return `<div class="panel"><div class="paneltop"><h3>Host key</h3>${status}</div>` +
    '<p class="hint" style="margin:6px 0 10px">The HOST_KEY you set in Netlify. It unlocks the photo round on this browser. Players never need it.</p>' +
    `<div class="prow keyrow"><input type="password" id="hostkey" autocomplete="off" aria-label="Host key" value="${esc(hostKey.get())}"><button class="btn sm" data-a="save-key">Save</button></div></div>`;
}

/* ---------- the host's own baby photo ----------
   The host isn't playing, but their baby photo can still be in Round 2 (and the cutest-baby
   vote). It's added here rather than on the join page, so players never see the option. */
const mine = {
  get() { try { return JSON.parse(localStorage.getItem(HOST_PHOTO_STORAGE) || 'null'); } catch (e) { return null; } },
  set(v) { try { localStorage.setItem(HOST_PHOTO_STORAGE, JSON.stringify(v)); } catch (e) { /* ignore */ } },
};
let mp = { name: '', file: null, busy: false, msg: '', open: false };

document.addEventListener('input', (ev) => { if (ev.target.id === 'mpname') mp.name = ev.target.value; });
document.addEventListener('change', async (ev) => {
  if (ev.target.id !== 'mpfile' || !ev.target.files[0]) return;
  try { mp.file = await shrink(ev.target.files[0]); mp.msg = ''; } catch (e) { mp.file = null; mp.msg = "Couldn't read that photo. Please pick a JPG or PNG."; }
  bus.render();
});

function myPhotoPanel() {
  const me = S.players.find((p) => p.photoOnly);
  const head = '<div class="paneltop"><h3>Your baby photo</h3><span class="hint">Only on this screen</span></div>';
  const note = '<p class="hint" style="margin:6px 0 12px">Not playing, but want your baby in Round 2? Add it here. Everyone can guess it and vote for it as the cutest baby, but you don\'t answer questions or appear on the leaderboard.</p>';
  if (!hostKey.get()) return `<div class="panel">${head}${note}<p class="empty">Set the host key below first.</p></div>`;
  const msg = mp.msg ? `<p class="notice">${esc(mp.msg)}</p>` : '';
  const pick = `<label class="btn sm" for="mpfile">${mp.file ? '✓ Photo chosen' : 'Choose photo'}</label><input id="mpfile" type="file" accept="image/*" hidden>`;
  if (me && !mp.open) {
    return `<div class="panel">${head}<p style="margin:8px 0 12px">✓ <strong>${esc(me.name)}</strong>'s baby photo is in the game.</p>` +
      `<div class="row"><button class="btn sm" data-a="mp-open">Change name or photo</button>` +
      `<button class="btn sm ghost" data-a="del-player" data-id="${esc(me.id)}">Remove it</button></div></div>`;
  }
  const name = mp.name || me?.name || '';
  return `<div class="panel">${head}${note}` +
    `<div class="prow mprow"><input type="text" id="mpname" maxlength="${NAME_MAX}" placeholder="Your name, as the team knows you" aria-label="Your name" value="${esc(name)}">${pick}` +
    `<button class="btn sm primary" data-a="mp-save"${mp.busy ? ' disabled' : ''}>${mp.busy ? 'Uploading…' : me ? 'Save' : 'Add my photo'}</button></div>` +
    (me ? '<div class="row" style="margin-top:10px"><button class="btn sm ghost" data-a="mp-cancel">Cancel</button></div>' : '') + msg + '</div>';
}

async function saveMyPhoto() {
  const me = S.players.find((p) => p.photoOnly);
  const name = (mp.name || me?.name || '').trim();
  if (!name) { mp.msg = 'Please enter your name.'; return bus.render(); }
  if (!me && !mp.file) { mp.msg = 'Please choose a baby photo.'; return bus.render(); }
  const saved = mine.get();
  const fd = new FormData();
  fd.append('name', name);
  if (mp.file) fd.append('photo', mp.file, 'baby.jpg');
  if (me && saved?.id === me.id) { fd.append('id', saved.id); fd.append('edit', saved.edit); }
  else if (me) { mp.msg = 'This photo was added from another browser. Remove it, then add it again here.'; return bus.render(); }
  mp.busy = true; mp.msg = ''; bus.render();
  try {
    const d = await api.hostPhoto(fd);
    mine.set({ id: d.id, edit: d.edit });
    mp = { name: '', file: null, busy: false, msg: '', open: false };
    await refreshPlayers();
  } catch (e) {
    mp.busy = false;
    mp.msg = e.message;
  }
  bus.render();
}

function playersPanel() {
  const n = withPhoto().length;
  const rows = S.players.slice().sort((a, b) => a.name.localeCompare(b.name)).map((p) =>
    `<div class="prow"><span class="pname">${esc(p.name)}</span>` +
    `<span class="${p.hasPhoto ? 'ok' : 'miss'}">${p.hasPhoto ? (p.photoOnly ? '✓ your photo, not playing' : '✓ photo') : 'no photo'}</span>` +
    `<button class="btn sm ghost rm" data-a="del-player" data-id="${esc(p.id)}" aria-label="Remove ${esc(p.name)}">Remove</button></div>`
  ).join('');
  return `<div class="panel"><div class="paneltop"><h3>Players (${playing().length})</h3>` +
    `<span class="hint">${n} of ${S.players.length} baby photos in · <button class="linkbtn" data-a="refresh">Refresh</button></span></div>` +
    (ui.syncError ? `<p class="notice">${esc(ui.syncError)}</p>` : '') +
    (rows ? `<div class="plist">${rows}</div>` : '<p class="empty">Nobody yet. Share the join link below, and register yourself too.</p>') +
    '</div>';
}

function render() {
  const clues = EMOJI_N;
  const qs = TRIVIA_N;
  const run = [
    ['Before', 'Everyone registers with a name and one baby photo', 'join link'],
    ['0:00', 'Welcome. Everyone opens the join link and keeps it open', '2 min'],
    ['0:02', `Round 1 · Emoji Decode · ${clues} clues`, '8 min'],
    ['0:10', 'Round 2 · Baby Photos · one photo each', '8 min'],
    ['0:18', `Round 3 · Holiday Trivia · ${qs} questions`, '9 min'],
    ['0:27', 'Finale, cutest-baby vote, winner', '5 min'],
    ['After', 'Delete everything (bottom of this page)', '1 click'],
  ].map((r) => `<li><span class="t">${r[0]}</span><span>${r[1]}</span><span class="d">${r[2]}</span></li>`).join('');

  return vhead('Lobby · host screen', 'Everyone against everyone',
    'Everyone, you included, signs up at the join link with their name and one baby photo, and keeps that page open during the game. Questions appear on their screen, they answer there, and Reveal scores everyone automatically. You share this screen in the call. To play yourself, open the join link in another tab or on your phone.') +
    '<div class="panel"><h3>Invite link</h3><p class="hint" style="margin:6px 0 10px">Post it in Slack before the party. It is also where everyone plays on the day, on a laptop or a phone.</p>' +
    `<div class="prow keyrow"><input type="text" readonly value="${esc(joinUrl())}" aria-label="Join link"><button class="btn sm" data-a="copy-link">${ui.notice === 'copied' ? 'Copied' : 'Copy'}</button></div></div>` +
    playersPanel() +
    myPhotoPanel() +
    keyPanel() +
    `<div class="panel"><h3>Run of show</h3><ol class="run">${run}</ol></div>` +
    '<div class="row"><button class="btn primary" data-a="go" data-v="emoji">Start Round 1</button><button class="btn ghost" data-a="new-game">Reset scores</button></div>' +
    '<div class="panel danger"><h3>After the party</h3><p class="hint" style="margin:6px 0 12px">Deletes every player and baby photo from the server, plus this browser\'s scores. It can\'t be undone.</p>' +
    '<button class="btn" data-a="wipe">Delete everything</button></div>';
}

export default {
  id: 'lobby',
  label: 'Lobby',
  render,
  actions: {
    refresh: () => { refreshPlayers().then(() => bus.render()); return false; },
    'copy-link': () => {
      navigator.clipboard?.writeText(joinUrl()).then(() => {
        ui.notice = 'copied'; bus.render();
        setTimeout(() => { ui.notice = ''; bus.render(); }, 1500);
      });
      return false;
    },
    'save-key': () => {
      hostKey.set($('#hostkey').value.trim());
      api.check()
        .then(() => { ui.keyOk = true; return loadContent(); }, () => { ui.keyOk = false; })
        .catch(() => {})
        .finally(() => bus.render());
      return false;
    },
    'mp-open': () => { mp.open = true; },
    'mp-cancel': () => { mp = { name: '', file: null, busy: false, msg: '', open: false }; },
    'mp-save': () => { saveMyPhoto(); return false; },
    'del-player': (b, id) => {
      const p = P_(id);
      if (!p || !confirm(`Remove ${p.name} and their baby photo? They can sign up again with the link.`)) return false;
      api.removePlayer(id)
        .then(() => { removePlayer(id); ui.syncError = ''; })
        .catch((e) => { ui.syncError = "Couldn't remove: " + e.message; })
        .finally(() => bus.render());
      return false;
    },
  },
  live: () => ({ v: 'lobby' }),
  /* Called every few seconds while the lobby is open, so sign-ups appear on their own. */
  poll: refreshPlayers,
};
