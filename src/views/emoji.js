import { S, ui, qkey } from '../state.js';
import { esc, shuffle } from '../lib/dom.js';
import { EMOJI, balancedPick, contentReady } from '../content.js';
import { EMOJI_N, EMOJI_SECONDS, EMOJI_MAX, EMOJI_MIN } from '../config.js';
import { speedPoints } from '../scoring.js';
import { timerHTML } from '../lib/timer.js';
import { vhead, pgrid, stepper, notice, needContent, answeredHTML, optsHTML, runReveal, scoreFromAnswers, isRevealing } from './shared.js';

const N = () => Math.min(EMOJI_N, EMOJI.length);
const step = stepper('e', 'ei', () => (S.eo || []).length);

/* Four choices: the right title plus three others, same kind (Movie/Song) first. */
function makeOptions(c) {
  const others = (sameKind) => shuffle(EMOJI.filter((x) => x.id !== c.id && (x.kind === c.kind) === sameKind).map((x) => x.answer));
  const wrong = [...new Set([...others(true), ...others(false)])].filter((a) => a !== c.answer).slice(0, 3);
  return shuffle([c.answer, ...wrong]);
}

function ensure() {
  if (!S.eo || S.eo.length !== N() || S.eo.some((id) => !EMOJI[id])) {
    S.eo = balancedPick(EMOJI, N(), (c) => c.kind);
    S.ei = 0;
    S.eopts = {};
  }
  S.eo.forEach((id) => { if (!S.eopts[id]) S.eopts[id] = makeOptions(EMOJI[id]); });
}

const cur = () => EMOJI[S.eo[S.ei]];
const keyOf = (c) => qkey('e', c.id);
const rightIdx = (c) => S.eopts[c.id].indexOf(c.answer);

const LIMIT_MS = EMOJI_SECONDS * 1000;
const started = (c) => !!S.est[keyOf(c)];

/* Start the clock on the current clue: it goes live on players' screens with a countdown. */
function start() {
  const c = cur();
  if (!c || started(c)) return false;
  S.est[keyOf(c)] = true;
  return true;
}

function reveal() {
  const c = cur();
  if (!c || !started(c) || S.rev[keyOf(c)]) return;
  runReveal(() => scoreFromAnswers(keyOf(c), 'e', c.id, (a) => a.choice === String(rightIdx(c)),
    (a) => speedPoints(a.ms, LIMIT_MS)));
}

/* Called by the host screen once the countdown has run out: lock it and score it. */
function onTimeUp(key) {
  const c = cur();
  if (c && keyOf(c) === key && !S.rev[key] && !isRevealing()) reveal();
}

const head = () => vhead('Round 1 of 3 · about 6 min', 'Emoji Decode',
  `Guess the Christmas movie, song, book or TV show from the emojis. Each clue runs for ${EMOJI_SECONDS} seconds and everyone picks A to D on their own screen. A right answer is worth ${EMOJI_MAX} points if it's instant, down to ${EMOJI_MIN} at the buzzer. When time's up the answers lock and score themselves.`);

const KIND_CHIP = { Movie: ' berry', Song: '', Book: ' gold', 'TV Show': ' gold' };

function render() {
  if (!contentReady) return needContent(head());
  ensure();
  const c = cur(), k = keyOf(c), revealed = !!S.rev[k];
  const lab = `<div class="lab mono"><span>Clue ${S.ei + 1} of ${S.eo.length}</span><span class="chip${KIND_CHIP[c.kind] ?? ''}">${esc(c.kind)}</span></div>`;
  if (!started(c)) {
    return head() +
      `<div class="sheet">${lab}<div class="ready"><div class="bigemoji" aria-hidden="true">❓❓❓</div>` +
      `<p>The clue stays hidden until you start it. Then everyone has ${EMOJI_SECONDS} seconds.</p>` +
      '<button class="btn primary" data-a="e-start">Start clue (S)</button></div></div>' +
      notice(ui.err) + step.controls({ revealed: false, nextLabel: 'Next clue', onward: 'baby', onwardLabel: 'On to Round 2' });
  }
  return head() +
    `<div class="sheet">${lab}` +
    (revealed ? '' : timerHTML(k, EMOJI_SECONDS)) +
    `<div class="bigemoji" aria-label="Emoji clue">${esc(c.emoji)}</div>` +
    optsHTML(S.eopts[c.id], rightIdx(c), revealed) + '</div>' +
    notice(ui.err) +
    step.controls({ revealed, nextLabel: 'Next clue', onward: 'baby', onwardLabel: 'On to Round 2' }) +
    `<div class="panel"><div class="paneltop"><h3>Who got it?</h3>${revealed ? '<span class="hint">Faster answers score more. Tap a name to correct it.</span>' : answeredHTML(k)}</div>` +
    (revealed ? pgrid('e', c.id, null) : '<p class="empty">Answers come in on everyone\'s screen. They lock when the timer runs out, or press Reveal to end it early.</p>') + '</div>';
}

function live() {
  if (!contentReady || !S.eo) return { v: 'info', title: 'Emoji Decode', text: 'Get ready…' };
  const c = cur(), k = keyOf(c), revealed = !!S.rev[k];
  if (!started(c)) return { v: 'info', title: `Emoji Decode · Clue ${S.ei + 1} of ${S.eo.length}`, text: `Get ready: ${EMOJI_SECONDS} seconds on the clock, and faster answers score more.` };
  return {
    v: 'question', limit: EMOJI_SECONDS, kind: 'emoji', key: k,
    round: 'Round 1 · Emoji Decode', label: `Clue ${S.ei + 1} of ${S.eo.length}`, chip: c.kind,
    prompt: c.emoji,
    options: S.eopts[c.id].map((l, i) => ({ id: String(i), label: l })),
    phase: revealed ? 'revealed' : 'open',
    correct: revealed ? [String(rightIdx(c))] : [],
    points: revealed ? S.awp.e[c.id] || {} : {},
  };
}

/* Moving on to the next clue starts its clock straight away; the first one waits for Start. */
const next = () => { const i = S.ei; step.actions['e-next'](); if (S.ei !== i) start(); };

export default {
  id: 'emoji', label: 'Emoji Decode', n: 1, render, live, onTimeUp,
  actions: { ...step.actions, 'e-next': next, 'e-start': start, 'e-reveal': () => { reveal(); return false; } },
  keys: (k) => {
    if (k === 's' || k === 'S' || k === ' ') return start();
    if (k === 'ArrowRight') { const i = S.ei; const r = step.keys(k, reveal); if (S.ei !== i) start(); return r; }
    return step.keys(k, reveal);
  },
};
