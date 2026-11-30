import { useEffect, useMemo, useRef, useState } from 'react';
import { REL_OPTIONS, type RelOption } from '../relationships';
import type { Person } from '../types';

export type Link = { personId: string; rel: RelOption | '' };

const place = (p: Person) => [p.region, p.country].filter(Boolean).join(', ');

/**
 * Type-to-search person picker (stays usable with hundreds of relatives).
 * Same props as the old dropdown so every screen can use it.
 */
export function PersonSelect({ value, onChange, people, exclude, placeholder = 'Choose a person…' }: {
  value: string; onChange: (v: string) => void; people: Person[]; exclude?: string; placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const selected = people.find(p => p.id === value);

  const matches = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return people
      .filter(p => p.id !== exclude)
      .filter(p => words.every(w => `${p.full_name} ${place(p)}`.toLowerCase().includes(w)))
      .slice(0, 50);
  }, [people, exclude, q]);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);

  useEffect(() => { setActive(0); }, [q]);

  const choose = (id: string) => { onChange(id); setOpen(false); setQ(''); };

  return (
    <div className="picker" ref={wrap}>
      <button type="button" className={`picker-btn${selected ? '' : ' empty'}`} aria-haspopup="listbox" aria-expanded={open}
        onClick={() => { setOpen(o => !o); setTimeout(() => input.current?.focus(), 0); }}>
        <span>{selected ? selected.full_name : placeholder}</span>
        {selected && place(selected) && <span className="picker-sub">{place(selected)}</span>}
        <span className="picker-caret" aria-hidden>▾</span>
      </button>
      {open && (
        <div className="picker-pop">
          <input ref={input} value={q} onChange={e => setQ(e.target.value)} placeholder="Type a name or place…"
            aria-label="Search people" autoComplete="off"
            onKeyDown={e => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.min(a + 1, matches.length - 1)); }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(a - 1, 0)); }
              else if (e.key === 'Enter') { e.preventDefault(); if (matches[active]) choose(matches[active].id); }
              else if (e.key === 'Escape') setOpen(false);
            }} />
          <ul role="listbox">
            {value && <li><button type="button" className="picker-clear" onClick={() => choose('')}>Clear selection</button></li>}
            {matches.map((p, i) => (
              <li key={p.id}>
                <button type="button" role="option" aria-selected={p.id === value}
                  className={`${i === active ? 'active' : ''}${p.id === value ? ' chosen' : ''}`}
                  onPointerEnter={() => setActive(i)} onClick={() => choose(p.id)}>
                  <span>{p.full_name}</span>{place(p) && <span className="picker-sub">{place(p)}</span>}
                </button>
              </li>
            ))}
            {matches.length === 0 && <li className="picker-none">No one matches “{q}”. Add them first, then connect.</li>}
          </ul>
        </div>
      )}
    </div>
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
