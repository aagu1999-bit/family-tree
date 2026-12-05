import type { Person, RelType, Relationship } from './types';

/** Options shown in the dropdown, phrased as "<other person> is my ___". */
export const REL_OPTIONS = [
  { value: 'parent', label: 'Nne / Nna (Mother / father)' },
  { value: 'child', label: 'Nwa (Son / daughter)' },
  { value: 'spouse', label: 'Di / Nwunye (Husband / wife)' },
  { value: 'sibling', label: 'Nwanne (Brother / sister)' },
  { value: 'grandparent', label: 'Nne ochie / Nna ochie (Grandparent)' },
  { value: 'grandchild', label: 'Nwa nwa (Grandchild)' },
  { value: 'aunt_uncle', label: 'Nwanne nne / nna (Aunt / uncle)' },
  { value: 'niece_nephew', label: 'Nwa nwanne (Niece / nephew)' },
  { value: 'cousin', label: 'Nwanne (Cousin)' },
] as const;

export type RelOption = (typeof REL_OPTIONS)[number]['value'];

/** Convert "other is my <option>" into a stored, directed edge. */
export function toEdge(me: string, other: string, opt: RelOption): { from: string; to: string; type: RelType } {
  switch (opt) {
    case 'parent': return { from: other, to: me, type: 'parent_of' };
    case 'child': return { from: me, to: other, type: 'parent_of' };
    case 'spouse': return { from: me, to: other, type: 'spouse_of' };
    case 'sibling': return { from: me, to: other, type: 'sibling_of' };
    case 'grandparent': return { from: other, to: me, type: 'grandparent_of' };
    case 'grandchild': return { from: me, to: other, type: 'grandparent_of' };
    case 'aunt_uncle': return { from: other, to: me, type: 'aunt_uncle_of' };
    case 'niece_nephew': return { from: me, to: other, type: 'aunt_uncle_of' };
    case 'cousin': return { from: me, to: other, type: 'cousin_of' };
  }
}

/** What the *other* end of `rel` is, from `viewer`'s point of view. */
export function roleOfOther(rel: Relationship, viewer: string): string {
  const viewerIsFrom = rel.from_id === viewer;
  switch (rel.type) {
    case 'parent_of': return viewerIsFrom ? 'Child' : 'Parent';
    case 'grandparent_of': return viewerIsFrom ? 'Grandchild' : 'Grandparent';
    case 'aunt_uncle_of': return viewerIsFrom ? 'Niece / nephew' : 'Aunt / uncle';
    case 'spouse_of': return 'Spouse / partner';
    case 'sibling_of': return 'Sibling';
    case 'cousin_of': return 'Cousin';
  }
}

export const otherEnd = (rel: Relationship, id: string) => (rel.from_id === id ? rel.to_id : rel.from_id);

/** Immediate family around one person, including relatives implied by shared parents. */
export function familyOf(id: string, rels: Relationship[]) {
  const parentsOf = (x: string) => rels.filter(r => r.type === 'parent_of' && r.to_id === x).map(r => r.from_id);
  const childrenOf = (x: string) => rels.filter(r => r.type === 'parent_of' && r.from_id === x).map(r => r.to_id);
  const sym = (t: RelType) => rels.filter(r => r.type === t && (r.from_id === id || r.to_id === id)).map(r => otherEnd(r, id));

  const parents = parentsOf(id);
  const grandparents = new Set<string>(parents.flatMap(parentsOf));
  rels.filter(r => r.type === 'grandparent_of' && r.to_id === id).forEach(r => grandparents.add(r.from_id));

  const siblings = new Set<string>(sym('sibling_of'));
  parents.flatMap(childrenOf).forEach(c => c !== id && siblings.add(c));

  const children = childrenOf(id);
  const grandchildren = new Set<string>(children.flatMap(childrenOf));
  rels.filter(r => r.type === 'grandparent_of' && r.from_id === id).forEach(r => grandchildren.add(r.to_id));

  const extended = rels
    .filter(r => ['aunt_uncle_of', 'cousin_of'].includes(r.type) && (r.from_id === id || r.to_id === id))
    .map(r => ({ id: otherEnd(r, id), role: roleOfOther(r, id) }));

  return {
    grandparents: [...grandparents],
    parents,
    siblings: [...siblings],
    spouses: sym('spouse_of'),
    children,
    grandchildren: [...grandchildren],
    extended,
  };
}

/** Shortest chain of recorded relationships linking a to b (breadth-first search). */
export function findPath(a: string, b: string, rels: Relationship[]) {
  const prev = new Map<string, { from: string; rel: Relationship }>();
  const seen = new Set([a]);
  const queue = [a];
  while (queue.length) {
    const cur = queue.shift()!;
    if (cur === b) break;
    for (const r of rels) {
      if (r.from_id !== cur && r.to_id !== cur) continue;
      const nxt = otherEnd(r, cur);
      if (seen.has(nxt)) continue;
      seen.add(nxt);
      prev.set(nxt, { from: cur, rel: r });
      queue.push(nxt);
    }
  }
  if (!seen.has(b)) return null;
  const steps: { from: string; to: string; role: string }[] = [];
  for (let cur = b; cur !== a; ) {
    const p = prev.get(cur)!;
    steps.unshift({ from: p.from, to: cur, role: roleOfOther(p.rel, p.from) });
    cur = p.from;
  }
  return steps;
}

export function displayAge(p: Person): number | null {
  if (p.birthday) {
    const b = new Date(p.birthday + 'T00:00:00');
    const now = new Date();
    let age = now.getFullYear() - b.getFullYear();
    if (now < new Date(now.getFullYear(), b.getMonth(), b.getDate())) age--;
    return age;
  }
  return p.age;
}

export function findSimilar(name: string, people: Person[]): Person[] {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z\s]/g, '').split(/\s+/).filter(Boolean);
  const words = norm(name);
  if (!words.length || name.trim().length < 3) return [];
  return people.filter(p => {
    const pw = norm(p.full_name);
    const hits = words.filter(w => w.length >= 2 && pw.some(x => x.startsWith(w) || w.startsWith(x)));
    return hits.length >= Math.min(2, words.length);
  });
}
