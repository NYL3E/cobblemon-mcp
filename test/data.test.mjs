// Every name in the data gets an answer, in both languages, without a hole in the text.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { load } from '../src/data.mjs';
import { dex, nameOf } from '../src/dex.mjs';
import { tools } from '../src/tools/index.mjs';
import { speaker } from '../src/words.mjs';

const run = Object.fromEntries(tools.map((tool) => [tool.name.replace('cobblemon_', ''), tool.run]));
const LANGUAGES = ['en', 'fr'];

/** Asks one question about every name, in each language, and looks for holes in the answers. */
function everyone(tool, ask, things) {
  for (const language of LANGUAGES) {
    const t = speaker(language);
    for (const thing of things) {
      const args = { ...ask(thing, t), language };
      const { content: [{ text }], isError, structuredContent } = run[tool](args);
      const where = `${tool} ${JSON.stringify(args)}`;
      assert.ok(!isError, `${where}: ${text}`);
      assert.doesNotMatch(text, /\bundefined\b|(?<!-)\bnull\b|NaN|\[object|\S  \S|\(\)|, ,|: ?\.|\.\.|^- *$/m, where);
      assert.match(text, /\n\nCobblemon 1\.8\.4\. (?:Details:|Détails :) https:\/\/pokerayou\.academy\/en\/cobblemon-[a-z-]+\/\S*$/, where);
      assert.equal(structuredContent.cobblemon, '1.8.4', where);
    }
  }
}

const species = [...dex().values()].map((one) => ({ species: one }));
const forms = species.flatMap(({ species: one }) => (one.forms ?? []).map((form) => ({ species: one, form })));
const pokemon = (one, t) => ({ pokemon: nameOf(one, t) });

for (const tool of ['spawns', 'pokemon', 'evolution', 'drops', 'moves']) {
  test(`${tool}: every Pokémon and every form`, () => everyone(tool, pokemon, [...species, ...forms]));
}
test('recipe and drops: every item', () => {
  const items = Object.keys(load('items').names).filter((id) => !id.startsWith('#'));
  everyone('recipe', (item) => ({ item }), items);
  everyone('drops', (item) => ({ item }), items);
});
test('moves and recipe: every move', () => {
  const { moves } = load('moves');
  everyone('moves', (move, t) => ({ move: t(move.en, move.fr) }), moves);
  everyone('recipe', (move, t) => ({ item: `TM ${t(move.en, move.fr)}` }), moves);
});
test('place: every biome, group, habitat, structure, block and condition', () => {
  const { biomes, groups, notes } = load('spawns');
  const conditions = notes.slice(1).filter(([kind, en]) => ['structure', 'near', 'position', 'weather', 'moon'].includes(kind) && !en.includes(','));
  const pairs = [...biomes.map((one) => one.slice(1)), ...groups, ...load('habitats').habitats.map((one) => [one.en, one.fr]), ...conditions.map((one) => one.slice(1))];
  everyone('place', ([en, fr], t) => ({ place: t(en, fr) }), pairs);
});
test('addon: every add-on', () => everyone('addon', ({ name }) => ({ name }), load('addons').addons));

test('evolution: both sides of every evolution are told', () => {
  for (const language of LANGUAGES) {
    for (const [id, { from, to }] of Object.entries(load('evolutions'))) {
      const { content: [{ text }], structuredContent: said } = run.evolution({ pokemon: id, language });
      if (dex().get(id).inGame === 0) assert.match(text, /^\S.* (?:is not in Cobblemon yet|n’est pas encore dans Cobblemon)\.$/m, id);
      else if (from) assert.ok(said.how_to_get_it.length, `${id}: how to get it`);
      if (to) assert.ok(said.how_it_evolves.length, `${id}: how it evolves`);
    }
  }
});
