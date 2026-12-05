import type { Family, Tree } from './types';
import { familyCore } from './store';

export type FamilyLink = { a: string; b: string; count: number };
export type Shown = { families: Family[]; inherited: boolean };

/**
 * Everything about which families people belong to.
 *
 * - born into: the families ticked as "born into"; if none, taken from their parents (so children and
 *   grandchildren don't need tagging). When one parent is marked as having married into the other's
 *   family, the children belong to that family; otherwise they take both parents' families.
 * - married into: families ticked as "married into", plus the families their spouses were born into.
 * - two families are linked when someone from one married someone from the other.
 */
export function buildFamilies(tree: Tree) {
  const fams = tree.families;
  const byFam = new Map(fams.map((f, i) => [f.id, { f, slot: i < 8 ? i + 1 : 0 }]));
  const ticked = new Map<string, Family[]>();
  const tickedBorn = new Map<string, Family[]>();
  const tickedMarried = new Map<string, Family[]>();
  const push = (m: Map<string, Family[]>, k: string, f: Family) => m.set(k, [...(m.get(k) ?? []), f]);
  for (const m of tree.memberships) {
    const f = byFam.get(m.family_id)?.f;
    if (!f) continue;
    push(ticked, m.person_id, f);
    push(m.kind === 'married' ? tickedMarried : tickedBorn, m.person_id, f);
  }

  const parentsOf = new Map<string, string[]>();
  const spousesOf = new Map<string, string[]>();
  for (const r of tree.relationships) {
    if (r.type === 'parent_of') parentsOf.set(r.to_id, [...(parentsOf.get(r.to_id) ?? []), r.from_id]);
    if (r.type === 'spouse_of') {
      spousesOf.set(r.from_id, [...(spousesOf.get(r.from_id) ?? []), r.to_id]);
      spousesOf.set(r.to_id, [...(spousesOf.get(r.to_id) ?? []), r.from_id]);
    }
  }

  // born into: ticked, else inherited from parents (repeated so it flows down generations)
  const inherited = new Map<string, Family[]>();
  const born = (id: string) => tickedBorn.get(id) ?? inherited.get(id) ?? [];
  for (let changed = true, rounds = 0; changed && rounds < 40; rounds++) {
    changed = false;
    for (const p of tree.people) {
      if (tickedBorn.has(p.id)) continue;
      const ps = parentsOf.get(p.id) ?? [];
      // a couple where one married into the other's family: the children belong to that family
      const married = (id: string) => new Set((tickedMarried.get(id) ?? []).map(f => f.id));
      const home = ps.length === 2
        ? [...born(ps[0]).filter(f => married(ps[1]).has(f.id)), ...born(ps[1]).filter(f => married(ps[0]).has(f.id))]
        : [];
      const from = [...new Map((home.length ? home : ps.flatMap(born)).map(f => [f.id, f])).values()];
      if (from.length !== (inherited.get(p.id)?.length ?? 0)) { inherited.set(p.id, from); changed = true; }
    }
  }
  const marriedInto = (id: string): Family[] => {
    const own = new Set(born(id).map(f => f.id));
    const all = [...(tickedMarried.get(id) ?? []), ...(spousesOf.get(id) ?? []).flatMap(born)];
    return [...new Map(all.filter(f => !own.has(f.id)).map(f => [f.id, f])).values()];
  };

  // members of each family
  const bornMembers = new Map<string, string[]>(), marriedMembers = new Map<string, string[]>();
  for (const p of tree.people) {
    born(p.id).forEach(f => bornMembers.set(f.id, [...(bornMembers.get(f.id) ?? []), p.id]));
    marriedInto(p.id).forEach(f => marriedMembers.set(f.id, [...(marriedMembers.get(f.id) ?? []), p.id]));
  }

  // links between families: one per marriage (a couple, or someone ticked as married in)
  const linkKeys = new Map<string, Set<string>>();
  const addLink = (fa: string, fb: string, marriage: string) => {
    if (fa === fb) return;
    const k = fa < fb ? `${fa}|${fb}` : `${fb}|${fa}`;
    if (!linkKeys.has(k)) linkKeys.set(k, new Set());
    linkKeys.get(k)!.add(marriage);
  };
  for (const r of tree.relationships.filter(r => r.type === 'spouse_of')) {
    const couple = [r.from_id, r.to_id].sort().join('+');
    for (const fa of born(r.from_id)) for (const fb of born(r.to_id)) addLink(fa.id, fb.id, couple);
  }
  for (const [pid, list] of tickedMarried) {
    for (const f of list) {
      const spouse = (spousesOf.get(pid) ?? []).find(s => born(s).some(x => x.id === f.id));
      const marriage = spouse ? [pid, spouse].sort().join('+') : pid;
      for (const b of born(pid)) addLink(b.id, f.id, marriage);
    }
  }
  const links: FamilyLink[] = [...linkKeys].map(([k, set]) => { const [a, b] = k.split('|'); return { a, b, count: set.size }; });

  // two-letter badges ("AG", "UZ"), kept unique so colour is never the only clue
  const badges = new Map<string, string>();
  const used = new Set<string>();
  for (const f of fams) {
    const core = familyCore(f.name).replace(/[^\p{L}\p{N}]/gu, '').toUpperCase() || '?';
    let b = core.slice(0, 2);
    for (let i = 2; used.has(b) && i < core.length; i++) b = core[0] + core[i];
    for (let n = 2; used.has(b); n++) b = core[0] + n;
    used.add(b); badges.set(f.id, b);
  }

  return {
    /** Families ticked on their profile (born or married). */
    familiesOf: (id: string) => ticked.get(id) ?? [],
    /** Ids of ticked families marked "married into". */
    marriedTicked: (id: string) => (tickedMarried.get(id) ?? []).map(f => f.id),
    bornFamiliesOf: (id: string): Shown => ({ families: born(id), inherited: !tickedBorn.has(id) && born(id).length > 0 }),
    marriedFamiliesOf: marriedInto,
    /** Born-into plus married-into; `inherited` when nothing is ticked and it all came from parents. */
    shownFamiliesOf: (id: string): Shown => {
      const all = [...new Map([...born(id), ...marriedInto(id)].map(f => [f.id, f])).values()];
      return { families: all, inherited: !ticked.has(id) && all.length > 0 };
    },
    familyMembers: (fid: string) => ({ born: bornMembers.get(fid) ?? [], married: marriedMembers.get(fid) ?? [] }),
    familyLinks: links,
    linksOf: (fid: string) => links.filter(l => l.a === fid || l.b === fid)
      .map(l => ({ other: l.a === fid ? l.b : l.a, count: l.count }))
      .sort((x, y) => y.count - x.count),
    familySlot: (fid: string) => byFam.get(fid)?.slot ?? 0,
    familyBadge: (fid: string) => badges.get(fid) ?? '?',
  };
}

export type FamilyHelpers = ReturnType<typeof buildFamilies>;
