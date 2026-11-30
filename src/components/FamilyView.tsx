import { familyOf } from '../relationships';
import { useApp } from '../store';
import PersonChip from './PersonChip';

function Row({ title, ids, role }: { title: string; ids: string[]; role: string }) {
  if (!ids.length) return null;
  return (
    <div className="fam-row">
      <div className="fam-label">{title}</div>
      <div className="fam-people">{ids.map(id => <PersonChip key={id} id={id} role={role} />)}</div>
    </div>
  );
}

export default function FamilyView({ id }: { id: string }) {
  const { tree } = useApp();
  const f = familyOf(id, tree.relationships);
  const empty = !f.parents.length && !f.children.length && !f.siblings.length && !f.spouses.length && !f.grandparents.length && !f.extended.length;
  return (
    <div className="family">
      <Row title="Grandparents" ids={f.grandparents} role="Grandparent" />
      <Row title="Parents" ids={f.parents} role="Parent" />
      <div className="fam-row center-row">
        <div className="fam-people">
          {f.siblings.map(s => <PersonChip key={s} id={s} role="Sibling" />)}
          <PersonChip id={id} focus />
          {f.spouses.map(s => <PersonChip key={s} id={s} role="Spouse / partner" />)}
        </div>
      </div>
      <Row title="Children" ids={f.children} role="Child" />
      <Row title="Grandchildren" ids={f.grandchildren} role="Grandchild" />
      {f.extended.length > 0 && (
        <div className="fam-row">
          <div className="fam-label">Other relatives</div>
          <div className="fam-people">{f.extended.map(e => <PersonChip key={e.id + e.role} id={e.id} role={e.role} />)}</div>
        </div>
      )}
      {empty && <p className="muted center">No connections yet. Add one below.</p>}
    </div>
  );
}
