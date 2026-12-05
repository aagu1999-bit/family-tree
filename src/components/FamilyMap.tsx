import { useEffect, useMemo, useRef, useState } from 'react';
import { layoutFamilyMap } from '../familymap';
import { familyCore, theFamily, useApp } from '../store';

/**
 * Every family as a bubble (size = people), joined by lines where families married into each other.
 * Tap one: it and the families it married into take colour, the rest go grey, so eight colours
 * are enough however many families there are.
 */
export default function FamilyMap() {
  const { tree, byId, familyMembers, familyLinks, linksOf, familySlot, familyBadge, joinedFamilyId, meId, bornFamiliesOf } = useApp();
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(0);
  const params = new URLSearchParams(window.location.hash.split('?')[1] ?? '');
  const mine = (meId && bornFamiliesOf(meId).families[0]?.id) || joinedFamilyId || null;
  const [focus, setFocus] = useState<string | null>(() => {
    const f = params.get('f');
    return f && tree.families.some(x => x.id === f) ? f : mine;
  });

  useEffect(() => {
    if (!box.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);
  // remember the focused family in the address, so "back" from a family's tree returns here
  useEffect(() => {
    const base = window.location.hash.split('?')[0];
    history.replaceState(null, '', `${window.location.pathname}${base}?view=map${focus ? `&f=${focus}` : ''}`);
  }, [focus]);

  const counts = useMemo(() => new Map(tree.families.map(f => {
    const m = familyMembers(f.id);
    const real = (ids: string[]) => ids.filter(id => !byId.get(id)?.placeholder).length;
    const born = real(m.born), married = real(m.married.filter(id => !m.born.includes(id)));
    return [f.id, { born, married, total: born + married }];
  })), [tree.families, familyMembers, byId]);

  const small = W > 0 && W < 560;
  const H = small ? Math.max(400, 260 + tree.families.length * 11) : Math.max(480, 300 + tree.families.length * 8);
  const radius = (fid: string) => Math.min(small ? 34 : 46, (small ? 13 : 16) + Math.sqrt(counts.get(fid)?.total ?? 0) * (small ? 3.4 : 4.4));
  const pos = useMemo(
    () => (W ? layoutFamilyMap(tree.families.map(f => ({ id: f.id, r: radius(f.id) })), familyLinks, W, H) : new Map()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [W, H, tree.families, familyLinks, counts],
  );

  // colours: the focused family and its neighbours; fixed colours where possible, free ones otherwise
  const colour = useMemo(() => {
    const m = new Map<string, number>();
    if (!focus) { tree.families.forEach(f => m.set(f.id, familySlot(f.id))); return m; }
    const set = [focus, ...linksOf(focus).map(l => l.other)];
    const taken = new Set<number>();
    for (const fid of set) { const s = familySlot(fid); if (s && !taken.has(s)) { m.set(fid, s); taken.add(s); } }
    for (const fid of set) if (!m.has(fid)) { const free = [1, 2, 3, 4, 5, 6, 7, 8].find(s => !taken.has(s)); if (free) { m.set(fid, free); taken.add(free); } }
    return m;
  }, [focus, tree.families, linksOf, familySlot]);

  const on = (fid: string) => !focus || colour.has(fid);
  const sorted = [...tree.families].sort((a, b) => (counts.get(b.id)?.total ?? 0) - (counts.get(a.id)?.total ?? 0) || a.name.localeCompare(b.name));
  const f = focus ? tree.families.find(x => x.id === focus) : null;
  const c = focus ? counts.get(focus) : null;
  const showLabel = (fid: string) => !small || tree.families.length <= 14 || on(fid) && !!focus || (counts.get(fid)?.total ?? 0) >= 8;

  if (!tree.families.length) {
    return <p className="muted">No families yet. Add family names on the <a href="#/families">Families</a> page and they'll appear here as a map.</p>;
  }

  return (
    <div className="fmap">
      <div className="fmap-stage" ref={box} style={{ height: H }}>
        {W > 0 && (
          <svg width={W} height={H} role="img" aria-label={`Map of ${tree.families.length} families and the marriages between them`}>
            <g>
              {familyLinks.map(l => {
                const a = pos.get(l.a), b = pos.get(l.b);
                if (!a || !b) return null;
                const hot = focus && (l.a === focus || l.b === focus);
                return <line key={l.a + l.b} x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                  className={`fmap-link${hot ? ' hot' : ''}${focus && !hot ? ' dim' : ''}`}
                  style={{ strokeWidth: Math.min(9, 1.5 + l.count * (hot ? 2 : 1.3)) }} />;
              })}
            </g>
            {tree.families.map(fam => {
              const p = pos.get(fam.id);
              if (!p) return null;
              const r = radius(fam.id), slot = colour.get(fam.id) ?? 0, lit = on(fam.id);
              return (
                <g key={fam.id} className={`fmap-node${fam.id === focus ? ' focus' : ''}${lit ? '' : ' dim'}`} data-slot={lit ? slot : 0}
                  role="button" tabIndex={0} aria-label={`${fam.name}, ${counts.get(fam.id)?.total ?? 0} people`}
                  onClick={() => setFocus(x => (x === fam.id ? null : fam.id))}
                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setFocus(x => (x === fam.id ? null : fam.id)); } }}>
                  <circle cx={p.x} cy={p.y} r={r} />
                  <text x={p.x} y={p.y + 4} textAnchor="middle" className="fmap-badge">{familyBadge(fam.id)}</text>
                  {showLabel(fam.id) && <text x={p.x} y={p.y + r + 15} textAnchor="middle" className="fmap-name">{familyCore(fam.name)}</text>}
                </g>
              );
            })}
          </svg>
        )}
      </div>

      <aside className="fmap-panel" aria-live="polite">
        {f && c ? (
          <>
            <h3 className="fam-title"><span className="fam-badge" data-slot={colour.get(f.id) ?? 0}>{familyBadge(f.id)}</span> {f.name}</h3>
            <p className="muted small">
              {c.born} born into the family{c.married > 0 && ` · ${c.married} married in`}
            </p>
            <a className="btn primary small" href={`#/family/${f.id}`}>Open {theFamily(familyCore(f.name))} tree →</a>
            <div className="fam-label">{linksOf(f.id).length ? 'Linked by marriage to' : 'No marriages to other families recorded yet'}</div>
            <div className="fam-chips">
              {linksOf(f.id).map(l => {
                const o = tree.families.find(x => x.id === l.other)!;
                return (
                  <button key={l.other} className="fam-chip" onClick={() => setFocus(l.other)}>
                    <span className="fam-badge sm" data-slot={colour.get(l.other) ?? 0}>{familyBadge(l.other)}</span>
                    {familyCore(o.name)} <span className="muted">· {l.count} {l.count === 1 ? 'marriage' : 'marriages'}</span>
                  </button>
                );
              })}
            </div>
            <button className="linklike small" onClick={() => setFocus(null)}>Show all families</button>
          </>
        ) : (
          <>
            <h3>{tree.families.length} families</h3>
            <p className="muted small">Bigger bubble = more people. A line means the two families married into each other; thicker = more marriages. Tap a family to see who it's linked to.</p>
            <div className="fam-chips">
              {sorted.map(fam => (
                <button key={fam.id} className="fam-chip" onClick={() => setFocus(fam.id)}>
                  <span className="fam-badge sm" data-slot={familySlot(fam.id)}>{familyBadge(fam.id)}</span>
                  {familyCore(fam.name)} <span className="muted">· {counts.get(fam.id)?.total ?? 0}</span>
                </button>
              ))}
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
