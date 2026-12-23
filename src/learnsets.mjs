// Moves, and who can learn them.
import { lazy, load } from './data.mjs';
import { byLanguage, Names, unknown } from './find.mjs';

const names = lazy(() => {
  const index = new Names();
  for (const move of load('moves').moves) index.add(move, [move.id, move.en, move.fr]);
  return index;
});
export const moves = lazy(() => new Map(load('moves').moves.map((move) => [move.id, move])));

const nameOf = (move) => [move.en, move.fr];
/** The move with this name, "TM" or not, as [move, others with the same name in the other language]. */
export function findMove(text, t, near = true) {
  const plain = text.trim().replace(/^(?:tm|ct|hm|cs)\s*[:-]?\s+|\s+(?:tm|ct)$/i, '');
  const found = names().all(plain);
  if (!found.length && near) throw unknown(['move', 'Aucune capacité'], text, names().near(plain).map((move) => t.of(nameOf(move))), t);
  const [[move], others] = byLanguage(found, plain, nameOf, t);
  return [move, others];
}

/** The ways that work with Cobblemon alone. It has no breeding and no move tutor: "egg" and "tutor" take an add-on or a server. */
export const PLAIN = ['level', 'tm', 'change'];
const WAYS = [...PLAIN, 'egg', 'tutor'];

const words = (list) => (list ? list.split(' ') : []);
/** The list of a form, or the one of its species. */
function packed({ species, form }) {
  const all = load('learnsets');
  return (form && all[`${species.id}/${form.as[0]}`]) ?? all[species.id] ?? {};
}

/**
 * What a Pokémon learns: { level: [[level, move], …], tm: [move, …], change, egg, tutor }.
 * Two more lists are in the files but teach nothing: "noDisc", TM moves that have no TM, and "old", moves of older games.
 */
export function learnsetOf(pokemon) {
  const { level, tm, change, egg, tutor, old } = packed(pokemon);
  const [disc, noDisc] = [true, false].map((exists) => words(tm).filter((id) => Boolean(moves().get(id).tm) === exists));
  return {
    level: level ? level.split(',').map((pair) => pair.split(' ')).map(([n, move]) => [Number(n), move]) : [],
    tm: disc, change: words(change), egg: words(egg), tutor: words(tutor), noDisc, old: words(old),
  };
}

/** The ways a Pokémon can learn a move: [{ way, levels? }], the ones that work with Cobblemon alone first. */
export function learns(pokemon, move) {
  const set = packed(pokemon);
  return WAYS.flatMap((way) => {
    if (!set[way]?.includes(move.id) || (way === 'tm' && !move.tm)) return [];
    if (way !== 'level') return words(set[way]).includes(move.id) ? [{ way }] : [];
    const levels = set.level.split(',').filter((pair) => pair.endsWith(` ${move.id}`)).map((pair) => parseInt(pair, 10));
    return levels.length ? [{ way, levels }] : [];
  });
}
