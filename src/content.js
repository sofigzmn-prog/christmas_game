/* Content pools. They're fetched from /api/content with the host key, so the answers
   are never in the public JavaScript that players download.
   Ids are array positions: add new items at the end of the JSON, don't reorder mid-game. */
import { shuffle } from './lib/dom.js';
import { api } from './api.js';

export let EMOJI = [];
export let TRIVIA = [];
export let BINGO = [];
export let contentReady = false;

export async function loadContent() {
  const d = await api.content();
  EMOJI = d.emoji.map((c, id) => ({ ...c, id }));
  TRIVIA = d.trivia.map((q, id) => ({ ...q, id, a: q.options.indexOf(q.answer) }));
  BINGO = d.bingo.slice();
  contentReady = true;
}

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
