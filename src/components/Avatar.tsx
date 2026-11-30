import type { Person } from '../types';

export default function Avatar({ person, size = 48 }: { person: Person; size?: number }) {
  const initials = person.full_name.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
  const hue = [...person.id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 0);
  if (person.placeholder) return <span className="avatar initials ph" style={{ width: size, height: size, fontSize: size * 0.42 }}>?</span>;
  return person.photo_url ? (
    <img className="avatar" src={person.photo_url} alt="" width={size} height={size} style={{ width: size, height: size }} />
  ) : (
    <span className="avatar initials" style={{ width: size, height: size, fontSize: size * 0.38, ['--h' as string]: hue }}>
      {initials}
    </span>
  );
}
