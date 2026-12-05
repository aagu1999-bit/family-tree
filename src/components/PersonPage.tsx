import { useState } from 'react';
import { term, termLower } from '../igbo';
import { api } from '../api';
import { displayAge, otherEnd, roleOfOther } from '../relationships';
import { go, useApp, callName } from '../store';
import Avatar from './Avatar';
import FamilyView from './FamilyView';
import QuickAdd, { type QuickKind } from './QuickAdd';
import ConnectBuilder from './ConnectBuilder';
import MergeDialog from './MergeDialog';
import FamilyPicker from './FamilyPicker';

export default function PersonPage({ id }: { id: string }) {
  const { code, tree, byId, meId, setMe, refresh, kin, familiesOf, marriedTicked, familySlot, familyBadge, bornFamiliesOf, marriedFamiliesOf, adminPin } = useApp();
  const p = byId.get(id)!;
  const isMe = id === meId;
  const first = callName(p.full_name);
  const [adding, setAdding] = useState<QuickKind | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [merging, setMerging] = useState<'placeholder' | 'admin' | null>(null);
  const [famEdit, setFamEdit] = useState<string[] | null>(null);
  const [marriedEdit, setMarriedEdit] = useState<string[]>([]);
  const [famBusy, setFamBusy] = useState(false);
  const bornIn = bornFamiliesOf(id), marriedIn = marriedFamiliesOf(id);
  const famTag = (f: { id: string; name: string }, note?: string) => (
    <a key={f.id} className={`fam-tag${note ? ' inherited' : ''}`} href={`#/family/${f.id}`} title={note}>
      <span className="fam-badge sm" data-slot={familySlot(f.id)}>{familyBadge(f.id)}</span>{f.name}{note && <span className="muted"> ({note})</span>}
    </a>
  );

  async function saveFamilies() {
    if (!famEdit) return;
    setFamBusy(true);
    try { await api.setPersonFamilies(code, id, famEdit, marriedEdit); await refresh(); setFamEdit(null); }
    catch (e) { alert((e as Error).message); }
    setFamBusy(false);
  }

  const rels = tree.relationships.filter(r => r.from_id === id || r.to_id === id);
  const age = displayAge(p);
  const where = [p.region, p.country].filter(Boolean).join(', ');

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
          {meId && !isMe && kin(meId, id) && <p className="kin-line">Your <b>{termLower(kin(meId, id)!.label)}</b></p>}
          {famEdit === null ? (
            <div className="fam-tags">
              {bornIn.families.length > 0 && <span className="fam-kind-label">Born into</span>}
              {bornIn.families.map(f => famTag(f, bornIn.inherited ? 'from parents' : undefined))}
              {marriedIn.length > 0 && <span className="fam-kind-label">Married into</span>}
              {marriedIn.map(f => famTag(f, marriedTicked(id).includes(f.id) ? undefined : 'through spouse'))}
              {!p.placeholder && (
                <button className="linklike small" onClick={() => { setFamEdit(familiesOf(id).map(f => f.id)); setMarriedEdit(marriedTicked(id)); }}>
                  {familiesOf(id).length ? 'Change families' : isMe ? '+ Add your family' : '+ Add their family'}
                </button>
              )}
            </div>
          ) : (
            <div className="fam-inline">
              <div className="fam-label">{isMe ? 'Which families are you part of?' : `Which families is ${first} part of?`}</div>
              <FamilyPicker value={famEdit} onChange={setFamEdit} married={marriedEdit} onMarried={setMarriedEdit} personId={id} />
              <p className="hint">Tick the family {isMe ? 'you were' : 'they were'} born into and any married into. Families of a husband or wife are added automatically as “married into”.</p>
              <div className="actions">
                <button className="btn small primary" disabled={famBusy} onClick={saveFamilies}>{famBusy ? 'Saving…' : 'Save'}</button>
                <button className="btn small" onClick={() => setFamEdit(null)}>Cancel</button>
              </div>
            </div>
          )}
          <div className="facts">
            {age !== null && <span>{p.deceased ? `${age} years` : `Age ${age}`}</span>}
            {p.birthday && <span>🎂 {new Date(p.birthday + 'T00:00:00').toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })}</span>}
            {where && <span>📍 {where}</span>}
          </div>
          {p.bio && <p className="bio">{p.bio}</p>}
          <div className="actions">
            {!p.placeholder && <a className="btn small" href={`#/edit/${id}`}>Edit</a>}
            {!meId && !p.deceased && !p.placeholder && <button className="btn small" onClick={() => setMe(id)}>This is me</button>}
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
        {rels.length === 0 && <p className="muted">None yet.</p>}
        <ul className="list">
          {rels.map(r => {
            const o = byId.get(otherEnd(r, id));
            if (!o) return null;
            return (
              <li key={r.id} className="conn">
                <a href={`#/person/${o.id}`}><Avatar person={o} size={32} /> {o.full_name}</a>
                <span className="muted">{term(roleOfOther(r, id))}</span>
                <button className="icon-btn" aria-label={`Remove connection to ${o.full_name}`} onClick={() => removeLink(r.id)}>×</button>
              </li>
            );
          })}
        </ul>
        <div className="add-area">
          <div className="quick-add">
            <span className="muted small">Add {isMe ? 'your' : `${first}'s`}:</span>
            <button className="btn small" onClick={() => setAdding('parent')}>+ Nne / Nna (Parent)</button>
            <button className="btn small" onClick={() => setAdding('child')}>+ Nwa (Child)</button>
            <button className="btn small" onClick={() => setAdding('spouse')}>+ Di / Nwunye (Spouse)</button>
            <button className="btn small" onClick={() => setAdding('sibling')}>+ Nwanne (Sibling)</button>
          </div>
          <p className="hint">Each one lets you add a new person or pick someone already in the tree.</p>
          <button className="btn small connect-btn" onClick={() => setConnecting(true)}>🧩 Cousin, aunt/uncle or further? Connect {isMe ? 'me' : first}…</button>
          <p className="hint">Pick the relative and how you're related (e.g. second cousins); the shared ancestors are added for you.</p>
        </div>
        {adding && <QuickAdd anchorId={id} kind={adding} onClose={() => setAdding(null)} />}
        {connecting && <ConnectBuilder initialA={id} onClose={() => setConnecting(false)} />}
        {merging && <MergeDialog personId={id} mode={merging} onClose={() => setMerging(null)} />}
      </section>

      <p className="center">
        {adminPin
          ? <><button className="linklike" onClick={() => setMerging('admin')}>Merge a duplicate into {first}</button> · <button className="linklike danger" onClick={removePerson}>Delete {p.full_name} from the tree</button></>
          : <span className="muted small">Added by mistake or a duplicate? Ask the family admin to delete it. <a href="#/admin">Admin</a></span>}
      </p>
    </>
  );
}
