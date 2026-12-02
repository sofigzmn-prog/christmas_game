/* Navigation order. Each view exports { id, label, n?, render(), actions, keys? }. */
import lobby from './lobby.js';
import emoji from './emoji.js';
import baby from './baby.js';
import trivia from './trivia.js';
import finale from './finale.js';
import standings from './standings.js';

/* Party Bingo isn't here: it's a drawer available on every screen (see bingo.js). */
export const VIEWS = [lobby, emoji, baby, trivia, finale, standings]; // standings: between rounds, not in the nav
export const viewById = (id) => VIEWS.find((v) => v.id === id) || lobby;
