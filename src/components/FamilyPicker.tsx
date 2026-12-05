import { useState } from 'react';
import { api } from '../api';
import { useApp } from '../store';

type Props = {
  value: string[];
  onChange: (ids: string[]) => void;
  /** With these, each ticked family can be marked "born into" or "married into". */
  married?: string[];
  onMarried?: (ids: string[]) => void;
  /** The person being tagged: a family their parents weren't born into starts as "married into". */
  personId?: string;
};

/** Tag someone with one or more family names; can create a new family on the spot. */
export default function FamilyPicker({ value, onChange, married, onMarried, personId }: Props) {
  const { code, tree, refresh, familySlot, familyBadge, bornFamiliesOf } = useApp();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const parentsBorn = personId
    ? new Set(tree.relationships.filter(r => r.type === 'parent_of' && r.to_id === personId).flatMap(r => bornFamiliesOf(r.from_id).families.map(f => f.id)))
    : new Set<string>();
  const toggle = (id: string) => {
    if (value.includes(id)) { onChange(value.filter(v => v !== id)); if (married && onMarried) onMarried(married.filter(v => v !== id)); return; }
    onChange([...value, id]);
    if (married && onMarried && parentsBorn.size && !parentsBorn.has(id)) onMarried([...married, id]);
  };
  const setKind = (id: string, isMarried: boolean) => {
    if (!married || !onMarried) return;
    onMarried(isMarried ? [...new Set([...married, id])] : married.filter(v => v !== id));
  };
  const tickedFams = tree.families.filter(f => value.includes(f.id));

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
      {married && onMarried && tickedFams.length > 0 && (
        <div className="fam-kinds">
          {tickedFams.map(f => {
            const m = married.includes(f.id);
            return (
              <div className="fam-kind" key={f.id}>
                <span className="fam-badge" data-slot={familySlot(f.id)}>{familyBadge(f.id)}</span>
                <span className="fam-kind-name">{f.name}</span>
                <span className="seg tiny" role="radiogroup" aria-label={`${f.name}: born or married into`}>
                  <button type="button" role="radio" aria-checked={!m} className={!m ? 'on' : ''} onClick={() => setKind(f.id, false)}>Born into</button>
                  <button type="button" role="radio" aria-checked={m} className={m ? 'on' : ''} onClick={() => setKind(f.id, true)}>Married into</button>
                </span>
              </div>
            );
          })}
        </div>
      )}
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
