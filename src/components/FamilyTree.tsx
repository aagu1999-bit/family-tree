import { useMemo } from 'react';
import { layoutBranch, splitBranches } from '../layout';
import { callName, theFamily, useApp } from '../store';
import { Canvas, type NodeTag } from './WholeTree';
import PersonChip from './PersonChip';
import type { Family } from '../types';

const joinNames = (names: string[]) =>
  names.length <= 2 ? names.join(' & ') : `${names.slice(0, 2).join(', ')} & ${names.length - 2} more`;

/** One family's tree. People who married in or out get a "door" to the other family instead of drawing it. */
export default function FamilyTree({ id }: { id: string }) {
  const { tree, byId, familyMembers, bornFamiliesOf, marriedFamiliesOf, familySlot, familyBadge, linksOf } = useApp();
  const fam = tree.families.find(f => f.id === id)!;
  const { born, married } = familyMembers(id);
  const bornSet = useMemo(() => new Set(born), [born]);
  const marriedIn = useMemo(() => married.filter(p => !bornSet.has(p)), [married, bornSet]);

  const { branches, loners, ids } = useMemo(() => {
    const ids = new Set([...born, ...marriedIn]);
    // keep the unnamed ancestors that join members together ("Parent of …")
    for (let changed = true; changed;) {
      changed = false;
      for (const r of tree.relationships) {
        if (r.type === 'parent_of' && ids.has(r.to_id) && !ids.has(r.from_id) && byId.get(r.from_id)?.placeholder) { ids.add(r.from_id); changed = true; }
      }
    }
    const people = tree.people.filter(p => ids.has(p.id));
    const rels = tree.relationships.filter(r => ids.has(r.from_id) && ids.has(r.to_id));
    const { connected, loners } = splitBranches(people, rels);
    return { branches: connected.map(c => layoutBranch(c, rels)), loners, ids };
  }, [tree, byId, born, marriedIn]);

  // doors to other families, grouped by family
  const doors = useMemo(() => {
    const out = new Map<string, { f: Family; cameFrom: string[]; marriedOut: string[] }>();
    const slot = (f: Family) => { if (!out.has(f.id)) out.set(f.id, { f, cameFrom: [], marriedOut: [] }); return out.get(f.id)!; };
    for (const pid of marriedIn) if (!byId.get(pid)?.placeholder) bornFamiliesOf(pid).families.forEach(f => f.id !== id && slot(f).cameFrom.push(pid));
    for (const pid of born) if (!byId.get(pid)?.placeholder) marriedFamiliesOf(pid).forEach(f => f.id !== id && slot(f).marriedOut.push(pid));
    return [...out.values()].sort((a, b) => b.cameFrom.length + b.marriedOut.length - a.cameFrom.length - a.marriedOut.length);
  }, [born, marriedIn, byId, bornFamiliesOf, marriedFamiliesOf, id]);

  const tag = (pid: string): NodeTag | null => {
    if (!bornSet.has(pid)) {
      const from = bornFamiliesOf(pid).families.find(f => f.id !== id);
      return from ? { text: familyBadge(from.id), slot: familySlot(from.id), title: `Came from ${theFamily(from.name)}` } : null;
    }
    const to = marriedFamiliesOf(pid).find(f => f.id !== id);
    return to ? { text: familyBadge(to.id), slot: familySlot(to.id), title: `Married into ${theFamily(to.name)}` } : null;
  };

  const realBorn = born.filter(p => !byId.get(p)?.placeholder).length;
  const realMarried = marriedIn.filter(p => !byId.get(p)?.placeholder).length;
  const name = (pid: string) => callName(byId.get(pid)?.full_name ?? '?');

  return (
    <>
      <div className="tree-head">
        <a className="btn small" href={`#/tree?view=map&f=${id}`}>← All families</a>
        <a className="btn small" href={`#/bulk?family=${id}`}>+ Add names to this family</a>
      </div>
      <section className="card">
        <h2 className="fam-title"><span className="fam-badge" data-slot={familySlot(id)}>{familyBadge(id)}</span> {fam.name}</h2>
        <p className="muted small">
          {realBorn} born into the family{realMarried > 0 && ` · ${realMarried} married in`} · linked to {linksOf(id).length} other {linksOf(id).length === 1 ? 'family' : 'families'} by marriage.
          {' '}Badges on a person show the family they came from or married into.
        </p>
        {doors.length > 0 && (
          <div className="doors">
            {doors.map(d => (
              <a key={d.f.id} className="door" href={`#/family/${d.f.id}`}>
                <span className="fam-badge sm" data-slot={familySlot(d.f.id)}>{familyBadge(d.f.id)}</span>
                <span>
                  {d.marriedOut.length > 0
                    ? <><b>{joinNames(d.marriedOut.map(name))}</b> married into <b>{theFamily(d.f.name)}</b></>
                    : <><b>{joinNames(d.cameFrom.map(name))}</b> came from <b>{theFamily(d.f.name)}</b></>}
                  {d.marriedOut.length > 0 && d.cameFrom.length > 0 && <span className="muted"> · {joinNames(d.cameFrom.map(name))} came from there</span>}
                </span>
                <span className="door-go" aria-hidden>→</span>
              </a>
            ))}
          </div>
        )}
      </section>

      {ids.size === 0 && (
        <section className="card"><p className="muted">No one is in this family yet. Tick it on someone's profile, or add names with the button above.</p></section>
      )}

      {branches.map((b, i) => (
        <section className="card" key={b.ids[0]}>
          {branches.length > 1 && <h3>{i === 0 ? `Main branch (${b.ids.length})` : `Separate branch (${b.ids.length})`}</h3>}
          <Canvas branch={b} highlight={null} tag={tag} />
        </section>
      ))}

      {loners.length > 0 && (
        <section className="card">
          <h3>Not connected within this family yet ({loners.length})</h3>
          <p className="muted small">Tap someone to add their parents, children or husband/wife.</p>
          <div className="fam-people loners">{loners.map(pid => <PersonChip key={pid} id={pid} />)}</div>
        </section>
      )}
    </>
  );
}
