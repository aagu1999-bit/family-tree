/**
 * Family terms are shown in Igbo with the English in brackets, e.g. "Nne / Nna (Parent)".
 * The app works out relationships in English; these helpers only change what people see.
 * Every Igbo word lives in this file, so corrections (or a dialect's preferred word) go here.
 *
 * The app doesn't record who is male or female, so where Igbo has separate words both are shown
 * (Nne / Nna = mother / father, Di / Nwunye = husband / wife).
 */

export const IGBO = {
  parent: 'Nne / Nna',
  child: 'Nwa',
  sibling: 'Nwanne',
  spouse: 'Di / Nwunye',
  grandparent: 'Nne ochie / Nna ochie',
  grandchild: 'Nwa nwa',
  auntUncle: 'Nwanne nne / nna',
  nieceNephew: 'Nwa nwanne',
  grandNieceNephew: 'Nwa nwa nwanne',
  cousin: 'Nwanne',
  inLaw: 'Ọgọ',
  relative: 'Onye ikwu',
} as const;

const both = (igbo: string, english: string) => `${igbo} (${english})`;

/** The Igbo word for an English relationship label like "First cousin once removed". */
export function igboWord(english: string): string {
  const e = english.trim().toLowerCase();
  if (e === 'aunt / uncle by marriage') return IGBO.parent; // an uncle's wife is called Nne, an aunt's husband Nna
  if (/in-law|^spouse's |'s spouse$/.test(e)) return IGBO.inLaw;
  if (/grand-?niece|grand-?nephew/.test(e)) return IGBO.grandNieceNephew;
  if (/grandparent|grandmother|grandfather/.test(e)) return IGBO.grandparent;
  if (/grandchild|grandson|granddaughter/.test(e)) return IGBO.grandchild;
  if (/great-.*aunt|great-.*uncle|grand-?aunt|grand-?uncle/.test(e)) return IGBO.grandparent; // great-aunts/uncles are called grandparents
  if (/aunt|uncle/.test(e)) return IGBO.auntUncle;
  if (/niece|nephew/.test(e)) return IGBO.nieceNephew;
  if (/cousin/.test(e)) return IGBO.cousin;
  if (/sibling|brother|sister/.test(e)) return IGBO.sibling;
  if (/spouse|partner|husband|wife/.test(e)) return IGBO.spouse;
  if (/step-?parent|^parent|mother|father/.test(e)) return IGBO.parent;
  if (/step-?child|^child|son|daughter/.test(e)) return IGBO.child;
  return IGBO.relative;
}

/** English wording to show next to the Igbo, where it reads better than the app's internal label. */
const ENGLISH: Record<string, string> = { 'Spouse / partner': 'Husband / wife' };
const en = (english: string) => ENGLISH[english] ?? english;

/** "First cousin" -> "Nwanne (First cousin)" */
export const term = (english: string) => both(igboWord(english), en(english));

/** For the middle of a sentence: "your nwanne (first cousin)". */
export const termLower = (english: string) => both(igboWord(english).toLowerCase(), en(english).toLowerCase());

/** Headings for groups of relatives. */
export const GROUP_TERMS = {
  immediate: both('Ezinụlọ', 'Immediate family'),
  grand: both('Nne ochie, nna ochie na ụmụ ụmụ', 'Grandparents & grandchildren'),
  auntuncle: both('Ụmụnne nne / nna na ụmụ nwanne', 'Aunts, uncles, nieces & nephews'),
  cousin: both('Ụmụnne', 'Cousins'),
  inlaw: both('Ndị ọgọ', 'In-laws & family by marriage'),
  other: both('Ndị ikwu ọzọ', 'Also connected'),
} as const;

/** Plural words, used in counts like "6 ụmụnne (cousins)". */
export const PLURAL: Record<string, string> = {
  grandparents: 'ndị nne ochie / nna ochie',
  grandchildren: 'ụmụ ụmụ',
  'nieces & nephews': 'ụmụ nwanne',
  'aunts & uncles': 'ụmụnne nne / nna',
  cousins: 'ụmụnne',
  'in-laws': 'ndị ọgọ',
  others: 'ndị ikwu',
  parents: 'nne na nna',
  children: 'ụmụ',
  siblings: 'ụmụnne',
};
export const plural = (english: string) => (PLURAL[english] ? both(PLURAL[english], english) : english);
