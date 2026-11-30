import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { go, useApp } from '../store';
import { layoutWeb } from '../webLayout';
import { PersonSelect } from './RelationPicker';

const R = 22; // node radius

type View = { x: number; y: number; k: number };

export default function WebView() {
  const { tree, byId, meId, familiesOf, familySlot } = useApp();
  const svgRef = useRef<SVGSVGElement>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 });
  const [focusFam, setFocusFam] = useState<string | null>(null);
  const [find, setFind] = useState('');

  const ids = useMemo(() => tree.people.map(p => p.id), [tree.people]);
  const nodes = useMemo(() => layoutWeb(ids, tree.relationships, tree.memberships), [ids, tree.relationships, tree.memberships]);
  const pos = useMemo(() => new Map(nodes.map(n => [n.id, n])), [nodes]);
  const bounds = useMemo(() => {
    if (!nodes.length) return { minX: 0, minY: 0, maxX: 1, maxY: 1 };
    const xs = nodes.map(n => n.x), ys = nodes.map(n => n.y);
    return { minX: Math.min(...xs) - 60, minY: Math.min(...ys) - 50, maxX: Math.max(...xs) + 60, maxY: Math.max(...ys) + 70 };
  }, [nodes]);

  const fit = useCallback(() => {
    const el = svgRef.current;
    if (!el) return;
    const w = el.clientWidth, h = el.clientHeight;
    const k = Math.min(1.4, Math.max(0.2, Math.min(w / (bounds.maxX - bounds.minX), h / (bounds.maxY - bounds.minY))));
    setView({ k, x: w / 2 - ((bounds.minX + bounds.maxX) / 2) * k, y: h / 2 - ((bounds.minY + bounds.maxY) / 2) * k });
  }, [bounds]);
  // Start view: everything if it's readable; otherwise (big tree / phone) a readable zoom centred on you.
  const started = useRef(false);
  useEffect(() => {
    const el = svgRef.current;
    if (!el || started.current) return;
    started.current = true;
    const w = el.clientWidth, h = el.clientHeight;
    const k = Math.min(w / (bounds.maxX - bounds.minX), h / (bounds.maxY - bounds.minY));
    const centre = (meId && pos.get(meId)) || null;
    if (k >= 0.6 || !centre) return fit();
    setView({ k: 0.8, x: w / 2 - centre.x * 0.8, y: h / 2 - centre.y * 0.8 });
  }, [fit, bounds, meId, pos]);

  // centre on a person picked in the search box
  useEffect(() => {
    const el = svgRef.current, p = find && pos.get(find);
    if (!el || !p) return;
    const k = Math.max(view.k, 1);
    setView({ k, x: el.clientWidth / 2 - p.x * k, y: el.clientHeight / 2 - p.y * k });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [find, pos]);

  // ---- pan & zoom (mouse, trackpad, touch pinch) ----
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
    (e.target as Element).setPointerCapture?.(e.pointerId);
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
      const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
      setView(v => ({ ...v, x: v.x + dx, y: v.y + dy }));
    }
    moved.current += Math.abs(e.clientX - prev.x) + Math.abs(e.clientY - prev.y);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    // a tap (not a drag) on a person opens their profile
    const id = (e.target as Element).closest?.('[data-person]')?.getAttribute('data-person');
    if (id && moved.current < 8) go(`/person/${id}`);
  };

  const inFocus = (id: string) => !focusFam || familiesOf(id).some(f => f.id === focusFam);
  const slotOf = (id: string) => { const f = familiesOf(id)[0]; return f ? familySlot(f.id) : 0; };
  const famCount = (fid: string) => tree.memberships.filter(m => m.family_id === fid).length;
  const untaggedCount = tree.people.filter(p => familiesOf(p.id).length === 0).length;

  return (
    <div className="web">
      <div className="web-tools">
        <div className="find-row"><PersonSelect value={find} onChange={setFind} people={tree.people} placeholder="Find someone…" /></div>
        {tree.families.length > 0 && (
          <div className="fam-chips" role="group" aria-label="Highlight a family">
            {[...tree.families].sort((a, b) => a.name.localeCompare(b.name)).map(f => (
              <button key={f.id} className={`fam-chip${focusFam === f.id ? ' on' : ''}`} aria-pressed={focusFam === f.id}
                onClick={() => setFocusFam(c => (c === f.id ? null : f.id))}>
                <i className="fam-dot" data-slot={familySlot(f.id)} /> {f.name} <span className="muted">{famCount(f.id)}</span>
              </button>
            ))}
            {untaggedCount > 0 && <span className="fam-chip static"><i className="fam-dot" data-slot={0} /> No family name <span className="muted">{untaggedCount}</span></span>}
          </div>
        )}
      </div>
      <div className="web-stage">
        <div className="zoom">
          <button className="icon-btn" onClick={() => { const el = svgRef.current!; zoomAt(el.clientWidth / 2, el.clientHeight / 2, 1 / 1.3); }} aria-label="Zoom out">−</button>
          <button className="icon-btn" onClick={() => { const el = svgRef.current!; zoomAt(el.clientWidth / 2, el.clientHeight / 2, 1.3); }} aria-label="Zoom in">+</button>
          <button className="btn small" onClick={fit}>Fit</button>
        </div>
        <svg ref={svgRef} className="web-svg" role="img" aria-label={`Family web of ${tree.people.length} people`}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
          <defs>
            <clipPath id="node-clip"><circle r={R - 3} /></clipPath>
          </defs>
          <g transform={`translate(${view.x},${view.y}) scale(${view.k})`}>
            {tree.relationships.map(r => {
              const a = pos.get(r.from_id), b = pos.get(r.to_id);
              if (!a || !b) return null;
              const dim = focusFam && !(inFocus(r.from_id) && inFocus(r.to_id));
              const kind = r.type === 'parent_of' ? 'family' : r.type === 'spouse_of' ? 'couple' : 'other';
              return <line key={r.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className={`wl ${kind}${dim ? ' dim' : ''}`} />;
            })}
            {nodes.map(n => {
              const p = byId.get(n.id)!;
              const initials = p.full_name.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
              const dim = !inFocus(n.id);
              return (
                <g key={n.id} transform={`translate(${n.x},${n.y})`} data-person={n.id}
                  className={`wn${dim ? ' dim' : ''}${n.id === meId ? ' me' : ''}${n.id === find ? ' hl' : ''}${p.deceased ? ' deceased' : ''}`}>
                  <title>{p.full_name}{familiesOf(n.id).length ? ` · ${familiesOf(n.id).map(f => f.name).join(', ')}` : ''}</title>
                  {(n.id === meId || n.id === find) && <circle r={R + 7} className="wn-halo" />}
                  <circle r={R} className="wn-ring" data-slot={slotOf(n.id)} />
                  {p.photo_url
                    ? <image href={p.photo_url} x={-(R - 3)} y={-(R - 3)} width={(R - 3) * 2} height={(R - 3) * 2} clipPath="url(#node-clip)" preserveAspectRatio="xMidYMid slice" />
                    : <text className="wn-initials" textAnchor="middle" dy="0.35em">{initials}</text>}
                  {familiesOf(n.id).length > 1 && <circle r={6} cx={R * 0.72} cy={-R * 0.72} className="wn-multi" data-slot={familySlot(familiesOf(n.id)[1].id)} />}
                  <text className="wn-name" textAnchor="middle" y={R + 15}>{p.full_name}</text>
                </g>
              );
            })}
          </g>
        </svg>
      </div>
      <div className="legend">
        <span><i className="lg family" /> parent → child</span>
        <span><i className="lg couple" /> couple</span>
        <span><i className="lg other" /> sibling / cousin / other</span>
        <span>Ring colour = family · small dot = second family</span>
      </div>
    </div>
  );
}
