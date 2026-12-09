/* Between rounds: the standings after the round that just ended, shown on the host screen
   and on every player's screen. Rows start in the order they were in before the round,
   then slide into the new order, with ▲▼ and the points each person won. */
import { S, ui } from '../state.js';
import { esc } from '../lib/dom.js';
import { ranked, movement } from '../scoring.js';
import { moveHTML, flip } from '../lib/leader.js';
import { bus } from '../bus.js';
import { vhead } from './shared.js';

const LABEL = { emoji: 'Emoji Decode', baby: 'Baby Photos', trivia: 'Holiday Trivia' };
const NEXT_LABEL = { baby: 'On to Round 2: Baby Photos', trivia: 'On to Round 3: Holiday Trivia', finale: 'On to the finale' };

/* Everyone with their movement over the round that just ended. */
function rows() {
  const same = S.base?.round === S.after?.round;
  return ranked().map((p) => ({ id: p.id, name: p.name, score: p.score, rank: p.rank, mv: same ? movement(p) : null }));
}

/* Order everyone was in before the round, for the opening frame of the slide. */
const beforeOrder = (list) => list.slice().sort((a, b) =>
  (S.base?.rank[a.id] ?? 999) - (S.base?.rank[b.id] ?? 999) || a.name.localeCompare(b.name));

/* Shared row markup (the player app builds the same rows from the live payload). */
export function standingsRows(list, meId) {
  return list.map((p) =>
    `<div class="lrow srow${p.id === meId ? ' me' : ''}${p.rank === 1 && p.score > 0 ? ' top1' : ''}" data-pid="${esc(p.id)}"><span class="rk">${p.rank}</span><span class="nm">${esc(p.name)}${p.id === meId ? ' (you)' : ''}</span>${moveHTML(p.mv)}<span class="sc">${p.score}</span></div>`
  ).join('');
}

/* One line on the round's biggest climber and top scorer. */
export function highlights(list) {
  const withMv = list.filter((p) => p.mv);
  const climb = withMv.filter((p) => p.mv.move > 0).sort((a, b) => b.mv.move - a.mv.move || b.mv.gain - a.mv.gain)[0];
  const best = withMv.filter((p) => p.mv.gain > 0).sort((a, b) => b.mv.gain - a.mv.gain)[0];
  const bits = [];
  if (climb) bits.push(`Biggest climb: <strong>${esc(climb.name)}</strong> ▲${climb.mv.move}`);
  if (best) bits.push(`Most points this round: <strong>${esc(best.name)}</strong> +${best.mv.gain}`);
  return bits.length ? `<p class="shl">${bits.join(' · ')}</p>` : '';
}

function render() {
  const a = S.after || { round: 'emoji', next: 'baby' };
  const list = rows();
  const shown = ui.stAnim ? beforeOrder(list) : list;
  return vhead('Round results', `Standings after ${esc(LABEL[a.round] || 'the round')}`,
    'Read out who climbed and who slipped. Everyone sees this on their own screen too.') +
    `<div class="panel standings">${highlights(list)}<div class="slist">${standingsRows(shown)}</div></div>` +
    `<div class="row"><button class="btn" data-a="go" data-v="${esc(a.round)}">Back to ${esc(LABEL[a.round] || 'the round')}</button>` +
    `<button class="btn gold" data-a="go" data-v="${esc(a.next)}">${esc(NEXT_LABEL[a.next] || 'Next')}</button></div>`;
}

function live() {
  const a = S.after || { round: 'emoji', next: 'baby' };
  const list = rows();
  return {
    v: 'standings', key: `${S.gid}-st-${a.round}`, title: `Standings after ${LABEL[a.round] || 'the round'}`,
    rows: list, before: beforeOrder(list).map((p) => p.id),
  };
}

export default {
  id: 'standings', label: 'Standings', hidden: true, render, live, actions: {},
  // Open in the old order, then slide everyone into place.
  onEnter: () => {
    ui.stAnim = true;
    setTimeout(() => {
      ui.stAnim = false;
      if (S.view === 'standings') flip(document.getElementById('stage'), () => bus.render());
    }, 1200);
  },
};
