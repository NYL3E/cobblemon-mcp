// Where Pokémon spawn: from the Pokémon (cobblemon_spawns) or from the place (cobblemon_place).
import { lazy, load } from '../data.mjs';
import { dex, findPokemon, identity, nameOf, traits } from '../dex.mjs';
import { Names, unknown } from '../find.mjs';
import { boolean, choice, flag, integer, list, object, range, string, text } from '../schema.mjs';
import { capital, cut, some } from '../words.mjs';
import { FULL, tool } from './tool.mjs';

const RARITIES = ['common', 'uncommon', 'rare', 'ultra-rare'];
const ALPHA = 4; // the rarity of the herds led by an Alpha
const TYPES = Object.keys(load('about').types);

/** Every spawn rule, unpacked. Biomes are a mask with one bit per biome. */
const rules = lazy(() => {
  const { zones, notes, rules: packed, forms, held } = load('spawns');
  const masks = zones.map((zone) => BigInt(`0x${zone || 0}`));
  return packed.map(([id, rarity, zone, noteIds, herd, members]) => ({
    id,
    rarity,
    biomes: masks[zone],
    notes: noteIds.map((i) => notes[i]),
    herd,
    members: members.map(([species, low, high, form = 0, role = 0, alpha = 0, item = 0]) => ({
      species, levels: [low, high], label: forms[form] && forms[form][0], role, alpha: alpha === 1, item: held[item] || undefined,
    })),
  }));
});
const has = (rule, kind) => rule.notes.some((note) => note[0] === kind);
const works = (rule) => !has(rule, 'mod'); // false for a rule that does nothing without another mod
const ordinary = (rule) => rule.rarity !== ALPHA && works(rule);
const span = (members) => [Math.min(...members.map((m) => m.levels[0])), Math.max(...members.map((m) => m.levels[1]))];
const formOf = (species, label) => species.forms?.find((form) => form.as[0] === label);

// ---- words ----

const rarityOf = (rarity, t) => t.of(load('spawns').rarities[rarity]);

const WHEN = { day: ['by day', 'le jour'], night: ['at night', 'la nuit'], dusk: ['at dusk', 'au crépuscule'] };
const CONDITIONS = {
  near: ['near % (4 blocks at most)', 'près de : % (4 blocs au plus)'],
  on: ['standing on %', 'posé sur : %'],
  structure: ['structure: %', 'structure : %'],
  except: ['except %', 'sauf %'],
  mod: ['needs another mod: %', 'demande un autre mod : %'],
};
function condition([kind, en, fr], t) {
  if (kind === 'time') return t.of(WHEN[en]);
  if (en.startsWith('never works')) return t(en, fr);
  return CONDITIONS[kind] ? t.of(CONDITIONS[kind]).replace('%', t(en, fr)) : t(en, fr);
}

const WORLDS = [['the Overworld', 'l’Overworld'], ['the Nether', 'le Nether'], ['the End', 'l’End']];
/** The biomes of a mask: a list of names, or "anywhere in the Overworld except…" when only a few are missing. */
function biomeNames(mask, t) {
  const { biomes, worlds } = load('spawns');
  let first = 0;
  return worlds.flatMap((size, world) => {
    const start = first;
    first += size;
    const [inside, outside] = [[], []];
    for (let i = start; i < first; i++) ((mask >> BigInt(i)) & 1n ? inside : outside).push(t.of(biomes[i].slice(1)));
    if (!inside.length) return [];
    const everywhere = t(`anywhere in ${WORLDS[world][0]}`, `partout dans ${WORLDS[world][1]}`);
    if (!outside.length) return [everywhere];
    return inside.length > 30 ? [`${everywhere}, ${t('except', 'sauf')} ${outside.sort().join(', ')}`] : [inside.sort().join(', ')];
  }).join(t.semicolon);
}

const ROLES = [null, ['leader', 'à la tête'], ['follower', 'membre'], ['leader or follower', 'à la tête ou membre']];
function herdOf(rule, member, t) {
  if (!rule.herd) return undefined;
  return t(`${ROLES[member.role || 3][0]} of a herd of ${rule.herd} at most`, `${ROLES[member.role || 3][1]} d’une horde de ${rule.herd} au plus`);
}

/** One spawn rule in full, for one of its Pokémon. The form is only named when nobody asked for it. */
function detail(rule, member, asked, t) {
  const species = dex().get(member.species);
  const form = asked ? undefined : formOf(species, member.label);
  const herd = herdOf(rule, member, t);
  const conditions = rule.notes.map((note) => condition(note, t));
  const where = biomeNames(rule.biomes, t);
  return {
    line: [
      where || t('no biome of Minecraft', 'aucun biome de Minecraft'),
      ...conditions, t.levels(member.levels), herd, member.alpha && 'Alpha', form && nameOf({ species, form }, t),
      member.item && t(`may hold: ${member.item[0]}`, `peut tenir : ${member.item[1]}`),
    ].filter(Boolean).join(t.semicolon),
    data: {
      rule: rule.id, rarity: rarityOf(rule.rarity, t), where, conditions, levels: member.levels,
      ...(form && { form: nameOf({ species, form }, t) }), ...(herd && { herd }), alpha: member.alpha, ...(member.item && { held_item: t.of(member.item) }),
    },
  };
}

// ---- cobblemon_spawns ----

const MANNERS = [
  ['', ''],
  ['in herds, or alone with a Poké Snack: ', 'en horde, ou seul avec un Poké Snack : '],
  ['in herds: ', 'en horde : '],
  ['alone, with a Poké Snack: ', 'seul, avec un Poké Snack : '],
  ['fishing: ', 'à la pêche : '],
  ['leading a herd: ', 'à la tête d’une horde : '],
];

/** The habitats where a Pokémon lives, the most common first. */
function habitatsOf({ species, form }, t) {
  const found = load('habitats').habitats.flatMap((habitat) => habitat.pokemon
    .filter((one) => one.id === species.id && (!form || one.as === form.as[0]))
    .map((one) => ({ habitat, label: form ? undefined : formOf(species, one.as), rarity: one.r, levels: one.lv })));
  // A habitat can list the same Pokémon several times, for instance once on the ground and once in the water.
  const same = (a) => (b) => a.habitat === b.habitat && a.label === b.label && a.rarity === b.rarity && String(a.levels) === String(b.levels);
  return found.filter((one, i) => found.findIndex(same(one)) === i).sort((a, b) => a.rarity - b.rarity).map(({ habitat, label, rarity, levels }) => ({
    name: t.of([habitat.en, habitat.fr]), ...(label && { form: t.of(label.as) }), rarity: rarityOf(rarity, t), levels, ...(habitat.locate && { command: habitat.locate }),
  }));
}

/** Why a Pokémon never spawns, and how to get it anyway. */
function absence(pokemon, t) {
  const { species, form } = pokemon;
  const name = nameOf(pokemon, t);
  if (species.inGame === 0) return t(`${name} is not in Cobblemon yet.`, `${name} n’est pas encore dans Cobblemon.`);
  if (form?.missing) {
    return t(
      `Cobblemon alone does not have ${name}: it knows its types and stats, but has no model and no spawn for it. It takes an add-on.`,
      `Cobblemon seul n’a pas ${name} : il connaît ses types et ses statistiques, mais n’a ni modèle ni apparition pour lui. Il faut une extension.`,
    );
  }
  if (/^(Mega|Primal)/.test(form?.as[0])) {
    return t(
      `${name} only exists during a battle, and Cobblemon alone has no Mega Evolution: it takes an add-on such as Mega Showdown, and an ordinary ${species.en}.`,
      `${name} n’existe que pendant un combat, et Cobblemon seul n’a pas la Méga-Évolution : il faut une extension comme Mega Showdown, et un ${species.fr} ordinaire.`,
    );
  }
  if (form?.battle) return t(`${name} only exists during a battle: catch an ordinary ${species.en}.`, `${name} n’existe que pendant un combat : attrape un ${species.fr} ordinaire.`);
  const ways = [];
  if (species.fossil) {
    const fossils = species.fossil.map((id) => t.of(load('items').names[id])).join(' + ');
    ways.push(t(`It is revived from a fossil: ${fossils}.`, `Il se ranime avec un fossile : ${fossils}.`));
  }
  const { from } = load('evolutions')[species.id];
  if (from) ways.push(t(`It evolves from ${dex().get(from).en}.`, `Il est l’évolution de ${dex().get(from).fr}.`));
  return [
    t(`${name} has no natural spawn in Cobblemon alone.`, `${name} n’apparaît pas dans la nature avec Cobblemon seul.`),
    ...ways,
    ...(ways.length ? [] : [t('Only a server, a modpack, an add-on or a command can give it.', 'Seuls un serveur, un modpack, une extension ou une commande peuvent le donner.')]),
  ].join(' ');
}

function spawnsOf({ pokemon: asked, full }, t) {
  const pokemon = findPokemon(asked, t);
  const { species, form } = pokemon;
  const { forms, species: wild } = load('spawns');
  const mine = (member) => member.species === species.id && (!form || member.label === form.as[0]);
  const summary = wild[species.id];
  const shown = (summary?.lines ?? []).filter(([labels]) => !form || labels.some((i) => i && forms[i][0] === form.as[0]));
  const places = shown.map(([labels, rarity, manner, alsoInHerds, en, fr]) => {
    const others = form ? [] : labels.filter(Boolean).map((i) => formOf(species, forms[i][0]));
    const named = others.map((one) => (others.length > 1 ? t.of(one.as) : nameOf({ species, form: one }, t)));
    return {
      ...(named.length && { forms: named }),
      rarity: rarityOf(rarity, t),
      where: t.of(MANNERS[manner]) + t(en, fr) + (alsoInHerds ? t(', also in herds', ', aussi en horde') : ''),
    };
  });
  const habitats = habitatsOf(pokemon, t);
  const matching = rules().flatMap((rule) => rule.members.filter(mine).map((member) => ({ rule, member })));
  const levels = places.length ? span(matching.filter(({ rule }) => ordinary(rule)).map(({ member }) => member)) : undefined;
  const alpha = matching.some(({ rule, member }) => member.alpha && works(rule));

  const { number, name } = identity(pokemon, t);
  const note = places.length ? undefined : absence(pokemon, t);
  const lines = places.length
    ? [t(`${name} (#${number}) spawns in the wild, ${t.levels(levels)}:`, `${name} (n° ${number}) apparaît dans la nature, ${t.levels(levels)} :`)]
    : [note];
  for (const { forms: named, rarity, where } of places) lines.push(`- ${named ? `${some(named, 6, t)}, ` : ''}${rarity}${t.colon}${where}`);
  if (alpha) lines.push(t('It can also be an Alpha, higher in level, at the head of a herd.', 'Il peut aussi être un Baron (Alpha), de plus haut niveau, à la tête d’une horde.'));
  else if (matching.some(({ rule }) => rule.rarity === ALPHA && works(rule))) lines.push(t('It can also follow an Alpha in a herd.', 'Il peut aussi suivre un Baron (Alpha) dans une horde.'));
  if (habitats.length) {
    const cards = habitats.map((h) => `${h.name} (${h.form ? `${h.form}, ` : ''}${h.rarity}, ${t.levels(h.levels)})`);
    lines.push(`Habitats${t.colon}${full ? cards.join(', ') : some(cards, 5, t)}`);
  }
  const details = full ? matching.map(({ rule, member }) => ({ rarity: rule.rarity, ...detail(rule, member, form, t) })).sort((a, b) => a.rarity - b.rarity) : [];
  if (details.length) {
    lines.push('', t(`Its ${details.length} spawn rules, one by one:`, `Ses ${details.length} règles d’apparition, une par une :`));
    for (const { rarity, line } of details) lines.push(`- ${rarityOf(rarity, t)}${t.colon}${line}`);
  }
  return {
    lines,
    page: `spawn-locations/#${summary ? `p-${species.slug}` : 'no-spawn'}`,
    pokemon: { number, name },
    spawns: places.length > 0,
    ...(levels && { levels }),
    places,
    alpha,
    habitats: full ? habitats : cut(habitats, 5),
    ...(details.length && { rules: details.map(({ data }) => data) }),
    ...(note && { note }),
  };
}

// ---- cobblemon_place ----

// Other names that players, or the /locate command, give to the same places.
const ALIASES = {
  underground: ['cave', 'caves', 'grotte', 'grottes'],
  'snowy biomes': ['snow', 'neige'],
  thunderstorm: ['thunder', 'storm', 'tempête'],
  'desert temple': ['desert pyramid'],
  'jungle temple': ['jungle pyramid'],
  'woodland mansion': ['mansion'],
  'swamp hut': ['witch hut'],
  'ocean monument': ['monument'],
  'pillager outpost': ['outpost'],
  'Nether fortress': ['fortress'],
  'bastion remnant': ['bastion'],
};

/** The places that a rule can name, by order of preference when two share a name. */
const places = lazy(() => {
  const { biomes, worlds, groups, notes } = load('spawns');
  const index = new Names();
  const without = (word) => word.replace(/ \(.*\)$/, '').replace(/^(?:blocks of an? |blocs d’une? )/, '');
  const add = (kind, name, more, names = []) => index.add({ kind, name, ...more }, [...name, ...name.map(without), ...names, ...(ALIASES[name[0]] ?? [])]);
  let first = 0;
  worlds.forEach((size, world) => {
    const mask = ((1n << BigInt(size)) - 1n) << BigInt(first);
    first += size;
    const name = WORLDS[world];
    add('dimension', name, { mask }, name.map((word) => word.replace(/^(the |le |l’)/, '')));
  });
  biomes.forEach(([id, ...name], i) => add('biome', name, { mask: 1n << BigInt(i), id }, [id]));
  for (const [en, fr, mask] of groups) add('group of biomes', [en, fr], { mask: BigInt(`0x${mask}`) });
  for (const habitat of load('habitats').habitats) add('habitat', [habitat.en, habitat.fr], { habitat }, [habitat.at, `habitats/${habitat.at}`]);
  const words = new Map();
  for (const [kind, en, fr] of notes.slice(1)) {
    if (!['structure', 'near', 'on', 'position', 'sky', 'weather', 'moon', 'mod'].includes(kind) || /^(never works|biome mod)/.test(en)) continue;
    const french = fr.split(', ');
    en.split(', ').forEach((word, i) => words.set(`${kind} ${word}`, [kind, word, french[i]]));
  }
  const KINDS = { structure: 'structure', near: 'block', on: 'block', mod: 'mod' };
  for (const [kind, en, fr] of words.values()) add(KINDS[kind] ?? 'condition', [en, fr], { word: [kind, en] });
  return index;
});

const LITTLE_WORDS = /^(?:(?:in|at|near|on|inside|around|the|an?|dans|en|sur|près de|du|de|des|le|la|les|une?)\s+|[ld]['’])+/i;
function findPlace(asked, t) {
  const found = [asked, asked.trim().replace(LITTLE_WORDS, '')].map((name) => places().all(name)).find((values) => values.length);
  if (!found) throw unknown(['place', 'Aucun lieu'], asked, places().near(asked).map((place) => t.of(place.name)), t);
  if (!found[0].word) return found[0];
  const words = found.filter((place) => place.word); // "woodland mansion" also covers its bedrooms and its dining room
  return { ...words[0], words: words.map((place) => place.word) };
}

const needs = (rule, words) => rule.notes.some(([kind, en]) => words.some(([k, word]) => k === kind && en.split(', ').includes(word)));
const at = (rule, time) => rule.notes.find(([kind]) => kind === 'time')?.[1] === time;

/** The Pokémon of a list of [rule, member], once each, with their best rarity and all their levels at that time. */
function gather(pairs, time) {
  const found = new Map();
  for (const [rule, member] of pairs) {
    const species = dex().get(member.species);
    const form = formOf(species, member.label);
    const apart = form && (form.types || form.at) ? form : undefined; // a look with the same types counts as the ordinary Pokémon
    const key = `${species.id}/${apart?.as[0]}`;
    if (!found.has(key)) found.set(key, { species, form: apart, pairs: [] });
    found.get(key).pairs.push([rule, member]);
  }
  return [...found.values()].flatMap(({ species, form, pairs: mine }) => {
    const now = mine.filter(([rule]) => !time || !has(rule, 'time') || at(rule, time));
    if (!now.length) return [];
    const only = Object.keys(WHEN).find((moment) => mine.every(([rule]) => at(rule, moment)));
    return [{ species, form, time: only, rarity: Math.min(...now.map(([rule]) => rule.rarity)), levels: span(now.map(([, member]) => member)) }];
  }).sort((a, b) => a.species.number - b.species.number);
}

const WIDE = 40; // a rule that covers this many Overworld biomes says little about any of them
const isWide = lazy(() => {
  const overworld = (1n << BigInt(load('spawns').worlds[0])) - 1n;
  const size = new Map();
  return (rule) => {
    const mask = rule.biomes & overworld;
    if (!size.has(mask)) size.set(mask, mask.toString(2).replaceAll('0', '').length);
    return size.get(mask) >= WIDE;
  };
});

function place({ place: asked, time, type, rarity, fishing, full }, t) {
  const spot = findPlace(asked, t);
  if (spot.habitat) return habitat(spot.habitat, { type, rarity, time, full }, t);
  const wanted = (rule) => !fishing || rule.notes.some(([kind, en]) => kind === 'position' && en === 'fishing');
  const kept = (one) => (!type || traits(one).types.includes(type)) && (!rarity || one.rarity === RARITIES.indexOf(rarity));
  const pairs = rules()
    .filter((rule) => (spot.words ? needs(rule, spot.words) : rule.biomes & spot.mask) && (spot.kind === 'mod' ? rule.rarity !== ALPHA : ordinary(rule)) && wanted(rule))
    .flatMap((rule) => rule.members.map((member) => [rule, member]));

  // In a biome, the Pokémon that are at home come first. The others can show up almost anywhere, or need a structure.
  const { species: wild } = load('spawns');
  const atHome = ([rule, member]) => BigInt(`0x${wild[member.species]?.home ?? 0}`) & spot.mask && !isWide()(rule) && !has(rule, 'structure');
  const main = gather(spot.words ? pairs : pairs.filter(atHome), time).filter(kept);
  const known = new Set(main.map(({ species }) => species));
  const others = spot.words ? [] : gather(pairs, time).filter((one) => kept(one) && !known.has(one.species));

  const name = capital(t.of(spot.name));
  const filters = [type && t.type(type), rarity && rarityOf(RARITIES.indexOf(rarity), t), time && t.of(WHEN[time]), fishing && t('fishing', 'à la pêche')].filter(Boolean);
  const what = filters.length ? ` (${filters.join(', ')})` : '';
  const says = !main.length ? t('no Pokémon', 'aucun Pokémon')
    : spot.words ? `${main.length} Pokémon ${main.length > 1 ? t('have', 'ont') : t('has', 'a')} ${t('a spawn rule that needs it', 'une règle d’apparition qui le demande')}`
      : `${main.length} Pokémon ${main.length > 1 ? t('are at home here', 'sont chez eux ici') : t('is at home here', 'est chez lui ici')}`;
  const lines = [`${name}${what}${t.colon}${says}.`];
  const groups = byRarity(main, full, t);
  lines.push(...groups.lines);
  if (spot.kind === 'mod') lines.push(t(`${name} is another mod: without it, these rules do nothing.`, `${name} est un autre mod : sans lui, ces règles ne font rien.`));
  if (spot.words && !main.length) {
    const reasons = new Set(rules().filter((rule) => needs(rule, spot.words)).flatMap((rule) => rule.notes.filter(([kind]) => kind === 'mod')));
    lines.push(...[...reasons].map((note) => `${capital(condition(note, t))}.`));
  }
  if (others.length) {
    const names = others.map((one) => nameOf(one, t));
    lines.push(t(`${others.length} other${others.length > 1 ? 's' : ''} can turn up here, almost anywhere in this dimension or only near a structure${full ? `: ${names.join(', ')}` : ''}.`, `${others.length} autre${others.length > 1 ? 's' : ''} peu${others.length > 1 ? 'ven' : ''}t passer ici, presque partout dans cette dimension ou seulement près d’une structure${full ? ` : ${names.join(', ')}` : ''}.`));
  }
  const pages = { biome: `spawn-locations/?biome=${spot.id}`, structure: 'spawn-locations/#blocks', block: 'spawn-locations/#blocks', 'group of biomes': 'spawn-locations/#biomes' };
  return {
    lines,
    page: pages[spot.kind] ?? 'spawn-locations/',
    place: { kind: spot.kind, name, ...(spot.id && { id: `minecraft:${spot.id}` }) },
    ...(spot.kind === 'group of biomes' && { biomes: biomeNames(spot.mask, t) }),
    count: main.length,
    pokemon: groups.data,
    ...(others.length && { others: { count: others.length, ...(full && { names: others.map((one) => nameOf(one, t)) }) } }),
  };
}

/** Lists Pokémon by rarity, with their levels when asked for everything. */
function byRarity(found, full, t) {
  const lines = [];
  const data = [];
  RARITIES.forEach((_, rarity) => {
    const here = found.filter((one) => one.rarity === rarity);
    if (!here.length) return;
    const cards = here.map((one) => ({ number: one.species.number, name: nameOf(one, t), levels: one.levels, ...(one.time && { when: t.of(WHEN[one.time]) }) }));
    const label = capital(rarityOf(rarity, t));
    const words = cards.map((card) => card.name + (full ? ` (${[t.range(card.levels), card.when].filter(Boolean).join(', ')})` : card.when ? ` (${card.when})` : ''));
    lines.push(`- ${label} (${here.length})${t.colon}${full ? words.join(', ') : some(words, 30, t)}`);
    data.push({ rarity: rarityOf(rarity, t), count: here.length, list: full ? cards : cut(cards, 30) });
  });
  return { lines, data };
}

function habitat(one, { type, rarity, time, full }, t) {
  const found = one.pokemon.map((entry) => {
    const species = dex().get(entry.id);
    return { species, form: formOf(species, entry.as), rarity: entry.r, levels: entry.lv, time: entry.time, lists: entry.in };
  }).filter((entry) => (!type || traits(entry).types.includes(type)) && (!rarity || entry.rarity === RARITIES.indexOf(rarity)) && (!time || !entry.time || entry.time === time))
    .sort((a, b) => a.species.number - b.species.number);
  const name = t.of([one.en, one.fr]);
  const height = one.y ? t(`, between Y ${one.y[0]} and ${one.y[1]}`, `, entre Y ${one.y[0]} et ${one.y[1]}`) : '';
  const where = `${t.of(one.biomes)} (${t.of(one.where)}${height})`;
  const groups = byRarity(found, full, t);
  const lines = [
    t(`${name} is a habitat, a small structure where only its own ${one.pokemon.length} Pokémon spawn.`, `${name} est un habitat, une petite structure où seuls ses ${one.pokemon.length} Pokémon apparaissent.`),
    t(`Where: ${where}.`, `Où : ${where}.`),
    one.locate ? t(`Command: ${one.locate}`, `Commande : ${one.locate}`) : t('No /locate command finds it: look for its biomes.', 'Aucune commande /locate ne la trouve : cherche ses biomes.'),
    ...(found.length < one.pokemon.length ? [t(`Matching your filters: ${found.length || 'none'}.`, `Qui correspondent aux filtres : ${found.length || 'aucun'}.`)] : []),
    ...groups.lines,
    one.phases > 1
      ? t(`Around its Habitat Block (about 16 blocks), one of its ${one.phases} lists is in use at a time, and it changes every 20 minutes.`, `Autour de son Bloc d’habitat (environ 16 blocs), une seule de ses ${one.phases} listes sert à la fois, et elle change toutes les 20 minutes.`)
      : t('They spawn around its Habitat Block, within about 16 blocks.', 'Ils apparaissent autour de son Bloc d’habitat, à environ 16 blocs.'),
  ];
  return {
    lines,
    page: `habitats/#${one.at}`,
    place: { kind: 'habitat', name, where, ...(one.locate && { command: one.locate }) },
    count: found.length,
    pokemon: groups.data,
  };
}

// ---- what the assistant sees ----

const card = object({ number: integer, name: string });

export const spawnTools = [
  tool({
    name: 'cobblemon_spawns',
    title: 'Where a Pokémon spawns',
    description: 'Where to find a Pokémon in the wild: biomes, time of day, weather, blocks or structures it needs, levels, rarity and habitats. If it never spawns, says how to get it. Use this for "where do I find…" and "why does … not spawn".',
    input: { pokemon: text('English or French name, form or number: "Vulpix", "Alolan Vulpix", "Goupix", "37".'), full: FULL },
    required: ['pokemon'],
    page: 'spawn-locations/',
    output: {
      pokemon: card, spawns: boolean, levels: range, places: list(object({ forms: list(string), rarity: string, where: string })), alpha: boolean,
      habitats: list(object({ name: string, form: string, rarity: string, levels: range, command: string })), rules: list(object({ rule: string, rarity: string, where: string, conditions: list(string), levels: range })), note: string,
    },
    answer: spawnsOf,
  }),
  tool({
    name: 'cobblemon_place',
    title: 'What spawns in a place',
    description: 'Which Pokémon spawn in a biome, a group of biomes (forests, mountains…), a dimension, a habitat, a structure (village, igloo…), near a block (lightning rod, PC…) or in a condition (underground, fishing, thunderstorm, full moon…). Rarities are the words of the game: there are no percentages.',
    input: {
      place: text('English or French name, or biome id: "Dark Forest", "minecraft:plains", "Berry Patch", "village".'),
      time: choice('Only what can spawn at this time.', ['day', 'night', 'dusk']),
      type: choice('Only Pokémon of this type.', TYPES),
      rarity: choice('Only Pokémon whose best rarity here is this one.', RARITIES),
      fishing: flag('true: only what can be caught there with a Poké Rod.'),
      full: FULL,
    },
    required: ['place'],
    page: 'spawn-locations/',
    output: {
      place: object({ kind: string, name: string, id: string, where: string, command: string }), biomes: string, count: integer,
      pokemon: list(object({ rarity: string, count: integer, list: list(object({ number: integer, name: string, levels: range, when: string })) })), others: object({ count: integer, names: list(string) }),
    },
    answer: place,
  }),
];
