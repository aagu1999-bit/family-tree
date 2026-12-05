import { familyOf } from '../relationships';
import { plural, term } from '../igbo';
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
      <Row title={plural('grandparents')} ids={f.grandparents} role={term('Grandparent')} />
      <Row title={plural('parents')} ids={f.parents} role={term('Parent')} />
      <div className="fam-row center-row">
        <div className="fam-people">
          {f.siblings.map(s => <PersonChip key={s} id={s} role={term('Sibling')} />)}
          <PersonChip id={id} focus />
          {f.spouses.map(s => <PersonChip key={s} id={s} role={term('Spouse / partner')} />)}
        </div>
      </div>
      <Row title={plural('children')} ids={f.children} role={term('Child')} />
      <Row title={plural('grandchildren')} ids={f.grandchildren} role={term('Grandchild')} />
      {f.extended.length > 0 && (
        <div className="fam-row">
          <div className="fam-label">{plural('others')}</div>
          <div className="fam-people">{f.extended.map(e => <PersonChip key={e.id + e.role} id={e.id} role={term(e.role)} />)}</div>
        </div>
      )}
      {empty && <p className="muted center">No connections yet. Add one below.</p>}
    </div>
  );
}
