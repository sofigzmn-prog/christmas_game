/* Navigation order. Each view exports { id, label, n?, render(), actions, keys? }. */
import lobby from './lobby.js';
import emoji from './emoji.js';
import baby from './baby.js';
import trivia from './trivia.js';
import bingo from './bingo.js';
import finale from './finale.js';

export const VIEWS = [lobby, emoji, baby, trivia, bingo, finale];
export const viewById = (id) => VIEWS.find((v) => v.id === id) || lobby;
