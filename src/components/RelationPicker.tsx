import { REL_OPTIONS, type RelOption } from '../relationships';
import type { Person } from '../types';

export type Link = { personId: string; rel: RelOption | '' };

/** One "connection" row: two dropdowns, phrased around the template given by the parent. */
export function PersonSelect({ value, onChange, people, exclude, placeholder = 'Choose a person…' }: {
  value: string; onChange: (v: string) => void; people: Person[]; exclude?: string; placeholder?: string;
}) {
  return (
    <select value={value} onChange={e => onChange(e.target.value)} aria-label="Person">
      <option value="">{placeholder}</option>
      {people.filter(p => p.id !== exclude).map(p => (
        <option key={p.id} value={p.id}>
          {p.full_name}{p.region || p.country ? ` (${[p.region, p.country].filter(Boolean).join(', ')})` : ''}
        </option>
      ))}
    </select>
  );
}

export function RelSelect({ value, onChange }: { value: string; onChange: (v: RelOption | '') => void }) {
  return (
    <select value={value} onChange={e => onChange(e.target.value as RelOption | '')} aria-label="Relationship">
      <option value="">relationship…</option>
      {REL_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}
