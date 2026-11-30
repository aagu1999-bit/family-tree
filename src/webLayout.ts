import type { Membership, Relationship } from './types';

export type WebNode = { id: string; x: number; y: number };

/** Small deterministic PRNG so the web looks the same on every reload. */
function seeded(str: string) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

const REST: Record<string, number> = { spouse_of: 80, parent_of: 120, sibling_of: 110, grandparent_of: 200, aunt_uncle_of: 170, cousin_of: 170 };

/**
 * Force-directed "web" layout: linked people pull together, everyone repels,
 * parents drift above children, and members of the same family gently cluster.
 */
export function layoutWeb(ids: string[], rels: Relationship[], memberships: Membership[]): WebNode[] {
  const n = ids.length;
  if (!n) return [];
  const index = new Map(ids.map((id, i) => [id, i]));
  const rand = seeded(ids.slice().sort().join('|'));
  const x = new Float64Array(n), y = new Float64Array(n), vx = new Float64Array(n), vy = new Float64Array(n);
  const R = 60 * Math.sqrt(n);
  ids.forEach((_, i) => { const a = rand() * Math.PI * 2, r = R * Math.sqrt(rand()); x[i] = Math.cos(a) * r; y[i] = Math.sin(a) * r; });

  const edges = rels
    .filter(r => index.has(r.from_id) && index.has(r.to_id))
    .map(r => ({ a: index.get(r.from_id)!, b: index.get(r.to_id)!, rest: REST[r.type] ?? 140, parent: r.type === 'parent_of' || r.type === 'grandparent_of' }));
  const degree = new Float64Array(n);
  edges.forEach(e => { degree[e.a]++; degree[e.b]++; });

  const famOf: number[][] = Array.from({ length: n }, () => []);
  const famIds = [...new Set(memberships.map(m => m.family_id))];
  memberships.forEach(m => { const i = index.get(m.person_id); if (i !== undefined) famOf[i].push(famIds.indexOf(m.family_id)); });

  const iters = n > 400 ? 160 : n > 150 ? 260 : 400;
  const REP = 9000;
  for (let t = 0; t < iters; t++) {
    const alpha = 1 - t / iters;
    // repulsion (all pairs; fine for family-sized trees)
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      let dx = x[i] - x[j], dy = y[i] - y[j];
      let d2 = dx * dx + dy * dy;
      if (d2 < 1) { dx = rand() - 0.5; dy = rand() - 0.5; d2 = 1; }
      if (d2 > 640000) continue; // > 800px apart: ignore
      const f = REP / d2;
      const d = Math.sqrt(d2);
      vx[i] += (dx / d) * f; vy[i] += (dy / d) * f;
      vx[j] -= (dx / d) * f; vy[j] -= (dy / d) * f;
    }
    // springs along relationships
    for (const e of edges) {
      const dx = x[e.b] - x[e.a], dy = y[e.b] - y[e.a];
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      const f = (d - e.rest) * 0.06;
      vx[e.a] += (dx / d) * f; vy[e.a] += (dy / d) * f;
      vx[e.b] -= (dx / d) * f; vy[e.b] -= (dy / d) * f;
      // generations: keep parents above their children
      if (e.parent && y[e.b] < y[e.a] + 90) { vy[e.a] -= 3; vy[e.b] += 3; }
    }
    // gentle pull towards each family's centre
    if (famIds.length) {
      const cx = new Float64Array(famIds.length), cy = new Float64Array(famIds.length), cnt = new Float64Array(famIds.length);
      famOf.forEach((fs, i) => fs.forEach(f => { cx[f] += x[i]; cy[f] += y[i]; cnt[f]++; }));
      famOf.forEach((fs, i) => fs.forEach(f => {
        vx[i] += (cx[f] / cnt[f] - x[i]) * 0.004; vy[i] += (cy[f] / cnt[f] - y[i]) * 0.004;
      }));
    }
    // gravity (stronger for unconnected people so they don't drift off)
    for (let i = 0; i < n; i++) {
      const g = degree[i] ? 0.004 : 0.012;
      vx[i] -= x[i] * g; vy[i] -= y[i] * g;
      const max = 30 * alpha + 2;
      const sp = Math.hypot(vx[i], vy[i]);
      if (sp > max) { vx[i] *= max / sp; vy[i] *= max / sp; }
      x[i] += vx[i] * alpha; y[i] += vy[i] * alpha;
      vx[i] *= 0.6; vy[i] *= 0.6;
    }
  }
  return ids.map((id, i) => ({ id, x: x[i], y: y[i] }));
}
