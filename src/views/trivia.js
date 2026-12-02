import { S, ui, qkey } from '../state.js';
import { esc } from '../lib/dom.js';
import { TRIVIA, balancedPick, contentReady } from '../content.js';
import { TRIVIA_N } from '../config.js';
import { vhead, pgrid, stepper, notice, needContent, answeredHTML, optsHTML, runReveal, scoreFromAnswers } from './shared.js';

const N = () => Math.min(TRIVIA_N, TRIVIA.length);
const step = stepper('t', 'ti', () => (S.to || []).length);

function ensure() {
  if (!S.to || S.to.length !== N() || S.to.some((id) => !TRIVIA[id])) {
    S.to = balancedPick(TRIVIA, N(), (q) => q.category);
    S.ti = 0;
  }
}

const cur = () => TRIVIA[S.to[S.ti]];
const keyOf = (q) => qkey('t', q.id);

function reveal() {
  const q = cur();
  if (!q || S.rev[keyOf(q)]) return;
  runReveal(() => scoreFromAnswers(keyOf(q), 't', q.id, (a) => a.choice === String(q.a)));
}

const head = () => vhead('Round 3 of 3 · about 9 min', 'Holiday Trivia',
  'Festive pop culture and traditions from around the world. Everyone answers on their own screen. Reveal locks the answers and gives +1 to everyone who got it right.');

function render() {
  if (!contentReady) return needContent(head());
  ensure();
  const q = cur(), k = keyOf(q), revealed = !!S.rev[k];
  return head() +
    `<div class="sheet"><div class="lab mono"><span>Question ${S.ti + 1} of ${S.to.length}</span><span class="chip${q.category === 'Pop culture' ? ' berry' : ''}">${esc(q.category)}</span></div>` +
    `<div class="q">${esc(q.question)}</div>${optsHTML(q.options, q.a, revealed)}` +
    (revealed && q.note ? `<div class="qnote">${esc(q.note)}</div>` : '') + '</div>' +
    notice(ui.err) +
    step.controls({ revealed, nextLabel: 'Next question', onward: 'finale', onwardLabel: 'To the finale' }) +
    `<div class="panel"><div class="paneltop"><h3>Who got it right?</h3>${revealed ? '<span class="hint">Scored automatically. Tap a name to correct it.</span>' : answeredHTML(k)}</div>` +
    (revealed ? pgrid('t', q.id, null) : '<p class="empty">Answers come in on everyone\'s screen. Press Reveal when you\'re ready.</p>') + '</div>';
}

function live() {
  if (!contentReady || !S.to) return { v: 'info', title: 'Holiday Trivia', text: 'Get ready…' };
  const q = cur(), k = keyOf(q), revealed = !!S.rev[k];
  return {
    v: 'question', kind: 'trivia', key: k,
    round: 'Round 3 · Holiday Trivia', label: `Question ${S.ti + 1} of ${S.to.length}`, chip: q.category,
    prompt: q.question,
    options: q.options.map((l, i) => ({ id: String(i), label: l })),
    phase: revealed ? 'revealed' : 'open',
    correct: revealed ? [String(q.a)] : [],
    note: revealed ? q.note || '' : '',
  };
}

export default {
  id: 'trivia', label: 'Holiday Trivia', n: 3, render, live,
  actions: { ...step.actions, 't-reveal': () => { reveal(); return false; } },
  keys: (k) => step.keys(k, reveal),
};
