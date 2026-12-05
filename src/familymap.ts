/**
 * Places family bubbles: families linked by marriage pull together, everyone else pushes apart,
 * and bubbles never overlap. Deterministic (same input, same picture), so the map doesn't jump around.
 */
export function layoutFamilyMap(
  nodes: { id: string; r: number }[],
  links: { a: string; b: string; count: number }[],
  W: number, H: number, pad = 34,
): Map<string, { x: number; y: number }> {
  const n = nodes.length;
  const out = new Map<string, { x: number; y: number }>();
  if (!n) return out;
  const idx = new Map(nodes.map((nd, i) => [nd.id, i]));
  const cx = W / 2, cy = H / 2;
  // start on a sunflower spiral, biggest families in the middle
  const order = nodes.map((_, i) => i).sort((a, b) => nodes[b].r - nodes[a].r);
  const P = nodes.map(() => ({ x: cx, y: cy }));
  order.forEach((i, k) => {
    const rad = Math.sqrt((k + 0.5) / n) * Math.min(W, H, 90 * Math.sqrt(n)) * 0.42, a = k * 2.39996;
    P[i] = { x: cx + Math.cos(a) * rad, y: cy + Math.sin(a) * rad };
  });
  const L = links.map(l => ({ a: idx.get(l.a), b: idx.get(l.b), w: l.count })).filter(l => l.a !== undefined && l.b !== undefined && l.a !== l.b) as { a: number; b: number; w: number }[];
  const area = (W - 2 * pad) * (H - 2 * pad);
  const k = Math.min(Math.sqrt(area / n) * 0.9, 150); // ideal spacing (not huge when there are only a few families)
  for (let it = 0; it < 360; it++) {
    const t = 1 - it / 360;
    const D = P.map(() => ({ x: 0, y: 0 }));
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      let dx = P[i].x - P[j].x, dy = P[i].y - P[j].y;
      if (!dx && !dy) { dx = (i - j) * 0.01; dy = 0.01; }
      const d = Math.hypot(dx, dy), f = (k * k) / d / d;
      D[i].x += dx * f; D[i].y += dy * f; D[j].x -= dx * f; D[j].y -= dy * f;
    }
    for (const l of L) {
      const dx = P[l.b].x - P[l.a].x, dy = P[l.b].y - P[l.a].y, d = Math.hypot(dx, dy) || 1;
      const rest = nodes[l.a].r + nodes[l.b].r + k * 0.35;
      const f = ((d - rest) / d) * 0.12 * Math.min(3, 1 + l.w * 0.3);
      D[l.a].x += dx * f; D[l.a].y += dy * f; D[l.b].x -= dx * f; D[l.b].y -= dy * f;
    }
    for (let i = 0; i < n; i++) {
      D[i].x += (cx - P[i].x) * 0.02; D[i].y += (cy - P[i].y) * 0.02; // gravity keeps islands in view
      const m = Math.hypot(D[i].x, D[i].y), cap = 18 * t + 1;
      const s = m > cap ? cap / m : 1;
      P[i].x += D[i].x * s; P[i].y += D[i].y * s;
    }
  }
  // fit into the box, then push apart anything still overlapping
  const fit = () => {
    const xs = P.map((p, i) => [p.x - nodes[i].r, p.x + nodes[i].r]).flat(), ys = P.map((p, i) => [p.y - nodes[i].r, p.y + nodes[i].r]).flat();
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const s = Math.min((W - 2 * pad) / Math.max(1, x1 - x0), (H - 2 * pad - 18) / Math.max(1, y1 - y0), 1.15);
    const ox = (W - (x1 - x0) * s) / 2, oy = (H - 18 - (y1 - y0) * s) / 2;
    P.forEach(p => { p.x = ox + (p.x - x0) * s; p.y = oy + (p.y - y0) * s; });
  };
  fit();
  for (let it = 0; it < 240; it++) {
    let moved = false;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const dx = P[j].x - P[i].x, dy = P[j].y - P[i].y, d = Math.hypot(dx, dy) || 0.01;
      const need = nodes[i].r + nodes[j].r + 22; // room for the name under each bubble
      if (d < need) {
        const push = (need - d) / 2, ux = dx / d, uy = dy / d;
        P[i].x -= ux * push; P[i].y -= uy * push; P[j].x += ux * push; P[j].y += uy * push; moved = true;
      }
    }
    for (let i = 0; i < n; i++) {
      P[i].x = Math.min(W - pad - nodes[i].r * 0.5, Math.max(pad + nodes[i].r * 0.5, P[i].x));
      P[i].y = Math.min(H - pad - nodes[i].r - 6, Math.max(pad * 0.6 + nodes[i].r, P[i].y));
    }
    if (!moved) break;
  }
  nodes.forEach((nd, i) => out.set(nd.id, { x: Math.round(P[i].x * 10) / 10, y: Math.round(P[i].y * 10) / 10 }));
  return out;
}
