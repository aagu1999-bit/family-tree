import { useState } from 'react';
import { TITLES, termLower } from '../igbo';
import Bi from './Bi';
import { findPath } from '../relationships';
import { useApp, callName } from '../store';
import { PersonSelect } from './RelationPicker';
import PersonChip from './PersonChip';

export default function Relate() {
  const { tree, byId, meId, kin, bornFamiliesOf, familySlot, familyBadge } = useApp();
  const params = new URLSearchParams(window.location.hash.split('?')[1] ?? '');
  const [a, setA] = useState(params.get('a') ?? meId ?? '');
  const [b, setB] = useState(params.get('b') ?? '');
  const path = a && b && a !== b ? findPath(a, b, tree.relationships) : null;
  const name = (id: string) => byId.get(id)?.full_name ?? '?';
  // the families the chain passes through, in order (e.g. Uzowuru → Agu)
  const famsOnPath = path ? [...new Map([a, ...path.map(s => s.to)].flatMap(id => bornFamiliesOf(id).families).map(f => [f.id, f])).values()] : [];

  return (
    <section className="card">
      <Bi text={TITLES.related} />
      <p className="muted">Pick two people to see the chain of family that links them.</p>
      <div className="two">
        <PersonSelect value={a} onChange={setA} people={tree.people} placeholder="First person…" />
        <PersonSelect value={b} onChange={setB} people={tree.people} placeholder="Second person…" />
      </div>
      {a && b && a !== b && (
        path || kin(a, b) ? (<>
          {kin(a, b) && (
            <p className="kin-answer">
              <b>{name(b)}</b> is {a === meId ? 'your' : <><b>{name(a)}</b>'s</>} <b>{termLower(kin(a, b)!.label)}</b>.
              {kin(b, a) && <span className="muted"> ({a === meId ? 'You are' : `${name(a)} is`} {callName(name(b))}'s {termLower(kin(b, a)!.label)}.)</span>}
            </p>
          )}
          {famsOnPath.length > 1 && (
            <p className="path-fams">Through {famsOnPath.length} families:{' '}
              {famsOnPath.map((f, i) => (
                <a key={f.id} className="fam-tag" href={`#/family/${f.id}`}>{i > 0 && <span className="muted" aria-hidden>→ </span>}
                  <span className="fam-badge sm" data-slot={familySlot(f.id)}>{familyBadge(f.id)}</span>{f.name}</a>
              ))}
            </p>
          )}
          {path && (
          <ol className="path">
            <li><PersonChip id={a} /></li>
            {path.map((s, i) => (
              <li key={i}>
                <div className="path-step">↓ {name(s.to)} is {name(s.from)}'s <b>{termLower(s.role)}</b></div>
                <PersonChip id={s.to} />
              </li>
            ))}
          </ol>
          )}
        </>) : (
          <p className="notice">No link recorded between them yet. Adding parents for each person usually connects the branches.</p>
        )
      )}
    </section>
  );
}
