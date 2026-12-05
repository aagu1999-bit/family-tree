import { useState } from 'react';
import { TITLES, termLower } from '../igbo';
import Bi from './Bi';
import { api } from '../api';
import { exportSpreadsheet } from '../export';
import { displayAge } from '../relationships';
import { useApp } from '../store';
import Avatar from './Avatar';

export default function Directory() {
  const { tree, meId, kin, shownFamiliesOf, bornFamiliesOf, marriedFamiliesOf, familySlot, familyName, adminPin, code, refresh, setMe } = useApp();
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [progress, setProgress] = useState<string | null>(null);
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

  const toggle = (id: string) => setPicked(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const stopSelecting = () => { setSelecting(false); setPicked(new Set()); };

  async function deleteSelected() {
    const ids = [...picked];
    const names = ids.map(id => tree.people.find(p => p.id === id)?.full_name ?? '?');
    const preview = names.slice(0, 12).join('\n• ') + (names.length > 12 ? `\n…and ${names.length - 12} more` : '');
    if (!confirm(`Delete ${ids.length} ${ids.length === 1 ? 'person' : 'people'} from the tree for everyone?\n\n• ${preview}\n\nTheir connections are removed too. This can't be undone.`)) return;
    let done = 0;
    try {
      for (const id of ids) {
        setProgress(`Deleting ${done + 1} of ${ids.length}…`);
        await api.adminDeletePerson(code, adminPin!, id);
        if (id === meId) setMe(null);
        done++;
      }
    } catch (e) {
      alert(`Stopped after ${done} of ${ids.length}: ${(e as Error).message}`);
    }
    await refresh();
    setProgress(null);
    stopSelecting();
  }

  return (
    <section className="card">
      <div className="dir-head">
        <Bi text={TITLES.everyone} after={<span className="muted small"> {tree.people.length}</span>} />
        <div className="actions">
          <button className="btn small" onClick={() => exportSpreadsheet(tree, familyName, { bornFamiliesOf, marriedFamiliesOf }, meId, kin)}>⬇ Spreadsheet</button>
          {adminPin && !selecting && <button className="btn small" onClick={() => setSelecting(true)}>Select…</button>}
          <a className="btn small primary" href="#/add">+ Add a relative</a>
        </div>
      </div>
      {selecting && (
        <div className="bulk-bar">
          <b>{picked.size} selected</b>
          <button className="btn small" onClick={() => setPicked(new Set(list.map(p => p.id)))}>Select all shown ({list.length})</button>
          <button className="btn small" onClick={() => setPicked(new Set())} disabled={!picked.size}>Clear</button>
          <button className="btn small danger" disabled={!picked.size || !!progress} onClick={deleteSelected}>{progress ?? `Delete selected (${picked.size})`}</button>
          <button className="btn small" onClick={stopSelecting}>Done</button>
          <span className="hint">Tap people to select them. Use the search and filters above to narrow the list first.</span>
        </div>
      )}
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
            <li key={p.id} className={selecting ? `selectable${picked.has(p.id) ? ' selected' : ''}` : ''}>
              <a href={`#/person/${p.id}`} className={p.deceased ? 'deceased' : ''}
                onClick={e => { if (selecting) { e.preventDefault(); toggle(p.id); } }}
                aria-pressed={selecting ? picked.has(p.id) : undefined}>
                {selecting && <span className="tick" aria-hidden>{picked.has(p.id) ? '✓' : ''}</span>}
                <Avatar person={p} size={48} />
                <span>
                  <b>{p.full_name}</b>{p.placeholder && <span className="kin-small muted-tag">not named yet</span>}
                  {meId && (p.id === meId ? <span className="kin-small">You</span> : kin(meId, p.id) && <span className="kin-small">Your {termLower(kin(meId, p.id)!.label)}</span>)}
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
