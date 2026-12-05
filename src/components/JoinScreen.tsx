import { useEffect, useState } from 'react';
import { SUPPORT_EMAIL } from '../store';
import { api } from '../api';
import Bi from './Bi';
import { TITLES } from '../igbo';

type Mode = 'checking' | 'join' | 'create';

export default function JoinScreen({ loading, error, onJoin }: { loading: boolean; error: string | null; onJoin: (c: string) => void }) {
  const [mode, setMode] = useState<Mode>(api.demo ? 'join' : 'checking');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [setupIssue, setSetupIssue] = useState<string | null>(null);

  useEffect(() => {
    if (api.demo) return;
    api.setupStatus()
      .then(s => setMode(s === 'new' ? 'create' : 'join'))
      .catch((e: Error) => {
        // Usually means supabase/schema.sql hasn't been (re)run, so the setup function is missing.
        setSetupIssue(/could not find the function|does not exist/i.test(e.message)
          ? "The database needs updating: in Supabase, open SQL Editor, paste in all of supabase/schema.sql and click Run. Then reload this page."
          : `Couldn't reach the database: ${e.message}`);
        setMode('join');
      });
  }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (!name.trim()) return setErr('Please enter a family name.');
    if (code.trim().length < 6) return setErr('The family code needs at least 6 characters.');
    setBusy(true);
    try {
      await api.setup(name.trim(), code.trim());
      onJoin(code.trim());
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  const codeInput = (
    <input value={code} onChange={e => setCode(e.target.value)} placeholder="Family password" aria-label="Family password"
      autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} autoFocus={mode === 'join'} />
  );

  return (
    <div className="join">
      <div className="card join-card">
        <div className="join-icon">🌳</div>
        {loading || mode === 'checking' ? (
          <>
            <Bi as="h1" text={TITLES.appTitle} />
            <p className="muted">Opening your family tree…</p>
          </>
        ) : mode === 'create' ? (
          <form onSubmit={create}>
            <h1>Create your family tree</h1>
            <p className="muted">You're the first one here. Name the tree and choose a family code. Relatives will use the code to get in.</p>
            <label className="field">Family name
              <input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. The Johnson Family" autoFocus />
            </label>
            <label className="field">Family password
              {codeInput}
            </label>
            <p className="hint">Everyone in the family will use this to get in. At least 6 characters; capital letters don't matter.</p>
            {err && <p className="error">{err}</p>}
            <button className="btn primary wide" disabled={busy}>{busy ? 'Creating…' : 'Create family tree'}</button>
          </form>
        ) : (
          <form onSubmit={e => { e.preventDefault(); if (code.trim()) onJoin(code.trim()); }}>
            <Bi as="h1" text={TITLES.appTitle} />
            <Bi as="p" className="proverb" text={TITLES.proverb} />
            <p className="muted">Enter the family password. (If you were sent a link, it fills this in for you.)</p>
            {codeInput}
            {error && <p className="error">{error}</p>}
            <button className="btn primary wide" type="submit">Join</button>
            {setupIssue && <p className="notice small">⚠️ Setting this up? {setupIssue}</p>}
            {api.demo && <p className="hint">Demo mode: the password is <b>demo</b></p>}
            <p className="hint">Don't have the password, or need help? Email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a></p>
          </form>
        )}
      </div>
    </div>
  );
}
