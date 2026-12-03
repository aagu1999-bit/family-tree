import { useEffect, useState } from 'react';
import { api } from '../api';
import { go, ls, useApp } from '../store';

export default function Admin() {
  const { code, adminPin, setAdminPin, familyName } = useApp();
  const [status, setStatus] = useState<'loading' | 'set' | 'unset'>('loading');
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { api.adminStatus(code).then(setStatus).catch(e => setErr((e as Error).message)); }, [code]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setErr(null); setMsg(null);
    try { await fn(); } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };

  if (status === 'loading') return <section className="card"><p className="muted">Loading…</p>{err && <p className="error">{err}</p>}</section>;

  // ---- first time: claim admin ----
  if (status === 'unset') {
    return (
      <form className="card form" onSubmit={e => { e.preventDefault(); run(async () => {
        if (pin.trim().length < 4) throw new Error('Use at least 4 characters.');
        if (pin !== pin2) throw new Error("The two PINs don't match.");
        await api.adminSetPin(code, null, pin);
        setAdminPin(pin.trim()); setStatus('set'); setPin(''); setPin2('');
        setMsg('Admin PIN set. You are now the admin on this device.');
      }); }}>
        <h2>Set up the admin</h2>
        <p className="muted">No admin yet. <b>Whoever sets the PIN first becomes the admin</b>, so set it now and keep it to yourself.
          The admin can delete people, rename or merge families, and change the family password.</p>
        <label>Admin PIN <input type="password" inputMode="numeric" autoComplete="new-password" value={pin} onChange={e => setPin(e.target.value)} /></label>
        <label>Type it again <input type="password" inputMode="numeric" autoComplete="new-password" value={pin2} onChange={e => setPin2(e.target.value)} /></label>
        {err && <p className="error">{err}</p>}
        <div className="actions"><button className="btn primary" disabled={busy}>Set admin PIN</button></div>
      </form>
    );
  }

  // ---- locked: enter PIN ----
  if (!adminPin) {
    return (
      <form className="card form" onSubmit={e => { e.preventDefault(); run(async () => {
        await api.adminCheck(code, pin);
        setAdminPin(pin.trim()); setPin('');
      }); }}>
        <h2>Admin</h2>
        <p className="muted">Enter the admin PIN to delete people, manage families or change the family password.</p>
        <label>Admin PIN <input type="password" inputMode="numeric" autoComplete="current-password" value={pin} onChange={e => setPin(e.target.value)} autoFocus /></label>
        {err && <p className="error">{err}</p>}
        <div className="actions"><button className="btn primary" disabled={busy}>Unlock</button></div>
      </form>
    );
  }

  // ---- unlocked ----
  return (
    <>
      <section className="card">
        <div className="dir-head"><h2>🔓 Admin</h2><button className="btn small" onClick={() => { setAdminPin(null); go('/'); }}>Lock</button></div>
        <p className="muted small">Unlocked on this device until you close the tab or tap Lock. Delete buttons now show on profiles, and rename/merge/delete on the Families page.</p>
        <div className="actions"><a className="btn small" href="#/families">Manage families</a><a className="btn small" href="#/people">Find someone to delete</a></div>
        {msg && <p className="notice">{msg}</p>}
      </section>

      <form className="card form" onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); const nm = String(f.get('treename') ?? '').trim();
        run(async () => {
          await api.adminSetTreeName(code, adminPin, nm);
          setMsg(`Tree renamed to "${nm}". Reloading…`);
          setTimeout(() => window.location.reload(), 900);
        }); }}>
        <h3>Tree name</h3>
        <p className="muted small">Shown at the top of every page and on exports, e.g. “The Umuaka Family”.</p>
        <label>Name <input name="treename" defaultValue={familyName} required /></label>
        <div className="actions"><button className="btn" disabled={busy}>Save name</button></div>
      </form>

      <form className="card form" onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); const pw = String(f.get('pw') ?? '').trim();
        run(async () => {
          if (!confirm(`Change the family password to "${pw}"? Everyone will need the new password or link, and old links stop working.`)) return;
          await api.adminSetPassword(code, adminPin, pw);
          ls.set('ft-code', pw);
          setMsg(`Family password changed to "${pw}". Reloading…`);
          setTimeout(() => window.location.reload(), 900);
        }); }}>
        <h3>Family password</h3>
        <p className="muted small">Current password: <b>{code}</b>. Changing it locks out anyone who only has the old one.</p>
        <label>New family password <input name="pw" autoComplete="off" autoCapitalize="none" minLength={4} required /></label>
        <div className="actions"><button className="btn" disabled={busy}>Change password</button></div>
      </form>

      <form className="card form" onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget);
        const old = String(f.get('old') ?? ''), nw = String(f.get('new') ?? ''), nw2 = String(f.get('new2') ?? '');
        run(async () => {
          if (nw !== nw2) throw new Error("The new PINs don't match.");
          await api.adminSetPin(code, old, nw);
          setAdminPin(nw.trim()); (e.target as HTMLFormElement).reset(); setMsg('Admin PIN changed.');
        }); }}>
        <h3>Change admin PIN</h3>
        <label>Current PIN <input name="old" type="password" autoComplete="current-password" required /></label>
        <label>New PIN <input name="new" type="password" autoComplete="new-password" minLength={4} required /></label>
        <label>New PIN again <input name="new2" type="password" autoComplete="new-password" minLength={4} required /></label>
        <div className="actions"><button className="btn" disabled={busy}>Change PIN</button></div>
      </form>
      {err && <section className="card"><p className="error">{err}</p></section>}
    </>
  );
}
