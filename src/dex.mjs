// The Pokémon, their forms, and the names people give them.
import { lazy, load } from './data.mjs';
import { Names, unknown } from './find.mjs';
import { speaker } from './words.mjs';

/** Every species, by id. */
export const dex = lazy(() => new Map(load('pokemon').species.map((species) => [species.id, species])));

// How a form changes the name, in English and in French. The other forms go in parentheses.
const PATTERNS = {
  Alolan: ['Alolan %', '% d’Alola'],
  Galarian: ['Galarian %', '% de Galar'],
  Hisuian: ['Hisuian %', '% de Hisui'],
  Paldean: ['Paldean %', '% de Paldea'],
  Valencian: ['Valencian %', '% de Valencia'],
  Mega: ['Mega %', 'Méga-%'],
  Primal: ['Primal %', 'Primo-%'],
  Gigantamax: ['Gigantamax %', '% Gigamax'],
  Eternamax: ['Eternamax %', '% Infinimax'],
};

/** "Vulpix", "Alolan Vulpix", "Mega Charizard X", "Heat Rotom", "Basculin (White-Striped Form)". */
export function nameOf({ species, form }, t) {
  const name = t.of([species.en, species.fr]);
  if (!form) return name;
  const label = t.of(form.as);
  if (label.toLowerCase().includes(name.toLowerCase())) return label;
  const pattern = PATTERNS[form.as[0].split(/[ ,]/)[0]];
  if (!pattern) return `${name} (${label})`;
  const rest = label.replace(/^[^ ,]+,? ?/, '');
  return t.of(pattern).replace('%', name) + (rest && (/^([XY]$|\()/.test(rest) ? ` ${rest}` : ` (${rest})`));
}

const names = lazy(() => {
  const index = new Names();
  const [en, fr] = [speaker('en'), speaker('fr')];
  for (const species of dex().values()) {
    const number = String(species.number);
    index.add({ species }, [species.id, species.en, species.fr, number, number.padStart(3, '0'), number.padStart(4, '0')]);
    for (const form of species.forms ?? []) {
      const pokemon = { species, form };
      const labels = form.as[0] === 'Gigantamax' ? [...form.as, 'gmax'] : form.as;
      const mixed = [species.en, species.fr].flatMap((name) => labels.flatMap((label) => [`${label} ${name}`, `${name} ${label}`]));
      index.add(pokemon, [nameOf(pokemon, en), nameOf(pokemon, fr), ...mixed]);
    }
  }
  return index;
});

/** The Pokémon with this name, as { species, form }. Throws a Hint with the closest names if there is none. */
export function findPokemon(text, t) {
  const [found] = names().all(text);
  if (found) return found;
  throw unknown(['Pokémon', 'Aucun Pokémon'], text, names().near(text).map((pokemon) => nameOf(pokemon, t)), t);
}

export const inGame = ({ species, form }) => species.inGame !== 0 && !form?.missing;

/** What a form has of its own, completed with what it shares with its species. */
export const traits = ({ species, form }) => ({ ...species, ...form });

export const identity = (pokemon, t) => ({ number: pokemon.species.number, name: nameOf(pokemon, t) });
