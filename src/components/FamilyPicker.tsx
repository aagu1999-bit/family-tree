import { useState } from 'react';
import { api } from '../api';
import { useApp } from '../store';

/** Tag someone with one or more family names; can create a new family on the spot. */
export default function FamilyPicker({ value, onChange }: { value: string[]; onChange: (ids: string[]) => void }) {
  const { code, tree, refresh, familySlot } = useApp();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const toggle = (id: string) => onChange(value.includes(id) ? value.filter(v => v !== id) : [...value, id]);

  async function create() {
    if (!name.trim()) return;
    setBusy(true); setErr(null);
    try {
      const id = await api.createFamily(code, name.trim());
      await refresh();
      onChange([...new Set([...value, id])]);
      setName(''); setAdding(false);
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  }

  return (
    <div className="fam-picker">
      {tree.families.length === 0 && !adding && (
        <p className="hint">No family names created yet. Add the first one here or on the <a href="#/families">Families</a> page; after that you can just tick them.</p>
      )}
      <div className="fam-chips">
        {[...tree.families].sort((a, b) => a.name.localeCompare(b.name)).map(f => (
          <button type="button" key={f.id} className={`fam-chip${value.includes(f.id) ? ' on' : ''}`}
            aria-pressed={value.includes(f.id)} onClick={() => toggle(f.id)}>
            <i className="fam-dot" data-slot={familySlot(f.id)} /> {f.name} {value.includes(f.id) && '✓'}
          </button>
        ))}
        {!adding && <button type="button" className="fam-chip add" onClick={() => setAdding(true)}>+ New family name</button>}
      </div>
      {adding && (
        <div className="fam-new">
          <input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. The Okeke Family" autoFocus
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); create(); } }} />
          <button type="button" className="btn small primary" disabled={busy} onClick={create}>Add</button>
          <button type="button" className="btn small" onClick={() => { setAdding(false); setName(''); }}>Cancel</button>
        </div>
      )}
      {err && <p className="error">{err}</p>}
    </div>
  );
}
