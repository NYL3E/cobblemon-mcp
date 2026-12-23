// The items, by name.
import { lazy, load } from './data.mjs';
import { Names, unknown } from './find.mjs';

export const itemName = (id, t) => t.of(load('items').names[id] ?? load('items').any[id]);

const names = lazy(() => {
  const index = new Names();
  for (const [id, name] of Object.entries(load('items').names)) if (!id.startsWith('#')) index.add(id, [id, ...name]);
  return index;
});

/** The items with this name or this id. In French, three names are shared by a Cobblemon item and a Minecraft one. */
export function itemsCalled(text) {
  const id = text.trim().toLowerCase();
  return id.includes(':') && load('items').names[id] ? [id] : names().all(text);
}
export const itemsLike = (text) => names().near(text);
export const unknownItem = (text, suggestions, t) => unknown(['item', 'Aucun objet'], text, suggestions, t);

/** The recipe book: every item Cobblemon adds or crafts, by id. */
export const book = lazy(() => new Map(load('items').items.map((item) => [item.id, item])));

/** Every recipe that uses an item, directly or through "any plank" and the like: Map(item → [made item, …]). */
export const uses = lazy(() => {
  const { any, items } = load('items');
  const found = new Map();
  for (const { id, recipes = [] } of items) {
    const needed = recipes.flatMap((recipe) => recipe.need).filter(Boolean).flatMap((one) => one.split('|'));
    for (const one of new Set(needed.flatMap((part) => any[part]?.[2] ?? [part]))) {
      if (!found.has(one)) found.set(one, []);
      found.get(one).push(id);
    }
  }
  return found;
});
