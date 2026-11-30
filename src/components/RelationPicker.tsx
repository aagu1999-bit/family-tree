import { useMemo, useState } from 'react';
import { REL_OPTIONS, type RelOption } from '../relationships';
import type { Person } from '../types';

export type Link = { personId: string; rel: RelOption | '' };

const place = (p: Person) => [p.region, p.country].filter(Boolean).join(', ');

/**
 * Person picker: a plain dropdown of everyone already in the tree (works in every
 * browser and phone), plus a filter box once the list gets long. Typing narrows
 * the dropdown; if only one person matches, they're selected automatically.
 */
export function PersonSelect({ value, onChange, people, exclude, placeholder = 'Choose a person…' }: {
  value: string; onChange: (v: string) => void; people: Person[]; exclude?: string; placeholder?: string;
}) {
  const [q, setQ] = useState('');
  const pool = useMemo(() => people.filter(p => p.id !== exclude), [people, exclude]);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = pool.filter(p => words.every(w => `${p.full_name} ${place(p)}`.toLowerCase().includes(w)));
  // keep the current choice visible even if the filter would hide it
  const selected = pool.find(p => p.id === value);
  const options = selected && !shown.includes(selected) ? [selected, ...shown] : shown;

  return (
    <div className="picker">
      {pool.length > 8 && (
        <input type="search" className="picker-filter" value={q} placeholder="Filter names…" aria-label="Filter names"
          autoComplete="off" onChange={e => {
            setQ(e.target.value);
            const w = e.target.value.toLowerCase().split(/\s+/).filter(Boolean);
            const hits = pool.filter(p => w.every(x => `${p.full_name} ${place(p)}`.toLowerCase().includes(x)));
            if (w.length && hits.length === 1) onChange(hits[0].id);
          }} />
      )}
      <select value={value} onChange={e => onChange(e.target.value)} aria-label={placeholder}>
        <option value="">{q && !shown.length ? `No one matches “${q}”` : placeholder}</option>
        {options.map(p => (
          <option key={p.id} value={p.id}>{p.full_name}{place(p) ? ` (${place(p)})` : ''}</option>
        ))}
      </select>
    </div>
  );
}

export function RelSelect({ value, onChange }: { value: string; onChange: (v: RelOption | '') => void }) {
  return (
    <select value={value} onChange={e => onChange(e.target.value as RelOption | '')} aria-label="Relationship">
      <option value="">relationship…</option>
      <optgroup label="Close family">
        {REL_OPTIONS.slice(0, 4).map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </optgroup>
      <optgroup label="Not sure of the exact link? (solve it later)">
        {REL_OPTIONS.slice(4).map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </optgroup>
    </select>
  );
}
