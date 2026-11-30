import { useState } from 'react';
import { api } from '../api';
import { familyNameFrom, useApp } from '../store';
import PersonChip from './PersonChip';

export default function Families() {
  const { code, tree, familyName, familySlot, refresh, adminPin, joinedFamilyId, chooseFamily, shownFamiliesOf } = useApp();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);

  const members = (fid: string) => tree.memberships.filter(m => m.family_id === fid).map(m => m.person_id);
  const untagged = tree.people.filter(p => !p.placeholder && shownFamiliesOf(p.id).families.length === 0);
  const sorted = [...tree.families].sort((a, b) => a.name.localeCompare(b.name));
  const proposed = familyNameFrom(name);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setErr(null);
    try { await fn(); await refresh(); } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };

  return (
    <>
      <section className="card">
        <h2>Families</h2>
        <p className="muted">
          Everyone in {familyName} shares one tree and one password, so people from different families can see and connect to each other.
          When someone joins, they pick their family from this list or add their last name. People can belong to more than one family.
        </p>
        <form className="fam-new" onSubmit={e => { e.preventDefault(); if (proposed) run(async () => { await api.createFamily(code, proposed); setName(''); }); }}>
          <input value={name} onChange={e => setName(e.target.value)} placeholder="Add a family: type the last name, e.g. Okeke" aria-label="New family last name" />
          <button className="btn primary" disabled={busy || !proposed}>Add</button>
        </form>
        {proposed && <p className="hint">Will be added as <b>{proposed}</b></p>}
        {err && <p className="error">{err}</p>}
        <div className="actions">
          <a className="btn small" href="#/bulk">+ Add many names at once</a>
          <button className="btn small" onClick={chooseFamily}>{joinedFamilyId ? 'Change my family on this device' : 'Pick my family'}</button>
        </div>
        {!adminPin && tree.families.length > 0 && <p className="hint">Only the admin can rename, merge or delete families. <a href="#/admin">Admin</a></p>}
      </section>

      {sorted.length === 0 && <section className="card"><p className="muted">No families yet. Add your first one above.</p></section>}

      {sorted.map(f => {
        const ids = members(f.id);
        return (
          <section className="card fam-card" key={f.id}>
            <div className="dir-head">
              {renaming?.id === f.id ? (
                <form className="fam-new" onSubmit={e => { e.preventDefault(); run(async () => { await api.adminRenameFamily(code, adminPin!, f.id, renaming.name); setRenaming(null); }); }}>
                  <input value={renaming.name} onChange={e => setRenaming({ id: f.id, name: e.target.value })} autoFocus aria-label="New family name" />
                  <button className="btn small primary" disabled={busy}>Save</button>
                  <button type="button" className="btn small" onClick={() => setRenaming(null)}>Cancel</button>
                </form>
              ) : (
                <h3><i className="fam-dot big" data-slot={familySlot(f.id)} /> {f.name}</h3>
              )}
              <span className="muted small">{ids.length} {ids.length === 1 ? 'person' : 'people'}</span>
            </div>
            <div className="actions">
              <a className="btn small" href={`#/bulk?family=${f.id}`}>+ Add names</a>
              {ids.length > 0 && <button className="btn small" onClick={() => setOpen(o => (o === f.id ? null : f.id))}>{open === f.id ? 'Hide people' : 'Show people'}</button>}
              {adminPin && renaming?.id !== f.id && <button className="btn small" onClick={() => setRenaming({ id: f.id, name: f.name })}>Rename</button>}
              {adminPin && sorted.length > 1 && (
                <select className="small-select" value="" aria-label={`Merge ${f.name} into another family`} disabled={busy}
                  onChange={e => { const into = sorted.find(x => x.id === e.target.value); if (into && confirm(`Merge "${f.name}" into "${into.name}"? Everyone in ${f.name} moves to ${into.name}, and "${f.name}" is removed.`)) run(() => api.adminMergeFamilies(code, adminPin, f.id, into.id)); }}>
                  <option value="">Merge into…</option>
                  {sorted.filter(x => x.id !== f.id).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select>
              )}
              {adminPin && <button className="btn small danger" disabled={busy} onClick={() => { if (confirm(`Delete the family name "${f.name}"? The people stay in the tree; only the family label is removed.`)) run(() => api.adminDeleteFamily(code, adminPin, f.id)); }}>Delete</button>}
            </div>
            {open === f.id && <div className="fam-people loners">{ids.map(id => <PersonChip key={id} id={id} />)}</div>}
          </section>
        );
      })}

      {untagged.length > 0 && tree.families.length > 0 && (
        <section className="card">
          <h3>No family yet ({untagged.length})</h3>
          <p className="muted small">Open someone's profile and tap “+ Add their family”. Children show their parents' families automatically, so they aren't listed here.</p>
          <div className="fam-people loners">{untagged.map(p => <PersonChip key={p.id} id={p.id} />)}</div>
        </section>
      )}
    </>
  );
}
