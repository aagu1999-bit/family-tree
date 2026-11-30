import { useState } from 'react';
import { api } from '../api';
import { go, useApp } from '../store';
import { PersonSelect } from './RelationPicker';

/**
 * placeholder mode: "This 'not named yet' person is actually <someone already in the tree>".
 * admin mode: fold a duplicate into the person being viewed (keeps everyone's links).
 */
export default function MergeDialog({ personId, mode, onClose }: { personId: string; mode: 'placeholder' | 'admin'; onClose: () => void }) {
  const { code, tree, byId, refresh, adminPin, meId, setMe } = useApp();
  const [other, setOther] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const p = byId.get(personId)!;
  const o = other ? byId.get(other) : undefined;

  async function go_() {
    if (!other) return setErr('Choose who it is.');
    setBusy(true); setErr(null);
    try {
      if (mode === 'placeholder') {
        await api.mergePlaceholder(code, personId, other);
        await refresh();
        go(`/person/${other}`);
      } else {
        // keep the person being viewed, fold the other one in
        await api.adminMergePeople(code, adminPin!, personId, other);
        if (meId === other) setMe(personId);
        await refresh();
      }
      onClose();
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  }

  return (
    <div className="modal-backdrop" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="card modal form" role="dialog" aria-modal="true">
        {mode === 'placeholder' ? (
          <>
            <h3>Who is “{p.full_name}”?</h3>
            <p className="muted small">If this person is already in the tree, pick them. Their links move over and the placeholder disappears.</p>
          </>
        ) : (
          <>
            <h3>Merge a duplicate into {p.full_name}</h3>
            <p className="muted small">Pick the duplicate entry. Its links, families and any details {p.full_name.split(' ')[0]} is missing move over, and the duplicate is deleted.</p>
          </>
        )}
        <label>{mode === 'placeholder' ? 'It is…' : 'Duplicate to fold in'}
          <PersonSelect value={other} onChange={setOther} people={tree.people.filter(x => mode === 'admin' || !x.placeholder)} exclude={personId} />
        </label>
        {o && <p className="notice small">{mode === 'placeholder' ? `“${p.full_name}” will become ${o.full_name}.` : `${o.full_name} will be merged into ${p.full_name} and removed.`}</p>}
        {err && <p className="error">{err}</p>}
        <div className="actions">
          <button className="btn primary" disabled={busy || !other} onClick={go_}>{busy ? 'Merging…' : 'Merge'}</button>
          <button className="btn" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  );
}
