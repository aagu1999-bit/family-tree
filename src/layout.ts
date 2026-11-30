import type { Person, Relationship } from './types';

export const NODE_W = 108;
export const GAP = 18;
export const ROW_H = 168;
export const AVATAR = 56;
export const S = NODE_W + GAP;

export type Branch = {
  ids: string[];
  pos: Map<string, { x: number; y: number; gen: number }>;
  width: number;
  height: number;
};

/** Split people into groups that are linked to each other by any relationship. */
export function splitBranches(people: Person[], rels: Relationship[]) {
  const parent = new Map(people.map(p => [p.id, p.id]));
  const find = (x: string): string => {
    while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x)!)!); x = parent.get(x)!; }
    return x;
  };
  for (const r of rels) if (parent.has(r.from_id) && parent.has(r.to_id)) parent.set(find(r.from_id), find(r.to_id));
  const groups = new Map<string, string[]>();
  for (const p of people) {
    const root = find(p.id);
    groups.set(root, [...(groups.get(root) ?? []), p.id]);
  }
  const all = [...groups.values()].sort((a, b) => b.length - a.length);
  return { connected: all.filter(g => g.length > 1), loners: all.filter(g => g.length === 1).map(g => g[0]) };
}

/** Generation offset going from `cur` across `r` (positive = younger). */
function genDelta(r: Relationship, cur: string) {
  const d = r.type === 'parent_of' || r.type === 'aunt_uncle_of' ? 1 : r.type === 'grandparent_of' ? 2 : 0;
  return r.from_id === cur ? d : -d;
}

export function layoutBranch(ids: string[], allRels: Relationship[]): Branch {
  const set = new Set(ids);
  const rels = allRels.filter(r => set.has(r.from_id) && set.has(r.to_id));

  // 1. generations (breadth-first from the first person; first assignment wins)
  const gen = new Map<string, number>([[ids[0], 0]]);
  const order: string[] = [ids[0]];
  for (let i = 0; i < order.length; i++) {
    const cur = order[i];
    for (const r of rels) {
      if (r.from_id !== cur && r.to_id !== cur) continue;
      const nxt = r.from_id === cur ? r.to_id : r.from_id;
      if (gen.has(nxt)) continue;
      gen.set(nxt, gen.get(cur)! + genDelta(r, cur));
      order.push(nxt);
    }
  }
  const minGen = Math.min(...gen.values());
  order.forEach(id => gen.set(id, gen.get(id)! - minGen));
  const maxGen = Math.max(...gen.values());
  const rank = new Map(order.map((id, i) => [id, i]));

  const parentsOf = (id: string) => rels.filter(r => r.type === 'parent_of' && r.to_id === id).map(r => r.from_id);
  const childrenOf = (id: string) => rels.filter(r => r.type === 'parent_of' && r.from_id === id).map(r => r.to_id);
  const peersOf = (id: string) =>
    rels.filter(r => ['spouse_of', 'sibling_of', 'cousin_of'].includes(r.type) && (r.from_id === id || r.to_id === id))
      .map(r => ({ id: r.from_id === id ? r.to_id : r.from_id, spouse: r.type === 'spouse_of' }));

  const rows: string[][] = Array.from({ length: maxGen + 1 }, () => []);
  order.forEach(id => rows[gen.get(id)!].push(id));
  const x = new Map<string, number>();
  const avg = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

  // place a row in its current order, as close to each person's desired x as spacing allows
  const place = (row: string[], desired: Map<string, number>) => {
    let prev = -Infinity;
    const placed = row.map(id => {
      const want = desired.get(id) ?? (prev === -Infinity ? 0 : prev + S);
      prev = Math.max(want, prev + S);
      return prev;
    });
    const offsets = row.flatMap((id, i) => (desired.has(id) ? [desired.get(id)! - placed[i]] : []));
    const shift = offsets.length ? avg(offsets) : 0;
    row.forEach((id, i) => x.set(id, placed[i] + shift));
  };

  // Put partners side by side: married people (in this row) form one block, blocks are ordered by
  // where their family sits, and inside a block the blood relative stays next to their own siblings
  // (in-laws on the outside). Works when several siblings each have a spouse.
  const keepCouplesTogether = (row: string[], desired: Map<string, number>) => {
    const inRow = new Set(row);
    const root = new Map(row.map(id => [id, id]));
    const find = (v: string): string => (root.get(v) === v ? v : find(root.get(v)!));
    const spousesIn = (id: string) => peersOf(id).filter(p => p.spouse && inRow.has(p.id)).map(p => p.id);
    row.forEach(id => spousesIn(id).forEach(o => root.set(find(id), find(o))));
    const blocks = new Map<string, string[]>();
    row.forEach(id => blocks.set(find(id), [...(blocks.get(find(id)) ?? []), id]));
    const mean = (ids: string[]) => {
      const v = ids.map(i => desired.get(i)).filter((n): n is number => n !== undefined);
      return v.length ? avg(v) : Infinity;
    };
    const ordered = [...blocks.values()].sort((A, B) => mean(A) - mean(B) || Math.min(...A.map(i => rank.get(i)!)) - Math.min(...B.map(i => rank.get(i)!)));
    const hasParents = (id: string) => parentsOf(id).some(p => x.has(p));
    const out: string[] = [];
    ordered.forEach((block, bi) => {
      let inner = [...block].sort((m, n) => (desired.get(m) ?? Infinity) - (desired.get(n) ?? Infinity) || rank.get(m)! - rank.get(n)!);
      if (inner.length > 2) {
        // someone with two partners goes in the middle
        const hub = inner.reduce((h, id) => (spousesIn(id).length > spousesIn(h).length ? id : h), inner[0]);
        const rest = inner.filter(i => i !== hub);
        inner = [...rest.slice(0, Math.ceil(rest.length / 2)), hub, ...rest.slice(Math.ceil(rest.length / 2))];
      } else if (inner.length === 2) {
        const [m, n] = inner;
        const blood = hasParents(m) && !hasParents(n) ? m : hasParents(n) && !hasParents(m) ? n : null;
        if (blood) {
          // which side are the blood relative's siblings on?
          const sibs = row.filter(o => o !== blood && parentsOf(o).some(p => parentsOf(blood).includes(p)));
          const sibBlocks = sibs.map(o => ordered.findIndex(B => B.includes(o)));
          const sibSide = sibBlocks.length ? avg(sibBlocks) - bi : 0;
          inner = sibSide > 0 ? [blood === m ? n : m, blood] : [blood, blood === m ? n : m];
        }
      }
      out.push(...inner);
    });
    row.splice(0, row.length, ...out);
  };

  // 2. top-down: children under the middle of their parents; in-laws beside their partner
  rows.forEach(row => {
    const desired = new Map<string, number>();
    for (const id of row) {
      const ps = parentsOf(id).filter(p => x.has(p));
      if (ps.length) desired.set(id, avg(ps.map(p => x.get(p)!)));
    }
    for (const id of row) {
      if (desired.has(id)) continue;
      const peer = peersOf(id).find(p => desired.has(p.id));
      if (peer) desired.set(id, desired.get(peer.id)! + (peer.spouse ? 0.5 : 0.75) * S);
    }
    row.sort((a, b) => (desired.get(a) ?? Infinity) - (desired.get(b) ?? Infinity) || rank.get(a)! - rank.get(b)!);
    keepCouplesTogether(row, desired);
    place(row, desired);
  });

  // 3. bottom-up: centre parents over their children, then 4. settle children again
  for (let g = maxGen - 1; g >= 0; g--) {
    const desired = new Map<string, number>();
    for (const id of rows[g]) {
      const kids = childrenOf(id);
      if (!kids.length) continue;
      const centre = avg(kids.map(k => x.get(k)!));
      const spouse = peersOf(id).find(p => p.spouse && rows[g].includes(p.id));
      // a couple straddles the centre of their children
      if (spouse) desired.set(id, centre + (rows[g].indexOf(id) < rows[g].indexOf(spouse.id) ? -S / 2 : S / 2));
      else desired.set(id, centre);
    }
    rows[g].forEach(id => { if (!desired.has(id)) desired.set(id, x.get(id)!); });
    place(rows[g], desired);
  }
  for (let g = 1; g <= maxGen; g++) {
    const desired = new Map<string, number>();
    rows[g].forEach(id => {
      const ps = parentsOf(id).filter(p => x.has(p));
      desired.set(id, ps.length ? avg(ps.map(p => x.get(p)!)) : x.get(id)!);
    });
    place(rows[g], desired);
  }

  const minX = Math.min(...x.values());
  const pos = new Map<string, { x: number; y: number; gen: number }>();
  order.forEach(id => pos.set(id, { x: x.get(id)! - minX, y: gen.get(id)! * ROW_H, gen: gen.get(id)! }));
  const width = Math.max(...[...pos.values()].map(p => p.x)) + NODE_W;
  return { ids: order, pos, width, height: maxGen * ROW_H + 116 };
}

/**
 * The whole family on one canvas, generation by generation: each connected branch
 * is laid out with layoutBranch (couples side by side, children under their parents),
 * branches sit next to each other, and unconnected people go in a row underneath.
 * Returns circle centres.
 */
export function layoutAll(people: Person[], rels: Relationship[]) {
  const { connected, loners } = splitBranches(people, rels);
  const centres = new Map<string, { x: number; y: number }>();
  const BRANCH_GAP = 110;
  let offsetX = 0, maxBottom = 0;
  for (const ids of connected) {
    const b = layoutBranch(ids, rels);
    b.pos.forEach((p, id) => centres.set(id, { x: offsetX + p.x + NODE_W / 2, y: p.y + 36 }));
    offsetX += b.width + BRANCH_GAP;
    maxBottom = Math.max(maxBottom, b.height);
  }
  const totalWidth = Math.max(offsetX - BRANCH_GAP, NODE_W * 6);
  const perRow = Math.max(1, Math.floor(totalWidth / S));
  const lonerTop = connected.length ? maxBottom + 90 : 0;
  loners.forEach((id, i) => centres.set(id, {
    x: (i % perRow) * S + NODE_W / 2,
    y: lonerTop + Math.floor(i / perRow) * ROW_H + 36,
  }));
  return { centres, lonerTop: loners.length && connected.length ? lonerTop - 40 : null, hasLoners: loners.length > 0 };
}
