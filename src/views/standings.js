/* Between rounds: the results of the round that just ended, shown on the host screen and on
   every player's screen. Rows open in the order and scores from before the round; then
   whoever scored lights up, their points count up, and everyone slides into the new order. */
import { S, ui } from '../state.js';
import { esc } from '../lib/dom.js';
import { ranked, movement } from '../scoring.js';
import { rowHTML, animateRows } from '../lib/leader.js';
import { bus } from '../bus.js';

const ROUND_N = { emoji: 1, baby: 2, trivia: 3 };
const LABEL = { emoji: 'Emoji Decode', baby: 'Baby Photos', trivia: 'Holiday Trivia' };
const NEXT_LABEL = { baby: 'On to Round 2: Baby Photos', trivia: 'On to Round 3: Holiday Trivia', finale: 'On to the finale' };
const OPEN_MS = 900; // how long the old scores stay up before they change

export const roundTitle = (round) => (ROUND_N[round] ? `Round ${ROUND_N[round]}` : 'Round results');

/* Everyone now, with what they had before the round (if this round scored anything). */
function rows() {
  const same = S.base?.round === S.after?.round;
  return ranked().map((p) => ({ id: p.id, name: p.name, score: p.score, rank: p.rank, mv: same ? movement(p) : null }));
}

/* The opening frame: the order, ranks and scores from before the round. */
export function beforeRows(list) {
  return list
    .map((p) => (p.mv ? { ...p, rank: p.rank + p.mv.move, score: p.score - p.mv.gain } : p))
    .sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name));
}

/* One line on the round's biggest climber and top scorer(s). */
export function highlights(list) {
  const withMv = list.filter((p) => p.mv);
  const climb = withMv.filter((p) => p.mv.move > 0).sort((a, b) => b.mv.move - a.mv.move || b.mv.gain - a.mv.gain)[0];
  const topGain = Math.max(0, ...withMv.map((p) => p.mv.gain));
  const best = topGain > 0 ? withMv.filter((p) => p.mv.gain === topGain) : [];
  const bits = [];
  if (climb) bits.push(`Biggest climb: <strong>${esc(climb.name)}</strong>`);
  if (best.length) bits.push(`Most points this round: ${best.map((p) => `<strong>${esc(p.name)}</strong>`).join(' and ')}`);
  return bits.length ? `<p class="shl">${bits.join(' · ')}</p>` : '';
}

function render() {
  const a = S.after || { round: 'emoji', next: 'baby' };
  const list = rows();
  const shown = ui.stAnim ? beforeRows(list) : list;
  return `<div class="vhead"><h2>${roundTitle(a.round)}</h2><p class="vsub">Results</p></div>` +
    `<div class="panel standings">${highlights(list)}<div class="slist">${shown.map((p) => rowHTML(p, { cls: 'srow' })).join('')}</div></div>` +
    `<div class="row"><button class="btn" data-a="go" data-v="${esc(a.round)}">Back to ${esc(LABEL[a.round] || 'the round')}</button>` +
    `<button class="btn gold" data-a="go" data-v="${esc(a.next)}">${esc(NEXT_LABEL[a.next] || 'Next')}</button></div>`;
}

function live() {
  const a = S.after || { round: 'emoji', next: 'baby' };
  const list = rows();
  return {
    v: 'standings', key: `${S.gid}-st-${a.round}`, title: roundTitle(a.round),
    rows: list, before: beforeRows(list).map((p) => ({ id: p.id, rank: p.rank, score: p.score })),
  };
}

export default {
  id: 'standings', label: 'Standings', hidden: true, render, live, actions: {},
  // Open on the old scores, then count up and slide everyone into place.
  onEnter: () => {
    ui.stAnim = true;
    setTimeout(() => {
      ui.stAnim = false;
      if (S.view === 'standings') animateRows(document.getElementById('stage'), () => bus.render());
    }, OPEN_MS);
  },
};
