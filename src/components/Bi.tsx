import { useState, type ReactNode } from 'react';
import type { BiText } from '../igbo';

type Seg = { text: string; k?: string };
const parse = (s: string): Seg[] => {
  const out: Seg[] = [];
  let last = 0;
  for (const m of s.matchAll(/\{(\d+):([^}]*)\}/g)) {
    if (m.index! > last) out.push({ text: s.slice(last, m.index) });
    out.push({ text: m[2], k: m[1] });
    last = m.index! + m[0].length;
  }
  if (last < s.length) out.push({ text: s.slice(last) });
  return out;
};

/**
 * Igbo title with the English underneath in brackets, smaller. Matching words share a colour;
 * hovering or tapping a word highlights its partner in the other language.
 */
export default function Bi({ text, as: Tag = 'h2', after, className }: {
  text: BiText; as?: 'h1' | 'h2' | 'h3' | 'p'; after?: ReactNode; className?: string;
}) {
  const [on, setOn] = useState<string | null>(null);
  const words = (segs: Seg[]) => segs.map((s, i) => (s.k
    ? <span key={i} className={`bi-w${on === s.k ? ' on' : ''}`} data-k={s.k}
        onMouseEnter={() => setOn(s.k!)} onMouseLeave={() => setOn(null)}
        onClick={() => setOn(o => (o === s.k ? null : s.k!))}>{s.text}</span>
    : <span key={i}>{s.text}</span>));
  return (
    <Tag className={`bi${className ? ' ' + className : ''}`}>
      <span lang="ig">{words(parse(text.ig))}</span>{after}
      <span className="bi-en" lang="en">({words(parse(text.en))})</span>
    </Tag>
  );
}
