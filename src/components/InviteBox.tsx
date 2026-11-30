import { useState } from 'react';
import { useApp } from '../store';

export default function InviteBox() {
  const { code } = useApp();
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
        Send this link in your family group chats. It has the family password (<b>{code}</b>) built in, so relatives just tap it.
        Anyone without the link can type the password instead. Keep it within the family.
      </p>
      <div className="invite-row">
        <input readOnly value={link} onFocus={e => e.target.select()} aria-label="Invite link" />
        <button className="btn primary" onClick={copy}>{copied ? 'Copied ✓' : 'Copy link'}</button>
      </div>
    </section>
  );
}
