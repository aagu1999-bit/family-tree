import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { TITLES, igboWord } from '../igbo';
import Bi from './Bi';
import { AVATAR, NODE_W, ROW_H, layoutBranch, splitBranches, type Branch } from '../layout';
import { roleOfOther } from '../relationships';
import { familyCore, ls, useApp } from '../store';
import WebView from './WebView';
import FamilyMap from './FamilyMap';
import Unsolved from './Unsolved';
import Avatar from './Avatar';
import PersonChip from './PersonChip';
import { PersonSelect } from './RelationPicker';

const CY = 8 + AVATAR / 2; // avatar centre, relative to a node's top

export type NodeTag = { text: string; slot: number; title: string };

export function Canvas({ branch, highlight, tag }: { branch: Branch; highlight: string | null; tag?: (id: string) => NodeTag | null }) {
  const { tree, byId, meId } = useApp();
  const wrap = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [fitted, setFitted] = useState(false);
  const { pos, width, height } = branch;
  const cx = (id: string) => pos.get(id)!.x + NODE_W / 2;

  // start zoomed to fit the screen width (but never so small that names are unreadable)
  useLayoutEffect(() => {
    if (fitted || !wrap.current) return;
    setScale(Math.max(0.55, Math.min(1, (wrap.current.clientWidth - 8) / width)));
    setFitted(true);
  }, [fitted, width]);

  // scroll a person into the middle of the view
  useEffect(() => {
    const target = highlight && pos.has(highlight) ? highlight : meId && pos.has(meId) ? meId : null;
    const el = wrap.current;
    if (!target || !el || !fitted) return;
    const p = pos.get(target)!;
    el.scrollTo({ left: (p.x + NODE_W / 2) * scale - el.clientWidth / 2, top: p.y * scale - 40, behavior: highlight ? 'smooth' : 'auto' });
    if (highlight) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [highlight, meId, pos, scale, fitted]);

  const lines = useMemo(() => {
    const rels = tree.relationships.filter(r => pos.has(r.from_id) && pos.has(r.to_id));
    const parentsOf = (id: string) => rels.filter(r => r.type === 'parent_of' && r.to_id === id).map(r => r.from_id);
    const out: { d: string; kind: 'family' | 'couple' | 'other'; label?: string; lx?: number; ly?: number }[] = [];

    // couples: a line between partners
    for (const r of rels.filter(r => r.type === 'spouse_of')) {
      const [a, b] = [r.from_id, r.to_id].sort((m, n) => cx(m) - cx(n));
      const pa = pos.get(a)!, pb = pos.get(b)!;
      if (pa.gen === pb.gen) out.push({ kind: 'couple', d: `M${cx(a) + AVATAR / 2} ${pa.y + CY} H${cx(b) - AVATAR / 2}` });
      else out.push({ kind: 'other', d: `M${cx(a)} ${pa.y + CY} L${cx(b)} ${pb.y + CY}`, label: 'spouse', lx: (cx(a) + cx(b)) / 2, ly: (pa.y + pb.y) / 2 + CY });
    }

    // parent -> child elbows, dropping from between a couple when both parents are known
    for (const child of branch.ids) {
      const ps = parentsOf(child);
      if (!ps.length) continue;
      const c = pos.get(child)!;
      const prow = pos.get(ps[0])!;
      const sx = ps.reduce((s, p) => s + cx(p), 0) / ps.length;
      const sy = ps.length > 1 ? prow.y + CY : prow.y + 112;
      const midY = c.y - 20;
      out.push({ kind: 'family', d: `M${sx} ${sy} V${midY} H${cx(child)} V${c.y + 6}` });
    }

    // relationships recorded directly without the people in between (e.g. "cousin")
    const shareParent = (a: string, b: string) => parentsOf(a).some(p => parentsOf(b).includes(p));
    for (const r of rels) {
      if (r.type === 'parent_of' || r.type === 'spouse_of') continue;
      if (r.type === 'sibling_of' && shareParent(r.from_id, r.to_id)) continue;
      if (r.type === 'grandparent_of' && parentsOf(r.to_id).some(p => parentsOf(p).includes(r.from_id))) continue;
      // already visible through the drawn parent lines
      if (r.type === 'cousin_of' && parentsOf(r.from_id).some(pa => parentsOf(r.to_id).some(pb => pa === pb || shareParent(pa, pb)))) continue;
      if (r.type === 'aunt_uncle_of' && parentsOf(r.to_id).some(p => shareParent(p, r.from_id))) continue;
      const a = pos.get(r.from_id)!, b = pos.get(r.to_id)!;
      const x1 = cx(r.from_id), x2 = cx(r.to_id);
      const label = igboWord(roleOfOther(r, r.to_id)).toLowerCase(); // what `from` is to `to` (Igbo word; short enough for a line)
      if (a.gen === b.gen) {
        const y = a.y + 2;
        out.push({ kind: 'other', d: `M${x1} ${y} C${x1} ${y - 34} ${x2} ${y - 34} ${x2} ${y}`, label, lx: (x1 + x2) / 2, ly: y - 28 });
      } else {
        const [top, bot, tx, bx] = a.y < b.y ? [a, b, x1, x2] : [b, a, x2, x1];
        out.push({ kind: 'other', d: `M${tx} ${top.y + 112} C${tx} ${bot.y - 20} ${bx} ${top.y + 132} ${bx} ${bot.y + 6}`, label, lx: (tx + bx) / 2, ly: (top.y + 112 + bot.y) / 2 });
      }
    }
    return out;
  }, [tree.relationships, pos, branch.ids]);

  const zoom = (f: number) => setScale(s => Math.min(1.6, Math.max(0.35, +(s * f).toFixed(2))));

  return (
    <div className="canvas-block">
      <div className="zoom">
        <button className="icon-btn" onClick={() => zoom(1 / 1.25)} aria-label="Zoom out">−</button>
        <button className="icon-btn" onClick={() => zoom(1.25)} aria-label="Zoom in">+</button>
        <button className="btn small" onClick={() => setFitted(false)}>Fit</button>
      </div>
      <div className="canvas-wrap" ref={wrap}>
        <div style={{ width: width * scale + 32, height: height * scale + 48 }}>
          <div className="canvas" style={{ width, height, transform: `scale(${scale})` }}>
            <svg width={width} height={height} className="lines" aria-hidden>
              {lines.map((l, i) => <path key={i} d={l.d} className={l.kind} />)}
              {lines.filter(l => l.label).map((l, i) => (
                <text key={'t' + i} x={l.lx} y={l.ly} textAnchor="middle" className="line-label">{l.label}</text>
              ))}
            </svg>
            {branch.ids.map(id => {
              const p = byId.get(id)!, at = pos.get(id)!, t = tag?.(id);
              return (
                <a key={id} href={`#/person/${id}`}
                  className={`node${id === meId ? ' me' : ''}${id === highlight ? ' hl' : ''}${p.deceased ? ' deceased' : ''}`}
                  style={{ left: at.x, top: at.y, width: NODE_W }}>
                  <Avatar person={p} size={AVATAR} />
                  <span className="node-name">{p.full_name}{id === meId && <em> (you)</em>}</span>
                  {(p.region || p.country) && <span className="node-place">{p.region || p.country}</span>}
                  {t && <span className="fam-badge sm node-tag" data-slot={t.slot} title={t.title}>{t.text}</span>}
                </a>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

function Generations() {
  const { tree, familyName } = useApp();
  const [find, setFind] = useState('');
  const { connected, loners } = useMemo(() => splitBranches(tree.people, tree.relationships), [tree]);
  const branches = useMemo(() => connected.map(ids => layoutBranch(ids, tree.relationships)), [connected, tree.relationships]);
  const lonerHit = find && loners.includes(find) ? find : null;

  useEffect(() => {
    if (lonerHit) document.getElementById('loners')?.scrollIntoView({ behavior: 'smooth' });
  }, [lonerHit]);

  if (!tree.people.length) return <section className="card"><p className="muted">No one has been added yet.</p></section>;

  return (
    <>
      <section className="card">
        <div className="dir-head">
          <Bi text={TITLES.byGeneration(familyCore(familyName))} />
        </div>
        <p className="muted small">
          {tree.people.length} people · {branches.length} {branches.length === 1 ? 'branch' : 'branches'}
          {loners.length > 0 && ` · ${loners.length} not connected yet`}. Drag or scroll to move around; tap anyone to open their profile.
        </p>
        <div className="find-row">
          <PersonSelect value={find} onChange={setFind} people={tree.people} placeholder="Find someone in the tree…" />
        </div>
        <div className="legend">
          <span><i className="lg family" /> parent → child</span>
          <span><i className="lg couple" /> couple</span>
          <span><i className="lg other" /> other relative</span>
        </div>
      </section>

      {branches.map((b, i) => (
        <section className="card" key={b.ids[0]}>
          {branches.length > 1 && (
            <>
              <h3>{i === 0 ? `Main tree (${b.ids.length})` : `Separate branch (${b.ids.length})`}</h3>
              {i > 0 && <p className="muted small">Not linked to the main tree yet. Connect anyone here to someone in the main tree and the branches merge.</p>}
            </>
          )}
          <Canvas branch={b} highlight={find || null} />
        </section>
      ))}

      {loners.length > 0 && (
        <section className="card" id="loners">
          <h3>Not connected yet ({loners.length})</h3>
          <p className="muted small">These people are in the tree but not linked to anyone. Tap someone to add how they're related.</p>
          <div className="fam-people loners">
            {loners.map(id => <div key={id} className={id === lonerHit ? 'hl-wrap' : ''}><PersonChip id={id} /></div>)}
          </div>
        </section>
      )}
    </>
  );
}

type Mode = 'map' | 'web' | 'gens';

export default function WholeTree() {
  const { tree, familyName } = useApp();
  const [mode, setMode] = useState<Mode>(() => {
    const fromUrl = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('view');
    const saved = fromUrl ?? ls.get('ft-tree-view2');
    if (saved === 'map' || saved === 'web' || saved === 'gens') return saved;
    return tree.families.length >= 2 ? 'map' : 'web';
  });
  const pick = (m: Mode) => {
    setMode(m); ls.set('ft-tree-view2', m);
    if (m !== 'map') history.replaceState(null, '', `${window.location.pathname}#/tree`);
  };
  const tabs: [Mode, string][] = [['map', 'Families'], ['web', 'Everyone'], ['gens', 'Generations']];
  const toggle = (
    <div className="seg" role="tablist" aria-label="Tree view">
      {tabs.map(([m, label]) => (
        <button key={m} role="tab" aria-selected={mode === m} className={mode === m ? 'on' : ''} onClick={() => pick(m)}>{label}</button>
      ))}
    </div>
  );
  return (
    <>
      <div className="tree-head">{toggle}<a className="btn small primary" href="#/add">+ Add a relative</a></div>
      <Unsolved />
      {mode === 'gens' ? <Generations /> : mode === 'map' ? (
        <section className="card">
          <Bi text={TITLES.families(familyCore(familyName))} />
          <p className="muted small">
            {tree.families.length} {tree.families.length === 1 ? 'family' : 'families'} sharing one tree. Tap a family to see who it married into, then open its tree.
            “Everyone” shows all {tree.people.length} people at once.
          </p>
          <FamilyMap />
        </section>
      ) : (
        <section className="card">
          <Bi text={TITLES.whole(familyCore(familyName))} />
          <p className="muted small">
            Everyone, across all families: {tree.people.length} people, {tree.families.length} {tree.families.length === 1 ? 'family' : 'families'}.
            Drag to move, pinch or scroll to zoom, tap a person to open their profile, tap a family to highlight it.
          </p>
          {tree.people.length ? <WebView /> : <p className="muted">No one has been added yet.</p>}
        </section>
      )}
    </>
  );
}
