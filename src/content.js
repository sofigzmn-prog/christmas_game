/* Content pools, loaded from src/content/*.json.
   Ids are array positions, so they are stable as long as you don't reorder
   the JSON in the middle of a game. Add new items at the end. */
import emojiRaw from './content/emoji.json';
import triviaRaw from './content/trivia.json';
import bingoRaw from './content/bingo.json';
import { shuffle } from './lib/dom.js';

export const EMOJI = emojiRaw.map((c, id) => ({ ...c, id }));
export const TRIVIA = triviaRaw.map((q, id) => ({ ...q, id, a: q.options.indexOf(q.answer) }));
export const BINGO = bingoRaw.slice();

/* Pick n items with an even split across categories (e.g. 4 movies + 4 songs),
   topping up from leftovers if a category runs short. Returns ids. */
export function balancedPick(pool, n, catOf) {
  const groups = new Map();
  pool.forEach((x) => {
    const k = catOf(x);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(x);
  });
  const per = Math.floor(n / Math.max(1, groups.size));
  const picked = [];
  const rest = [];
  for (const g of groups.values()) {
    const s = shuffle(g);
    picked.push(...s.slice(0, per));
    rest.push(...s.slice(per));
  }
  picked.push(...shuffle(rest).slice(0, n - picked.length));
  return shuffle(picked).map((x) => x.id);
}
