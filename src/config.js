import game from './content/game.json';

/* Bump the suffix if the saved-state shape ever changes incompatibly. */
export const STORAGE_KEY = 'santas-brief-night-v3';
export const HOST_KEY_STORAGE = 'sbn-host-key';

export const MAX_PLAYERS = game.maxPlayers ?? 24;
export const NAME_MAX = 28;

export const EMOJI_N = game.emojiClues ?? 8;
export const TRIVIA_N = game.triviaQuestions ?? 10;
export const BINGO_N = 8; /* 3x3 card: 8 squares + FREE centre */
