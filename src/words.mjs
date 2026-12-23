// Every answer exists in English and in French. A "pair" is [English, French].
import { load } from './data.mjs';

/** Returns t, the function that picks the language: t('Yes', 'Oui'). */
export function speaker(language = 'en') {
  const french = language === 'fr';
  const t = (en, fr) => (french ? fr : en);
  const join = (items, word) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} ${word} ${items.at(-1)}`);
  t.french = french;
  t.of = (pair) => pair[french ? 1 : 0];
  t.colon = t(': ', ' : ');
  t.semicolon = t('; ', ' ; ');
  t.and = (items) => join(items, t('and', 'et'));
  t.or = (items) => join(items, t('or', 'ou'));
  t.number = (n) => (french ? String(n).replace('.', ',') : String(n));
  t.range = ([low, high]) => (low === high ? t.number(low) : `${t.number(low)} ${t('to', 'à')} ${t.number(high)}`);
  t.levels = (range) => `${t('level', 'niveau')} ${t.range(range)}`;
  t.type = (id) => t.of(load('about').types[id]);
  return t;
}

export const capital = (text) => text[0].toUpperCase() + text.slice(1);

/** The beginning of a list that is too long; one more than the limit is not worth a cut. */
export const cut = (items, count) => (items.length <= count + 1 ? items : items.slice(0, count));

/** The same, in words, with how many are left out. */
export function some(names, count, t) {
  const left = names.length - cut(names, count).length;
  return cut(names, count).join(', ') + (left ? t(` and ${left} more`, ` et ${left} autres`) : '');
}
