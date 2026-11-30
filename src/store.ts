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
  /** Family whose invite link this device joined with (pre-selected when adding yourself). */
  joinedFamilyId: string | null;
  /** What `other` is to `viewer` (e.g. "First cousin"), or null if no link is recorded. */
  kin: (viewer: string, other: string) => Kin | null;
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
