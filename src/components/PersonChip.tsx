import Avatar from './Avatar';
import { useApp } from '../store';

export default function PersonChip({ id, role, focus }: { id: string; role?: string; focus?: boolean }) {
  const { byId, meId } = useApp();
  const p = byId.get(id);
  if (!p) return null;
  return (
    <a href={`#/person/${id}`} className={`chip${focus ? ' focus' : ''}${p.deceased ? ' deceased' : ''}${p.placeholder ? ' ph' : ''}`}>
      <Avatar person={p} size={focus ? 72 : 52} />
      <span className="chip-name">{p.full_name}{id === meId && <em> (you)</em>}</span>
      {role && <span className="chip-role">{role}</span>}
    </a>
  );
}
