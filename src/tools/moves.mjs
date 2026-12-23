// Moves and TMs (cobblemon_moves).
import { lazy, load } from '../data.mjs';
import { dex, findPokemon, identity, inGame, nameOf } from '../dex.mjs';
import { Hint, namesake } from '../find.mjs';
import { itemName } from '../items.mjs';
import { findMove, learns, learnsetOf, moves, PLAIN } from '../learnsets.mjs';
import { boolean, integer, list, object, string, text } from '../schema.mjs';
import { cut, some } from '../words.mjs';
import { FULL, tool } from './tool.mjs';

const CATEGORIES = { physical: ['physical', 'physique'], special: ['special', 'spéciale'], status: ['status', 'de statut'] };
const moveName = (move, t) => t.of([move.en, move.fr]);

// ---- TMs ----

const ANCIENT = /^(?:Ancient TM|CT ancienne)\s*:\s*/;

/** The TM of a move: what it costs, and how to unlock it. */
function tmOf(move, t) {
  if (!move.tm) return undefined;
  const { need, free, how, locate } = move.tm;
  let unlock;
  if (free) unlock = t('Nothing to unlock: it is in the TM Machine from the start.', 'Rien à débloquer : elle est d’office dans la Machine à CT.');
  else if (ANCIENT.test(t.of(how))) {
    const where = t.of(how).replace(ANCIENT, '');
    unlock = t(
      `To unlock it, find its disc in the gilded chest of a ruin or shipwreck (${where}) and put it in a Data Monitor${locate ? `; command: ${locate}` : ''}.`,
      `Pour la débloquer, trouve son disque dans le coffre doré d’une ruine ou d’une épave (${where}) et mets-le dans un Moniteur de données${locate ? ` ; commande : ${locate}` : ''}.`,
    );
  } else {
    unlock = t(
      `To unlock it, own a Pokémon that knows the move. The easiest one to catch: ${t.of(how)}.`,
      `Pour la débloquer, aie un Pokémon qui connaît la capacité. Le plus simple à attraper : ${t.of(how)}.`,
    );
  }
  return { ingredients: [{ item: itemName('cobblemon:blank_tm', t), count: 1 }, ...need.map(([id, count]) => ({ item: itemName(id, t), count }))], unlock };
}

const tmLines = ({ ingredients, unlock }, t) => [
  `${t('In the TM Machine', 'Dans la Machine à CT')}${t.colon}${ingredients.map(({ item, count }) => (count > 1 ? `${count} × ${item}` : item)).join(', ')}.`,
  unlock,
];

/** The answer of cobblemon_recipe for a TM. */
export function machine(move, t) {
  const name = moveName(move, t);
  const tm = tmOf(move, t);
  return {
    lines: tm ? [t(`TM ${name} (${t.type(move.type)}):`, `CT ${name} (${t.type(move.type)}) :`), ...tmLines(tm, t)] : [t(`${name} has no TM.`, `${name} n’a pas de CT.`)],
    page: tm ? `tm-recipes/#tm-${move.type}` : 'tm-recipes/',
    items: [], ...(tm && { tm: { move: name, ...tm } }),
  };
}

/** The files put a few moves on TM lists although no TM exists. Only the Alphas, whose last two moves come from these lists, may know them. */
const alphas = lazy(() => new Set(load('spawns').rules.flatMap(([, , , , , members]) => members.filter((member) => member[5] === 1).map(([id]) => id))));
const withoutDisc = (hasAlpha, t) => t('The files of the mod list it as a TM move, but the game has no TM for it', 'Les fichiers du mod la citent parmi les capacités par CT, mais le jeu n’a pas de CT pour elle')
  + (hasAlpha ? t(': only a wild Alpha may know it.', ' : seul un Baron (Alpha) sauvage peut la connaître.') : '.');

// ---- one move ----

function dataOf(move, t) {
  return {
    name: moveName(move, t), type: t.type(move.type), category: t.of(CATEGORIES[move.cat]),
    ...(move.power && { power: move.power }), ...(move.acc && { accuracy: move.acc }), pp: move.pp, ...(move.prio && { priority: move.prio }),
  };
}

function headline(move, t) {
  const data = dataOf(move, t);
  const other = t(move.fr, move.en);
  return `${data.name}${other === data.name ? '' : ` (${t(`${other} in French`, `${other} en anglais`)})`}${t.colon}${[
    data.type, data.category, data.power ? t(`power ${data.power}`, `puissance ${data.power}`) : undefined,
    data.accuracy ? t(`accuracy ${data.accuracy}`, `précision ${data.accuracy}`) : t('never misses or needs no accuracy', 'sans test de précision'),
    `${data.pp} PP`, data.priority ? t(`priority ${data.priority}`, `priorité ${data.priority}`) : undefined,
  ].filter(Boolean).join(', ')}.`;
}

const WAYS = {
  level: ['by level', 'par niveau'], tm: ['by TM', 'par CT'], change: ['when it evolves or changes form', 'en évoluant ou en changeant de forme'],
  egg: ['by breeding, with an add-on', 'par reproduction, avec une extension'], tutor: ['by a move tutor, on a server that has one', 'par un maître des capacités, sur un serveur qui en a un'],
};
const wayOf = ({ way, levels }, t) => (levels ? t(`at level ${levels.join(', ')}`, `au niveau ${levels.join(', ')}`) : t.of(WAYS[way]));

function learners(move, t, full) {
  const found = { level: [], tm: [], change: [], egg: [], tutor: [] };
  for (const species of dex().values()) {
    const seen = new Set();
    for (const pokemon of [{ species }, ...(species.forms ?? []).filter((form) => !form.battle).map((form) => ({ species, form }))]) {
      if (!inGame(pokemon)) continue;
      for (const one of learns(pokemon, move)) {
        const key = `${one.way} ${one.levels}`;
        if (seen.has(key)) continue; // a form that learns it like the ordinary Pokémon
        seen.add(key);
        found[one.way].push(nameOf(pokemon, t) + (one.levels ? ` (${one.levels.join(', ')})` : ''));
      }
    }
  }
  return ways(found, 'pokemon', (way) => (full ? Infinity : way === 'level' ? 20 : 8), t);
}

/** Lists names by way of learning: one line of text and one piece of data for each way. */
function ways(found, what, limit, t) {
  const kept = Object.entries(found).filter(([, names]) => names.length);
  return {
    lines: kept.map(([way, names]) => `- ${t.of(WAYS[way])} (${names.length})${t.colon}${some(names, limit(way), t)}`),
    data: kept.map(([way, names]) => ({ way: t.of(WAYS[way]), count: names.length, [what]: cut(names, limit(way)) })),
  };
}

/** The moves that some Pokémon would learn by TM, but that have no TM in this version. */
const discless = lazy(() => new Set([...dex().values()].flatMap((species) => learnsetOf({ species }).noDisc)));

function oneMove(move, full, t) {
  const tm = tmOf(move, t);
  const who = learners(move, t, full);
  const listed = !tm && discless().has(move.id);
  return {
    lines: [
      headline(move, t),
      tm ? `${t('TM', 'CT')}. ${tmLines(tm, t).join(' ')}` : listed ? withoutDisc(true, t) : t('It has no TM.', 'Elle n’a pas de CT.'),
      who.lines.length ? t('Pokémon that learn it:', 'Pokémon qui l’apprennent :') : t('No Pokémon of the game can learn it.', 'Aucun Pokémon du jeu ne peut l’apprendre.'),
      ...who.lines,
    ],
    page: tm ? `tm-recipes/#tm-${move.type}` : 'spreadsheet/#json',
    move: dataOf(move, t), ...(tm && { tm }), learned_by: who.data,
  };
}

// ---- one Pokémon ----

function onePokemon(pokemon, full, t) {
  const set = learnsetOf(pokemon);
  const name = nameOf(pokemon, t);
  const word = (id) => moveName(moves().get(id), t);
  const found = Object.fromEntries(['tm', 'change', 'egg', 'tutor'].map((way) => [way, set[way].map(word).sort((a, b) => a.localeCompare(b))]));
  const { lines, data } = ways({ level: set.level.map(([level, id]) => `${word(id)} (${level})`), ...found }, 'moves', (way) => (full || way === 'level' ? Infinity : 12), t);
  return { lines: [t(`Moves of ${name}:`, `Capacités de ${name} :`), ...lines], page: 'spreadsheet/#json', pokemon: identity(pokemon, t), learns: data };
}

// ---- both: can it learn it? ----

function canLearn(pokemon, move, t) {
  const [name, what] = [nameOf(pokemon, t), moveName(move, t)];
  const all = learns(pokemon, move);
  const plain = (found) => found.filter(({ way }) => PLAIN.includes(way));
  const say = (found) => found.map((one) => wayOf(one, t)).join(t.semicolon);
  const ways = plain(all);
  const lines = [];
  if (ways.length) lines.push(t(`Yes, ${name} learns ${what}: ${say(ways)}.`, `Oui, ${name} apprend ${what} : ${say(ways)}.`));
  else {
    lines.push(t(`No, ${name} cannot learn ${what} with Cobblemon alone.`, `Non, ${name} ne peut pas apprendre ${what} avec Cobblemon seul.`));
    // A move learned before evolving is kept.
    for (let { from } = load('evolutions')[pokemon.species.id]; from; { from } = load('evolutions')[from]) {
      const earlier = { species: dex().get(from) };
      const before = plain(learns(earlier, move));
      if (!before.length) continue;
      lines.push(t(`But ${nameOf(earlier, t)} does (${say(before)}), and keeps it when it evolves.`, `Mais ${nameOf(earlier, t)} l’apprend (${say(before)}), et la garde en évoluant.`));
      break;
    }
    if (all.length) lines.push(t(`It could learn it ${say(all)}.`, `Il pourrait l’apprendre ${say(all)}.`));
    const { noDisc, old } = learnsetOf(pokemon);
    if (noDisc.includes(move.id)) lines.push(withoutDisc(alphas().has(pokemon.species.id), t));
    else if (old.includes(move.id)) {
      lines.push(t('The files of the mod only list it among the moves of older games or events, which it cannot learn in the game.', 'Les fichiers du mod ne la citent que parmi les capacités d’anciens jeux ou d’événements, qu’il ne peut pas apprendre en jeu.'));
    }
  }
  const tm = ways.some(({ way }) => way === 'tm') ? tmOf(move, t) : undefined;
  if (tm) lines.push(`${t('TM', 'CT')}. ${tmLines(tm, t).join(' ')}`);
  return {
    lines, page: tm ? `tm-recipes/#tm-${move.type}` : 'spreadsheet/#json',
    pokemon: identity(pokemon, t), move: dataOf(move, t), can_learn: ways.length > 0, how: ways.map((way) => wayOf(way, t)), ...(tm && { tm }), ...(!ways.length && lines.length > 1 && { note: lines.slice(1).join(' ') }),
  };
}

function movesOf({ move: askedMove, pokemon: askedPokemon, full }, t) {
  if (!askedMove && !askedPokemon) throw new Hint(t('Give "move", "pokemon", or both.', 'Donne « move », « pokemon », ou les deux.'));
  const [move, others = []] = askedMove ? findMove(askedMove, t) : [];
  const pokemon = askedPokemon && findPokemon(askedPokemon, t);
  const answer = pokemon && move ? canLearn(pokemon, move, t) : move ? oneMove(move, full, t) : onePokemon(pokemon, full, t);
  for (const other of others) answer.lines.push(namesake(moveName(move, t), moveName(other, t), t));
  return answer;
}

// ---- what the assistant sees ----

export const moveTools = [
  tool({
    name: 'cobblemon_moves',
    title: 'Moves and TMs',
    description: 'Give "move" for its type, power, TM recipe, how to unlock the TM, and who learns it. Give "pokemon" for the moves it learns. Give both to know whether that Pokémon can learn that move, and how.',
    input: {
      move: text('A move: "Thunderbolt", "TM Earthquake", "Tonnerre".'),
      pokemon: text('A Pokémon or form: "Pikachu", "Alolan Raichu".'),
      full: FULL,
    },
    page: 'tm-recipes/',
    output: {
      move: object({ name: string, type: string, category: string, power: integer, accuracy: integer, pp: integer, priority: integer }), tm: object({ ingredients: list(object({ item: string, count: integer })), unlock: string }),
      learned_by: list(object({ way: string, count: integer, pokemon: list(string) })), pokemon: object({ number: integer, name: string }),
      learns: list(object({ way: string, count: integer, moves: list(string) })), can_learn: boolean, how: list(string), note: string,
    },
    answer: movesOf,
  }),
];
