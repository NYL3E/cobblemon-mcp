// The game data ships with the server, as JSON files in data/.
// Each file is read once, the first time a tool needs it: the server starts without loading any of the big ones.
import { readFileSync } from 'node:fs';

const files = new Map();

export function load(name) {
  if (!files.has(name)) {
    files.set(name, JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8')));
  }
  return files.get(name);
}

/** Builds a value the first time it is asked for, then keeps it. */
export function lazy(build) {
  let value;
  return () => (value ??= build());
}
