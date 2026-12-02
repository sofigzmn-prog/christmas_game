// Checks src/content/*.json before every build (`npm run check`).
// Catches the usual editing mistakes: a trivia answer that doesn't match an option,
// a missing field, too few items for the round sizes in game.json.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('../src/content/', import.meta.url));
const errors = [];
const warnings = [];

function load(name) {
  try {
    return JSON.parse(readFileSync(dir + name, 'utf8'));
  } catch (e) {
    errors.push(`${name}: not valid JSON (${e.message})`);
    return null;
  }
}
const str = (v) => typeof v === 'string' && v.trim().length > 0;

const game = load('game.json') || {};
const emoji = load('emoji.json');
const trivia = load('trivia.json');
const bingo = load('bingo.json');

function countBy(arr, key) {
  const m = {};
  arr.forEach((x) => { m[x[key]] = (m[x[key]] || 0) + 1; });
  return m;
}
function checkBalance(file, arr, key, n) {
  const counts = countBy(arr, key);
  const cats = Object.keys(counts);
  const per = Math.floor(n / cats.length);
  cats.forEach((c) => {
    if (counts[c] < per) warnings.push(`${file}: only ${counts[c]} "${c}" items, a round of ${n} wants ${per} of each category`);
  });
}

if (Array.isArray(emoji)) {
  emoji.forEach((c, i) => {
    const at = `emoji.json #${i + 1}`;
    if (!str(c.emoji)) errors.push(`${at}: "emoji" is missing`);
    if (!str(c.answer)) errors.push(`${at}: "answer" is missing`);
    if (!str(c.kind)) errors.push(`${at}: "kind" is missing (e.g. "Movie" or "Song")`);
  });
  const n = game.emojiClues ?? 8;
  if (emoji.length < n) errors.push(`emoji.json: ${emoji.length} clues, but game.json asks for ${n} per game`);
  checkBalance('emoji.json', emoji, 'kind', n);
} else if (emoji) errors.push('emoji.json: must be a list [ ... ]');

if (Array.isArray(trivia)) {
  trivia.forEach((q, i) => {
    const at = `trivia.json #${i + 1}`;
    if (!str(q.category)) errors.push(`${at}: "category" is missing`);
    if (!str(q.question)) errors.push(`${at}: "question" is missing`);
    if (!Array.isArray(q.options) || q.options.length < 2 || q.options.length > 4) {
      errors.push(`${at}: "options" must have 2 to 4 answers`);
    } else {
      if (new Set(q.options).size !== q.options.length) errors.push(`${at}: two options are identical`);
      if (!q.options.includes(q.answer)) errors.push(`${at}: "answer" must match one of the options exactly (got "${q.answer}")`);
    }
    if (q.note != null && typeof q.note !== 'string') errors.push(`${at}: "note" must be text`);
  });
  const n = game.triviaQuestions ?? 10;
  if (trivia.length < n) errors.push(`trivia.json: ${trivia.length} questions, but game.json asks for ${n} per game`);
  checkBalance('trivia.json', trivia, 'category', n);
} else if (trivia) errors.push('trivia.json: must be a list [ ... ]');

if (Array.isArray(bingo)) {
  if (bingo.some((s) => !str(s))) errors.push('bingo.json: every square must be non-empty text');
  if (new Set(bingo).size !== bingo.length) errors.push('bingo.json: duplicate squares');
  if (bingo.length < 8) errors.push(`bingo.json: needs at least 8 squares, has ${bingo.length}`);
} else if (bingo) errors.push('bingo.json: must be a list [ ... ]');

warnings.forEach((w) => console.warn('⚠ ' + w));
if (errors.length) {
  errors.forEach((e) => console.error('✖ ' + e));
  console.error(`\nContent check failed with ${errors.length} error(s).`);
  process.exit(1);
}
console.log(`✔ Content OK: ${emoji.length} emoji clues, ${trivia.length} trivia questions, ${bingo.length} bingo squares.`);
