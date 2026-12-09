import { S, ui } from '../state.js';
import { esc, reduced } from '../lib/dom.js';
import { P_, ranked } from '../scoring.js';
import { confetti, crash } from '../fx.js';
import { podiumHTML, WINNER_LANDS_MS, PODIUM_MS } from '../lib/podium.js';
import { vhead } from './shared.js';

function render() {
  const s = ranked();
  const rest = s.slice(3).map((p) =>
    `<div class="rank"><span class="pos">${p.rank}</span><span class="nm">${esc(p.name)}</span><span class="pts">${p.score}</span></div>`
  ).join('');
  const cutestNames = (S.aw.c.vote || []).map(P_).filter(Boolean).map((p) => esc(p.name));
  const cutest = cutestNames.length
    ? `<p style="margin:16px 0 0"><span class="chip gold">Cutest baby</span> ${cutestNames.join(' and ')}</p>`
    : '';
  return vhead('Finale', 'And the 2026 title goes to...', 'Read the podium out loud, then the rest of the table.') +
    '<div class="sheet"><div class="lab mono"><span>Final standings</span><span>Marketing Team</span></div>' +
    podiumHTML(s, { play: ui.podium, after: rest + cutest }) + '</div>' +
    '<div class="row"><button class="btn gold" data-a="confetti">Confetti</button><button class="btn" data-a="new-game">New game (reset scores)</button></div>' +
    '<div class="panel danger"><h3>Party over?</h3><p class="hint" style="margin:6px 0 12px">Deletes every player and baby photo from the server, plus this browser\'s scores. It can\'t be undone.</p><button class="btn" data-a="wipe">Delete everything</button></div>';
}

export default {
  id: 'finale', label: 'Finale', render, actions: {},
  // Play the podium once, from the drumroll's Reveal (or from the nav).
  onEnter: () => {
    ui.podium = !reduced;
    setTimeout(() => { if (S.view === 'finale') { crash(); confetti(); } }, reduced ? 0 : WINNER_LANDS_MS);
    setTimeout(() => { ui.podium = false; }, PODIUM_MS);
  },
  live: () => ({ v: 'finale', cutest: (S.aw.c.vote || []).map(P_).filter(Boolean).map((p) => p.name) }),
};
