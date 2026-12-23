// Items: who drops them (cobblemon_drops) and how to craft them (cobblemon_recipe).
import { load } from '../data.mjs';
import { dex, findPokemon, identity, nameOf } from '../dex.mjs';
import { byLanguage, Hint, namesake } from '../find.mjs';
import { book, itemName, itemsCalled, itemsLike, unknownItem, uses } from '../items.mjs';
import { findMove } from '../learnsets.mjs';
import { boolean, integer, list, object, string, text } from '../schema.mjs';
import { cut, some } from '../words.mjs';
import { FULL, tool } from './tool.mjs';
import { machine } from './moves.mjs';

// ---- cobblemon_drops ----

const pokemonOf = (drop) => {
  const species = dex().get(drop.id);
  return { species, form: species.forms?.find((form) => form.as[0] === drop.as) };
};
const isWild = ({ species, form }) => !form?.missing && Boolean(load('spawns').species[species.id]);
const most = (count, t) => (count > 1 ? t(` (up to ${count})`, ` (jusqu’à ${count})`) : '');
const RULES = [
  'Often: rolled at every knockout, but not guaranteed. Sometimes: now and then. Only wild Pokémon drop items, however they are knocked out; catching one gives nothing, and Looting changes nothing.',
  'Souvent : tiré à chaque K.-O., sans être garanti. Parfois : de temps en temps. Seuls les Pokémon sauvages laissent des objets, quelle que soit la façon de les battre ; en capturer un ne donne rien, et Butin ne change rien.',
];

/** The items with this name, as [items, others with the same name in the other language]. */
function findItems(asked, t) {
  const found = itemsCalled(asked);
  if (!found.length) throw unknownItem(asked, itemsLike(asked).map((id) => itemName(id, t)), t);
  return byLanguage(found, asked, (id) => load('items').names[id], t);
}

/** Who drops an item, in the order of the Pokédex. */
function droppers(id) {
  const found = load('drops').drops.flatMap((drop) => drop.items.filter(([item]) => item === id).map(([, often, count, where]) => ({ pokemon: pokemonOf(drop), often: often === 1, count, where })));
  return found.sort((a, b) => a.pokemon.species.number - b.pokemon.species.number);
}

function dropsOfItem(asked, full, t) {
  const [ids, others] = findItems(asked, t);
  const answers = ids.map((id) => ({ id, found: droppers(id) }));
  const { id, found } = answers.find((one) => one.found.length) ?? answers[0];
  const name = itemName(id, t);
  const card = ({ pokemon, count, where }) => nameOf(pokemon, t) + most(count, t) + (where ? ` (${t.of(where)})` : '') + (isWild(pokemon) ? '' : '*');
  const [often, sometimes] = [true, false].map((wanted) => found.filter((one) => one.often === wanted));
  const names = (group) => (full ? group.map(card).join(', ') : some(group.map(card), 25, t));
  const shown = [...often, ...sometimes];
  const lines = found.length ? [
    t(`${name} is dropped by ${found.length} Pokémon:`, `${name} : ${found.length} Pokémon en laissent.`),
    often.length ? `- ${t('Often', 'Souvent')}${t.colon}${names(often)}` : undefined,
    sometimes.length ? `- ${t('Sometimes', 'Parfois')}${t.colon}${names(sometimes)}` : undefined,
    shown.some(({ pokemon }) => !isWild(pokemon)) ? t('* Never spawns with Cobblemon alone.', '* N’apparaît jamais avec Cobblemon seul.') : undefined,
    t.of(RULES),
  ].filter(Boolean) : [t(`No wild Pokémon drops ${name}.`, `Aucun Pokémon sauvage ne laisse : ${name}.`), ...origin(id, t)];
  const row = ({ pokemon, count, where }) => ({ ...identity(pokemon, t), up_to: count, ...(where && { where: t.of(where) }), spawns: isWild(pokemon) });
  lines.push(...others.map((other) => namesake(name, itemName(other, t), t)));
  return {
    lines, item: { id, name }, count: found.length,
    often: (full ? often : cut(often, 25)).map(row), sometimes: (full ? sometimes : cut(sometimes, 25)).map(row),
  };
}

function dropsOfPokemon(asked, t) {
  const pokemon = findPokemon(asked, t);
  const { species, form } = pokemon;
  const { drops } = load('drops');
  const drop = drops.find((one) => one.id === species.id && one.as === form?.as[0]) ?? drops.find((one) => one.id === species.id && !one.as);
  const name = nameOf(pokemon, t);
  const [often, sometimes] = [1, 0].map((wanted) => (drop?.items ?? []).filter((item) => item[1] === wanted));
  const card = ([id, , count, where]) => itemName(id, t) + most(count, t) + (where ? ` (${t.of(where)})` : '');
  const lines = drop ? [
    t(`A wild ${name} drops:`, `${name} sauvage laisse :`),
    often.length ? `- ${t('often', 'souvent')}${t.colon}${often.map(card).join(', ')}` : undefined,
    sometimes.length ? `- ${t('sometimes', 'parfois')}${t.colon}${sometimes.map(card).join(', ')}` : undefined,
    isWild(pokemon) ? undefined : t('It never spawns in the wild with Cobblemon alone.', 'Il n’apparaît jamais dans la nature avec Cobblemon seul.'),
    t.of(RULES),
  ].filter(Boolean) : [t(`${name} drops nothing in Cobblemon.`, `${name} ne laisse rien dans Cobblemon.`)];
  const row = ([id, , count, where]) => ({ id, name: itemName(id, t), up_to: count, ...(where && { where: t.of(where) }) });
  return { lines, pokemon: { ...identity(pokemon, t), spawns: isWild(pokemon) }, count: often.length + sometimes.length, often: often.map(row), sometimes: sometimes.map(row) };
}

function dropsOf({ item, pokemon, full }, t) {
  if (Boolean(item) === Boolean(pokemon)) throw new Hint(t('Give either "item" or "pokemon", not both.', 'Donne « item » ou « pokemon », pas les deux.'));
  return item ? dropsOfItem(item, full, t) : dropsOfPokemon(pokemon, t);
}

// ---- cobblemon_recipe ----

/** One slot of a recipe: an item, a choice between items, or "any plank" and the like. */
const slot = (need, t) => need.split('|').map((id) => itemName(id, t)).join(t(' or ', ' ou '));

function recipeOf({ at, wide, need, makes, season }, t) {
  const stations = at.map(([id, seconds]) => t.of(load('items').stations[id]) + (seconds ? t(` (${seconds} seconds)`, ` (${seconds} secondes)`) : ''));
  const cells = need.map((one) => (one ? slot(one, t) : null));
  const counts = new Map();
  for (const cell of cells) if (cell) counts.set(cell, (counts.get(cell) ?? 0) + 1);
  const grid = wide ? Array.from({ length: cells.length / wide }, (_, row) => cells.slice(row * wide, (row + 1) * wide)) : undefined;
  return {
    station: stations, makes,
    ingredients: [...counts].map(([item, count]) => ({ item, count })),
    ...(grid && { grid }), ...(season && { takes_seasoning: true }),
  };
}

function recipeLines({ station, makes, ingredients, grid, takes_seasoning: season }, t) {
  const parts = ingredients.map(({ item, count }) => (count > 1 ? `${count} × ${item}` : item)).join(', ');
  return [
    `- ${station.join(t(' or ', ' ou '))}, ${t(`makes ${makes}`, `en donne ${makes}`)}${t.colon}${parts}${season ? t(', plus Berries as seasoning if you like', ', plus des baies en assaisonnement si tu veux') : ''}`,
    ...(grid && ingredients.length > 1 ? grid.map((row) => `    ${row.map((cell) => `[${cell ?? ' '}]`).join(' ')}`) : []),
  ];
}

/** Where an item without a recipe comes from. */
function origin(id, t) {
  const item = book().get(id);
  const found = droppers(id);
  return [
    item?.note && t.of(item.note),
    found.length ? t(`Dropped by ${some(found.map((one) => nameOf(one.pokemon, t)), 6, t)}.`, `Laissé par ${some(found.map((one) => nameOf(one.pokemon, t)), 6, t)}.`) : undefined,
    !item && id.startsWith('minecraft:') ? t('It is a Minecraft item, and Cobblemon adds no recipe for it.', 'C’est un objet de Minecraft, et Cobblemon n’ajoute pas de recette pour lui.') : undefined,
  ].filter(Boolean);
}

function recipe({ item: asked, full }, t) {
  if (!itemsCalled(asked).length || /^\s*(?:tm|ct)\b/i.test(asked)) {
    const [move] = findMove(asked, t, false);
    if (move) return machine(move, t);
  }
  const [ids, others] = findItems(asked, t);
  const found = ids.map((id) => {
    const item = book().get(id);
    const name = itemName(id, t) + (ids.length > 1 ? ` (${id})` : ''); // two items, one name
    const recipes = (item?.recipes ?? []).map((one) => recipeOf(one, t));
    const shown = full ? recipes : cut(recipes, 3);
    const makes = (uses().get(id) ?? []).map((one) => itemName(one, t));
    const notes = recipes.length ? [item.note && t.of(item.note)].filter(Boolean) : origin(id, t);
    const lines = [
      recipes.length ? `${name}${t.colon.trimEnd()}` : t(`${name} has no recipe.`, `${name} n’a pas de recette.`),
      ...shown.flatMap((one) => recipeLines(one, t)),
      recipes.length > shown.length ? t(`${recipes.length - shown.length} more recipes: use full.`, `${recipes.length - shown.length} autres recettes : utilise full.`) : undefined,
      ...notes,
      makes.length ? `${t('Used to craft', 'Sert à fabriquer')}${t.colon}${full ? makes.join(', ') : some(makes, 6, t)}.` : undefined,
    ].filter(Boolean);
    return { lines, id, name, at: item?.at, recipes: shown, notes, used_to_craft: full ? makes : cut(makes, 6) };
  });
  return {
    lines: [...found.flatMap((one, i) => (i ? ['', ...one.lines] : one.lines)), ...others.map((other) => namesake(found[0].name, itemName(other, t), t))],
    page: `crafting-recipes/${found[0].at ? `#${found[0].at}` : ''}`,
    items: found.map(({ lines, at, ...one }) => one),
  };
}

// ---- what the assistant sees ----

const rows = list(object({ id: string, number: integer, name: string, up_to: integer, where: string, spawns: boolean }));

export const itemTools = [
  tool({
    name: 'cobblemon_drops',
    title: 'What Pokémon drop',
    description: 'Which wild Pokémon drop an item (give "item"), or what a Pokémon drops when it is knocked out (give "pokemon"). Says often or sometimes, and how many at most; there are no percentages.',
    input: {
      item: text('An item: "Leather", "ender pearl", "minecraft:slime_ball", "Cuir".'),
      pokemon: text('A Pokémon, instead of an item: "Miltank", "Alolan Rattata".'),
      full: FULL,
    },
    page: 'drops/',
    output: { item: object({ id: string, name: string }), pokemon: object({ number: integer, name: string, spawns: boolean }), count: integer, often: rows, sometimes: rows },
    answer: dropsOf,
  }),
  tool({
    name: 'cobblemon_recipe',
    title: 'Crafting recipe',
    description: 'How to craft a Cobblemon item: station (crafting table, Campfire Pot, brewing stand…), ingredients and grid, and what the item is used for. Also gives the recipe of a TM ("TM Thunderbolt"), and where an item without a recipe comes from.',
    input: { item: text('An item or a TM: "Poké Ball", "cobblemon:healing_machine", "PC", "TM Earthquake", "Machine de soin".'), full: FULL },
    required: ['item'],
    page: 'crafting-recipes/',
    output: {
      items: list(object({
        id: string, name: string, notes: list(string), used_to_craft: list(string),
        recipes: list(object({ station: list(string), makes: integer, ingredients: list(object({ item: string, count: integer })), grid: list(list({ type: ['string', 'null'] })) })),
      })),
      tm: object({ move: string, ingredients: list(object({ item: string, count: integer })), unlock: string }),
    },
    answer: recipe,
  }),
];
