import { S } from '../state.js';
import { esc } from '../lib/dom.js';
import { P_, ranked } from '../scoring.js';
import { vhead } from './shared.js';

function render() {
  const s = ranked(), top = s.length ? s[0].score : 0;
  const pod = s.slice(0, 3).map((p, i) =>
    `<div class="pod p${i + 1}"><div class="medal">${['🥇', '🥈', '🥉'][i]}</div><div class="pn">${esc(p.name)}</div><div class="ps">${p.score} pts</div></div>`
  ).join('');
  const rest = s.slice(3).map((p) =>
    `<div class="rank"><span class="pos">${p.rank}</span><span class="nm">${esc(p.name)}</span><span class="pts">${p.score}</span></div>`
  ).join('');
  const w = s.filter((p) => p.score === top);
  const title = top <= 0
    ? 'No points yet'
    : w.length > 1 ? 'A tie at the top: ' + w.map((x) => esc(x.name)).join(' and ') : esc(w[0].name) + ' wins';
  const cutestNames = (S.aw.c.vote || []).map(P_).filter(Boolean).map((p) => esc(p.name));
  const cutest = cutestNames.length
    ? `<p style="margin:16px 0 0"><span class="chip gold">Cutest baby</span> ${cutestNames.join(' and ')}</p>`
    : '';
  return vhead('Finale', 'And the 2026 title goes to...', 'Read the podium out loud, then the rest of the table.') +
    '<div class="sheet"><div class="lab mono"><span>Final standings</span><span>Marketing Dept.</span></div>' +
    `<div class="wintitle">${title}</div><div class="podium">${pod}</div>${rest}${cutest}</div>` +
    '<div class="row"><button class="btn gold" data-a="confetti">Confetti</button><button class="btn" data-a="new-game">New game (reset scores)</button></div>' +
    '<div class="panel danger"><h3>Party over?</h3><p class="hint" style="margin:6px 0 12px">Deletes every player and baby photo from the server, plus this browser\'s scores. It can\'t be undone.</p><button class="btn" data-a="wipe">Delete everything</button></div>';
}

export default {
  id: 'finale', label: 'Finale', render, actions: {},
  live: () => ({ v: 'finale', cutest: (S.aw.c.vote || []).map(P_).filter(Boolean).map((p) => p.name) }),
};
