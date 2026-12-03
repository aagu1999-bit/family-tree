import { createContext, useContext } from 'react';
import type { Family, Person, Tree } from './types';
import type { Kin } from './kinship';

export const ls = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } },
  del: (k: string) => { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};

export type Ctx = {
  code: string;
  familyName: string;
  tree: Tree;
  byId: Map<string, Person>;
  meId: string | null;
  setMe: (id: string | null) => void;
  refresh: () => Promise<void>;
  /** Family chosen on this device's "Which family are you from?" screen (pre-ticked when adding yourself). */
  joinedFamilyId: string | null;
  chooseFamily: () => void;
  /** Admin PIN once unlocked on this device (kept only for this browser tab). */
  adminPin: string | null;
  setAdminPin: (pin: string | null) => void;
  /** What `other` is to `viewer` (e.g. "First cousin"), or null if no link is recorded. */
  kin: (viewer: string, other: string) => Kin | null;
  /** Like kin, but only relationships proven through recorded parents (shared ancestors). */
  bloodKin: (viewer: string, other: string) => Kin | null;
  familiesOf: (personId: string) => Family[];
  /** Ticked families, or, if none, the families inherited from their parents (recursively). */
  shownFamiliesOf: (personId: string) => { families: Family[]; inherited: boolean };
  /** Colour slot 1–8 by creation order; 0 (neutral) past eight. */
  familySlot: (familyId: string) => number;
};

export const AppCtx = createContext<Ctx>(null as unknown as Ctx);
export const useApp = () => useContext(AppCtx);

export const go = (path: string) => { window.location.hash = path; };

/** "the Johnson Family" — avoids "the The Johnson Family" when the name already starts with "The". */
export const theFamily = (name: string) => (/^the\s/i.test(name) ? name.replace(/^the/i, 'the') : `the ${name}`);

export const session = {
  get: (k: string) => { try { return sessionStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { sessionStorage.setItem(k, v); } catch { /* ignore */ } },
  del: (k: string) => { try { sessionStorage.removeItem(k); } catch { /* ignore */ } },
};

/** "okeke" -> "The Okeke Family"; names that already say "family" are kept as typed. */
export const familyNameFrom = (typed: string) => {
  const t = typed.trim().replace(/\s+/g, ' ');
  if (!t) return '';
  if (/family/i.test(t)) return t;
  const cap = t.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  return `The ${cap} Family`;
};

const TITLES = /^(uncle|aunt|aunty|auntie|cousin|grandpa|grandma|grandmother|grandfather|granny|papa|mama|mum|mom|dad|daddy|mummy|brother|sister|bro|sis|mr|mrs|ms|miss|dr|chief|sir|lady|nna|nne|nnem|nnam|deacon|pastor|rev)\.?$/i;
/** What you'd call someone in a sentence: "Uncle Anayo" -> "Anayo", "Julia Durugo" -> "Julia". */
export const callName = (fullName: string) => {
  // descriptive names ("Cynthia's grandparent", "Shared ancestor of …") are used whole
  if (/'s\s|^(shared ancestor|parent of|parents not)/i.test(fullName)) return fullName.trim();
  const words = fullName.trim().split(/\s+/);
  while (words.length > 1 && TITLES.test(words[0])) words.shift();
  return words[0] ?? fullName;
};

/** "The Umuaka Family" -> "Umuaka" (for headings like "The whole Umuaka family"). */
export const familyCore = (name: string) => name.trim().replace(/^the\s+/i, '').replace(/\s+family$/i, '') || name;
