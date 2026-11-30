import { useState } from 'react';
import { displayAge } from '../relationships';
import { useApp } from '../store';
import Avatar from './Avatar';

export default function Directory() {
  const { tree } = useApp();
  const [q, setQ] = useState('');
  const [country, setCountry] = useState('');
  const countries = [...new Set(tree.people.map(p => p.country).filter(Boolean) as string[])].sort();
  const needle = q.toLowerCase();
  const list = tree.people.filter(p =>
    (!country || p.country === country) &&
    [p.full_name, p.region, p.country].some(s => s?.toLowerCase().includes(needle)),
  );

  return (
    <section className="card">
      <div className="dir-head">
        <h2>Everyone ({tree.people.length})</h2>
        <a className="btn small primary" href="#/add">+ Add a relative</a>
      </div>
      <div className="two">
        <input placeholder="Search name or place" value={q} onChange={e => setQ(e.target.value)} />
        <select value={country} onChange={e => setCountry(e.target.value)} aria-label="Filter by country">
          <option value="">All countries</option>
          {countries.map(c => <option key={c}>{c}</option>)}
        </select>
      </div>
      <ul className="dir">
        {list.map(p => {
          const age = displayAge(p);
          return (
            <li key={p.id}>
              <a href={`#/person/${p.id}`} className={p.deceased ? 'deceased' : ''}>
                <Avatar person={p} size={48} />
                <span>
                  <b>{p.full_name}</b>
                  <span className="muted small">
                    {[age !== null && !p.deceased ? `${age}` : p.deceased ? 'In memory' : null, [p.region, p.country].filter(Boolean).join(', ')].filter(Boolean).join(' · ')}
                  </span>
                </span>
              </a>
            </li>
          );
        })}
      </ul>
      {list.length === 0 && <p className="muted">No one matches.</p>}
    </section>
  );
}
