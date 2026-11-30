import { useState } from 'react';
import { displayAge } from '../relationships';
import { useApp } from '../store';
import Avatar from './Avatar';

export default function Directory() {
  const { tree, meId, kin, shownFamiliesOf, familySlot } = useApp();
  const [fam, setFam] = useState('');
  const [q, setQ] = useState('');
  const [country, setCountry] = useState('');
  const countries = [...new Set(tree.people.map(p => p.country).filter(Boolean) as string[])].sort();
  const needle = q.toLowerCase();
  const list = tree.people.filter(p =>
    (!country || p.country === country) &&
    // families include ones inherited from parents; placeholders aren't counted as "no family"
    (!fam || (fam === 'none' ? !p.placeholder && shownFamiliesOf(p.id).families.length === 0 : shownFamiliesOf(p.id).families.some(f => f.id === fam))) &&
    [p.full_name, p.region, p.country].some(s => s?.toLowerCase().includes(needle)),
  );

  return (
    <section className="card">
      <div className="dir-head">
        <h2>Everyone ({tree.people.length})</h2>
        <a className="btn small primary" href="#/add">+ Add a relative</a>
      </div>
      <div className="filters">
        <input placeholder="Search name or place" value={q} onChange={e => setQ(e.target.value)} />
        {tree.families.length > 0 && (
          <select value={fam} onChange={e => setFam(e.target.value)} aria-label="Filter by family">
            <option value="">All families</option>
            {[...tree.families].sort((a, b) => a.name.localeCompare(b.name)).map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
            <option value="none">No family yet</option>
          </select>
        )}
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
                  <b>{p.full_name}</b>{p.placeholder && <span className="kin-small muted-tag">not named yet</span>}
                  {meId && (p.id === meId ? <span className="kin-small">You</span> : kin(meId, p.id) && <span className="kin-small">Your {kin(meId, p.id)!.label.toLowerCase()}</span>)}
                  {shownFamiliesOf(p.id).families.length > 0 && (
                    <span className="fam-dots" title={shownFamiliesOf(p.id).inherited ? 'From their parents' : undefined}>
                      {shownFamiliesOf(p.id).families.map(f => <span key={f.id}><i className="fam-dot" data-slot={familySlot(f.id)} />{f.name.replace(/^the\s+/i, '').replace(/\s+family$/i, '')}</span>)}
                      {shownFamiliesOf(p.id).inherited && <span className="muted">(from parents)</span>}
                    </span>
                  )}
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
