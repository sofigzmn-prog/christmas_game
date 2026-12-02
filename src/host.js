import './styles/index.css';
import { S, ui, save, resetGame, wipeLocal } from './state.js';
import { $ } from './lib/dom.js';
import { VIEWS, viewById } from './views/index.js';
import { renderBoard } from './board.js';
import { give, toggleAward, ranked } from './scoring.js';
import { refreshPlayers } from './players.js';
import { clearPhotos } from './photos.js';
import { loadContent } from './content.js';
import { api, hostKey } from './api.js';
import { bus } from './bus.js';
import { confetti, startSnow } from './fx.js';

const stage = $('#stage');

function renderNav() {
  $('#nav').innerHTML = VIEWS.map((v) =>
    `<button data-a="go" data-v="${v.id}"${v.id === S.view ? ' aria-current="step"' : ''}>${v.n ? `<span class="n">${v.n}</span>` : ''}${v.label}</button>`
  ).join('');
}

function render() {
  // Don't wipe out something the host is typing (e.g. the host key) on a background refresh.
  const typing = document.activeElement?.id === 'hostkey' ? document.activeElement.value : null;
  stage.innerHTML = viewById(S.view).render();
  if (typing != null && $('#hostkey')) { $('#hostkey').value = typing; $('#hostkey').focus(); }
  renderNav();
  renderBoard();
  save();
  publishLive();
}
bus.render = render;

/* ---------- what players see: published to /api/live after every change ---------- */
let lastSent = '';
let lastSnap = null;
let pubTimer = null;
function setLive(state) {
  if (ui.live !== state) { ui.live = state; renderBoard(); }
}
function publishLive() {
  clearTimeout(pubTimer);
  pubTimer = setTimeout(() => {
    const v = viewById(S.view);
    lastSnap = {
      ...(v.live ? v.live() : { v: 'info', title: v.label }),
      leaderboard: ranked().map((p) => ({ id: p.id, name: p.name, score: p.score, rank: p.rank })),
    };
    if (!hostKey.get()) return setLive('key');
    const str = JSON.stringify(lastSnap);
    if (str === lastSent && ui.live === 'ok') return;
    api.publish(lastSnap)
      .then(() => { lastSent = str; setLive('ok'); })
      .catch((e) => setLive(e.status === 401 ? 'key' : 'error'));
  }, 200);
}
setInterval(() => { if (ui.live !== 'ok') publishLive(); }, 10000);

/* While a question is open, show how many players have answered. */
setInterval(() => {
  const l = lastSnap;
  if (!l || l.v !== 'question' || l.phase !== 'open' || ui.live !== 'ok') return;
  api.answers(l.key).then((a) => {
    ui.answered = { key: l.key, n: a.length };
    const el = document.getElementById('answered');
    if (el && el.dataset.key === l.key) el.textContent = `${a.length} of ${S.players.length} answered`;
  }).catch(() => {});
}, 2000);

function go(v) {
  S.view = v;
  ui.err = '';
  viewById(v).onEnter?.();
  render();
  window.scrollTo?.({ top: 0 });
  if (v === 'finale') confetti();
}

/* Actions available from any screen. An action returns false to skip the re-render. */
const globalActions = {
  go: (b) => { go(b.dataset.v); return false; },
  adjust: () => { ui.adjust = !ui.adjust; renderBoard(); return false; },
  adj: (b, id) => { give(id, +b.dataset.d); render(); return false; },
  award: (b, id) => toggleAward(b.dataset.k, b.dataset.key, id),
  confetti: () => { confetti(); return false; },
  'new-game': () => resetGame(),
  wipe: () => {
    if (!confirm('Delete every player, baby photo and answer from the server, and all scores? This cannot be undone.')) return false;
    api.wipe()
      .then(() => { wipeLocal(); clearPhotos(); ui.syncError = ''; lastSent = ''; alert('Done. All players and photos are deleted.'); })
      .catch((e) => { alert("Couldn't delete: " + e.message + (e.status === 401 ? '\nSet the host key in the Lobby first.' : '')); })
      .finally(render);
    return false;
  },
};

document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-a]');
  if (!b) return;
  const a = b.dataset.a;
  const fn = globalActions[a] || viewById(S.view).actions?.[a];
  if (!fn) return;
  if (fn(b, b.dataset.id) !== false) render();
});

document.addEventListener('keydown', (ev) => {
  const tg = ev.target?.tagName;
  if (tg === 'INPUT' || tg === 'TEXTAREA') return;
  if (viewById(S.view).keys?.(ev.key)) render();
});

/* While the lobby is open, pick up new sign-ups every 10 seconds. */
setInterval(() => {
  const v = viewById(S.view);
  if (!v.poll || document.visibilityState !== 'visible') return;
  v.poll().then((changed) => { if (changed) render(); });
}, 10000);

startSnow();
viewById(S.view).onEnter?.();
render();
refreshPlayers().then(render);
if (hostKey.get()) {
  api.check()
    .then(() => { ui.keyOk = true; return loadContent(); }, () => { ui.keyOk = false; })
    .catch(() => {})
    .finally(render);
}
