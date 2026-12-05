import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { relHelpers, unsolvedLinks, type ConnectKey } from '../connect';
import { layoutAll } from '../layout';
import { exportPicture, exportSpreadsheet } from '../export';
import { go, useApp } from '../store';
import type { Person, Relationship } from '../types';
import ConnectBuilder from './ConnectBuilder';
import MergeDialog from './MergeDialog';
import QuickAdd, { type QuickKind } from './QuickAdd';
import { PersonSelect } from './RelationPicker';

const R = 24; // circle radius
type View = { x: number; y: number; k: number };
type Line = { key: string; d: string; kind: 'family' | 'couple' | 'inferred'; ids: string[]; text: string };
type Badge = { key: string; x: number; y: number; rel: Relationship; ids: string[] };
export type Solve = { a: string; b: string; type: ConnectKey; older?: string; relId?: string };

const short = (name: string) => (name.length > 18 ? name.slice(0, 17) + '…' : name);
const isVirtual = (id: string) => id.startsWith('virtual:');

/** How a recorded-but-unexplained link should open the "how are they related?" tool. */
export function solveFor(r: Relationship): Solve {
  if (r.type === 'aunt_uncle_of') return { a: r.from_id, b: r.to_id, type: 'au', older: r.from_id, relId: r.id };
  if (r.type === 'grandparent_of') return { a: r.from_id, b: r.to_id, type: 'gp', older: r.from_id, relId: r.id };
  return { a: r.from_id, b: r.to_id, type: 'c1', relId: r.id };
}

export default function WebView({ onSolve }: { onSolve?: (s: Solve) => void }) {
  const { tree, byId, meId, shownFamiliesOf, bornFamiliesOf, marriedFamiliesOf, familySlot, familyName, bloodKin, kin } = useApp();
  const [exportOpen, setExportOpen] = useState(false);
  const [exporting, setExporting] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 });
  const [focusFam, setFocusFam] = useState<string | null>(null);
  const [find, setFind] = useState('');
  const [menu, setMenu] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [adding, setAdding] = useState<{ id: string; kind: QuickKind } | null>(null);
  const [connect, setConnect] = useState<Solve | { a: string } | null>(null);
  const [merging, setMerging] = useState<string | null>(null);
  const [hlEdge, setHlEdge] = useState<string | null>(null);

  // ---- what to draw: real people + a stand-in parent for siblings whose parents aren't added yet ----
  const model = useMemo(() => {
    const rels = tree.relationships;
    const { realParents, siblingGroup } = relHelpers(rels);
    const people: Person[] = [...tree.people];
    const drawRels: Relationship[] = rels.filter(r => r.type === 'parent_of' || r.type === 'spouse_of');
    const inferred = new Set<string>();
    const done = new Set<string>();
    const virtualFor = new Map<string, string[]>(); // virtual id -> sibling group
    for (const r of rels.filter(x => x.type === 'sibling_of')) {
      if (done.has(r.from_id)) continue;
      const group = siblingGroup(r.from_id);
      group.forEach(g => done.add(g));
      const shared = [...new Set(group.flatMap(realParents))];
      if (shared.length) {
        // parents known for some of them: draw those parents above the others too
        group.forEach(m => shared.forEach(p => {
          if (!realParents(m).includes(p)) { const id = `inf:${p}:${m}`; inferred.add(id); drawRels.push({ id, from_id: p, to_id: m, type: 'parent_of' }); }
        }));
      } else {
        const vid = `virtual:${group.slice().sort()[0]}`;
        virtualFor.set(vid, group);
        people.push({ id: vid, full_name: 'Parents not added yet', age: null, birthday: null, country: null, region: null, bio: null, photo_url: null, deceased: false, placeholder: true, created_at: '' });
        group.forEach(m => { const id = `inf:${vid}:${m}`; inferred.add(id); drawRels.push({ id, from_id: vid, to_id: m, type: 'parent_of' }); });
      }
    }
    // recorded cousins / aunts / grandparents not yet explained by shared ancestors: keep them near
    // each other in the layout, show a "?" to solve; links already explained by ancestors are hidden.
    const unsolved = unsolvedLinks(rels, bloodKin);
    const layoutRels = [...drawRels, ...unsolved];
    return { people, drawRels, layoutRels, inferred, virtualFor, unsolved };
  }, [tree.people, tree.relationships, bloodKin]);

  const { centres: pos, lonerTop } = useMemo(() => layoutAll(model.people, model.layoutRels), [model]);
  const personOf = useCallback((id: string) => byId.get(id) ?? model.people.find(p => p.id === id), [byId, model.people]);
  const name = (id: string) => personOf(id)?.full_name ?? '';

  const bounds = useMemo(() => {
    const ps = [...pos.values()];
    if (!ps.length) return { minX: 0, minY: 0, maxX: 1, maxY: 1 };
    return { minX: Math.min(...ps.map(p => p.x)) - 80, minY: Math.min(...ps.map(p => p.y)) - 50, maxX: Math.max(...ps.map(p => p.x)) + 80, maxY: Math.max(...ps.map(p => p.y)) + 60 };
  }, [pos]);

  // ---- lines ----
  const { lines, badges } = useMemo(() => {
    const rels = model.drawRels.filter(r => pos.has(r.from_id) && pos.has(r.to_id));
    const parentsOf = (id: string) => rels.filter(r => r.type === 'parent_of' && r.to_id === id);
    const out: Line[] = [];
    for (const r of rels.filter(r => r.type === 'spouse_of')) {
      const [a, b] = [r.from_id, r.to_id].sort((m, n) => pos.get(m)!.x - pos.get(n)!.x);
      const pa = pos.get(a)!, pb = pos.get(b)!;
      out.push({ key: r.id, kind: 'couple', ids: [a, b], text: `${name(a)} and ${name(b)} are married / partners`,
        d: pa.y === pb.y ? `M${pa.x + R} ${pa.y} H${pb.x - R}` : `M${pa.x} ${pa.y} L${pb.x} ${pb.y}` });
    }
    for (const child of model.people.map(p => p.id)) {
      const ps = parentsOf(child);
      if (!ps.length) continue;
      const c = pos.get(child)!, pIds = ps.map(r => r.from_id), p0 = pos.get(pIds[0])!;
      const sameRow = pIds.every(p => pos.get(p)!.y === p0.y);
      const sx = pIds.reduce((s, p) => s + pos.get(p)!.x, 0) / pIds.length;
      const sy = pIds.length > 1 && sameRow ? p0.y : p0.y + R;
      const midY = c.y - R - 22;
      const allInferred = ps.every(r => model.inferred.has(r.id));
      out.push({
        key: 'p' + child, kind: allInferred ? 'inferred' : 'family', ids: [...pIds, child],
        text: pIds.some(isVirtual) ? `${name(child)}'s parents haven't been added yet. Tap the dashed circle to add them.` : `${name(child)} is the child of ${pIds.map(name).join(' & ')}`,
        d: midY > sy ? `M${sx} ${sy} V${midY} H${c.x} V${c.y - R}` : `M${sx} ${sy} L${c.x} ${c.y - R}`,
      });
    }
    const bs: Badge[] = model.unsolved.filter(r => pos.has(r.from_id) && pos.has(r.to_id)).map(r => {
      const a = pos.get(r.from_id)!, b = pos.get(r.to_id)!;
      return { key: r.id, rel: r, ids: [r.from_id, r.to_id], x: (a.x + b.x) / 2, y: a.y === b.y ? a.y : (a.y + b.y) / 2 };
    });
    return { lines: out, badges: bs };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model, pos]);

  // ---- view ----
  const fit = useCallback(() => {
    const el = svgRef.current;
    if (!el) return;
    const w = el.clientWidth, h = el.clientHeight;
    const k = Math.min(1.2, Math.max(0.15, Math.min(w / (bounds.maxX - bounds.minX), h / (bounds.maxY - bounds.minY))));
    stopFling();
    setView({ k, x: w / 2 - ((bounds.minX + bounds.maxX) / 2) * k, y: h / 2 - ((bounds.minY + bounds.maxY) / 2) * k });
  }, [bounds]);
  const centreOn = useCallback((id: string, k: number) => {
    const el = svgRef.current, p = pos.get(id);
    if (el && p) { stopFling(); setView(clamp({ k, x: el.clientWidth / 2 - p.x * k, y: el.clientHeight / 2 - p.y * k })); }
  }, [pos]);
  // Size the box to the tree so there isn't a big empty area above and below it on phones.
  const [stageH, setStageH] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const W = bounds.maxX - bounds.minX, H = bounds.maxY - bounds.minY;
    const maxH = Math.min(window.innerHeight * 0.72, 680);
    const kw = el.clientWidth / W;
    const k0 = kw >= 0.6 ? Math.min(1.2, kw) : 0.85;
    setStageH(Math.round(Math.max(320, Math.min(maxH, H * k0 + 40))));
  }, [bounds]);
  const started = useRef(false);
  useEffect(() => {
    const el = svgRef.current;
    if (!el || stageH === null || started.current) return;
    started.current = true;
    const k = Math.min(el.clientWidth / (bounds.maxX - bounds.minX), el.clientHeight / (bounds.maxY - bounds.minY));
    if (k >= 0.6 || !meId || !pos.has(meId)) fit(); else centreOn(meId, 0.85);
  }, [fit, centreOn, bounds, meId, pos, stageH]);
  useEffect(() => { if (find) centreOn(find, Math.max(view.k, 0.9)); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [find]);

  // ---- pan & zoom ----
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(0);
  const pinching = useRef(false);
  const pinched = useRef(false); // this gesture used two fingers, so don't fling at the end
  const trail = useRef<{ t: number; x: number; y: number }[]>([]);
  const fling = useRef(0);
  const boundsRef = useRef(bounds);
  boundsRef.current = bounds;
  // keep part of the tree on screen so it can't be dragged away and lost
  const clamp = (v: View): View => {
    const el = svgRef.current, b = boundsRef.current;
    if (!el) return v;
    const w = el.clientWidth, h = el.clientHeight, m = Math.min(120, w / 3, h / 3);
    const x = Math.min(w - m - b.minX * v.k, Math.max(m - b.maxX * v.k, v.x));
    const y = Math.min(h - m - b.minY * v.k, Math.max(m - b.maxY * v.k, v.y));
    return x === v.x && y === v.y ? v : { ...v, x, y };
  };
  const stopFling = () => { cancelAnimationFrame(fling.current); fling.current = 0; };
  const panBy = (dx: number, dy: number) => setView(v => clamp({ ...v, x: v.x + dx, y: v.y + dy }));
  const zoomAt = (cx: number, cy: number, factor: number) =>
    setView(v => {
      const k = Math.min(3, Math.max(0.15, v.k * factor));
      const f = k / v.k;
      return clamp({ k, x: cx - (cx - v.x) * f, y: cy - (cy - v.y) * f });
    });
  useEffect(() => stopFling, []);
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      stopFling();
      const r = el.getBoundingClientRect();
      zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002)));
    };
    el.addEventListener('wheel', onWheel, { passive: false });

    // Two-finger pinch (phones/tablets): zoom around the fingers and move with them.
    // Handled with touch events so the browser doesn't zoom the whole page instead.
    let last: { d: number; x: number; y: number } | null = null;
    const pinchState = (t: TouchList) => {
      const [a, b] = [t[0], t[1]];
      return { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 };
    };
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) { e.preventDefault(); last = pinchState(e.touches); pinching.current = true; pinched.current = true; moved.current = 99; }
    };
    const onTouchMove = (e: TouchEvent) => {
      // one finger drags the tree; stop the page from scrolling under it (some phones ignore touch-action on SVG)
      e.preventDefault();
      if (e.touches.length !== 2 || !last) return;
      const now = pinchState(e.touches), r = el.getBoundingClientRect();
      if (last.d > 0) zoomAt(now.x - r.left, now.y - r.top, now.d / last.d);
      panBy(now.x - last.x, now.y - last.y);
      last = now;
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) { last = null; }
      if (e.touches.length === 0) { pinching.current = false; pointers.current.clear(); }
    };
    const stopGesture = (e: Event) => e.preventDefault(); // iOS Safari's own page-zoom gesture
    el.addEventListener('touchstart', onTouchStart, { passive: false });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd);
    el.addEventListener('touchcancel', onTouchEnd);
    el.addEventListener('gesturestart', stopGesture);
    el.addEventListener('gesturechange', stopGesture);
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
      el.removeEventListener('gesturestart', stopGesture);
      el.removeEventListener('gesturechange', stopGesture);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const onPointerDown = (e: React.PointerEvent) => {
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    stopFling();
    if (!pointers.current.size) { pinched.current = false; trail.current = []; }
    else pinched.current = true;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved.current = 0;
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    // fingers are handled by the touch pinch above; don't zoom twice
    if (pinching.current || (e.pointerType === 'touch' && pointers.current.size >= 2)) {
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      return;
    }
    const pts = [...pointers.current.entries()];
    if (pts.length === 2) {
      const other = pts.find(([id]) => id !== e.pointerId)![1];
      const before = Math.hypot(prev.x - other.x, prev.y - other.y);
      const after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      const r = svgRef.current!.getBoundingClientRect();
      if (before > 0) zoomAt((e.clientX + other.x) / 2 - r.left, (e.clientY + other.y) / 2 - r.top, after / before);
    } else {
      panBy(e.clientX - prev.x, e.clientY - prev.y);
      const t = performance.now();
      trail.current = [...trail.current.filter(p => t - p.t < 100), { t, x: e.clientX, y: e.clientY }];
    }
    moved.current += Math.abs(e.clientX - prev.x) + Math.abs(e.clientY - prev.y);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const solve = (s: Solve) => (onSolve ? onSolve(s) : setConnect(s));
  // after a quick swipe, let the tree keep gliding and slow down, like scrolling a page
  const startFling = () => {
    const pts = trail.current, t = performance.now();
    trail.current = [];
    if (pts.length < 2 || t - pts[pts.length - 1].t > 60) return;
    const a = pts[0], b = pts[pts.length - 1], dt = Math.max(16, b.t - a.t);
    let vx = (b.x - a.x) / dt, vy = (b.y - a.y) / dt, prev = t;
    if (Math.hypot(vx, vy) < 0.2) return;
    const step = (now: number) => {
      const ms = Math.min(32, now - prev); prev = now;
      panBy(vx * ms, vy * ms);
      const decay = Math.pow(0.994, ms);
      vx *= decay; vy *= decay;
      fling.current = Math.hypot(vx, vy) > 0.02 ? requestAnimationFrame(step) : 0;
    };
    fling.current = requestAnimationFrame(step);
  };
  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (moved.current >= 8) { if (!pointers.current.size && !pinched.current && !pinching.current) startFling(); return; }
    const hit = document.elementFromPoint(e.clientX, e.clientY);
    const person = hit?.closest('[data-person]')?.getAttribute('data-person');
    const unsolved = hit?.closest('[data-unsolved]')?.getAttribute('data-unsolved');
    const edge = hit?.closest('[data-edge]')?.getAttribute('data-edge');
    if (person) { setMenu(m => (m === person ? null : person)); setInfo(null); setHlEdge(null); }
    else if (unsolved) { const r = model.unsolved.find(x => x.id === unsolved); if (r) solve(solveFor(r)); setMenu(null); }
    else if (edge) { const l = lines.find(x => x.key === edge); setInfo(l?.text ?? null); setHlEdge(edge); setMenu(null); }
    else { setMenu(null); setInfo(null); setHlEdge(null); }
  };

  const inFocus = (id: string) => !focusFam || isVirtual(id) || shownFamiliesOf(id).families.some(f => f.id === focusFam);
  const famCount = (fid: string) => tree.people.filter(p => shownFamiliesOf(p.id).families.some(f => f.id === fid)).length;
  const noFamily = tree.people.filter(p => !p.placeholder && !shownFamiliesOf(p.id).families.length).length;
  const menuAt = menu && pos.get(menu) ? { left: pos.get(menu)!.x * view.k + view.x, top: (pos.get(menu)!.y + R + 26) * view.k + view.y } : null;
  const menuPerson = menu ? personOf(menu) : undefined;
  const group = menu && isVirtual(menu) ? model.virtualFor.get(menu) ?? [] : [];

  // Everything inside the tree is drawn once and only moved while dragging, so panning stays smooth.
  const content = useMemo(() => (
    <>
        {lonerTop !== null && <text x={bounds.minX + 80} y={lonerTop} className="web-section">Not connected yet: tap someone to link them</text>}
        {lines.map(l => (
          <g key={l.key} data-edge={l.key}>
            <path d={l.d} className={`wl ${l.kind}${focusFam && !l.ids.every(inFocus) ? ' dim' : ''}${hlEdge === l.key ? ' hl' : ''}`} />
            <path d={l.d} className="wl-hit" />
          </g>
        ))}
        {badges.map(bd => {
          const a = pos.get(bd.ids[0])!, b = pos.get(bd.ids[1])!;
          const same = a.y === b.y;
          return (
            <g key={bd.key} data-unsolved={bd.key} className="wq">
              <title>{`${name(bd.rel.to_id)} and ${name(bd.rel.from_id)}: related, but the shared ancestor isn't in the tree yet. Tap to solve.`}</title>
              <path d={same ? `M${a.x + R} ${a.y} H${b.x - R}` : `M${a.x} ${a.y} L${b.x} ${b.y}`} className="wl unsolved" />
              <circle cx={bd.x} cy={bd.y} r={13} className="wq-dot" />
              <text x={bd.x} y={bd.y} dy="0.35em" textAnchor="middle" className="wq-text">?</text>
            </g>
          );
        })}
        {model.people.map(p => {
          const at = pos.get(p.id);
          if (!at) return null;
          const virtual = isVirtual(p.id);
          const { families, inherited } = virtual ? { families: [], inherited: false } : shownFamiliesOf(p.id);
          const slot = families[0] ? familySlot(families[0].id) : 0;
          const initials = p.placeholder ? '?' : p.full_name.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
          return (
            <g key={p.id} transform={`translate(${at.x},${at.y})`} data-person={p.id}
              className={`wn${inFocus(p.id) ? '' : ' dim'}${p.id === meId ? ' me' : ''}${p.id === find ? ' hl' : ''}${p.id === menu ? ' open' : ''}${p.deceased ? ' deceased' : ''}${p.placeholder ? ' ph' : ''}`}>
              <title>{p.placeholder ? `${p.full_name}: not named yet. Tap to name them.` : `${p.full_name}${families.length ? ` · ${families.map(f => f.name).join(', ')}${inherited ? ' (from parents)' : ''}` : ''}`}</title>
              {(p.id === meId || p.id === find || p.id === menu) && <circle r={R + 7} className="wn-halo" />}
              <circle r={R} className="wn-ring" data-slot={slot} />
              {p.photo_url
                ? <image href={p.photo_url} x={-(R - 3)} y={-(R - 3)} width={(R - 3) * 2} height={(R - 3) * 2} clipPath="url(#node-clip)" preserveAspectRatio="xMidYMid slice" />
                : <text className="wn-initials" textAnchor="middle" dy="0.35em">{initials}</text>}
              {families.length > 1 && <circle r={6} cx={R * 0.72} cy={-R * 0.72} className="wn-multi" data-slot={familySlot(families[1].id)} />}
              <text className="wn-name" textAnchor="middle" y={R + 17}>{short(p.full_name)}</text>
              {p.id === meId && <text className="wn-you" textAnchor="middle" y={R + 31}>you</text>}
              {p.placeholder && !virtual && <text className="wn-sub" textAnchor="middle" y={R + 31}>not named yet</text>}
            </g>
          );
        })}
    </>
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ), [lines, badges, model, pos, focusFam, hlEdge, meId, find, menu, shownFamiliesOf, familySlot, lonerTop, bounds]);
  const drawing = <g transform={`translate(${view.x},${view.y}) scale(${view.k})`}>{content}</g>;

  return (
    <div className="web">
      <div className="web-tools">
        <PersonSelect value={find} onChange={setFind} people={tree.people} placeholder="Find someone…" />
        {tree.families.length > 0 && (
          <div className="fam-chips" role="group" aria-label="Highlight a family">
            {[...tree.families].sort((a, b) => a.name.localeCompare(b.name)).map(f => (
              <button key={f.id} className={`fam-chip${focusFam === f.id ? ' on' : ''}`} aria-pressed={focusFam === f.id}
                onClick={() => setFocusFam(c => (c === f.id ? null : f.id))}>
                <i className="fam-dot" data-slot={familySlot(f.id)} /> {f.name} <span className="muted">{famCount(f.id)}</span>
              </button>
            ))}
            {noFamily > 0 && <span className="fam-chip static"><i className="fam-dot" data-slot={0} /> No family yet <span className="muted">{noFamily}</span></span>}
          </div>
        )}
      </div>

      <div className="web-stage" ref={stageRef}>
        <div className="export-wrap">
          <button className="btn small" aria-haspopup="menu" aria-expanded={exportOpen} onClick={() => setExportOpen(o => !o)}>⬇ Export</button>
          {exportOpen && (
            <div className="export-menu" role="menu">
              <button role="menuitem" disabled={!!exporting} onClick={async () => {
                setExporting('Making the picture…'); setMenu(null);
                const root = getComputedStyle(document.documentElement);
                const legend = [...tree.families].sort((a, b) => a.name.localeCompare(b.name))
                  .map(f => ({ name: f.name, color: root.getPropertyValue(`--fam-${familySlot(f.id)}`).trim() || '#999' }));
                try { await exportPicture(svgRef.current!, bounds, familyName, legend); }
                catch (e) { alert((e as Error).message); }
                setExporting(null); setExportOpen(false);
              }}><b>Picture (PNG)</b><span>The whole web, to share in the group chat or print</span></button>
              <button role="menuitem" onClick={() => { exportSpreadsheet(tree, familyName, { bornFamiliesOf, marriedFamiliesOf }, meId, kin); setExportOpen(false); }}>
                <b>Spreadsheet (CSV)</b><span>Everyone with their details and relatives; opens in Excel or Google Sheets</span>
              </button>
              {exporting && <p className="hint">{exporting}</p>}
            </div>
          )}
        </div>
        <div className="zoom">
          <button className="icon-btn" onClick={() => { const el = svgRef.current!; zoomAt(el.clientWidth / 2, el.clientHeight / 2, 1 / 1.3); }} aria-label="Zoom out">−</button>
          <button className="icon-btn" onClick={() => { const el = svgRef.current!; zoomAt(el.clientWidth / 2, el.clientHeight / 2, 1.3); }} aria-label="Zoom in">+</button>
          <button className="btn small" onClick={fit}>Fit</button>
        </div>
        {info && <div className="web-info" role="status">{info}<button className="linklike" onClick={() => { setInfo(null); setHlEdge(null); }}>✕</button></div>}

        <svg ref={svgRef} className="web-svg" style={stageH ? { height: stageH } : undefined} role="img" aria-label={`Family tree of ${familyName}: ${tree.people.length} people`}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={() => pointers.current.clear()}>
          <defs><clipPath id="node-clip"><circle r={R - 3} /></clipPath></defs>
          <rect width="100%" height="100%" className="web-bg" />
          {drawing}
        </svg>

        {menu && menuAt && menuPerson && (
          <div className="web-menu" style={{ left: Math.max(8, Math.min(menuAt.left - 110, (stageRef.current?.clientWidth ?? 300) - 228)), top: menuAt.top }} role="menu">
            {isVirtual(menu) ? (
              <>
                <div className="web-menu-title">Parents of {group.map(id => short(name(id))).join(' & ')}</div>
                <p className="small muted web-menu-note">They're marked as siblings, but no parent is in the tree yet.</p>
                <button role="menuitem" onClick={() => setAdding({ id: group[0], kind: 'parent' })}>+ Add their nne / nna (parent)</button>
              </>
            ) : (
              <>
                <div className="web-menu-title">{menuPerson.full_name}</div>
                {menuPerson.placeholder ? (
                  <>
                    <button role="menuitem" onClick={() => go(`/edit/${menu}`)}>Name this person</button>
                    <button role="menuitem" className="secondary" onClick={() => setMerging(menu)}>It's someone already in the tree</button>
                  </>
                ) : (
                  <button role="menuitem" onClick={() => go(`/person/${menu}`)}>View profile</button>
                )}
                <div className="web-menu-grid">
                  <button role="menuitem" onClick={() => setAdding({ id: menu, kind: 'parent' })}>+ Nne / Nna (Parent)</button>
                  <button role="menuitem" onClick={() => setAdding({ id: menu, kind: 'child' })}>+ Nwa (Child)</button>
                  <button role="menuitem" onClick={() => setAdding({ id: menu, kind: 'spouse' })}>+ Di / Nwunye (Spouse)</button>
                  <button role="menuitem" onClick={() => setAdding({ id: menu, kind: 'sibling' })}>+ Nwanne (Sibling)</button>
                </div>
                <button role="menuitem" className="secondary" onClick={() => setConnect({ a: menu })}>Connect to a cousin or relative…</button>
              </>
            )}
          </div>
        )}
      </div>

      <div className="legend">
        <span><i className="lg family" /> parent → child</span>
        <span><i className="lg couple" /> couple</span>
        <span><i className="lg other" /> parents not added yet</span>
        <span><i className="lg-q">?</i> related, link not known yet (tap)</span>
        <span><i className="lg-ring" /> ring colour = family (taken from parents if not ticked)</span>
        <span><i className="lg-ring me" /> you</span>
        <span><i className="lg-ring ph" /> not named yet</span>
      </div>
      <p className="hint">Tap a person to add relatives or connect them to a cousin. Tap a dashed “?” circle to name a placeholder.</p>

      {adding && <QuickAdd anchorId={adding.id} kind={adding.kind} onClose={() => { setAdding(null); setMenu(null); }} onAdded={id => setFind(id)} />}
      {connect && (
        <ConnectBuilder
          initialA={connect.a} initialB={'b' in connect ? connect.b : ''}
          initialType={'type' in connect ? connect.type : 'c1'} initialOlder={'older' in connect ? connect.older : undefined}
          solveRelId={'relId' in connect ? connect.relId : undefined}
          onClose={() => { setConnect(null); setMenu(null); }} />
      )}
      {merging && <MergeDialog personId={merging} mode="placeholder" onClose={() => { setMerging(null); setMenu(null); }} />}
    </div>
  );
}
