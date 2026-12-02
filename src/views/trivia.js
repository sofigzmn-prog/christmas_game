import { S } from '../state.js';
import { esc } from '../lib/dom.js';
import { TRIVIA, balancedPick } from '../content.js';
import { TRIVIA_N } from '../config.js';
import { vhead, pgrid, stepper } from './shared.js';

const N = Math.min(TRIVIA_N, TRIVIA.length);
const L = ['A', 'B', 'C', 'D'];
const step = stepper('t', 'ti', 'tshown', () => (S.to || []).length);

function ensure() {
  if (!S.to || S.to.length !== N || S.to.some((id) => !TRIVIA[id])) {
    S.to = balancedPick(TRIVIA, N, (q) => q.category);
    S.ti = 0;
    S.tshown = false;
  }
}

function render() {
  ensure();
  const q = TRIVIA[S.to[S.ti]];
  const opts = q.options.map((t, i) =>
    `<div class="opt${S.tshown ? (i === q.a ? ' right' : ' dim') : ''}"><span class="ol">${L[i]}</span><span>${esc(t)}</span></div>`
  ).join('');
  return vhead('Round 3 of 3 · about 9 min', 'Holiday Trivia',
    'Festive pop culture and traditions from around the world. Read the question, let everyone answer A to D in the chat, then reveal. Tap each player who got it right for +1.') +
    `<div class="sheet"><div class="lab mono"><span>Question ${S.ti + 1} of ${S.to.length}</span><span class="chip${q.category === 'Pop culture' ? ' berry' : ''}">${esc(q.category)}</span></div>` +
    `<div class="q">${esc(q.question)}</div><div class="opts">${opts}</div>` +
    (S.tshown && q.note ? `<div class="qnote">${esc(q.note)}</div>` : '') + '</div>' +
    step.controls({ show: 'Reveal answer', hide: 'Hide answer', nextLabel: 'Next question', onward: 'finale', onwardLabel: 'To the finale' }) +
    `<div class="panel"><div class="paneltop"><h3>Who got it right?</h3><span class="hint">+1 each</span></div>${pgrid('t', q.id, null)}</div>`;
}

export default { id: 'trivia', label: 'Holiday Trivia', n: 3, render, actions: step.actions, keys: step.keys };
