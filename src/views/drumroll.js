/* After the last trivia question: a drumroll before the final scores. The host clicks
   Reveal when the room is ready, which opens the podium. */
import { S, ui } from '../state.js';
import { startDrumroll, stopDrumroll } from '../fx.js';

function render() {
  return '<div class="drumstage">' +
    '<div class="mono">The finale</div>' +
    '<div class="drum" aria-hidden="true">🥁</div>' +
    '<h2>Drumroll, please…</h2>' +
    '<p>Three rounds, every point counted. Who takes the 2026 title?</p>' +
    '<button class="btn gold big" data-a="go" data-v="finale">Reveal final score</button>' +
    `<div class="row"><button class="btn sm ghost" data-a="drum-sound">${ui.drumMuted ? '🔇 Sound off' : '🔊 Sound on'}</button>` +
    '<button class="btn sm ghost" data-a="go" data-v="trivia">Back to Holiday Trivia</button></div>' +
    '</div>';
}

export default {
  id: 'drumroll', label: 'Drumroll', hidden: true, render,
  live: () => ({ v: 'drumroll' }),
  onEnter: () => { if (!ui.drumMuted) startDrumroll(); },
  onLeave: () => stopDrumroll(),
  actions: {
    'drum-sound': () => { ui.drumMuted = !ui.drumMuted; if (ui.drumMuted) stopDrumroll(); else if (S.view === 'drumroll') startDrumroll(); },
  },
};
