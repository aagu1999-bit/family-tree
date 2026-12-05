import { useEffect, useMemo, useState } from 'react';
import { termLower } from '../igbo';
import { api } from '../api';
import { CONNECT_TYPES, NEW_PARENT, planConnection, relHelpers, runPlan, type ConnectKey } from '../connect';
import { useApp, callName } from '../store';
import { PersonSelect } from './RelationPicker';

/** Link two relatives through the ancestor they share, adding "not named yet" placeholders for missing generations. */
export default function ConnectBuilder({ initialA = '', initialB = '', initialType = 'c1', initialOlder, solveRelId, onClose }: {
  initialA?: string; initialB?: string; initialType?: ConnectKey; initialOlder?: string; solveRelId?: string; onClose: () => void;
}) {
  const { code, tree, byId, refresh, bloodKin } = useApp();
  const [bothWays, setBothWays] = useState(false);
  const [a, setA] = useState(initialA);
  const [b, setB] = useState(initialB);
  const [type, setType] = useState<ConnectKey>(initialType);
  const [older, setOlder] = useState(initialOlder ?? initialA);
  const [through, setThrough] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const t = CONNECT_TYPES.find(x => x.key === type)!;
  const { realParents } = relHelpers(tree.relationships);
  const first = (id: string) => callName(byId.get(id)?.full_name ?? '');
  const people = tree.people;

  useEffect(() => { if (older !== a && older !== b) setOlder(a); }, [a, b, older]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);

  // older person gets the shorter climb to the shared ancestor
  const [dA, dB] = !t.asym ? [t.a, t.b] : older === b ? [t.b, t.a] : [t.a, t.b];
  const plan = useMemo(
    () => (a && b ? planConnection(a, b, dA, dB, through, byId, tree.relationships) : null),
    [a, b, dA, dB, through, byId, tree.relationships],
  );

  async function confirm() {
    if (!plan || plan.error) return;
    setBusy(true); setErr(null);
    try {
      await runPlan(
        plan,
        label => api.savePerson(code, { full_name: label, age: null, birthday: null, country: null, region: null, bio: null, photo_url: null, deceased: false, placeholder: true }),
        edges => api.addRelationships(code, edges),
      );
      if (solveRelId) await api.deleteRelationship(code, solveRelId);
      await refresh();
      onClose();
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  }

  // "On Anthony's side, through which parent?" (mother's side / father's side), including a parent not added yet
  const ThroughPick = ({ id }: { id: string }) => {
    const ps = realParents(id);
    if ((dA === 0 && id === a) || (dB === 0 && id === b) || (dA === 1 && dB === 1)) return null;
    if (ps.length === 0) return null;
    return (
      <label>On {first(id)}'s side, through which parent?
        <select value={through[id] ?? ps[0]} onChange={e => setThrough(v => ({ ...v, [id]: e.target.value }))}>
          {ps.map(p => <option key={p} value={p}>{byId.get(p)?.full_name}</option>)}
          {ps.length < 2 && <option value={NEW_PARENT}>{first(id)}'s other parent (not in the tree yet)</option>}
        </select>
      </label>
    );
  };
  // already related through recorded parents? warn before adding a second, possibly conflicting, link
  const already = a && b ? bloodKin(a, b) : null;

  return (
    <div className="modal-backdrop" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="card modal form" role="dialog" aria-modal="true" aria-label="Connect through a shared ancestor">
        <h3>How are they related?</h3>
        <p className="muted small">Pick the two people and how they're related. The app links them through the ancestor they share, using
          anyone already in the tree and adding “not named yet” placeholders for the rest, which anyone can fill in later.</p>

        <label>First person <PersonSelect value={a} onChange={setA} people={people} exclude={b} /></label>
        <label>Second person <PersonSelect value={b} onChange={setB} people={people} exclude={a} /></label>
        <label>They are…
          <select value={type} onChange={e => setType(e.target.value as ConnectKey)}>
            {CONNECT_TYPES.map(x => <option key={x.key} value={x.key}>{x.label}</option>)}
          </select>
        </label>
        {t.asym && a && b && (
          <fieldset>
            <legend>{'olderLabel' in t ? t.olderLabel : 'Who is in the older generation?'}</legend>
            {[a, b].map(id => (
              <label className="check" key={id}><input type="radio" name="older" checked={older === id} onChange={() => setOlder(id)} /> {byId.get(id)?.full_name}</label>
            ))}
          </fieldset>
        )}
        {a && <ThroughPick id={a} />}
        {b && <ThroughPick id={b} />}

        {plan && (plan.error
          ? <p className="error">{plan.error}</p>
          : (
            <div className="plan">
              <div className="fam-label">This will add</div>
              <ul>{plan.summary.map((s, i) => <li key={i}>{s}</li>)}</ul>
            </div>
          ))}
        {already && plan && !plan.error && plan.edges.length > 0 && (
          <div className="notice small">
            <b>Careful:</b> the tree already shows {byId.get(b)?.full_name} as {first(a)}'s <b>{termLower(already.label)}</b>.
            Adding this would make them related a second way. That does happen (e.g. two branches that intermarried), but usually it means a mistake.
            <label className="check"><input type="checkbox" checked={bothWays} onChange={e => setBothWays(e.target.checked)} /> Yes, they really are related both ways</label>
          </div>
        )}
        {err && <p className="error">{err}</p>}
        <div className="actions">
          <button className="btn primary" disabled={busy || !plan || !!plan.error || !plan.edges.length || (!!already && !bothWays)} onClick={confirm}>{busy ? 'Linking…' : 'Link them'}</button>
          <button className="btn" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  );
}
