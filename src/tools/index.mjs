// The tools, in the order the assistant sees them.
import { load } from '../data.mjs';
import { addonTools } from './addons.mjs';
import { itemTools } from './items.mjs';
import { moveTools } from './moves.mjs';
import { pokemonTools } from './pokemon.mjs';
import { spawnTools } from './spawns.mjs';

export const tools = [...spawnTools, ...pokemonTools, ...itemTools, ...moveTools, ...addonTools];

const { cobblemon, minecraft } = load('about');
export const instructions = [
  `Facts about Cobblemon ${cobblemon} (the Pokémon mod for Minecraft ${minecraft}), read from the files of the mod.`,
  'Use these tools rather than memory for any question about Cobblemon: spawns, evolutions, recipes, drops and TMs differ from the main Pokémon games and change with each version.',
  'Names are understood in English and French. Rarities are the words of the game: there are no percentages.',
  'The data describes Cobblemon alone: a server or a modpack can change it.',
].join(' ');
