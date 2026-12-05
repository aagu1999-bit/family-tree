import { useMemo, useState } from 'react';
import { termLower } from '../igbo';
import { unsolvedLinks } from '../connect';
import { roleOfOther } from '../relationships';
import { useApp } from '../store';
import ConnectBuilder from './ConnectBuilder';
import { solveFor, type Solve } from './WebView';

/** Relatives recorded as "cousins" etc. whose shared ancestor isn't in the tree yet: a to-do list for the family. */
export default function Unsolved() {
  const { tree, byId, bloodKin } = useApp();
  const [solving, setSolving] = useState<Solve | null>(null);
  const [connectNew, setConnectNew] = useState(false);
  const list = useMemo(() => unsolvedLinks(tree.relationships, bloodKin), [tree.relationships, bloodKin]);
  const placeholders = tree.people.filter(p => p.placeholder);
  const name = (id: string) => byId.get(id)?.full_name ?? '?';

  return (
    <section className="card unsolved">
      <div className="dir-head">
        <h3>🧩 Connections to solve {list.length > 0 && <span className="count">{list.length}</span>}</h3>
        <button className="btn small" onClick={() => setConnectNew(true)}>+ Connect two relatives</button>
      </div>
      {list.length === 0 ? (
        <p className="muted small">Nothing to solve right now. Know two relatives are cousins? Use “Connect two relatives”: pick them and how they're related, and the app adds the shared ancestors.</p>
      ) : (
        <>
          <p className="muted small">These relatives are recorded as related, but the ancestor they share isn't in the tree yet. Know how? Tap Solve.</p>
          <ul className="list">
            {list.map(r => (
              <li key={r.id} className="conn">
                <span className="unsolved-text"><b>{name(r.to_id)}</b> is <b>{name(r.from_id)}</b>'s {termLower(roleOfOther(r, r.from_id))}, <span className="muted">but how?</span></span>
                <button className="btn small primary" onClick={() => setSolving(solveFor(r))}>Solve</button>
              </li>
            ))}
          </ul>
        </>
      )}
      {placeholders.length > 0 && (
        <p className="hint">{placeholders.length} {placeholders.length === 1 ? 'person is' : 'people are'} “not named yet” (dashed circles). Tap one in the tree to name them.</p>
      )}
      {solving && <ConnectBuilder initialA={solving.a} initialB={solving.b} initialType={solving.type} initialOlder={solving.older} solveRelId={solving.relId} onClose={() => setSolving(null)} />}
      {connectNew && <ConnectBuilder onClose={() => setConnectNew(false)} />}
    </section>
  );
}
