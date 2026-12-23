// The Pokémon themselves: their data (cobblemon_pokemon), their evolutions (cobblemon_evolution), and a search among all of them (cobblemon_search).
import { lazy, load } from '../data.mjs';
import { dex, findPokemon, identity, inGame, nameOf, traits } from '../dex.mjs';
import { Hint, Names, unknown } from '../find.mjs';
import { findMove, learns, PLAIN } from '../learnsets.mjs';
import { boolean, choice, integer, list, number, object, string, text } from '../schema.mjs';
import { cut, some } from '../words.mjs';
import { FULL, tool } from './tool.mjs';

const STATS = ['hp', 'attack', 'defense', 'special_attack', 'special_defense', 'speed'];
const STAT_NAMES = [['HP', 'PV'], ['Attack', 'Attaque'], ['Defense', 'Défense'], ['Sp. Atk', 'Atq. Spé.'], ['Sp. Def', 'Déf. Spé.'], ['Speed', 'Vitesse']];
const TYPES = Object.keys(load('about').types);
const PLACES = { land: ['on land', 'au sol'], air: ['in the air', 'en l’air'], water: ['in water', 'dans l’eau'] };
const LABELS = { legendary: 'légendaire', mythical: 'fabuleux', ultra_beast: 'Ultra-Chimère', paradox: 'Paradoxe', starter: 'starter', fossil: 'fossile', baby: 'bébé' };
const LEVELING = { erratic: ['Erratic', 'erratique'], fast: ['Fast', 'rapide'], medium_fast: ['Medium Fast', 'moyenne'], medium_slow: ['Medium Slow', 'parabolique'], slow: ['Slow', 'lente'], fluctuating: ['Fluctuating', 'fluctuante'] };

const total = (stats) => stats.reduce((sum, value) => sum + value, 0);
const byName = (values) => Object.fromEntries(STATS.map((stat, i) => [stat, values[i]]));
const typesOf = (pokemon, t) => traits(pokemon).types.map((type) => t.type(type));
const abilityNames = (ids, t) => (ids || []).map((id) => t.of(load('pokemon').abilities[id]));

// ---- cobblemon_pokemon ----

function ride(one, t) {
  const [speed, top] = [one.speed, one.top].map((pair) => pair?.map(t.number));
  return `${t.of(PLACES[one.in])} (${[
    t(`${one.seats} seat${one.seats > 1 ? 's' : ''}`, `${one.seats} place${one.seats > 1 ? 's' : ''}`),
    speed && t(`${speed[0]} blocks per second when caught, ${speed[1]} fully trained`, `${speed[0]} blocs par seconde à la capture, ${speed[1]} au maximum`),
    top && t(`top speed ${top[0]}, then ${top[1]}`, `pointe de ${top[0]}, puis ${top[1]}`),
  ].filter(Boolean).join(', ')})`;
}

function gender(male, t) {
  if (male === undefined) return undefined;
  if (male < 0) return t('no gender', 'sans sexe');
  if (male === 0) return t('always female', 'toujours femelle');
  if (male === 1) return t('always male', 'toujours mâle');
  return t(`${male * 100}% male`, `${t.number(male * 100)} % de mâles`);
}

function pokemonOf({ pokemon: asked, full }, t) {
  const pokemon = findPokemon(asked, t);
  const { species, form } = pokemon;
  const all = traits(pokemon);
  const { number: n, name } = identity(pokemon, t);
  const other = nameOf(pokemon, { ...t, of: ([en, fr]) => t(fr, en) });
  const types = typesOf(pokemon, t);
  const [abilities, hidden] = [abilityNames(all.abilities, t), abilityNames(all.hidden, t)];
  const eggGroups = (all.egg ?? []).map((id) => t.of(load('pokemon').eggGroups[id]));
  const ev = species.ev.flatMap((amount, i) => (amount ? [t(`${amount} ${STAT_NAMES[i][0]} EV`, `${amount} EV en ${STAT_NAMES[i][1]}`)] : []));
  const labels = (species.labels ?? []).map((label) => t(label.replace('_', ' '), LABELS[label]));
  const { to } = load('evolutions')[species.id];

  // Some forms are only another look; the others have their own types, stats or abilities.
  const looks = [];
  const forms = [];
  for (const one of species.forms ?? []) {
    if (one === form) continue;
    const variant = { species, form: one };
    if (!one.types && !one.stats && !one.abilities && !one.hidden) looks.push(nameOf(variant, t));
    else forms.push({ name: nameOf(variant, t), types: typesOf(variant, t), in_battle_only: one.battle === 1, in_game: inGame(variant) });
  }

  const lines = [
    `${name} (#${n}, ${other === name ? '' : `${t(`${other} in French`, `${other} en anglais`)}, `}${t(`generation ${species.gen}`, `génération ${species.gen}`)})${t.colon}${types.join('/')}${labels.length ? `, ${labels.join(', ')}` : ''}.`,
    inGame(pokemon) ? undefined : t('Not in the game with Cobblemon alone: only its data exists.', 'Absent du jeu avec Cobblemon seul : seules ses données existent.'),
    form?.battle ? t('This form only exists during a battle.', 'Cette forme n’existe que pendant un combat.') : undefined,
    `${t('Base stats', 'Statistiques de base')}${t.colon}${all.stats.map((value, i) => `${t.of(STAT_NAMES[i])} ${value}`).join(', ')} (${t('total', 'total')} ${total(all.stats)}).`,
    `${t('Ability', 'Talent')}${t.colon}${abilities.join(t(' or ', ' ou '))}${hidden.length ? `${t.semicolon}${t('hidden ability', 'talent caché')}${t.colon}${hidden.join(t(' or ', ' ou '))}` : ''}.`,
    `${t('Egg group', 'Groupe d’œuf')}${t.colon}${eggGroups.join(', ')} ${t('(breeding takes an add-on)', '(la reproduction demande une extension)')}${t.semicolon}${gender(species.male, t)}. ${t('Catch rate', 'Taux de capture')}${t.colon}${species.catch} ${t('out of 255', 'sur 255')}.`,
    species.rides && !form ? `${t('Can be ridden', 'Se monte')} ${species.rides.map((one) => ride(one, t)).join(t.semicolon)}.` : !form ? t('Cannot be ridden.', 'Ne se monte pas.') : undefined,
    species.fossil ? t(`Comes from: ${species.fossil.map((id) => load('items').names[id][0]).join(' + ')}.`, `Vient de : ${species.fossil.map((id) => load('items').names[id][1]).join(' + ')}.`) : undefined,
    to && !form ? `${t('Evolves into', 'Évolue en')} ${t.or(to.map((id) => t.of([dex().get(id).en, dex().get(id).fr])))}.` : undefined,
    forms.length ? `${t('Other forms', 'Autres formes')}${t.colon}${forms.map((one) => `${one.name} (${one.types.join('/')}${one.in_battle_only ? t(', in battle only', ', en combat seulement') : one.in_game ? '' : t(', not in the game', ', absente du jeu')})`).join(', ')}.` : undefined,
    looks.length ? t(`Same data, another look: ${full ? looks.join(', ') : some(looks, 4, t)}.`, `Mêmes données, autre apparence : ${full ? looks.join(', ') : some(looks, 4, t)}.`) : undefined,
    full ? t(
      `Height ${all.height} m, weight ${all.weight} kg. Egg cycles: ${species.cycles}. Base friendship: ${species.friendship}. Experience: ${LEVELING[species.exp][0]}. Knocking it out gives ${t.and(ev)}.`,
      `Taille ${t.number(all.height)} m, poids ${t.number(all.weight)} kg. Cycles d’œuf : ${species.cycles}. Amitié de départ : ${species.friendship}. Expérience : ${LEVELING[species.exp][1]}. Le battre donne ${t.and(ev)}.`,
    ) : undefined,
  ].filter(Boolean);
  return {
    lines,
    page: form?.at ?? 'spreadsheet/#json',
    pokemon: { number: n, name, english: species.en, french: species.fr },
    generation: species.gen, types, ...(labels.length && { labels }),
    stats: { ...byName(all.stats), total: total(all.stats) },
    abilities, hidden_abilities: hidden, egg_groups: eggGroups, gender: gender(species.male, t), catch_rate: species.catch,
    in_game: inGame(pokemon), in_battle_only: form?.battle === 1,
    rides: form ? [] : (species.rides ?? []).map((one) => ({ where: one.in, seats: one.seats, ...(one.speed && { blocks_per_second: one.speed }), ...(one.top && { top_speed: one.top }), ...(full && { style: one.style, stats: one.stats }) })),
    forms, looks: full ? looks : cut(looks, 4),
    ...(full && { height_m: all.height, weight_kg: all.weight, egg_cycles: species.cycles, base_friendship: species.friendship, experience_group: LEVELING[species.exp][0], ev_yield: byName(species.ev) }),
  };
}

// ---- cobblemon_evolution ----

const steps = (id) => load('evolutions')[id];

/** Every species of a family, from the first stage. */
function family(id) {
  const stages = [id];
  while (steps(stages[0]).from) stages.unshift(steps(stages[0]).from);
  for (const one of stages) for (const next of steps(one).to ?? []) if (!stages.includes(next)) stages.push(next);
  return stages;
}

const READY = [
  'When it is ready, a small yellow icon shows for two seconds: open its summary (M key) and click “Evolve”. It has no level to gain, but it must be in your party.',
  'Quand il est prêt, une petite icône jaune s’affiche deux secondes : ouvre son résumé (touche M) et clique sur « Évoluer ». Il n’a aucun niveau à gagner, mais il doit être dans ton équipe.',
];
const ITEM = ['To use an item: hold it and right-click your Pokémon while it is out of its Ball.', 'Pour utiliser un objet : tiens-le et fais un clic droit sur ton Pokémon sorti de sa Ball.'];
const BIAS = ['A Pokémon with a “bias” looks ordinary, but it evolves into the regional form by default.', 'Un Pokémon « à l’aspect » d’une région a l’air ordinaire, mais il évolue par défaut vers la forme régionale.'];

function evolutionOf({ pokemon: asked, full }, t) {
  const pokemon = findPokemon(asked, t);
  const { species, form } = pokemon;
  const { number: n, name } = identity(pokemon, t);
  const members = family(species.id);
  const said = (id, detailed) => [...(steps(id).say ?? []), ...(detailed ? steps(id).more ?? [] : [])];
  const names = (one) => [one.en, one.fr];
  // The sentences that mention the form asked for, or all of them if none does.
  const about = (sentences) => {
    const exact = form && !form.battle ? sentences.filter((pair) => t.of(pair).includes(name)) : [];
    return exact.length ? exact : sentences;
  };
  const { from } = steps(species.id);
  const before = from ? about(said(from, full).filter(([en]) => en.includes(species.en))) : [];
  const after = about(said(species.id, full));
  const rest = full ? members.filter((id) => id !== from && id !== species.id).flatMap((id) => said(id)) : [];
  const [how, next, others] = [before, after, rest].map((sentences) => sentences.map(t.of));

  const lines = [];
  if (!inGame(pokemon)) lines.push(form ? t(`Cobblemon alone does not have ${name}: it takes an add-on.`, `Cobblemon seul n’a pas ${name} : il faut une extension.`) : t(`${name} is not in Cobblemon yet.`, `${name} n’est pas encore dans Cobblemon.`));
  if (how.length) lines.push(t(`How to get ${name}:`, `Comment obtenir ${name} :`), ...how.map((line) => `- ${line}`));
  if (next.length) lines.push(t(`How ${name} evolves:`, `Comment ${name} évolue :`), ...next.map((line) => `- ${line}`));
  else if (inGame(pokemon)) lines.push(from ? t(`${name} does not evolve further.`, `${name} n’évolue plus.`) : t(`${name} does not evolve, and nothing evolves into it.`, `${name} n’évolue pas, et rien n’évolue vers lui.`));
  if (others.length) lines.push(t('The rest of the family:', 'Le reste de la famille :'), ...others.map((line) => `- ${line}`));
  const mentions = (word) => [...before, ...after, ...rest].some(([en]) => word.test(en));
  const advice = [mentions(/./) && READY, mentions(/ with an? |Link Cable/) && ITEM, mentions(/ bias /) && BIAS].filter(Boolean).map(t.of);
  lines.push(...advice);
  const missing = members.filter((id) => dex().get(id).inGame === 0).map((id) => t.of(names(dex().get(id))));
  if (missing.length > (inGame(pokemon) ? 0 : 1)) lines.push(t(`Not in Cobblemon yet: ${missing.join(', ')}.`, `Pas encore dans Cobblemon : ${missing.join(', ')}.`));
  const anchor = after.length ? species.id : from;
  return {
    lines,
    page: `evolution-guide/${anchor ? `#${steps(anchor).at}` : ''}`,
    pokemon: { number: n, name },
    family: members.map((id) => t.of(names(dex().get(id)))),
    how_to_get_it: how, how_it_evolves: next, ...(others.length && { rest_of_family: others }), advice, ...(missing.length && { not_in_game: missing }),
  };
}

// ---- cobblemon_search ----

const abilities = lazy(() => {
  const index = new Names();
  for (const [id, name] of Object.entries(load('pokemon').abilities)) index.add({ id, name }, [id, ...name]);
  return index;
});
const eggGroups = lazy(() => {
  const index = new Names();
  for (const [id, name] of Object.entries(load('pokemon').eggGroups)) index.add({ id, name }, [id, ...name]);
  return index;
});
/** Everything with this name: "As One" and "Embody Aspect" are the names of several abilities. */
function named(index, what, asked, t) {
  const found = index.all(asked);
  if (!found.length) throw unknown(what, asked, index.near(asked).map((one) => t.of(one.name)), t);
  return { ids: found.map((one) => one.id), name: t.of(found[0].name) };
}

const SORTS = {
  number: { of: ({ species }) => -species.number },
  ...Object.fromEntries(STATS.map((stat, i) => [stat, { of: (one) => traits(one).stats[i], unit: STAT_NAMES[i] }])),
  total: { of: (one) => total(traits(one).stats), unit: ['total of the base stats', 'total des statistiques'] },
  ride_speed: { of: ({ species, form }, { ride: where }) => Math.max(0, ...(form ? [] : species.rides ?? []).filter((one) => !where || one.in === where).map((one) => (one.top ?? one.speed ?? [0, 0])[1])), unit: ['riding speed in blocks per second, fully trained', 'vitesse en blocs par seconde, au maximum'] },
};

function search(args, t) {
  const { type, second_type: second, ability, move, ride: where, egg_group: group, generation, label, sort = 'number', limit = 30 } = args;
  if (![type, second, ability, move, where, group, generation, label, args.sort].some((value) => value !== undefined)) {
    throw new Hint(t('Give at least one filter: type, ability, move, ride, egg_group, generation, label or sort.', 'Donne au moins un filtre : type, ability, move, ride, egg_group, generation, label ou sort.'));
  }
  const wantedAbility = ability && named(abilities(), ['ability', 'Aucun talent'], ability, t);
  const wantedGroup = group && named(eggGroups(), ['egg group', 'Aucun groupe d’œuf'], group, t);
  const [wantedMove] = move ? findMove(move, t) : [];
  const matching = [...dex().values()]
    .flatMap((species) => [{ species }, ...(species.forms ?? []).filter((form) => !form.battle && (form.types || form.stats || form.abilities || form.hidden || form.at)).map((form) => ({ species, form }))])
    .filter((one) => {
      const all = traits(one);
      return (!type || all.types.includes(type)) && (!second || all.types.includes(second))
        && (!wantedAbility || [...(all.abilities || []), ...(all.hidden || [])].some((id) => wantedAbility.ids.includes(id)))
        && (!wantedMove || learns(one, wantedMove).some(({ way }) => PLAIN.includes(way)))
        && (!where || (!one.form && one.species.rides?.some((r) => r.in === where)))
        && (!wantedGroup || all.egg?.includes(wantedGroup.ids[0]))
        && (!generation || one.species.gen === generation)
        && (!label || one.species.labels?.includes(label));
    });
  const by = SORTS[sort];
  const absent = matching.filter((one) => !inGame(one)).map((one) => nameOf(one, t));
  const scored = matching.filter(inGame).map((one) => ({ one, score: by.of(one, args) })).filter(({ score }) => sort !== 'ride_speed' || score > 0).sort((a, b) => b.score - a.score);
  const shown = scored.slice(0, limit);
  const filters = [
    type && t.type(type), second && t.type(second), wantedAbility?.name, wantedMove && t(`learns ${wantedMove.en}`, `apprend ${wantedMove.fr}`),
    where && t(`rideable ${PLACES[where][0]}`, `se monte ${PLACES[where][1]}`), wantedGroup && t(`egg group ${wantedGroup.name}`, `groupe d’œuf ${wantedGroup.name}`), generation && t(`generation ${generation}`, `génération ${generation}`), label && t(label.replace('_', ' '), LABELS[label]),
  ].filter(Boolean);
  const unit = by.unit && t.of(by.unit);
  const lines = [
    `${scored.length} Pokémon${filters.length ? ` (${filters.join(', ')})` : ''}${unit ? t(`, sorted by ${unit}`, `, triés par ${unit}`) : ''}${t.colon.trimEnd()}`,
    shown.map(({ one, score }) => nameOf(one, t) + (unit ? ` (${t.number(score)})` : '')).join(', ') || t('none.', 'aucun.'),
    scored.length > shown.length ? t(`${scored.length - shown.length} more: raise "limit" (200 at most).`, `${scored.length - shown.length} de plus : augmente « limit » (200 au plus).`) : undefined,
    absent.length ? t(`Not in the game yet: ${some(absent, 6, t)}.`, `Pas encore dans le jeu : ${some(absent, 6, t)}.`) : undefined,
  ].filter(Boolean);
  return { lines, count: scored.length, pokemon: shown.map(({ one, score }) => ({ ...identity(one, t), types: typesOf(one, t), ...(unit && { value: score }) })), ...(absent.length && { not_in_game: cut(absent, 6) }) };
}

// ---- what the assistant sees ----

const card = object({ number: integer, name: string });

export const pokemonTools = [
  tool({
    name: 'cobblemon_pokemon',
    title: 'Pokémon data',
    description: 'The data of one Pokémon or form in Cobblemon: types, base stats, abilities, egg groups, gender, catch rate, whether it can be ridden (land, air, water, speed), its other forms, and whether it is in the game yet.',
    input: { pokemon: text('English or French name, form or number: "Charizard", "Hisuian Zoroark", "Dracaufeu", "6".'), full: FULL },
    required: ['pokemon'],
    page: 'spreadsheet/#json',
    output: {
      pokemon: object({ number: integer, name: string, english: string, french: string }), generation: integer, types: list(string), stats: object({}), abilities: list(string), hidden_abilities: list(string),
      egg_groups: list(string), gender: string, catch_rate: integer, in_game: boolean, in_battle_only: boolean, rides: list(object({ where: string, seats: integer, blocks_per_second: list(number), top_speed: list(number) })), forms: list(object({ name: string, types: list(string) })), looks: list(string),
    },
    answer: pokemonOf,
  }),
  tool({
    name: 'cobblemon_evolution',
    title: 'How a Pokémon evolves',
    description: 'How a Pokémon evolves and how to get it from its earlier stage in Cobblemon: level, item, trade or Link Cable, friendship, held item, time, biome, move. Differs from the main games: use it instead of memory.',
    input: { pokemon: text('English or French name, form or number: "Eevee", "Galarian Slowpoke", "Évoli".'), full: FULL },
    required: ['pokemon'],
    page: 'evolution-guide/',
    output: { pokemon: card, family: list(string), how_to_get_it: list(string), how_it_evolves: list(string), rest_of_family: list(string), advice: list(string), not_in_game: list(string) },
    answer: evolutionOf,
  }),
  tool({
    name: 'cobblemon_search',
    title: 'Search Pokémon',
    description: 'Lists the Pokémon that match every filter given (type, ability, move they can learn, rideable, egg group, generation, legendary…), sorted by number, by a stat or by riding speed. Example: the fastest Pokémon to ride in the air is ride "air" with sort "ride_speed".',
    input: {
      type: choice('One of its types.', TYPES),
      second_type: choice('Its other type.', TYPES),
      ability: text('An ability, hidden ones included.'),
      move: text('A move it can learn, by level or TM.'),
      ride: choice('Can be ridden there.', Object.keys(PLACES)),
      egg_group: text('An egg group, such as "Field" or "Dragon".'),
      generation: { type: 'integer', minimum: 1, maximum: 9, description: 'Generation, 1 to 9.' },
      label: choice('A special group.', Object.keys(LABELS)),
      sort: choice('Highest first, except number (default: number).', Object.keys(SORTS)),
      limit: { type: 'integer', minimum: 1, maximum: 200, description: 'How many to list (default: 30).' },
    },
    page: 'spreadsheet/#json',
    output: { count: integer, pokemon: list(object({ number: integer, name: string, types: list(string), value: number })), not_in_game: list(string) },
    answer: search,
  }),
];
