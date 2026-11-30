import { useState } from 'react';
import { api } from '../api';
import { displayAge, otherEnd, roleOfOther, toEdge, type RelOption } from '../relationships';
import { go, useApp, callName } from '../store';
import Avatar from './Avatar';
import FamilyView from './FamilyView';
import { PersonSelect, RelSelect } from './RelationPicker';
import QuickAdd, { type QuickKind } from './QuickAdd';
import ConnectBuilder from './ConnectBuilder';
import MergeDialog from './MergeDialog';

export default function PersonPage({ id }: { id: string }) {
  const { code, tree, byId, meId, setMe, refresh, kin, familiesOf, familySlot, adminPin } = useApp();
  const p = byId.get(id)!;
  const isMe = id === meId;
  const first = callName(p.full_name);
  const [other, setOther] = useState('');
  const [rel, setRel] = useState<RelOption | ''>('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [adding, setAdding] = useState<QuickKind | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [merging, setMerging] = useState<'placeholder' | 'admin' | null>(null);

  const rels = tree.relationships.filter(r => r.from_id === id || r.to_id === id);
  const age = displayAge(p);
  const where = [p.region, p.country].filter(Boolean).join(', ');

  async function addLink(e: React.FormEvent) {
    e.preventDefault();
    if (!other || !rel) return setErr('Choose a person and a relationship.');
    setBusy(true); setErr(null);
    try {
      const edge = toEdge(id, other, rel);
      await api.addRelationship(code, edge.from, edge.to, edge.type);
      await refresh();
      setOther(''); setRel('');
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  }

  async function removeLink(relId: string) {
    if (!confirm('Remove this connection?')) return;
    await api.deleteRelationship(code, relId);
    await refresh();
  }

  async function removePerson() {
    if (!confirm(`Delete ${p.full_name} from the tree? This removes their profile and all their connections for everyone.`)) return;
    try { await api.adminDeletePerson(code, adminPin!, id); }
    catch (e) { alert((e as Error).message); return; }
    if (isMe) setMe(null);
    await refresh();
    go('/');
  }

  return (
    <>
      {p.placeholder && (
        <section className="card notice ph-banner">
          <b>This person hasn't been named yet.</b> They were added to connect relatives ({p.full_name}). Know who it is?
          <div className="actions">
            <a className="btn small primary" href={`#/edit/${id}`}>Name this person</a>
            <button className="btn small" onClick={() => setMerging('placeholder')}>It's someone already in the tree</button>
          </div>
        </section>
      )}
      <section className="card profile">
        <Avatar person={p} size={112} />
        <div className="profile-main">
          <h2>{p.full_name}{p.deceased && <span className="tag">In memory</span>}{isMe && <span className="tag you">You</span>}</h2>
          {meId && !isMe && kin(meId, id) && <p className="kin-line">Your <b>{kin(meId, id)!.label.toLowerCase()}</b></p>}
          {familiesOf(id).length > 0 && (
            <div className="fam-tags">
              {familiesOf(id).map(f => <span key={f.id} className="fam-tag"><i className="fam-dot" data-slot={familySlot(f.id)} />{f.name}</span>)}
            </div>
          )}
          <div className="facts">
            {age !== null && <span>{p.deceased ? `${age} years` : `Age ${age}`}</span>}
            {p.birthday && <span>🎂 {new Date(p.birthday + 'T00:00:00').toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })}</span>}
            {where && <span>📍 {where}</span>}
          </div>
          {p.bio && <p className="bio">{p.bio}</p>}
          <div className="actions">
            <a className="btn small" href={`#/edit/${id}`}>Edit</a>
            {!meId && !p.deceased && <button className="btn small" onClick={() => setMe(id)}>This is me</button>}
            {meId && !isMe && <a className="btn small" href={`#/relate?a=${meId}&b=${id}`}>How am I related?</a>}
          </div>
        </div>
      </section>

      <section className="card">
        <h3>{isMe ? 'Your family' : `${first}'s family`}</h3>
        <FamilyView id={id} />
      </section>

      <section className="card">
        <h3>Connections</h3>
        <div className="quick-add">
          <span className="muted small">Add {isMe ? 'your' : `${first}'s`}:</span>
          <button className="btn small" onClick={() => setAdding('parent')}>+ Parent</button>
          <button className="btn small" onClick={() => setAdding('child')}>+ Child</button>
          <button className="btn small" onClick={() => setAdding('spouse')}>+ Spouse</button>
          <button className="btn small" onClick={() => setAdding('sibling')}>+ Sibling</button>
        </div>
        <button className="btn small connect-btn" onClick={() => setConnecting(true)}>🧩 Connect {isMe ? 'me' : first} to a cousin or relative…</button>
        {adding && <QuickAdd anchorId={id} kind={adding} onClose={() => setAdding(null)} />}
        {connecting && <ConnectBuilder initialA={id} onClose={() => setConnecting(false)} />}
        {merging && <MergeDialog personId={id} mode={merging} onClose={() => setMerging(null)} />}
        {rels.length === 0 && <p className="muted">None yet.</p>}
        <ul className="list">
          {rels.map(r => {
            const o = byId.get(otherEnd(r, id));
            if (!o) return null;
            return (
              <li key={r.id} className="conn">
                <a href={`#/person/${o.id}`}><Avatar person={o} size={32} /> {o.full_name}</a>
                <span className="muted">{roleOfOther(r, id)}</span>
                <button className="icon-btn" aria-label={`Remove connection to ${o.full_name}`} onClick={() => removeLink(r.id)}>×</button>
              </li>
            );
          })}
        </ul>
        <form className="link-row add-link" onSubmit={addLink}>
          <PersonSelect value={other} onChange={setOther} people={tree.people} exclude={id} />
          <span className="link-word">is {isMe ? 'my' : `${first}'s`}</span>
          <RelSelect value={rel} onChange={setRel} />
          <button className="btn small primary" disabled={busy}>Connect</button>
        </form>
        {err && <p className="error">{err}</p>}
        <p className="hint">Or link someone already in the tree with the dropdowns above.</p>
      </section>

      <p className="center">
        {adminPin
          ? <><button className="linklike" onClick={() => setMerging('admin')}>Merge a duplicate into {first}</button> · <button className="linklike danger" onClick={removePerson}>Delete {p.full_name} from the tree</button></>
          : <span className="muted small">Added by mistake or a duplicate? Ask the family admin to delete it. <a href="#/admin">Admin</a></span>}
      </p>
    </>
  );
}
