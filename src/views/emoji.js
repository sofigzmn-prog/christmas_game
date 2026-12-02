import { S } from '../state.js';
import { esc } from '../lib/dom.js';
import { EMOJI, balancedPick } from '../content.js';
import { EMOJI_N } from '../config.js';
import { vhead, pgrid, stepper } from './shared.js';

const N = Math.min(EMOJI_N, EMOJI.length);
const step = stepper('e', 'ei', 'eshown', () => (S.eo || []).length);

/* Draw a fresh, balanced set of clues if there is none (or the content changed). */
function ensure() {
  if (!S.eo || S.eo.length !== N || S.eo.some((id) => !EMOJI[id])) {
    S.eo = balancedPick(EMOJI, N, (c) => c.kind);
    S.ei = 0;
    S.eshown = false;
  }
}

function render() {
  ensure();
  const c = EMOJI[S.eo[S.ei]];
  return vhead('Round 1 of 3 · about 6 min', 'Emoji Decode',
    'Guess the Christmas song or movie from the emojis. Anyone who calls the right answer gets +1. Tap their name below, and tap again to undo.') +
    `<div class="sheet"><div class="lab mono"><span>Clue ${S.ei + 1} of ${S.eo.length}</span><span class="chip${c.kind === 'Movie' ? ' berry' : ''}">${esc(c.kind)}</span></div>` +
    `<div class="bigemoji" aria-label="Emoji clue">${esc(c.emoji)}</div>` +
    `<div class="answer${S.eshown ? ' on' : ''}">${S.eshown ? esc(c.answer) : '? ? ?'}</div></div>` +
    step.controls({ show: 'Reveal answer', hide: 'Hide answer', nextLabel: 'Next clue', onward: 'baby', onwardLabel: 'On to Round 2' }) +
    `<div class="panel"><div class="paneltop"><h3>Who got it?</h3><span class="hint">+1 each</span></div>${pgrid('e', c.id, null)}</div>`;
}

export default { id: 'emoji', label: 'Emoji Decode', n: 1, render, actions: step.actions, keys: step.keys };
