import { S, ui, qkey } from '../state.js';
import { esc } from '../lib/dom.js';
import { TRIVIA, balancedPick, contentReady } from '../content.js';
import { TRIVIA_N, TRIVIA_SECONDS, TRIVIA_MAX, TRIVIA_MIN } from '../config.js';
import { speedPoints } from '../scoring.js';
import { timerHTML } from '../lib/timer.js';
import { vhead, pgrid, stepper, notice, needContent, answeredHTML, optsHTML, runReveal, scoreFromAnswers, isRevealing } from './shared.js';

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

const LIMIT_MS = TRIVIA_SECONDS * 1000;
const started = (q) => !!S.est[keyOf(q)];

/* Start the clock on the current question: it goes live on players' screens with a countdown. */
function start() {
  const q = cur();
  if (!q || started(q)) return false;
  S.est[keyOf(q)] = true;
  return true;
}

function reveal() {
  const q = cur();
  if (!q || !started(q) || S.rev[keyOf(q)]) return;
  runReveal(() => scoreFromAnswers(keyOf(q), 't', q.id, (a) => a.choice === String(q.a),
    (a) => speedPoints(a.ms, LIMIT_MS, TRIVIA_MAX, TRIVIA_MIN)));
}

/* Called by the host screen once the countdown has run out: lock it and score it. */
function onTimeUp(key) {
  const q = cur();
  if (q && keyOf(q) === key && !S.rev[key] && !isRevealing()) reveal();
}

const head = () => vhead('Round 3 of 3 · about 9 min', 'Holiday Trivia',
  `Festive pop culture and traditions from around the world. Each question runs for ${TRIVIA_SECONDS} seconds and everyone answers on their own screen. A right answer is worth ${TRIVIA_MAX} points if it's instant, down to ${TRIVIA_MIN} at the buzzer. When time's up the answers lock and score themselves.`);

function render() {
  if (!contentReady) return needContent(head());
  ensure();
  const q = cur(), k = keyOf(q), revealed = !!S.rev[k];
  const lab = `<div class="lab mono"><span>Question ${S.ti + 1} of ${S.to.length}</span><span class="chip${q.category === 'Pop culture' ? ' berry' : ''}">${esc(q.category)}</span></div>`;
  if (!started(q)) {
    return head() +
      `<div class="sheet">${lab}<div class="ready"><div class="bigemoji" aria-hidden="true">❓</div>` +
      `<p>The question stays hidden until you start it. Then everyone has ${TRIVIA_SECONDS} seconds.</p>` +
      '<button class="btn primary" data-a="t-start">Start question (S)</button></div></div>' +
      notice(ui.err) + step.controls({ revealed: false, nextLabel: 'Next question', onward: 'drumroll', onwardLabel: 'To the finale' });
  }
  return head() +
    `<div class="sheet">${lab}` +
    (revealed ? '' : timerHTML(k, TRIVIA_SECONDS)) +
    `<div class="q">${esc(q.question)}</div>${optsHTML(q.options, q.a, revealed)}` +
    (revealed && q.note ? `<div class="qnote">${esc(q.note)}</div>` : '') + '</div>' +
    notice(ui.err) +
    step.controls({ revealed, nextLabel: 'Next question', onward: 'drumroll', onwardLabel: 'To the finale' }) +
    `<div class="panel"><div class="paneltop"><h3>Who got it right?</h3>${revealed ? '<span class="hint">Faster answers score more. Tap a name to correct it.</span>' : answeredHTML(k)}</div>` +
    (revealed ? pgrid('t', q.id, null) : '<p class="empty">Answers come in on everyone\'s screen. They lock when the timer runs out, or press Reveal to end it early.</p>') + '</div>';
}

function live() {
  if (!contentReady || !S.to) return { v: 'info', title: 'Holiday Trivia', text: 'Get ready…' };
  const q = cur(), k = keyOf(q), revealed = !!S.rev[k];
  if (!started(q)) return { v: 'info', title: `Holiday Trivia · Question ${S.ti + 1} of ${S.to.length}`, text: `Get ready: ${TRIVIA_SECONDS} seconds on the clock, and faster answers score more.` };
  return {
    v: 'question', kind: 'trivia', key: k, limit: TRIVIA_SECONDS,
    round: 'Round 3 · Holiday Trivia', label: `Question ${S.ti + 1} of ${S.to.length}`, chip: q.category,
    prompt: q.question,
    options: q.options.map((l, i) => ({ id: String(i), label: l })),
    phase: revealed ? 'revealed' : 'open',
    correct: revealed ? [String(q.a)] : [],
    note: revealed ? q.note || '' : '',
    points: revealed ? S.awp.t[q.id] || {} : {},
  };
}

/* Moving on to the next question starts its clock straight away; the first one waits for Start. */
const next = () => { const i = S.ti; step.actions['t-next'](); if (S.ti !== i) start(); };

export default {
  id: 'trivia', label: 'Holiday Trivia', n: 3, render, live, onTimeUp,
  actions: { ...step.actions, 't-next': next, 't-start': start, 't-reveal': () => { reveal(); return false; } },
  keys: (k) => {
    if (k === 's' || k === 'S' || k === ' ') return start();
    if (k === 'ArrowRight') { const i = S.ti; const r = step.keys(k, reveal); if (S.ti !== i) start(); return r; }
    return step.keys(k, reveal);
  },
};
