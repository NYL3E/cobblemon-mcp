// Finds things by their English or French name, and suggests the closest names when nothing matches.

/** An error meant for the assistant: it says what went wrong and what to try next. */
export class Hint extends Error {}

/** "Flabébé", "flabebe" and "cobblemon:flabebe" are the same word. */
export const fold = (text) => text
  .toLowerCase()
  .replace(/^\s*(?:cobblemon|minecraft):/, '')
  .replaceAll('♀', 'f').replaceAll('♂', 'm').replaceAll('œ', 'oe')
  .normalize('NFD')
  .replace(/[^a-z0-9]/g, '');

/** Counts the typos between two words: a letter added, missing or changed, or two neighbors swapped. */
export function typos(a, b, limit) {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let older = [];
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const change = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + change);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], older[j - 2] + 1);
    }
    [older, previous] = [previous, row];
  }
  return previous[b.length];
}

/** A set of names, each one leading to one or several values. */
export class Names {
  #values = new Map();

  add(value, names) {
    for (const key of new Set(names.map(fold))) {
      if (!key) continue;
      const known = this.#values.get(key);
      if (!known) this.#values.set(key, [value]);
      else if (!known.includes(value)) known.push(value);
    }
  }

  /** Every value with exactly this name, singular or plural. */
  all(text) {
    const key = fold(text);
    return this.#values.get(key) ?? this.#values.get(key.replace(/s$/, '')) ?? this.#values.get(`${key}s`) ?? [];
  }

  /** The closest values, best first: a few typos, the start of a name, or a name inside a longer text. */
  near(text, limit = 40) {
    const word = fold(text);
    if (!word) return [];
    const allowed = Math.min(3, Math.ceil(word.length / 4));
    const scores = new Map();
    for (const [key, values] of this.#values) {
      let score = typos(word, key, allowed);
      if (score > allowed) {
        if (word.length > 2 && key.startsWith(word)) score = 1.5;
        else if (key.length > 3 && word.startsWith(key)) score = 1.5;
        else if (word.length > 3 && key.includes(word)) score = 2.5;
        else if (key.length > 4 && word.includes(key)) score = 2.5;
        else continue;
      }
      score += Math.abs(word.length - key.length) / 100;
      for (const value of values) if (!(scores.get(value) <= score)) scores.set(value, score);
    }
    return [...scores].sort((a, b) => a[1] - b[1]).slice(0, limit).map(([value]) => value);
  }
}

/**
 * One word can name two things, one in English and the other in French: "Ultra Ball" is also the French name of the
 * Beast Ball. The language of the answer decides. Returns [the things that have this name in that language, the others].
 */
export function byLanguage(found, text, name, t) {
  const mine = found.filter((one) => fold(t.of(name(one))) === fold(text));
  return mine.length ? [mine, found.filter((one) => !mine.includes(one))] : [found, []];
}
export const namesake = (asked, other, t) => t(`“${asked}” is also the French name of ${other}.`, `« ${asked} » est aussi le nom anglais de : ${other}.`);

/** The error for a name that does not exist, with up to five names that do, or else some advice. */
export function unknown(what, text, suggestions, t, advice = t('Use its English or French name.', 'Donne son nom anglais ou français.')) {
  const asked = text.replace(/\s+/g, ' ').trim();
  const close = [...new Set(suggestions)].slice(0, 5);
  return new Hint([
    t(`No ${what[0]} is called “${asked}”.`, `${what[1]} ne s’appelle « ${asked} ».`),
    close.length ? t(`Did you mean ${t.or(close)}?`, `Voulais-tu dire ${t.or(close)} ?`) : advice,
  ].join(' '));
}
