import { useMemo, useState } from 'react';
import { term } from '../igbo';
import { familySides, summarize, type Side } from '../sides';
import { callName, familyCore, useApp } from '../store';
import PersonChip from './PersonChip';
import type { Family } from '../types';

/** Home: relatives grouped by the side of the family they connect through. */
export default function FamilySides({ id }: { id: string }) {
  const { tree, byId, kin, bornFamiliesOf, familySlot, familyBadge } = useApp();
  const [open, setOpen] = useState<string | null>(null);
  const sides = useMemo(() => familySides(id, tree.people, tree.relationships, kin), [id, tree, kin]);
  if (!sides.length) return null;

  // the family a side belongs to: the parent's (or spouse's) born family, else the most common among its people
  const familyFor = (s: Side): Family | null => {
    const anchor = s.parentId ?? s.spouseId;
    const own = anchor ? bornFamiliesOf(anchor).families : [];
    if (own.length) return own[0];
    const tally = new Map<string, { f: Family; n: number }>();
    s.people.forEach(p => bornFamiliesOf(p.id).families.forEach(f => tally.set(f.id, { f, n: (tally.get(f.id)?.n ?? 0) + 1 })));
    return [...tally.values()].sort((a, b) => b.n - a.n)[0]?.f ?? null;
  };
  const title = (s: Side, f: Family | null) => {
    const anchor = s.parentId ?? s.spouseId;
    const person = anchor ? byId.get(anchor) : null;
    if (s.kind === 'siblings') return "Ezinụlọ ụmụnne (Brothers' & sisters' families)";
    if (s.kind === 'other') return 'Ndị ikwu ọzọ (Also connected)';
    if (s.kind === 'marriage') return person ? `Ndị ọgọ: ${callName(person.full_name)}'s family (in-laws)` : 'Ndị ọgọ (In-laws)';
    if (person && !person.placeholder) return `${callName(person.full_name)}'s side`;
    return f ? `The ${familyCore(f.name)} side` : "Your other parent's side";
  };

  return (
    <section className="card">
      <h3>Your family, by side</h3>
      <p className="muted small">Everyone beyond your parents, brothers, sisters and children, grouped by the side they're on.</p>
      <div className="sides">
        {sides.map(s => {
          const f = familyFor(s);
          const isOpen = open === s.key;
          return (
            <div key={s.key} className={`side${isOpen ? ' open' : ''}`}>
              <button className="side-row" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : s.key)}>
                <span className="fam-badge" data-slot={f ? familySlot(f.id) : 0}>{f ? familyBadge(f.id) : s.kind === 'other' ? '+' : '•'}</span>
                <span className="side-text">
                  <b>{title(s, f)}</b>{f && s.kind !== 'siblings' && s.kind !== 'other' && <span className="muted"> · {f.name}</span>}
                  <small>{summarize(s.people.map(p => p.label))}</small>
                </span>
                <span className="side-count">{s.people.length}</span>
              </button>
              {isOpen && (
                <div className="fam-people loners">
                  {s.people.map(p => <PersonChip key={p.id} id={p.id} role={term(p.label)} />)}
                  {f && <a className="btn small" href={`#/family/${f.id}`}>Open {f.name} tree →</a>}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
