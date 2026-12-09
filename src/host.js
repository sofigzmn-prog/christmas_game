import './styles/index.css';
import { S, ui, save, resetGame, wipeLocal } from './state.js';
import { $ } from './lib/dom.js';
import { VIEWS, viewById } from './views/index.js';
import { renderBoard } from './board.js';
import { give, toggleAward, ranked, playing } from './scoring.js';
import { refreshPlayers } from './players.js';
import { clearPhotos } from './photos.js';
import { loadContent } from './content.js';
import { api, hostKey } from './api.js';
import { bus } from './bus.js';
import { confetti, startSnow } from './fx.js';
import { localDeadline, paintTimer } from './lib/timer.js';

const stage = $('#stage');

function renderNav() {
  $('#nav').innerHTML = VIEWS.filter((v) => !v.hidden).map((v) =>
    `<button data-a="go" data-v="${v.id}"${v.id === S.view ? ' aria-current="step"' : ''}>${v.n ? `<span class="n">${v.n}</span>` : ''}${v.label}</button>`
  ).join('');
}

function render() {
  // Don't wipe out something the host is typing (the host key, their name) on a background refresh.
  const typingIn = ['hostkey', 'mpname'].includes(document.activeElement?.id) ? document.activeElement.id : null;
  const typing = typingIn ? document.activeElement.value : null;
  stage.innerHTML = viewById(S.view).render();
  if (typingIn && $('#' + typingIn)) { $('#' + typingIn).value = typing; $('#' + typingIn).focus(); }
  if (ui.timer && $('#qtimer')?.dataset.key === ui.timer.key) paintTimer(ui.timer.deadline, ui.timer.limitMs);
  renderNav();
  // No scores on the side during the drumroll and the podium: they'd give the winner away.
  document.body.classList.toggle('noboard', S.view === 'drumroll' || S.view === 'finale');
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
    const snap = lastSnap, str = JSON.stringify(snap);
    if (!snap.limit || snap.phase !== 'open') ui.timer = null;
    if (str === lastSent && ui.live === 'ok') return;
    api.publish(snap)
      .then((d) => {
        lastSent = str; setLive('ok');
        // The server starts the clock the first time a timed question goes live.
        if (d.endsAt && snap === lastSnap) {
          ui.timer = { key: snap.key, deadline: localDeadline(d.endsAt, d.now), limitMs: snap.limit * 1000, fired: false };
          paintTimer(ui.timer.deadline, ui.timer.limitMs);
        }
      })
      .catch((e) => setLive(e.status === 401 ? 'key' : 'error'));
  }, 200);
}
setInterval(() => { if (ui.live !== 'ok') publishLive(); }, 10000);

/* Countdown for timed questions. When it runs out (plus a moment for the last answers
   to land), the round locks and scores the question by itself. */
setInterval(() => {
  const t = ui.timer;
  if (!t) return;
  const el = document.getElementById('qtimer');
  if (el && el.dataset.key === t.key) paintTimer(t.deadline, t.limitMs);
  if (!t.fired && Date.now() > t.deadline + 1500) {
    t.fired = true;
    viewById(S.view).onTimeUp?.(t.key);
  }
}, 250);

/* While a question is open, show how many players have answered. */
setInterval(() => {
  const l = lastSnap;
  if (!l || l.v !== 'question' || l.phase !== 'open' || ui.live !== 'ok') return;
  api.answers(l.key).then((a) => {
    ui.answered = { key: l.key, n: a.length };
    const el = document.getElementById('answered');
    if (el && el.dataset.key === l.key) el.textContent = `${a.length} of ${playing().length} answered`;
  }).catch(() => {});
}, 2000);

function go(v) {
  if (v !== S.view) viewById(S.view).onLeave?.();
  S.view = v;
  ui.err = '';
  viewById(v).onEnter?.();
  render();
  window.scrollTo?.({ top: 0 });
}

/* Actions available from any screen. An action returns false to skip the re-render. */
const globalActions = {
  go: (b) => { go(b.dataset.v); return false; },
  adjust: () => { ui.adjust = !ui.adjust; renderBoard(); return false; },
  adj: (b, id) => { give(id, +b.dataset.d); render(); return false; },
  award: (b, id) => toggleAward(b.dataset.k, b.dataset.key, id),
  confetti: () => { confetti(); return false; },
  // Leaving a round goes through the standings screen first.
  // After the last round it goes straight to the drumroll: results there would give the winner away.
  'round-end': (b) => {
    if (b.dataset.v === 'drumroll') { go('drumroll'); return false; }
    S.after = { round: b.dataset.r, next: b.dataset.v };
    go('standings');
    return false;
  },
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
