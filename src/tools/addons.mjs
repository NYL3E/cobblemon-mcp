// Add-ons (cobblemon_addon), and what this data is (cobblemon_data_info).
import { lazy, load } from '../data.mjs';
import { Names, unknown } from '../find.mjs';
import { list, object, string, text } from '../schema.mjs';
import { tool } from './tool.mjs';

const addons = lazy(() => {
  const index = new Names();
  for (const addon of load('addons').addons) {
    index.add(addon, [addon.name, addon.slug, addon.id ?? addon.slug, addon.name.replace(/^cobblemon:? /i, ''), addon.name.replace(/ *[([].*$/, '')]);
  }
  return index;
});
const LOADERS = { fabric: 'Fabric', neoforge: 'NeoForge', datapack: 'datapack' };
const RESULTS = { works: ['works', 'marche'], 'may crash': ['may crash', 'peut planter'], 'refuses to start': ['refuses to start', 'refuse de démarrer'], 'no code to check': ['has no code to check', 'n’a pas de code à vérifier'] };

function addonOf({ name: asked }, t) {
  const { checked, addons: all } = load('addons');
  const [addon] = addons().all(asked);
  if (!addon) {
    const other = t(
      `Only the ${all.length} most downloaded add-ons were checked, on ${checked}; the page below checks any other file, on your computer.`,
      `Seules les ${all.length} extensions les plus téléchargées ont été vérifiées, le ${checked} ; la page ci-dessous vérifie tout autre fichier, sur ton ordinateur.`,
    );
    throw unknown(['add-on', 'Aucune extension'], asked, addons().near(asked).map((one) => one.name), t, other);
  }
  const versions = addon.on.map(([loader, version, result, released]) => ({ loader: LOADERS[loader], version, released, result: t.of(RESULTS[result]) }));
  const { cobblemon } = load('about');
  return {
    lines: [
      t(`${addon.name} with Cobblemon ${cobblemon}:`, `${addon.name} avec Cobblemon ${cobblemon} :`),
      ...versions.map((one) => `- ${t(`version ${one.version} for ${one.loader}, released ${one.released}`, `version ${one.version} pour ${one.loader}, sortie le ${one.released}`)}${t.colon}${one.result}`),
      addon.problem && t.of(addon.problem),
      addon.fix && t.of(addon.fix),
      t(`Its code was compared with the code of Cobblemon ${cobblemon} on ${checked}; it was not played. A later version may differ.`, `Son code a été comparé à celui de Cobblemon ${cobblemon} le ${checked} ; il n’a pas été joué. Une version plus récente peut différer.`),
    ].filter(Boolean),
    addon: { name: addon.name, modrinth: addon.slug, ...(addon.id && { mod_id: addon.id }) },
    versions, ...(addon.problem && { problem: t.of(addon.problem) }), ...(addon.fix && { what_to_do: t.of(addon.fix) }), checked,
  };
}

function about(_, t) {
  const { cobblemon, minecraft, read, counts } = load('about');
  return {
    lines: [
      t(`Read from the files of Cobblemon ${cobblemon} for Minecraft ${minecraft}, on ${read}, in English and French.`, `Lu dans les fichiers de Cobblemon ${cobblemon} pour Minecraft ${minecraft}, le ${read}, en anglais et en français.`),
      `${counts.map(([count, ...what]) => `${count} ${t.of(what)}`).join(', ')}.`,
      t('It describes Cobblemon alone: a server, a modpack or a datapack can change spawns, drops and recipes.', 'Cela décrit Cobblemon seul : un serveur, un modpack ou un datapack peut changer apparitions, butins et recettes.'),
      t('Rarities are the words of the game. Spawn weights and drop chances are left out on purpose.', 'Les raretés sont les mots du jeu. Poids d’apparition et chances de butin sont laissés de côté exprès.'),
      t('Nothing was tested in game: everything comes from the files and the code.', 'Rien n’a été essayé en jeu : tout vient des fichiers et du code.'),
    ],
    minecraft, read_on: read, counts: Object.fromEntries(counts.map(([count, what]) => [what, count])),
  };
}

export const addonTools = [
  tool({
    name: 'cobblemon_addon',
    title: 'Does an add-on work?',
    description: 'Whether a Cobblemon add-on works with this version of Cobblemon, on Fabric and NeoForge: works, may crash, or refuses to start, with the problem and what to do. Covers the most downloaded add-ons.',
    input: { name: text('Name of the add-on, its Modrinth slug or its mod id: "Mega Showdown", "cobblemon-pokenav", "cobblenav".') },
    required: ['name'],
    page: 'mod-checker/',
    output: { addon: object({ name: string, modrinth: string, mod_id: string }), versions: list(object({ loader: string, version: string, released: string, result: string })), problem: string, what_to_do: string, checked: string },
    answer: addonOf,
  }),
  tool({
    name: 'cobblemon_data_info',
    title: 'About this data',
    description: 'Which version of Cobblemon and Minecraft this data describes, when it was read, how much there is, and its limits.',
    page: 'mcp-server/',
    output: { minecraft: string, read_on: string, counts: object({}) },
    answer: about,
  }),
];
