import type { Edge } from './api';
import type { Person, Relationship } from './types';
import { callName } from './store';

/**
 * "How are they related?" choices, as generations up to the shared ancestor.
 * a/b = steps from each person up to the shared ancestor (the older person is `a` when asym).
 */
export const CONNECT_TYPES = [
  { key: 'sib', label: 'Ụmụnne (Brothers / sisters: share parents)', a: 1, b: 1, asym: false },
  { key: 'au', label: 'Nwanne nne / nna ↔ nwa nwanne (Aunt or uncle ↔ niece or nephew)', a: 1, b: 2, asym: true, olderLabel: 'Who is the nwanne nne / nna (aunt / uncle)?' },
  { key: 'gau', label: 'Nne ochie / Nna ochie ↔ nwa nwa nwanne (Great-aunt or uncle ↔ grand-niece or nephew)', a: 1, b: 3, asym: true, olderLabel: 'Who is the nne ochie / nna ochie (great-aunt / uncle)?' },
  { key: 'gp', label: 'Nne ochie / Nna ochie ↔ nwa nwa (Grandparent ↔ grandchild)', a: 0, b: 2, asym: true, olderLabel: 'Who is the nne ochie / nna ochie (grandparent)?' },
  { key: 'ggp', label: 'Nne ochie / Nna ochie ↔ nwa nwa (Great-grandparent ↔ great-grandchild)', a: 0, b: 3, asym: true, olderLabel: 'Who is the nne ochie / nna ochie (great-grandparent)?' },
  { key: 'c1', label: 'Ụmụnne (First cousins: share grandparents)', a: 2, b: 2, asym: false },
  { key: 'c1r1', label: 'Ụmụnne (First cousins once removed)', a: 2, b: 3, asym: true },
  { key: 'c1r2', label: 'Ụmụnne (First cousins twice removed)', a: 2, b: 4, asym: true },
  { key: 'c2', label: 'Ụmụnne (Second cousins: share great-grandparents)', a: 3, b: 3, asym: false },
  { key: 'c2r1', label: 'Ụmụnne (Second cousins once removed)', a: 3, b: 4, asym: true },
  { key: 'c2r2', label: 'Ụmụnne (Second cousins twice removed)', a: 3, b: 5, asym: true },
  { key: 'c3', label: 'Ụmụnne (Third cousins: share great-great-grandparents)', a: 4, b: 4, asym: false },
  { key: 'c3r1', label: 'Ụmụnne (Third cousins once removed)', a: 4, b: 5, asym: true },
  { key: 'c4', label: 'Ụmụnne (Fourth cousins)', a: 5, b: 5, asym: false },
  { key: 'c5', label: 'Ụmụnne (Fifth cousins)', a: 6, b: 6, asym: false },
] as const;
export type ConnectKey = (typeof CONNECT_TYPES)[number]['key'];

type Ref = { id: string } | { temp: number };
/** "through their other parent (not in the tree yet)" */
export const NEW_PARENT = '__new__';

/** Is `anc` already an ancestor of `desc`? (Used to block loops like someone becoming their own grandparent.) */
export function isAncestor(rels: Relationship[], anc: string, desc: string) {
  const seen = new Set<string>();
  const queue = [desc];
  while (queue.length) {
    const cur = queue.shift()!;
    for (const r of rels) {
      if (r.type !== 'parent_of' || r.to_id !== cur || seen.has(r.from_id)) continue;
      if (r.from_id === anc) return true;
      seen.add(r.from_id); queue.push(r.from_id);
    }
  }
  return false;
}
export type Plan = {
  create: { temp: number; label: string }[];
  edges: { from: Ref; to: Ref }[];
  summary: string[];
  error?: string;
};

const first = (p?: Person) => callName(p?.full_name ?? '?');
export const ancestorWord = (i: number) => (i === 1 ? 'parent' : i === 2 ? 'grandparent' : `${'great-'.repeat(i - 2)}grandparent`);

export function relHelpers(rels: Relationship[]) {
  const realParents = (id: string) => rels.filter(r => r.type === 'parent_of' && r.to_id === id).map(r => r.from_id);
  // explicit sibling groups (people marked as siblings, directly or through a chain)
  const sibLinks = rels.filter(r => r.type === 'sibling_of');
  const siblingGroup = (id: string) => {
    const seen = new Set([id]);
    const queue = [id];
    while (queue.length) {
      const cur = queue.shift()!;
      for (const r of sibLinks) {
        const o = r.from_id === cur ? r.to_id : r.to_id === cur ? r.from_id : null;
        if (o && !seen.has(o)) { seen.add(o); queue.push(o); }
      }
    }
    return [...seen];
  };
  /** Recorded parents, or (if none) the parents of their explicitly-marked siblings. */
  const effParents = (id: string) => {
    const own = realParents(id);
    if (own.length) return own;
    return [...new Set(siblingGroup(id).flatMap(realParents))];
  };
  return { realParents, siblingGroup, effParents };
}

/**
 * Plan how to link A and B through a shared ancestor `dA` / `dB` generations up.
 * Reuses ancestors already recorded; anything missing becomes a placeholder.
 */
export function planConnection(
  a: string, b: string, dA: number, dB: number,
  through: Record<string, string | undefined>,
  people: Map<string, Person>, rels: Relationship[],
): Plan {
  const { realParents, siblingGroup, effParents } = relHelpers(rels);
  const plan: Plan = { create: [], edges: [], summary: [] };
  if (a === b) return { ...plan, error: 'Choose two different people.' };
  const nameOf = (r: Ref) => ('id' in r ? people.get(r.id)?.full_name ?? '?' : `${plan.create.find(c => c.temp === r.temp)!.label} (new, not named yet)`);

  const chain = (x: string, k: number): (Ref | null)[] => {
    const out: (Ref | null)[] = [{ id: x }];
    let cur: string | null = x;
    for (let i = 1; i <= k; i++) {
      let pick: string | undefined;
      if (cur) {
        const ps = effParents(cur);
        if (i === 1 && through[x] === NEW_PARENT) pick = undefined; // their other parent, not in the tree yet
        else if (ps.length === 1) pick = ps[0];
        else if (ps.length > 1) pick = i === 1 && through[x] && ps.includes(through[x]!) ? through[x] : ps[0];
      }
      out.push(pick ? { id: pick } : null);
      cur = pick ?? null;
    }
    return out;
  };
  const cA = chain(a, dA), cB = chain(b, dB);
  const tA = cA[dA], tB = cB[dB];
  const idOf = (r: Ref | null) => (r && 'id' in r ? r.id : null);
  const spouses = (x: string, y: string) => rels.some(r => r.type === 'spouse_of' && ((r.from_id === x && r.to_id === y) || (r.from_id === y && r.to_id === x)));

  // the people just below the shared ancestor must be different (otherwise they're closer relatives)
  const belowA = dA > 0 ? idOf(cA[dA - 1]) : null, belowB = dB > 0 ? idOf(cB[dB - 1]) : null;
  if (belowA && belowA === belowB) {
    return { ...plan, error: `They already share a closer relative (${people.get(belowA)?.full_name}). Check the relationship you picked.` };
  }

  let C: Ref;
  const extra: { from: Ref; to: Ref }[] = [];
  let coupleSpouses: string[] = [];
  let coupleOther: 'a' | 'b' | null = null;
  const ia = idOf(tA), ib = idOf(tB);
  if (ia && ib && ia !== ib) {
    if (!spouses(ia, ib)) {
      return {
        ...plan,
        error: `${first(people.get(a))}'s ${ancestorWord(dA)} is already recorded as ${people.get(ia)?.full_name} and ${first(people.get(b))}'s as ${people.get(ib)?.full_name}. If they're the same person, the admin can merge them; otherwise check the relationship.`,
      };
    }
    // the shared ancestors are a couple: make both sides children of both
    C = { id: ia };
    if (belowB) extra.push({ from: { id: ia }, to: { id: belowB } });
    if (belowA) extra.push({ from: { id: ib }, to: { id: belowA } });
  } else if (ia || ib) {
    C = { id: (ia ?? ib)! };
    // if the shared ancestor is half of a couple who are BOTH parents of the known side, the other side descends from both
    const cId = (ia ?? ib)!, knownBelow = ia ? belowA : belowB;
    if (knownBelow) {
      coupleOther = ia ? 'b' : 'a';
      coupleSpouses = rels.filter(r => r.type === 'spouse_of' && (r.from_id === cId || r.to_id === cId))
        .map(r => (r.from_id === cId ? r.to_id : r.from_id)).filter(sp => realParents(knownBelow).includes(sp));
    }
  } else {
    // say what the shared ancestor is to each side, e.g. "Shared grandparent of Julia & Martin",
    // "John's parent (Getrude's grandparent)"
    const fa = first(people.get(a)), fb = first(people.get(b));
    const label = dA === dB
      ? (dA === 1 ? `Parent of ${fa} & ${fb}` : `Shared ${ancestorWord(dA)} of ${fa} & ${fb}`)
      : dA < dB ? `${fa}'s ${ancestorWord(dA)} (${fb}'s ${ancestorWord(dB)})` : `${fb}'s ${ancestorWord(dB)} (${fa}'s ${ancestorWord(dA)})`;
    plan.create.push({ temp: 0, label });
    C = { temp: 0 };
  }

  const sides: [string, (Ref | null)[], number][] = [[a, cA, dA], [b, cB, dB]];
  // the person just below the shared ancestor on each side (if already in the tree): used to explain
  // a new placeholder, e.g. "Getrude's parent (John's sibling)"
  const topBelow = { [a]: belowA, [b]: belowB };
  for (const [x, c, k] of sides) {
    const otherTop = topBelow[x === a ? b : a];
    // fill gaps with placeholders
    for (let i = 1; i < k; i++) {
      if (!c[i]) {
        const temp = plan.create.length;
        const hint = i === k - 1 && otherTop ? ` (${first(people.get(otherTop))}'s sibling)` : '';
        plan.create.push({ temp, label: `${first(people.get(x))}'s ${ancestorWord(i)}${hint}` });
        c[i] = { temp };
      }
    }
    for (let i = 0; i < k; i++) {
      const child = c[i]!, parent = i + 1 === k ? C : c[i + 1]!;
      const ci = idOf(child), pi = idOf(parent);
      if (ci && pi && realParents(ci).includes(pi)) continue; // already recorded
      plan.edges.push({ from: parent, to: child });
    }
  }
  // the other side's top person (now filled in) also descends from the ancestor's partner
  if (coupleOther) {
    const below = coupleOther === 'b' ? (dB > 0 ? cB[dB - 1] : null) : (dA > 0 ? cA[dA - 1] : null);
    if (below) coupleSpouses.forEach(sp => extra.push({ from: { id: sp }, to: below }));
  }
  for (const e of extra) {
    const to = e.to ?? null;
    const ci = idOf(to), pi = idOf(e.from);
    if (ci && pi && realParents(ci).includes(pi)) continue;
    plan.edges.push(e);
  }
  // a new parent for someone in a sibling group with no parents is everyone's parent
  for (const e of [...plan.edges]) {
    const ci = idOf(e.to);
    if (!ci || realParents(ci).length) continue;
    for (const s of siblingGroup(ci)) {
      if (s !== ci && !realParents(s).length && !plan.edges.some(x => idOf(x.to) === s && JSON.stringify(x.from) === JSON.stringify(e.from))) {
        plan.edges.push({ from: e.from, to: { id: s } });
      }
    }
  }
  // name new placeholders the way the tree will show them: by their nearest known descendants
  const realName = (r: Ref | null | undefined) => (r && 'id' in r ? first(people.get(r.id)) : null);
  const word = (d: number) => { const w = ancestorWord(d); return w.charAt(0).toUpperCase() + w.slice(1); };
  for (const c of plan.create) {
    if (c.temp === ('temp' in C ? C.temp : -1)) {
      // the shared ancestor: look down both sides for the nearest known people
      for (let d = 1; d <= Math.max(dA, dB); d++) {
        const names = [dA - d >= 0 ? realName(cA[dA - d]) : null, dB - d >= 0 ? realName(cB[dB - d]) : null].filter(Boolean) as string[];
        if (names.length) { c.label = `${word(d)} of ${[...new Set(names)].join(' & ')}`; break; }
      }
      continue;
    }
    for (const [, ch] of [[a, cA], [b, cB]] as [string, (Ref | null)[]][]) {
      const i = ch.findIndex(r => r && 'temp' in r && r.temp === c.temp);
      if (i < 0) continue;
      for (let d = 1; d <= i; d++) {
        const n = realName(ch[i - d]);
        if (n) { c.label = `${word(d)} of ${n}`; break; }
      }
    }
  }
  const key = (e: { from: Ref; to: Ref }) => JSON.stringify([e.from, e.to]);
  plan.edges = plan.edges.filter((e, i, all) => all.findIndex(x => key(x) === key(e)) === i);
  plan.summary = plan.edges.map(e => `${nameOf(e.from)} → parent of ${nameOf(e.to)}`);
  if (!plan.edges.length) plan.summary = ['They are already linked this way. Nothing to add.'];
  return plan;
}

export async function runPlan(
  plan: Plan,
  save: (label: string) => Promise<string>,
  addEdges: (edges: Edge[]) => Promise<void>,
) {
  const ids = new Map<number, string>();
  for (const c of plan.create) ids.set(c.temp, await save(c.label));
  const resolve = (r: Ref) => ('id' in r ? r.id : ids.get(r.temp)!);
  await addEdges(plan.edges.map(e => ({ from: resolve(e.from), to: resolve(e.to), type: 'parent_of' as const })));
  return [...ids.values()];
}

/** Recorded relationships (cousin, aunt/uncle, …) that aren't explained by shared ancestors yet. */
export function unsolvedLinks(rels: Relationship[], blood: (a: string, b: string) => unknown) {
  return rels.filter(r => ['cousin_of', 'aunt_uncle_of', 'grandparent_of'].includes(r.type) && !blood(r.from_id, r.to_id));
}
