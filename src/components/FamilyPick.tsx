import { useMemo, useState } from 'react';
import { api } from '../api';
import Bi from './Bi';
import { TITLES } from '../igbo';
import { familyNameFrom, useApp } from '../store';

/** After the password: "Which family are you from?" Pick an existing family or type your last name. */
export default function FamilyPick({ onDone }: { onDone: (choice: string) => void }) {
  const { code, tree, familyName, familySlot, refresh } = useApp();
  const [typing, setTyping] = useState(tree.families.length === 0);
  const [last, setLast] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const families = [...tree.families].sort((a, b) => a.name.localeCompare(b.name));
  const count = (fid: string) => tree.memberships.filter(m => m.family_id === fid).length;
  const proposed = familyNameFrom(last);
  // existing families that look like what's being typed (avoids "Agu" next to "The Agu Family")
  const similar = useMemo(() => {
    const core = last.trim().toLowerCase().replace(/^the\s+/, '').replace(/\s+family$/, '');
    if (core.length < 2) return [];
    return families.filter(f => f.name.toLowerCase().includes(core));
  }, [last, families]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!proposed) return setErr('Type your last name.');
    setBusy(true); setErr(null);
    try {
      const id = await api.createFamily(code, proposed);
      await refresh();
      onDone(id);
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  }

  return (
    <div className="join">
      <div className="card join-card pick-card">
        <div className="join-icon">🌳</div>
        <Bi as="h1" text={TITLES.whichFamily} />
        <p className="muted">Welcome to {familyName}. Pick your family so relatives can find you. You can belong to more than one; add others later on your profile.</p>

        {!typing && (
          <>
            <div className="pick-list">
              {families.map(f => (
                <button key={f.id} className="pick-item" onClick={() => onDone(f.id)}>
                  <i className="fam-dot big" data-slot={familySlot(f.id)} />
                  <span className="pick-name">{f.name}</span>
                  <span className="muted small">{count(f.id)} {count(f.id) === 1 ? 'person' : 'people'}</span>
                </button>
              ))}
            </div>
            <button className="btn wide" onClick={() => setTyping(true)}>My family isn't listed</button>
          </>
        )}

        {typing && (
          <form onSubmit={add} className="pick-form">
            <label className="field">Your family's last name
              <input value={last} onChange={e => setLast(e.target.value)} placeholder="e.g. Okeke" autoFocus autoCapitalize="words" />
            </label>
            {proposed && <p className="hint">Will be added as <b>{proposed}</b></p>}
            {similar.length > 0 && (
              <div className="notice small">
                Already here, is it one of these?
                {similar.map(f => <button type="button" key={f.id} className="pick-item" onClick={() => onDone(f.id)}><i className="fam-dot" data-slot={familySlot(f.id)} /> <span className="pick-name">{f.name}</span></button>)}
              </div>
            )}
            {err && <p className="error">{err}</p>}
            <button className="btn primary wide" disabled={busy}>{busy ? 'Adding…' : 'Add my family'}</button>
            {families.length > 0 && <button type="button" className="linklike" onClick={() => setTyping(false)}>← Back to the list</button>}
          </form>
        )}
        <button className="linklike skip" onClick={() => onDone('skip')}>Skip for now</button>
      </div>
    </div>
  );
}
