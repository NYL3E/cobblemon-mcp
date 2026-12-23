// What all the tools have in common.
import { load } from '../data.mjs';
import { Hint } from '../find.mjs';
import { choice, flag, object, problem, string } from '../schema.mjs';
import { speaker } from '../words.mjs';

const PAGES = 'https://pokerayou.academy/en/cobblemon-';
const VERSION = load('about').cobblemon;

/** The option of the tools whose answer can be longer. */
export const FULL = flag('true: every detail. By default the answer is short.');
const language = choice('Language of the answer (default: en). Names are understood in both.', ['en', 'fr']);

/**
 * Makes a tool out of answer(args, t), which returns { lines, page?, ...data }:
 * the lines are the text, the data becomes structuredContent. Both say the same thing.
 * Every answer ends with the version of Cobblemon and the page that has the details.
 */
export function tool({ name, title, description, input, required = [], output, page, answer }) {
  const properties = { ...input, language };
  const inputSchema = { ...object(properties, required), additionalProperties: false };
  const source = (where, t) => t(`Cobblemon ${VERSION}. Details: ${PAGES}${where}`, `Cobblemon ${VERSION}. Détails : ${PAGES}${where}`);
  const text = (lines) => [{ type: 'text', text: lines.join('\n') }];

  function run(given) {
    const args = Object.fromEntries(Object.entries(given).filter(([, value]) => value !== null)); // null means "not given"
    const wrong = problem(inputSchema, args);
    const t = speaker(args.language);
    try {
      if (wrong) throw new Hint(wrong);
      const { lines, page: where = page, ...data } = answer(args, t);
      return { content: text([...lines, '', source(where, t)]), structuredContent: { ...data, cobblemon: VERSION, page: PAGES + where } };
    } catch (error) {
      if (!(error instanceof Hint)) throw error;
      return { content: text([error.message, '', source(page, t)]), isError: true };
    }
  }

  return {
    name,
    title,
    description,
    inputSchema,
    outputSchema: object({ ...output, cobblemon: string, page: string }, ['cobblemon', 'page']),
    annotations: { title, readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run,
  };
}
