import { createContext, useContext } from 'react';
import type { Person, Tree } from './types';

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
};

export const AppCtx = createContext<Ctx>(null as unknown as Ctx);
export const useApp = () => useContext(AppCtx);

export const go = (path: string) => { window.location.hash = path; };

/** "the Johnson Family" — avoids "the The Johnson Family" when the name already starts with "The". */
export const theFamily = (name: string) => (/^the\s/i.test(name) ? name.replace(/^the/i, 'the') : `the ${name}`);
