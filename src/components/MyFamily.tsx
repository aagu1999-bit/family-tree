import { useMemo, useState } from 'react';
import { GROUP_ORDER, type KinGroup } from '../kinship';
import { GROUP_TERMS, TITLES, term } from '../igbo';
import Bi from './Bi';
import { useApp } from '../store';
import FamilyView from './FamilyView';
import PersonChip from './PersonChip';

/** Everyone related to `id`, grouped from closest to furthest (cousins, in-laws, …). */
export default function MyFamily({ id }: { id: string }) {
  const { tree, kin, byId } = useApp();
  const [view, setView] = useState<'groups' | 'close'>('groups');

  const groups = useMemo(() => {
    const out = new Map<KinGroup, { id: string; label: string }[]>();
    for (const p of tree.people) {
      if (p.id === id || p.placeholder) continue;
      const k = kin(id, p.id);
      if (!k) continue;
      out.set(k.group, [...(out.get(k.group) ?? []), { id: p.id, label: k.label }]);
    }
    out.forEach(list => list.sort((a, b) => a.label.localeCompare(b.label) || byId.get(a.id)!.full_name.localeCompare(byId.get(b.id)!.full_name)));
    return out;
  }, [tree.people, id, kin, byId]);

  const total = [...groups.values()].reduce((n, l) => n + l.length, 0);

  return (
    <section className="card">
      <div className="dir-head">
        <Bi as="h3" text={TITLES.yourFamily} after={<span className="muted small"> · {total} {total === 1 ? 'relative' : 'relatives'}</span>} />
        <div className="seg" role="tablist">
          <button role="tab" aria-selected={view === 'groups'} className={view === 'groups' ? 'on' : ''} onClick={() => setView('groups')}>Everyone</button>
          <button role="tab" aria-selected={view === 'close'} className={view === 'close' ? 'on' : ''} onClick={() => setView('close')}>Close family</button>
        </div>
      </div>
      {view === 'close' ? <FamilyView id={id} /> : total === 0 ? (
        <p className="muted">No relatives linked yet. Add your parents first (even if they won't use the app). Cousins, aunts and uncles then show up automatically.</p>
      ) : (
        GROUP_ORDER.filter(g => groups.has(g)).map(g => (
          <div className="kin-group" key={g}>
            <div className="fam-label">{GROUP_TERMS[g]} · {groups.get(g)!.length}</div>
            <div className="fam-people">
              {groups.get(g)!.map(x => <PersonChip key={x.id} id={x.id} role={term(x.label)} />)}
            </div>
          </div>
        ))
      )}
    </section>
  );
}
