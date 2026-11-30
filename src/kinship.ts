import type { Relationship } from './types';
import { roleOfOther } from './relationships';

export type KinGroup = 'immediate' | 'grand' | 'auntuncle' | 'cousin' | 'inlaw' | 'other';
export type Kin = { label: string; group: KinGroup };

export const GROUP_TITLES: Record<KinGroup, string> = {
  immediate: 'Immediate family',
  grand: 'Grandparents & grandchildren',
  auntuncle: 'Aunts, uncles, nieces & nephews',
  cousin: 'Cousins',
  inlaw: 'In-laws & family by marriage',
  other: 'Also connected',
};
export const GROUP_ORDER: KinGroup[] = ['immediate', 'grand', 'auntuncle', 'cousin', 'inlaw', 'other'];

const ORD = ['', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth'];
const ordinal = (n: number) => ORD[n] ?? `${n}th`;
const greats = (n: number) => (n <= 0 ? '' : n === 1 ? 'Great-' : n === 2 ? 'Great-great-' : `${n}× great-`);
const removedText = (n: number) => (n === 1 ? ' once removed' : n === 2 ? ' twice removed' : ` ${n} times removed`);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Works out how everyone is related, from the parent links people enter.
 * Built once per tree, then `kin(a, b)` answers "what is b to a?".
 */
export function buildKinship(rels: Relationship[]) {
  // parents, including parents implied by sibling links (siblings share their parents)
  const parents = new Map<string, Set<string>>();
  const addParent = (child: string, p: string) => {
    if (!parents.has(child)) parents.set(child, new Set());
    parents.get(child)!.add(p);
  };
  rels.filter(r => r.type === 'parent_of').forEach(r => addParent(r.to_id, r.from_id));

  const realParents = (id: string) => [...(parents.get(id) ?? [])];
  const sibRoot = new Map<string, string>();
  const find = (x: string): string => {
    const p = sibRoot.get(x) ?? x;
    if (p === x) return x;
    const root = find(p);
    sibRoot.set(x, root);
    return root;
  };
  rels.filter(r => r.type === 'sibling_of').forEach(r => sibRoot.set(find(r.from_id), find(r.to_id)));
  const groups = new Map<string, string[]>();
  [...sibRoot.keys()].forEach(id => {
    const g = find(id);
    groups.set(g, [...(groups.get(g) ?? []), id]);
  });
  groups.forEach((members, root) => {
    if (!members.includes(root)) members.push(root);
    const shared = new Set(members.flatMap(realParents));
    if (!shared.size) shared.add(`virtual:${root}`); // unknown shared parent
    members.forEach(m => shared.forEach(p => addParent(m, p)));
  });

  const grandparentLinks = new Map<string, string[]>();
  rels.filter(r => r.type === 'grandparent_of').forEach(r => {
    grandparentLinks.set(r.to_id, [...(grandparentLinks.get(r.to_id) ?? []), r.from_id]);
  });

  const ancestorCache = new Map<string, Map<string, number>>();
  const ancestors = (id: string) => {
    const hit = ancestorCache.get(id);
    if (hit) return hit;
    const dist = new Map<string, number>([[id, 0]]);
    const queue = [id];
    while (queue.length) {
      const cur = queue.shift()!;
      const d = dist.get(cur)!;
      const ups: [string, number][] = [
        ...[...(parents.get(cur) ?? [])].map(p => [p, d + 1] as [string, number]),
        ...(grandparentLinks.get(cur) ?? []).map(g => [g, d + 2] as [string, number]),
      ];
      for (const [p, nd] of ups) {
        if (!dist.has(p) || dist.get(p)! > nd) { dist.set(p, nd); queue.push(p); }
      }
    }
    ancestorCache.set(id, dist);
    return dist;
  };

  const spousesOf = (id: string) =>
    rels.filter(r => r.type === 'spouse_of' && (r.from_id === id || r.to_id === id)).map(r => (r.from_id === id ? r.to_id : r.from_id));

  /** Blood relationship: what `other` is to `viewer`, or null if no shared ancestor is recorded. */
  function blood(viewer: string, other: string): Kin | null {
    if (viewer === other) return null;
    const A = ancestors(viewer), B = ancestors(other);
    let best: [number, number] | null = null;
    A.forEach((dv, anc) => {
      const dO = B.get(anc);
      if (dO === undefined) return;
      if (!best || dv + dO < best[0] + best[1] || (dv + dO === best[0] + best[1] && Math.max(dv, dO) < Math.max(...best))) best = [dv, dO];
    });
    if (!best) return null;
    const [dv, dO] = best as [number, number];

    if (dv === 0) return dO === 1 ? { label: 'Child', group: 'immediate' } : { label: `${greats(dO - 2)}grandchild`.replace(/^g/, 'G'), group: 'grand' };
    if (dO === 0) return dv === 1 ? { label: 'Parent', group: 'immediate' } : { label: `${greats(dv - 2)}grandparent`.replace(/^g/, 'G'), group: 'grand' };
    if (dv === 1 && dO === 1) {
      const pv = realParents(viewer), po = realParents(other);
      const shared = pv.filter(p => po.includes(p)).length;
      return { label: pv.length >= 2 && po.length >= 2 && shared === 1 ? 'Half-sibling' : 'Sibling', group: 'immediate' };
    }
    if (dv === 1) return { label: dO === 2 ? 'Niece / nephew' : cap(`${greats(dO - 3).toLowerCase()}grand-niece / nephew`), group: 'auntuncle' };
    if (dO === 1) return { label: cap(`${greats(dv - 2).toLowerCase()}aunt / uncle`), group: 'auntuncle' };
    const degree = Math.min(dv, dO) - 1, removed = Math.abs(dv - dO);
    return { label: `${ordinal(degree)} cousin${removed ? removedText(removed) : ''}`, group: 'cousin' };
  }

  const direct = (viewer: string, other: string) =>
    rels.find(r => (r.from_id === viewer && r.to_id === other) || (r.from_id === other && r.to_id === viewer));

  /** Full answer: blood first, then spouse, explicitly recorded links, then in-laws. */
  function kin(viewer: string, other: string): Kin | null {
    if (viewer === other) return null;
    const b = blood(viewer, other);
    if (b) return b;

    const d = direct(viewer, other);
    if (d?.type === 'spouse_of') return { label: 'Spouse / partner', group: 'immediate' };
    if (d) {
      const label = roleOfOther(d, viewer);
      const group: KinGroup = d.type === 'cousin_of' ? 'cousin' : d.type === 'aunt_uncle_of' ? 'auntuncle'
        : d.type === 'grandparent_of' ? 'grand' : 'immediate';
      return { label, group };
    }

    // other is a blood relative of my spouse
    for (const s of spousesOf(viewer)) {
      const k = blood(s, other) ?? (direct(s, other) && { label: roleOfOther(direct(s, other)!, s), group: 'other' as KinGroup });
      if (!k) continue;
      const map: Record<string, string> = { Parent: 'Parent-in-law', Sibling: 'Sibling-in-law', 'Half-sibling': 'Sibling-in-law', Child: 'Stepchild' };
      return { label: map[k.label] ?? `Spouse's ${k.label.toLowerCase()}`, group: 'inlaw' };
    }
    // other is the spouse of one of my blood relatives
    for (const s of spousesOf(other)) {
      const k = blood(viewer, s);
      if (!k) continue;
      const map: Record<string, string> = {
        Sibling: 'Sibling-in-law', 'Half-sibling': 'Sibling-in-law', Child: 'Child-in-law', Parent: 'Step-parent',
        'Aunt / uncle': 'Aunt / uncle by marriage', Grandparent: 'Step-grandparent',
      };
      return { label: map[k.label] ?? `${k.label}'s spouse`, group: 'inlaw' };
    }
    return null;
  }

  return { kin, blood };
}
