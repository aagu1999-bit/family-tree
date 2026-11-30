import { useMemo, useState } from 'react';
import { api, type Edge } from '../api';
import { toEdge, type RelOption } from '../relationships';
import { go, useApp } from '../store';
import FamilyPicker from './FamilyPicker';
import { PersonSelect, RelSelect } from './RelationPicker';

export default function BulkAdd() {
  const { code, tree, refresh } = useApp();
  const params = new URLSearchParams(window.location.hash.split('?')[1] ?? '');
  const [text, setText] = useState('');
  const [families, setFamilies] = useState<string[]>(params.get('family') ? [params.get('family')!] : []);
  const [anchor, setAnchor] = useState('');
  const [rel, setRel] = useState<RelOption | ''>('');
  const [siblings, setSiblings] = useState(false);
  const [skipExisting, setSkipExisting] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<number | null>(null);

  const existing = useMemo(() => new Set(tree.people.map(p => p.full_name.trim().toLowerCase())), [tree.people]);
  const lines = [...new Set(text.split('\n').map(l => l.trim()).filter(Boolean))];
  const dupes = lines.filter(l => existing.has(l.toLowerCase()));
  const toAdd = skipExisting ? lines.filter(l => !existing.has(l.toLowerCase())) : lines;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (!toAdd.length) return setErr(lines.length ? 'Everyone on the list is already in the tree.' : 'Type at least one name.');
    if (!!anchor !== !!rel) return setErr('To link everyone, choose both the relationship and the person (or leave both empty).');
    if (toAdd.length > 200) return setErr('Please add at most 200 names at a time.');
    setBusy(true);
    try {
      const ids = await api.bulkAdd(code, toAdd, families);
      const edges: Edge[] = [];
      // "these are <anchor>'s <rel>": the new person's role relative to the anchor
      if (anchor && rel) ids.forEach(id => edges.push(toEdge(anchor, id, rel)));
      if (siblings) ids.slice(1).forEach(id => edges.push({ from: ids[0], to: id, type: 'sibling_of' }));
      await api.addRelationships(code, edges);
      await refresh();
      setDone(ids.length);
      setText('');
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  }

  return (
    <form className="card form" onSubmit={submit}>
      <h2>Add many names at once</h2>
      <p className="muted">
        Type or paste names, <b>one per line</b>. They're added straight away, so when relatives open the link they can
        tap “A relative already added me”, pick their own name and fill in the rest.
      </p>

      <label>Names
        <textarea rows={8} value={text} onChange={e => { setText(e.target.value); setDone(null); }}
          placeholder={'Grace Johnson\nPeter Johnson\nMary Johnson-Adams'} />
      </label>
      {lines.length > 0 && (
        <p className="hint">
          {toAdd.length} to add{dupes.length > 0 && <> · already in the tree: {dupes.join(', ')}</>}
        </p>
      )}
      {dupes.length > 0 && (
        <label className="check"><input type="checkbox" checked={skipExisting} onChange={e => setSkipExisting(e.target.checked)} /> Skip names already in the tree</label>
      )}

      <fieldset>
        <legend>Family name <span className="opt">optional</span></legend>
        <FamilyPicker value={families} onChange={setFamilies} />
      </fieldset>

      <fieldset>
        <legend>How are they related? <span className="opt">optional</span></legend>
        <div className="link-row">
          <span className="link-word">They are all</span>
          <PersonSelect value={anchor} onChange={setAnchor} people={tree.people} placeholder="whose…" />
          <span className="link-word">'s</span>
          <RelSelect value={rel} onChange={setRel} />
        </div>
        <p className="hint">e.g. “They are all <i>Grandpa Joseph</i>'s <i>Child</i>” adds all his children in one go.</p>
        <label className="check"><input type="checkbox" checked={siblings} onChange={e => setSiblings(e.target.checked)} /> They're all brothers and sisters of each other</label>
      </fieldset>

      {err && <p className="error">{err}</p>}
      {done !== null && (
        <p className="notice">✓ Added {done} {done === 1 ? 'person' : 'people'}. <a href="#/tree">See them in the tree</a> or add more.</p>
      )}
      <div className="actions">
        <button className="btn primary" disabled={busy}>{busy ? 'Adding…' : `Add ${toAdd.length || ''} ${toAdd.length === 1 ? 'person' : 'people'}`.replace('  ', ' ')}</button>
        <button type="button" className="btn" onClick={() => go('/families')}>Back to families</button>
      </div>
    </form>
  );
}
