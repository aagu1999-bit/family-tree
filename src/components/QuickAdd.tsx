import { useEffect, useMemo, useState } from 'react';
import { api, type Edge } from '../api';
import { toEdge } from '../relationships';
import { isAncestor, relHelpers } from '../connect';
import { useApp, callName } from '../store';
import FamilyPicker from './FamilyPicker';
import { PersonSelect } from './RelationPicker';

export type QuickKind = 'parent' | 'child' | 'spouse' | 'sibling';

const TITLES: Record<QuickKind, string> = { parent: 'nne / nna (parent)', child: 'nwa (child)', spouse: 'di / nwunye (husband / wife)', sibling: 'nwanne (brother or sister)' };

/** Add a parent / child / spouse / sibling of someone in one step, without the full form. */
export default function QuickAdd({ anchorId, kind, onClose, onAdded }: {
  anchorId: string; kind: QuickKind; onClose: () => void; onAdded?: (id: string) => void;
}) {
  const { code, tree, byId, refresh } = useApp();
  const anchor = byId.get(anchorId)!;
  const first = callName(anchor.full_name);
  const [mode, setMode] = useState<'new' | 'existing'>('new');
  const [name, setName] = useState('');
  const [existing, setExisting] = useState('');
  const [families, setFamilies] = useState<string[]>([]);
  const [deceased, setDeceased] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const rels = tree.relationships;
  const parents = useMemo(() => rels.filter(r => r.type === 'parent_of' && r.to_id === anchorId).map(r => r.from_id), [rels, anchorId]);
  const spouses = useMemo(() => rels.filter(r => r.type === 'spouse_of' && (r.from_id === anchorId || r.to_id === anchorId))
    .map(r => (r.from_id === anchorId ? r.to_id : r.from_id)), [rels, anchorId]);
  const nm = (id: string) => byId.get(id)?.full_name ?? '';
  const { siblingGroup, realParents } = relHelpers(rels);
  const groupNoParents = kind === 'parent' && parents.length === 0
    ? siblingGroup(anchorId).filter(m => m !== anchorId && realParents(m).length === 0) : [];
  const [alsoSiblings, setAlsoSiblings] = useState<string[]>(groupNoParents);

  // sensible extra links, pre-ticked
  const [alsoSpouses, setAlsoSpouses] = useState<string[]>(kind === 'child' && spouses.length === 1 ? spouses : []);
  const [marryParent, setMarryParent] = useState(kind === 'parent' && parents.length === 1);
  const [sameParents, setSameParents] = useState(kind === 'sibling' && parents.length > 0);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (mode === 'new' && !name.trim()) return setErr('Please type their name.');
    if (mode === 'existing' && !existing) return setErr('Choose who it is.');
    if (mode === 'existing') {
      // no loops: someone can't be their own ancestor
      if (kind === 'parent' && isAncestor(rels, anchorId, existing)) return setErr(`${nm(existing)} is already ${first}'s descendant, so they can't also be ${first}'s parent.`);
      if (kind === 'child' && isAncestor(rels, existing, anchorId)) return setErr(`${nm(existing)} is already ${first}'s ancestor, so they can't also be ${first}'s child.`);
    }
    setBusy(true);
    try {
      let id = existing;
      if (mode === 'new') {
        id = await api.savePerson(code, {
          full_name: name.trim(), age: null, birthday: null, country: null, region: null,
          bio: null, photo_url: null, deceased,
        });
        if (families.length) await api.setPersonFamilies(code, id, families);
      }
      const edges: Edge[] = [];
      if (kind === 'sibling' && sameParents) parents.forEach(p => edges.push(toEdge(p, id, 'child')));
      else edges.push(toEdge(anchorId, id, kind)); // "<new> is <anchor>'s <kind>"
      if (kind === 'child') alsoSpouses.forEach(s => edges.push(toEdge(s, id, 'child')));
      if (kind === 'parent' && marryParent && parents[0]) edges.push(toEdge(parents[0], id, 'spouse'));
      if (kind === 'parent') alsoSiblings.forEach(m => edges.push(toEdge(m, id, 'parent')));
      await api.addRelationships(code, edges);
      await refresh();
      onAdded?.(id);
      onClose();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <form className="card modal form" onSubmit={submit} role="dialog" aria-modal="true" aria-label={`Add ${TITLES[kind]}`}>
        <h3>Add {first}'s {TITLES[kind]}</h3>

        <div className="seg" role="tablist">
          <button type="button" role="tab" aria-selected={mode === 'new'} className={mode === 'new' ? 'on' : ''} onClick={() => setMode('new')}>New person</button>
          <button type="button" role="tab" aria-selected={mode === 'existing'} className={mode === 'existing' ? 'on' : ''} onClick={() => setMode('existing')}>Already in the tree</button>
        </div>

        {mode === 'new' ? (
          <>
            <label>Full name
              <input value={name} onChange={e => setName(e.target.value)} autoFocus placeholder="e.g. Grace Johnson" />
            </label>
            <fieldset>
              <legend>Family name <span className="opt">optional</span></legend>
              <FamilyPicker value={families} onChange={setFamilies} />
              {(kind === 'child' || kind === 'sibling') && <p className="hint">Leave blank and they'll take their parents' families automatically.</p>}
            </fieldset>
            {kind !== 'child' && (
              <label className="check"><input type="checkbox" checked={deceased} onChange={e => setDeceased(e.target.checked)} /> Has passed away</label>
            )}
          </>
        ) : (
          <label>Who is it?
            <PersonSelect value={existing} onChange={setExisting} people={tree.people} exclude={anchorId} />
          </label>
        )}

        {kind === 'child' && spouses.length > 0 && spouses.map(s => (
          <label className="check" key={s}>
            <input type="checkbox" checked={alsoSpouses.includes(s)}
              onChange={e => setAlsoSpouses(v => (e.target.checked ? [...v, s] : v.filter(x => x !== s)))} />
            Also {nm(s)}'s child
          </label>
        ))}
        {kind === 'parent' && parents.length === 1 && (
          <label className="check"><input type="checkbox" checked={marryParent} onChange={e => setMarryParent(e.target.checked)} /> Married / partnered to {nm(parents[0])}</label>
        )}
        {groupNoParents.map(m => (
          <label className="check" key={m}>
            <input type="checkbox" checked={alsoSiblings.includes(m)}
              onChange={e => setAlsoSiblings(v => (e.target.checked ? [...v, m] : v.filter(x => x !== m)))} />
            Also {nm(m)}'s parent (they're siblings)
          </label>
        ))}
        {kind === 'parent' && parents.length >= 2 && (
          <p className="notice small">{first} already has {parents.length} parents recorded ({parents.map(nm).join(' and ')}).</p>
        )}
        {kind === 'sibling' && parents.length > 0 && (
          <label className="check"><input type="checkbox" checked={sameParents} onChange={e => setSameParents(e.target.checked)} /> Same parents as {first} ({parents.map(nm).join(' & ')})</label>
        )}

        {err && <p className="error">{err}</p>}
        <div className="actions">
          <button className="btn primary" disabled={busy}>{busy ? 'Adding…' : 'Add'}</button>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
        </div>
        {mode === 'new' && <p className="hint">They can add their own age, photo and bio later by opening the link and tapping “A relative already added me”.</p>}
      </form>
    </div>
  );
}
