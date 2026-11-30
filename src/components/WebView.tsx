import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { layoutAll } from '../layout';
import { roleOfOther } from '../relationships';
import { go, useApp } from '../store';
import QuickAdd, { type QuickKind } from './QuickAdd';
import { PersonSelect } from './RelationPicker';

const R = 24; // circle radius
type View = { x: number; y: number; k: number };
type Line = { key: string; d: string; kind: 'family' | 'couple' | 'other'; ids: string[]; text: string; lx?: number; ly?: number };

const short = (name: string) => (name.length > 18 ? name.slice(0, 17) + '…' : name);

export default function WebView() {
  const { tree, byId, meId, shownFamiliesOf, familySlot, familyName } = useApp();
  const svgRef = useRef<SVGSVGElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 });
  const [focusFam, setFocusFam] = useState<string | null>(null);
  const [find, setFind] = useState('');
  const [menu, setMenu] = useState<string | null>(null);   // person whose action menu is open
  const [info, setInfo] = useState<string | null>(null);   // sentence for a tapped line
  const [adding, setAdding] = useState<{ id: string; kind: QuickKind } | null>(null);
  const [hlEdge, setHlEdge] = useState<string | null>(null);

  const { centres: pos, lonerTop } = useMemo(() => layoutAll(tree.people, tree.relationships), [tree.people, tree.relationships]);
  const name = (id: string) => byId.get(id)?.full_name ?? '';

  const bounds = useMemo(() => {
    const ps = [...pos.values()];
    if (!ps.length) return { minX: 0, minY: 0, maxX: 1, maxY: 1 };
    return { minX: Math.min(...ps.map(p => p.x)) - 80, minY: Math.min(...ps.map(p => p.y)) - 50, maxX: Math.max(...ps.map(p => p.x)) + 80, maxY: Math.max(...ps.map(p => p.y)) + 60 };
  }, [pos]);

  // ---- lines ----
  const lines = useMemo(() => {
    const rels = tree.relationships.filter(r => pos.has(r.from_id) && pos.has(r.to_id));
    const parentsOf = (id: string) => rels.filter(r => r.type === 'parent_of' && r.to_id === id).map(r => r.from_id);
    const out: Line[] = [];
    for (const r of rels.filter(r => r.type === 'spouse_of')) {
      const [a, b] = [r.from_id, r.to_id].sort((m, n) => pos.get(m)!.x - pos.get(n)!.x);
      const pa = pos.get(a)!, pb = pos.get(b)!;
      out.push({
        key: r.id, kind: 'couple', ids: [a, b], text: `${name(a)} and ${name(b)} are married / partners`,
        d: pa.y === pb.y ? `M${pa.x + R} ${pa.y} H${pb.x - R}` : `M${pa.x} ${pa.y} L${pb.x} ${pb.y}`,
      });
    }
    for (const child of tree.people.map(p => p.id)) {
      const ps = parentsOf(child);
      if (!ps.length) continue;
      const c = pos.get(child)!, p0 = pos.get(ps[0])!;
      const sameRow = ps.every(p => pos.get(p)!.y === p0.y);
      const sx = ps.reduce((s, p) => s + pos.get(p)!.x, 0) / ps.length;
      const sy = ps.length > 1 && sameRow ? p0.y : p0.y + R;
      const midY = c.y - R - 22;
      out.push({
        key: 'p' + child, kind: 'family', ids: [...ps, child],
        text: `${name(child)} is the child of ${ps.map(name).join(' & ')}`,
        d: midY > sy ? `M${sx} ${sy} V${midY} H${c.x} V${c.y - R}` : `M${sx} ${sy} L${c.x} ${c.y - R}`,
      });
    }
    const shareParent = (a: string, b: string) => parentsOf(a).some(p => parentsOf(b).includes(p));
    for (const r of rels) {
      if (r.type === 'parent_of' || r.type === 'spouse_of') continue;
      if (r.type === 'sibling_of' && shareParent(r.from_id, r.to_id)) continue;
      const a = pos.get(r.from_id)!, b = pos.get(r.to_id)!;
      const text = `${name(r.to_id)} is ${name(r.from_id)}'s ${roleOfOther(r, r.from_id).toLowerCase()}`;
      const d = a.y === b.y
        ? `M${a.x} ${a.y - R} C${a.x} ${a.y - R - 46} ${b.x} ${b.y - R - 46} ${b.x} ${b.y - R}`
        : `M${a.x} ${a.y} C${a.x} ${(a.y + b.y) / 2} ${b.x} ${(a.y + b.y) / 2} ${b.x} ${b.y}`;
      out.push({ key: r.id, kind: 'other', ids: [r.from_id, r.to_id], text, d });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tree.relationships, tree.people, pos]);

  // ---- view: fit, start position, find ----
  const fit = useCallback(() => {
    const el = svgRef.current;
    if (!el) return;
    const w = el.clientWidth, h = el.clientHeight;
    const k = Math.min(1.2, Math.max(0.15, Math.min(w / (bounds.maxX - bounds.minX), h / (bounds.maxY - bounds.minY))));
    setView({ k, x: w / 2 - ((bounds.minX + bounds.maxX) / 2) * k, y: h / 2 - ((bounds.minY + bounds.maxY) / 2) * k });
  }, [bounds]);
  const centreOn = useCallback((id: string, k: number) => {
    const el = svgRef.current, p = pos.get(id);
    if (el && p) setView({ k, x: el.clientWidth / 2 - p.x * k, y: el.clientHeight / 2 - p.y * k });
  }, [pos]);

  const started = useRef(false);
  useEffect(() => {
    const el = svgRef.current;
    if (!el || started.current) return;
    started.current = true;
    const k = Math.min(el.clientWidth / (bounds.maxX - bounds.minX), el.clientHeight / (bounds.maxY - bounds.minY));
    if (k >= 0.6 || !meId || !pos.has(meId)) fit(); else centreOn(meId, 0.85);
  }, [fit, centreOn, bounds, meId, pos]);
  useEffect(() => { if (find) centreOn(find, Math.max(view.k, 0.9)); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [find]);

  // ---- pan & zoom ----
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(0);
  const zoomAt = (cx: number, cy: number, factor: number) =>
    setView(v => {
      const k = Math.min(3, Math.max(0.15, v.k * factor));
      const f = k / v.k;
      return { k, x: cx - (cx - v.x) * f, y: cy - (cy - v.y) * f };
    });
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002)));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);
  const onPointerDown = (e: React.PointerEvent) => {
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved.current = 0;
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const pts = [...pointers.current.entries()];
    if (pts.length === 2) {
      const other = pts.find(([id]) => id !== e.pointerId)![1];
      const before = Math.hypot(prev.x - other.x, prev.y - other.y);
      const after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      const r = svgRef.current!.getBoundingClientRect();
      if (before > 0) zoomAt((e.clientX + other.x) / 2 - r.left, (e.clientY + other.y) / 2 - r.top, after / before);
    } else {
      setView(v => ({ ...v, x: v.x + e.clientX - prev.x, y: v.y + e.clientY - prev.y }));
    }
    moved.current += Math.abs(e.clientX - prev.x) + Math.abs(e.clientY - prev.y);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (moved.current >= 8) return; // it was a drag
    // with pointer capture the event target is the svg, so look up what's under the finger
    const hit = document.elementFromPoint(e.clientX, e.clientY);
    const person = hit?.closest('[data-person]')?.getAttribute('data-person');
    const edge = hit?.closest('[data-edge]')?.getAttribute('data-edge');
    if (person) { setMenu(m => (m === person ? null : person)); setInfo(null); setHlEdge(null); }
    else if (edge) { const l = lines.find(x => x.key === edge); setInfo(l?.text ?? null); setHlEdge(edge); setMenu(null); }
    else { setMenu(null); setInfo(null); setHlEdge(null); }
  };

  const inFocus = (id: string) => !focusFam || shownFamiliesOf(id).families.some(f => f.id === focusFam);
  const famCount = (fid: string) => tree.people.filter(p => shownFamiliesOf(p.id).families.some(f => f.id === fid)).length;
  const noFamily = tree.people.filter(p => !shownFamiliesOf(p.id).families.length).length;

  // screen position of the open menu
  const menuAt = menu && pos.get(menu) ? { left: pos.get(menu)!.x * view.k + view.x, top: (pos.get(menu)!.y + R + 26) * view.k + view.y } : null;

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
        <div className="zoom">
          <button className="icon-btn" onClick={() => { const el = svgRef.current!; zoomAt(el.clientWidth / 2, el.clientHeight / 2, 1 / 1.3); }} aria-label="Zoom out">−</button>
          <button className="icon-btn" onClick={() => { const el = svgRef.current!; zoomAt(el.clientWidth / 2, el.clientHeight / 2, 1.3); }} aria-label="Zoom in">+</button>
          <button className="btn small" onClick={fit}>Fit</button>
        </div>
        {info && <div className="web-info" role="status">{info}<button className="linklike" onClick={() => { setInfo(null); setHlEdge(null); }}>✕</button></div>}

        <svg ref={svgRef} className="web-svg" role="img" aria-label={`Family tree of ${familyName}: ${tree.people.length} people`}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={() => pointers.current.clear()}>
          <defs><clipPath id="node-clip"><circle r={R - 3} /></clipPath></defs>
          <g transform={`translate(${view.x},${view.y}) scale(${view.k})`}>
            {lonerTop !== null && (
              <text x={bounds.minX + 80} y={lonerTop} className="web-section">Not connected yet: tap someone to link them</text>
            )}
            {lines.map(l => {
              const dim = focusFam && !l.ids.every(inFocus);
              return (
                <g key={l.key} data-edge={l.key}>
                  <path d={l.d} className={`wl ${l.kind}${dim ? ' dim' : ''}${hlEdge === l.key ? ' hl' : ''}`} />
                  <path d={l.d} className="wl-hit" />
                </g>
              );
            })}
            {tree.people.map(p => {
              const at = pos.get(p.id);
              if (!at) return null;
              const { families, inherited } = shownFamiliesOf(p.id);
              const slot = families[0] ? familySlot(families[0].id) : 0;
              const initials = p.full_name.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
              return (
                <g key={p.id} transform={`translate(${at.x},${at.y})`} data-person={p.id}
                  className={`wn${inFocus(p.id) ? '' : ' dim'}${p.id === meId ? ' me' : ''}${p.id === find ? ' hl' : ''}${p.id === menu ? ' open' : ''}${p.deceased ? ' deceased' : ''}`}>
                  <title>{p.full_name}{families.length ? ` · ${families.map(f => f.name).join(', ')}${inherited ? ' (from parents)' : ''}` : ''}</title>
                  {(p.id === meId || p.id === find || p.id === menu) && <circle r={R + 7} className="wn-halo" />}
                  <circle r={R} className={`wn-ring${inherited ? ' inherited' : ''}`} data-slot={slot} />
                  {p.photo_url
                    ? <image href={p.photo_url} x={-(R - 3)} y={-(R - 3)} width={(R - 3) * 2} height={(R - 3) * 2} clipPath="url(#node-clip)" preserveAspectRatio="xMidYMid slice" />
                    : <text className="wn-initials" textAnchor="middle" dy="0.35em">{initials}</text>}
                  {families.length > 1 && <circle r={6} cx={R * 0.72} cy={-R * 0.72} className="wn-multi" data-slot={familySlot(families[1].id)} />}
                  <text className="wn-name" textAnchor="middle" y={R + 17}>{short(p.full_name)}</text>
                  {p.id === meId && <text className="wn-you" textAnchor="middle" y={R + 31}>you</text>}
                </g>
              );
            })}
          </g>
        </svg>

        {menu && menuAt && (
          <div className="web-menu" style={{ left: Math.max(8, Math.min(menuAt.left - 110, (stageRef.current?.clientWidth ?? 300) - 228)), top: menuAt.top }}
            role="menu" aria-label={`Actions for ${name(menu)}`}>
            <div className="web-menu-title">{name(menu)}</div>
            <button role="menuitem" onClick={() => go(`/person/${menu}`)}>View profile</button>
            <div className="web-menu-grid">
              <button role="menuitem" onClick={() => setAdding({ id: menu, kind: 'parent' })}>+ Parent</button>
              <button role="menuitem" onClick={() => setAdding({ id: menu, kind: 'child' })}>+ Child</button>
              <button role="menuitem" onClick={() => setAdding({ id: menu, kind: 'spouse' })}>+ Spouse</button>
              <button role="menuitem" onClick={() => setAdding({ id: menu, kind: 'sibling' })}>+ Sibling</button>
            </div>
          </div>
        )}
      </div>

      <div className="legend">
        <span><i className="lg family" /> parent → child</span>
        <span><i className="lg couple" /> couple</span>
        <span><i className="lg other" /> other relative (tap a line to see)</span>
        <span><i className="lg-ring me" /> you</span>
        <span><i className="lg-ring" /> ring colour = family</span>
        <span><i className="lg-ring dashed" /> dashed = family from parents</span>
      </div>
      <p className="hint">Tap a person to add their parent, child, spouse or sibling right here.</p>

      {adding && <QuickAdd anchorId={adding.id} kind={adding.kind} onClose={() => { setAdding(null); setMenu(null); }} onAdded={id => setFind(id)} />}
    </div>
  );
}
