import { useState } from 'react';
import { api } from '../api';
import { useApp } from '../store';
import PersonChip from './PersonChip';

function CopyLink({ code, label }: { code: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const link = `${window.location.origin}${window.location.pathname}?code=${encodeURIComponent(code)}`;
  return (
    <div className="invite-row">
      <input readOnly value={link} onFocus={e => e.target.select()} aria-label={`${label} invite link`} />
      <button className="btn small primary" onClick={async () => {
        try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000); }
        catch { window.prompt('Copy this link:', link); }
      }}>{copied ? 'Copied ✓' : 'Copy link'}</button>
    </div>
  );
}

export default function Families() {
  const { code, tree, familyName, familySlot, refresh } = useApp();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const members = (fid: string) => tree.memberships.filter(m => m.family_id === fid).map(m => m.person_id);
  const untagged = tree.people.filter(p => !tree.memberships.some(m => m.person_id === p.id));

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true); setErr(null);
    try { await api.createFamily(code, name.trim()); await refresh(); setName(''); }
    catch (e) { setErr((e as Error).message); }
    setBusy(false);
  }

  return (
    <>
      <section className="card">
        <h2>Families</h2>
        <p className="muted">
          Everyone shares one tree, {familyName}, so people from different families can see and connect to each other.
          Each family gets its <b>own invite link</b>: people who join through it are tagged with that family automatically.
          Someone can belong to more than one family (e.g. the family they were born into and the one they married into).
        </p>
        <form className="fam-new" onSubmit={create}>
          <input value={name} onChange={e => setName(e.target.value)} placeholder="New family name, e.g. The Okeke Family" aria-label="New family name" />
          <button className="btn primary" disabled={busy}>Add family</button>
        </form>
        {err && <p className="error">{err}</p>}
        <div className="actions"><a className="btn small" href="#/bulk">+ Add many names at once</a></div>
      </section>

      {tree.families.length === 0 && <section className="card"><p className="muted">No family names yet. Add your first one above.</p></section>}

      {[...tree.families].sort((a, b) => a.name.localeCompare(b.name)).map(f => {
        const ids = members(f.id);
        return (
          <section className="card fam-card" key={f.id}>
            <div className="dir-head">
              <h3><i className="fam-dot big" data-slot={familySlot(f.id)} /> {f.name}</h3>
              <span className="muted small">{ids.length} {ids.length === 1 ? 'person' : 'people'}</span>
            </div>
            <p className="muted small">Invite link for {f.name}:</p>
            <CopyLink code={f.invite_code} label={f.name} />
            <div className="actions">
              <a className="btn small" href={`#/bulk?family=${f.id}`}>+ Add names to {f.name}</a>
              {ids.length > 0 && <button className="btn small" onClick={() => setOpen(o => (o === f.id ? null : f.id))}>{open === f.id ? 'Hide people' : 'Show people'}</button>}
            </div>
            {open === f.id && <div className="fam-people loners">{ids.map(id => <PersonChip key={id} id={id} />)}</div>}
          </section>
        );
      })}

      {untagged.length > 0 && tree.families.length > 0 && (
        <section className="card">
          <h3>No family name yet ({untagged.length})</h3>
          <p className="muted small">Open someone's profile and tap Edit to add their family name.</p>
          <div className="fam-people loners">{untagged.map(p => <PersonChip key={p.id} id={p.id} />)}</div>
        </section>
      )}
    </>
  );
}
