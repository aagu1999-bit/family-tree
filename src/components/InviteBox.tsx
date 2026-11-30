import { useState } from 'react';
import { useApp } from '../store';

export default function InviteBox() {
  const { code, tree } = useApp();
  const fam = tree.families.find(f => f.invite_code.toLowerCase() === code.trim().toLowerCase());
  const [copied, setCopied] = useState(false);
  const link = `${window.location.origin}${window.location.pathname}?code=${encodeURIComponent(code)}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      window.prompt('Copy this link:', link); // clipboard blocked (e.g. some in-app browsers)
      return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <section className="card invite">
      <h3>Invite family</h3>
      <p className="muted small">
        Send this link in your family group chats. It opens the tree directly, no code to type.
        {fam ? <> This is <b>{fam.name}</b>'s link: people who join with it are tagged with that family. </> : ' '}
        Code: <b>{code}</b>. {tree.families.length > 0 && <>Each family's own link is on the <a href="#/families">Families</a> page.</>}
      </p>
      <div className="invite-row">
        <input readOnly value={link} onFocus={e => e.target.select()} aria-label="Invite link" />
        <button className="btn primary" onClick={copy}>{copied ? 'Copied ✓' : 'Copy link'}</button>
      </div>
    </section>
  );
}
