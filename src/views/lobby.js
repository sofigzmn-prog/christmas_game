import { S, ui } from '../state.js';
import { $, esc } from '../lib/dom.js';
import { withPhoto } from '../photos.js';
import { refreshPlayers, removePlayer } from '../players.js';
import { api, hostKey } from '../api.js';
import { bus } from '../bus.js';
import { P_ } from '../scoring.js';
import { EMOJI, TRIVIA } from '../content.js';
import { EMOJI_N, TRIVIA_N } from '../config.js';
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

function playersPanel() {
  const n = withPhoto().length;
  const rows = S.players.slice().sort((a, b) => a.name.localeCompare(b.name)).map((p) =>
    `<div class="prow"><span class="pname">${esc(p.name)}</span>` +
    `<span class="${p.hasPhoto ? 'ok' : 'miss'}">${p.hasPhoto ? '✓ photo' : 'no photo'}</span>` +
    `<button class="btn sm ghost rm" data-a="del-player" data-id="${esc(p.id)}" aria-label="Remove ${esc(p.name)}">Remove</button></div>`
  ).join('');
  return `<div class="panel"><div class="paneltop"><h3>Players (${S.players.length})</h3>` +
    `<span class="hint">${n} of ${S.players.length} baby photos in · <button class="linkbtn" data-a="refresh">Refresh</button></span></div>` +
    (ui.syncError ? `<p class="notice">${esc(ui.syncError)}</p>` : '') +
    (rows ? `<div class="plist">${rows}</div>` : '<p class="empty">Nobody yet. Share the join link below, and register yourself too.</p>') +
    '</div>';
}

function render() {
  const clues = Math.min(EMOJI_N, EMOJI.length);
  const qs = Math.min(TRIVIA_N, TRIVIA.length);
  const run = [
    ['Before', 'Everyone registers with a name and one baby photo', 'join link'],
    ['0:00', 'Welcome and rules', '2 min'],
    ['0:02', `Round 1 · Emoji Decode · ${clues} clues`, '6 min'],
    ['0:08', 'Round 2 · Baby Photos · about 30 sec each', '8 min'],
    ['0:16', `Round 3 · Holiday Trivia · ${qs} questions`, '9 min'],
    ['0:25', 'Finale, cutest-baby vote, winner', '5 min'],
    ['Always', 'Party Bingo (3x3) runs on the side', 'bonus'],
    ['After', 'Delete everything (bottom of this page)', '1 click'],
  ].map((r) => `<li><span class="t">${r[0]}</span><span>${r[1]}</span><span class="d">${r[2]}</span></li>`).join('');

  return vhead('Lobby · host screen', 'Everyone against everyone',
    'Everyone, you included, signs up on the join page with their name and one baby photo. Photos stay anonymous until each one is revealed, so the host can play too. On the day, players shout answers in the call and you tap their names. The leaderboard updates live.') +
    '<div class="panel"><h3>Invite link</h3><p class="hint" style="margin:6px 0 10px">Post it in Slack before the party. People can open it again to change their name or photo.</p>' +
    `<div class="prow keyrow"><input type="text" readonly value="${esc(joinUrl())}" aria-label="Join link"><button class="btn sm" data-a="copy-link">${ui.notice === 'copied' ? 'Copied' : 'Copy'}</button></div></div>` +
    playersPanel() +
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
      api.check().then(() => { ui.keyOk = true; }, () => { ui.keyOk = false; }).finally(() => bus.render());
      return false;
    },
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
  /* Called every few seconds while the lobby is open, so sign-ups appear on their own. */
  poll: refreshPlayers,
};
