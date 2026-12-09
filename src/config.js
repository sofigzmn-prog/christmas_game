import game from './content/game.json';

/* Bump the suffix if the saved-state shape ever changes incompatibly. */
export const STORAGE_KEY = 'santas-brief-night-v3';
export const HOST_KEY_STORAGE = 'sbn-host-key';
export const HOST_PHOTO_STORAGE = 'sbn-host-photo'; // { id, edit } of the host's own baby photo

export const MAX_PLAYERS = game.maxPlayers ?? 24;
export const NAME_MAX = 28;

export const EMOJI_N = game.emojiClues ?? 8;
/* Emoji Decode: each clue runs on a timer, and a right answer is worth more the faster it comes in. */
export const EMOJI_SECONDS = game.emojiSeconds ?? 30;
export const EMOJI_MAX = game.emojiPoints?.max ?? 10;
export const EMOJI_MIN = game.emojiPoints?.min ?? 5;
export const TRIVIA_N = game.triviaQuestions ?? 10;
export const TRIVIA_SECONDS = game.triviaSeconds ?? 30;
export const TRIVIA_MAX = game.triviaPoints?.max ?? 10;
export const TRIVIA_MIN = game.triviaPoints?.min ?? 5;
