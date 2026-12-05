import type { Kin } from './kinship';
import { plural, termLower } from './igbo';
import type { Person, Relationship } from './types';

export type Side = {
  key: string;
  /** The parent this side runs through (missing for "by marriage" / "also connected"). */
  parentId?: string;
  spouseId?: string;
  kind: 'parent' | 'siblings' | 'marriage' | 'other';
  people: { id: string; label: string }[];
};

/**
 * Splits someone's relatives into the side of the family they connect through:
 * each parent's side, brothers' and sisters' families, the husband's/wife's family, and the rest.
 * Parents, siblings, children and husband/wife themselves are left out (they're "close family").
 */
export function familySides(me: string, people: Person[], rels: Relationship[], kin: (a: string, b: string) => Kin | null): Side[] {
  const parents = new Map<string, string[]>(), children = new Map<string, string[]>(), spouses = new Map<string, string[]>();
  const add = (m: Map<string, string[]>, k: string, v: string) => m.set(k, [...(m.get(k) ?? []), v]);
  for (const r of rels) {
    if (r.type === 'parent_of') { add(parents, r.to_id, r.from_id); add(children, r.from_id, r.to_id); }
    if (r.type === 'spouse_of') { add(spouses, r.from_id, r.to_id); add(spouses, r.to_id, r.from_id); }
  }
  const upFrom = (id: string) => { // id and all their ancestors
    const seen = new Set([id]), q = [id];
    while (q.length) for (const p of parents.get(q.shift()!) ?? []) if (!seen.has(p)) { seen.add(p); q.push(p); }
    return seen;
  };
  const downFrom = (id: string) => {
    const seen = new Set([id]), q = [id];
    while (q.length) for (const c of children.get(q.shift()!) ?? []) if (!seen.has(c)) { seen.add(c); q.push(c); }
    return seen;
  };

  const myParents = parents.get(me) ?? [];
  const lineOf = new Map(myParents.map(p => [p, upFrom(p)])); // each parent + their ancestors
  const mine = downFrom(me);
  const mySpouses = spouses.get(me) ?? [];
  const spouseLines = new Map(mySpouses.map(s => [s, upFrom(s)]));

  const sides = new Map<string, Side>();
  const put = (key: string, base: Omit<Side, 'people' | 'key'>, id: string, label: string) => {
    if (!sides.has(key)) sides.set(key, { key, ...base, people: [] });
    const s = sides.get(key)!;
    if (!s.people.some(x => x.id === id)) s.people.push({ id, label });
  };
  const placeOf = new Map<string, string>();

  // pass 1: blood relatives, by which parent's ancestors they share
  const pending: { id: string; label: string }[] = [];
  for (const p of people) {
    if (p.id === me || p.placeholder || mine.has(p.id)) continue;
    const k = kin(me, p.id);
    if (!k || k.group === 'immediate') continue;
    const theirs = upFrom(p.id);
    const through = myParents.filter(par => [...lineOf.get(par)!].some(a => theirs.has(a)));
    if (through.length > 1) { put('siblings', { kind: 'siblings' }, p.id, k.label); placeOf.set(p.id, 'siblings'); continue; }
    if (through.length === 1) { put(`p:${through[0]}`, { kind: 'parent', parentId: through[0] }, p.id, k.label); placeOf.set(p.id, `p:${through[0]}`); continue; }
    const viaSpouse = mySpouses.find(s => [...spouseLines.get(s)!].some(a => theirs.has(a)) || downFrom(s).has(p.id));
    if (viaSpouse) { put(`s:${viaSpouse}`, { kind: 'marriage', spouseId: viaSpouse }, p.id, k.label); placeOf.set(p.id, `s:${viaSpouse}`); continue; }
    pending.push({ id: p.id, label: k.label });
  }
  // pass 2: people who married into a side join that side (an aunt by marriage is on that parent's side);
  // husbands and wives of my brothers and sisters go with the siblings
  const siblingIds = new Set(myParents.flatMap(p => children.get(p) ?? []));
  for (let round = 0; round < 3 && pending.length; round++) {
    for (let i = pending.length - 1; i >= 0; i--) {
      const x = pending[i];
      const partnerSide = (spouses.get(x.id) ?? []).map(s => placeOf.get(s) ?? (siblingIds.has(s) ? 'siblings' : undefined)).find(Boolean);
      if (!partnerSide) continue;
      const base: Omit<Side, 'people' | 'key'> = sides.get(partnerSide) ?? { kind: 'siblings' };
      put(partnerSide, { kind: base.kind, parentId: base.parentId, spouseId: base.spouseId }, x.id, x.label);
      placeOf.set(x.id, partnerSide);
      pending.splice(i, 1);
    }
  }
  pending.forEach(x => put('other', { kind: 'other' }, x.id, x.label));

  const order = (s: Side) => (s.kind === 'parent' ? myParents.indexOf(s.parentId!) : s.kind === 'siblings' ? 10 : s.kind === 'marriage' ? 20 : 30);
  return [...sides.values()].sort((a, b) => order(a) - order(b));
}

/** "2 grandparents · 3 aunts & uncles · 6 cousins" */
export function summarize(labels: string[]) {
  const buckets: [RegExp, string, string][] = [
    [/grand(mother|father|parent)/i, 'grandparent', 'grandparents'],
    [/grand(son|daughter|child)/i, 'grandchild', 'grandchildren'],
    [/niece|nephew/i, 'niece or nephew', 'nieces & nephews'],
    [/aunt|uncle/i, 'aunt or uncle', 'aunts & uncles'],
    [/cousin/i, 'cousin', 'cousins'],
    [/in-law|step|spouse|wife|husband|partner|by marriage/i, 'in-law', 'in-laws'],
  ];
  const counts = new Map<string, number>();
  const one = new Map<string, string>();
  for (const l of labels) {
    const b = buckets.find(([re]) => re.test(l));
    const key = b ? b[2] : 'others';
    counts.set(key, (counts.get(key) ?? 0) + 1);
    one.set(key, b ? b[1] : 'other relative');
  }
  return [...counts].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n} ${n === 1 ? termLower(one.get(k)!) : plural(k)}`).join(' · ');
}
