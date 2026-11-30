import { useState } from 'react';
import { api } from '../api';

export default function JoinScreen({ loading, error, onJoin }: { loading: boolean; error: string | null; onJoin: (c: string) => void }) {
  const [code, setCode] = useState('');
  return (
    <div className="join">
      <div className="card join-card">
        <div className="join-icon">🌳</div>
        <h1>Family Tree</h1>
        {loading ? (
          <p className="muted">Opening your family tree…</p>
        ) : (
          <form onSubmit={e => { e.preventDefault(); if (code.trim()) onJoin(code.trim()); }}>
            <p className="muted">Enter the family code from the link you were sent.</p>
            <input value={code} onChange={e => setCode(e.target.value)} placeholder="Family code" autoFocus aria-label="Family code"
              autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} />
            {error && <p className="error">{error}</p>}
            <button className="btn primary wide" type="submit">Join</button>
            {api.demo && <p className="hint">Demo mode: use the code <b>demo</b></p>}
          </form>
        )}
      </div>
    </div>
  );
}
