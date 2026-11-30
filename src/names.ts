import { ancestorWord } from './connect';
import { callName } from './store';
import type { Tree } from './types';

/**
 * Placeholders ("not named yet") are described by their nearest known descendants, worked out
 * live: "Parent of Cyriacus", "Parent of Anayo & Nnamdi", "Grandparent of Julia & Martin".
 * As soon as someone names them, their real name is shown instead.
 */
export function withPlaceholderNames(tree: Tree): Tree {
  const byId = new Map(tree.people.map(p => [p.id, p]));
  const kids = new Map<string, string[]>();
  tree.relationships.filter(r => r.type === 'parent_of')
    .forEach(r => kids.set(r.from_id, [...(kids.get(r.from_id) ?? []), r.to_id]));

  const describe = (id: string) => {
    let level = [id];
    const seen = new Set([id]);
    for (let d = 1; d <= 8; d++) {
      const next = level.flatMap(x => kids.get(x) ?? []).filter(x => !seen.has(x));
      if (!next.length) break;
      next.forEach(x => seen.add(x));
      const known = next.filter(x => byId.get(x) && !byId.get(x)!.placeholder);
      if (known.length) {
        const names = known.map(x => callName(byId.get(x)!.full_name)).sort();
        const list = names.length <= 2 ? names.join(' & ') : `${names.slice(0, 2).join(', ')} & ${names.length - 2} more`;
        const word = ancestorWord(d);
        return `${word.charAt(0).toUpperCase()}${word.slice(1)} of ${list}`;
      }
      level = next;
    }
    return 'Not named yet';
  };

  if (!tree.people.some(p => p.placeholder)) return tree;
  return { ...tree, people: tree.people.map(p => (p.placeholder ? { ...p, full_name: describe(p.id) } : p)) };
}
