import { S, ui, qkey } from '../state.js';
import { esc, shuffle } from '../lib/dom.js';
import { EMOJI, balancedPick, contentReady } from '../content.js';
import { EMOJI_N } from '../config.js';
import { vhead, pgrid, stepper, notice, needContent, answeredHTML, optsHTML, runReveal, scoreFromAnswers } from './shared.js';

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

function reveal() {
  const c = cur();
  if (!c || S.rev[keyOf(c)]) return;
  runReveal(() => scoreFromAnswers(keyOf(c), 'e', c.id, (a) => a.choice === String(rightIdx(c))));
}

const head = () => vhead('Round 1 of 3 · about 6 min', 'Emoji Decode',
  'Guess the Christmas song or movie from the emojis. Everyone picks A to D on their own screen. Reveal locks the answers and gives +1 to everyone who got it right.');

function render() {
  if (!contentReady) return needContent(head());
  ensure();
  const c = cur(), k = keyOf(c), revealed = !!S.rev[k];
  return head() +
    `<div class="sheet"><div class="lab mono"><span>Clue ${S.ei + 1} of ${S.eo.length}</span><span class="chip${c.kind === 'Movie' ? ' berry' : ''}">${esc(c.kind)}</span></div>` +
    `<div class="bigemoji" aria-label="Emoji clue">${esc(c.emoji)}</div>` +
    optsHTML(S.eopts[c.id], rightIdx(c), revealed) + '</div>' +
    notice(ui.err) +
    step.controls({ revealed, nextLabel: 'Next clue', onward: 'baby', onwardLabel: 'On to Round 2' }) +
    `<div class="panel"><div class="paneltop"><h3>Who got it?</h3>${revealed ? '<span class="hint">Scored automatically. Tap a name to correct it.</span>' : answeredHTML(k)}</div>` +
    (revealed ? pgrid('e', c.id, null) : '<p class="empty">Answers come in on everyone\'s screen. Press Reveal when you\'re ready.</p>') + '</div>';
}

function live() {
  if (!contentReady || !S.eo) return { v: 'info', title: 'Emoji Decode', text: 'Get ready…' };
  const c = cur(), k = keyOf(c), revealed = !!S.rev[k];
  return {
    v: 'question', kind: 'emoji', key: k,
    round: 'Round 1 · Emoji Decode', label: `Clue ${S.ei + 1} of ${S.eo.length}`, chip: c.kind,
    prompt: c.emoji,
    options: S.eopts[c.id].map((l, i) => ({ id: String(i), label: l })),
    phase: revealed ? 'revealed' : 'open',
    correct: revealed ? [String(rightIdx(c))] : [],
  };
}

export default {
  id: 'emoji', label: 'Emoji Decode', n: 1, render, live,
  actions: { ...step.actions, 'e-reveal': () => { reveal(); return false; } },
  keys: (k) => step.keys(k, reveal),
};
