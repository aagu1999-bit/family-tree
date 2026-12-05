import { createClient } from '@supabase/supabase-js';
import type { Family, JoinInfo, Membership, Person, PersonInput, RelType, Relationship, Tree } from './types';

export type Edge = { from: string; to: string; type: RelType };

export interface Api {
  demo: boolean;
  setupStatus(): Promise<'new' | 'ready'>;
  setup(treeName: string, code: string): Promise<void>;
  /** Accepts the main code or any family's invite code. */
  join(code: string): Promise<JoinInfo | null>;
  load(code: string): Promise<Tree>;
  savePerson(code: string, p: PersonInput): Promise<string>;
  addRelationship(code: string, from: string, to: string, type: RelType): Promise<void>;
  addRelationships(code: string, edges: Edge[]): Promise<void>;
  deleteRelationship(code: string, id: string): Promise<void>;
  createFamily(code: string, name: string): Promise<string>;
  /** marriedIds: the subset of familyIds they married into (the rest they were born into). */
  setPersonFamilies(code: string, personId: string, familyIds: string[], marriedIds?: string[]): Promise<void>;
  bulkAdd(code: string, names: string[], familyIds: string[]): Promise<string[]>;
  uploadPhoto(img: Blob): Promise<string>;
  adminStatus(code: string): Promise<'set' | 'unset'>;
  /** Throws a friendly error for a wrong PIN or lock-out. */
  adminCheck(code: string, pin: string): Promise<void>;
  adminSetPin(code: string, oldPin: string | null, newPin: string): Promise<void>;
  adminSetPassword(code: string, pin: string, newPassword: string): Promise<void>;
  adminSetTreeName(code: string, pin: string, name: string): Promise<void>;
  adminDeletePerson(code: string, pin: string, id: string): Promise<void>;
  adminRenameFamily(code: string, pin: string, familyId: string, name: string): Promise<void>;
  adminDeleteFamily(code: string, pin: string, familyId: string): Promise<void>;
  adminMergeFamilies(code: string, pin: string, fromId: string, intoId: string): Promise<void>;
  /** "This placeholder is actually X": anyone can do this. */
  mergePlaceholder(code: string, placeholderId: string, intoId: string): Promise<void>;
  /** Merge two real people (duplicates): admin only. `removeId` is folded into `keepId`. */
  adminMergePeople(code: string, pin: string, keepId: string, removeId: string): Promise<void>;
}

/** Admin functions answer 'ok' | 'wrong' | 'locked' | 'unset' instead of erroring. */
function adminResult(r: string) {
  if (r === 'ok') return;
  throw new Error(r === 'wrong' ? 'Wrong admin PIN.' : r === 'locked' ? 'Too many wrong PINs. Admin actions are locked for 10 minutes.'
    : r === 'unset' ? 'No admin PIN has been set yet. Set one on the Admin page.' : r);
}

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

const SCHEMA_HINT = 'The database needs updating: in Supabase, open SQL Editor, paste in all of supabase/schema.sql and click Run.';

function supabaseApi(): Api {
  const sb = createClient(url!, key!);
  const rpc = async <T>(fn: string, args: Record<string, unknown>): Promise<T> => {
    const { data, error } = await sb.rpc(fn, args);
    if (error) throw new Error(/could not find the function/i.test(error.message) ? SCHEMA_HINT : error.message);
    return data as T;
  };
  return {
    demo: false,
    setupStatus: () => rpc<'new' | 'ready'>('ft_setup_status', {}),
    setup: (treeName, code) => rpc('ft_setup', { p_name: treeName, p_code: code }),
    async join(code) {
      try {
        return await rpc<JoinInfo | null>('ft_join', { p_code: code });
      } catch (e) {
        // database from before families existed: fall back to the old check
        if ((e as Error).message !== SCHEMA_HINT) throw e;
        const name = await rpc<string | null>('ft_check_code', { p_code: code });
        return name ? { tree_name: name } : null;
      }
    },
    async load(code) {
      const [people, relationships, families, memberships] = await Promise.all([
        rpc<Person[]>('ft_list_people', { p_code: code }),
        rpc<Relationship[]>('ft_list_relationships', { p_code: code }),
        rpc<Family[]>('ft_list_families', { p_code: code }).catch(() => [] as Family[]),
        rpc<Membership[]>('ft_list_person_families', { p_code: code }).catch(() => [] as Membership[]),
      ]);
      return { people, relationships, families, memberships };
    },
    savePerson: (code, p) => rpc<string>('ft_save_person', { p_code: code, p }),
    addRelationship: (code, from, to, type) =>
      rpc('ft_add_relationship', { p_code: code, p_from: from, p_to: to, p_type: type }),
    addRelationships: (code, edges) => (edges.length ? rpc('ft_add_relationships', { p_code: code, p_edges: edges }) : Promise.resolve()),
    deleteRelationship: (code, id) => rpc('ft_delete_relationship', { p_code: code, p_id: id }),
    createFamily: (code, name) => rpc<string>('ft_create_family', { p_code: code, p_name: name }),
    setPersonFamilies: (code, personId, familyIds, marriedIds = []) =>
      rpc('ft_set_person_families', { p_code: code, p_person: personId, p_family_ids: familyIds, p_married_ids: marriedIds.filter(id => familyIds.includes(id)) }),
    bulkAdd: (code, names, familyIds) => rpc<string[]>('ft_bulk_add_people', { p_code: code, p_names: names, p_family_ids: familyIds }),
    adminStatus: code => rpc<'set' | 'unset'>('ft_admin_status', { p_code: code }),
    adminCheck: async (code, pin) => adminResult(await rpc<string>('ft_admin_check', { p_code: code, p_pin: pin })),
    adminSetPin: async (code, oldPin, newPin) => adminResult(await rpc<string>('ft_admin_set_pin', { p_code: code, p_old: oldPin, p_new: newPin })),
    adminSetPassword: async (code, pin, pw) => adminResult(await rpc<string>('ft_admin_set_password', { p_code: code, p_pin: pin, p_new: pw })),
    adminSetTreeName: async (code, pin, name) => adminResult(await rpc<string>('ft_admin_set_tree_name', { p_code: code, p_pin: pin, p_name: name })),
    adminDeletePerson: async (code, pin, id) => adminResult(await rpc<string>('ft_admin_delete_person', { p_code: code, p_pin: pin, p_id: id })),
    adminRenameFamily: async (code, pin, fid, name) => adminResult(await rpc<string>('ft_admin_rename_family', { p_code: code, p_pin: pin, p_family: fid, p_name: name })),
    adminDeleteFamily: async (code, pin, fid) => adminResult(await rpc<string>('ft_admin_delete_family', { p_code: code, p_pin: pin, p_family: fid })),
    adminMergeFamilies: async (code, pin, from, into) => adminResult(await rpc<string>('ft_admin_merge_families', { p_code: code, p_pin: pin, p_from: from, p_into: into })),
    mergePlaceholder: (code, ph, into) => rpc('ft_merge_placeholder', { p_code: code, p_placeholder: ph, p_into: into }),
    adminMergePeople: async (code, pin, keep, remove) => adminResult(await rpc<string>('ft_admin_merge_people', { p_code: code, p_pin: pin, p_keep: keep, p_remove: remove })),
    async uploadPhoto(img) {
      const path = `${crypto.randomUUID()}.jpg`;
      const { error } = await sb.storage.from('photos').upload(path, img, { contentType: 'image/jpeg' });
      if (error) throw new Error(error.message);
      return sb.storage.from('photos').getPublicUrl(path).data.publicUrl;
    },
  };
}

/** Browser-only stand-in used when Supabase isn't configured. Data stays on this device. */
function demoApi(): Api {
  const KEY = 'ft-demo-tree-v4', PIN = 'ft-demo-admin-pin', PW = 'ft-demo-password';
  const store = {
    get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
  };
  const demoPassword = () => store.get(PW) ?? 'demo';
  const read = (): Tree => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) return JSON.parse(raw);
    } catch { /* fall through */ }
    return seed();
  };
  const write = (t: Tree) => {
    try { localStorage.setItem(KEY, JSON.stringify(t)); } catch { /* quota / private mode */ }
  };
  const addEdge = (t: Tree, { from, to, type }: Edge) => {
    if (['spouse_of', 'sibling_of', 'cousin_of'].includes(type) && from > to) [from, to] = [to, from];
    if (!t.relationships.some(r => r.from_id === from && r.to_id === to && r.type === type))
      t.relationships.push({ id: crypto.randomUUID(), from_id: from, to_id: to, type });
  };
  const mergeInto = (keep: string, remove: string) => {
    if (keep === remove) return;
    const t = read();
    const old = t.relationships.filter(r => r.from_id === remove || r.to_id === remove);
    t.relationships = t.relationships.filter(r => r.from_id !== remove && r.to_id !== remove);
    old.forEach(r => {
      const from = r.from_id === remove ? keep : r.from_id, to = r.to_id === remove ? keep : r.to_id;
      if (from !== to) addEdge(t, { from, to, type: r.type });
    });
    const k = t.people.find(p => p.id === keep)!, x = t.people.find(p => p.id === remove)!;
    Object.assign(k, {
      age: k.age ?? x.age, birthday: k.birthday ?? x.birthday, country: k.country ?? x.country, region: k.region ?? x.region,
      bio: k.bio ?? x.bio, photo_url: k.photo_url ?? x.photo_url, deceased: k.deceased || x.deceased, placeholder: !!(k.placeholder && x.placeholder),
    });
    t.memberships = t.memberships.map(m => (m.person_id === remove ? { ...m, person_id: keep } : m))
      .filter((m, i, all) => all.findIndex(y => y.person_id === m.person_id && y.family_id === m.family_id) === i);
    t.people = t.people.filter(p => p.id !== remove);
    write(t);
  };
  const blank = (full_name: string): Person => ({
    id: crypto.randomUUID(), full_name, age: null, birthday: null, country: null, region: null,
    bio: null, photo_url: null, deceased: false, created_at: new Date().toISOString(),
  });
  return {
    demo: true,
    setupStatus: async () => 'ready',
    setup: async () => {},
    join: async code => (code.trim().toLowerCase() === demoPassword() ? { tree_name: 'Demo Family' } : null),
    load: async () => read(),
    async savePerson(_c, p) {
      const t = read();
      let id = p.id;
      if (id) t.people = t.people.map(x => (x.id === id ? { ...x, ...p, id: x.id } : x));
      else { id = crypto.randomUUID(); t.people.push({ ...p, id, created_at: new Date().toISOString() }); }
      t.people.sort((a, b) => a.full_name.localeCompare(b.full_name));
      write(t);
      return id;
    },
    async addRelationship(_c, from, to, type) { const t = read(); addEdge(t, { from, to, type }); write(t); },
    async addRelationships(_c, edges) { const t = read(); edges.forEach(e => addEdge(t, e)); write(t); },
    async deleteRelationship(_c, id) {
      const t = read();
      t.relationships = t.relationships.filter(r => r.id !== id);
      write(t);
    },
    async createFamily(_c, name) {
      const t = read();
      const existing = t.families.find(f => f.name.toLowerCase() === name.trim().toLowerCase());
      if (existing) return existing.id;
      const slug = name.trim().toLowerCase().replace(/^the\s+/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'family';
      const f = { id: crypto.randomUUID(), name: name.trim(), invite_code: `${slug}-demo` };
      t.families.push(f);
      write(t);
      return f.id;
    },
    async setPersonFamilies(_c, personId, familyIds, marriedIds = []) {
      const t = read();
      t.memberships = t.memberships.filter(m => m.person_id !== personId)
        .concat(familyIds.map(family_id => ({ person_id: personId, family_id, kind: marriedIds.includes(family_id) ? 'married' as const : 'born' as const })));
      write(t);
    },
    async bulkAdd(_c, names, familyIds) {
      const t = read();
      const added = names.map(n => n.trim()).filter(Boolean).map(blank);
      t.people.push(...added);
      t.people.sort((a, b) => a.full_name.localeCompare(b.full_name));
      added.forEach(p => familyIds.forEach(family_id => t.memberships.push({ person_id: p.id, family_id })));
      write(t);
      return added.map(p => p.id);
    },
    adminStatus: async () => (store.get(PIN) ? 'set' : 'unset'),
    adminCheck: async (_c, pin) => adminResult(store.get(PIN) ? (store.get(PIN) === pin.trim() ? 'ok' : 'wrong') : 'unset'),
    async adminSetPin(_c, oldPin, newPin) {
      if (newPin.trim().length < 4) throw new Error('The admin PIN needs at least 4 characters');
      if (store.get(PIN) && store.get(PIN) !== (oldPin ?? '').trim()) adminResult('wrong');
      store.set(PIN, newPin.trim());
    },
    async adminSetPassword(_c, pin, pw) {
      adminResult(store.get(PIN) === pin.trim() ? 'ok' : 'wrong');
      if (pw.trim().length < 4) throw new Error('The family password needs at least 4 characters');
      store.set(PW, pw.trim().toLowerCase());
    },
    async adminSetTreeName(_c, pin) {
      adminResult(store.get(PIN) === pin.trim() ? 'ok' : 'wrong');
      throw new Error('Renaming the tree is not available in demo mode.');
    },
    async adminDeletePerson(_c, pin, id) {
      adminResult(store.get(PIN) === pin.trim() ? 'ok' : 'wrong');
      const t = read();
      t.people = t.people.filter(p => p.id !== id);
      t.relationships = t.relationships.filter(r => r.from_id !== id && r.to_id !== id);
      t.memberships = t.memberships.filter(m => m.person_id !== id);
      write(t);
    },
    async adminRenameFamily(_c, pin, fid, name) {
      adminResult(store.get(PIN) === pin.trim() ? 'ok' : 'wrong');
      const t = read(); t.families = t.families.map(f => (f.id === fid ? { ...f, name: name.trim() } : f)); write(t);
    },
    async adminDeleteFamily(_c, pin, fid) {
      adminResult(store.get(PIN) === pin.trim() ? 'ok' : 'wrong');
      const t = read(); t.families = t.families.filter(f => f.id !== fid); t.memberships = t.memberships.filter(m => m.family_id !== fid); write(t);
    },
    async adminMergeFamilies(_c, pin, from, into) {
      adminResult(store.get(PIN) === pin.trim() ? 'ok' : 'wrong');
      const t = read();
      const moved = t.memberships.filter(m => m.family_id === from).map(m => ({ ...m, family_id: into }));
      t.memberships = [...t.memberships.filter(m => m.family_id !== from), ...moved]
        .filter((m, i, all) => all.findIndex(x => x.person_id === m.person_id && x.family_id === m.family_id) === i);
      t.families = t.families.filter(f => f.id !== from);
      write(t);
    },
    async mergePlaceholder(_c, ph, into) {
      if (!read().people.find(p => p.id === ph)?.placeholder) throw new Error('Only placeholders can be merged this way. Ask the admin to merge two real people.');
      mergeInto(into, ph);
    },
    async adminMergePeople(_c, pin, keep, remove) {
      adminResult(store.get(PIN) === pin.trim() ? 'ok' : 'wrong');
      mergeInto(keep, remove);
    },
    uploadPhoto: img =>
      new Promise(res => {
        const fr = new FileReader();
        fr.onload = () => res(fr.result as string);
        fr.readAsDataURL(img);
      }),
  };
}

function seed(): Tree {
  const mk = (id: string, full_name: string, age: number | null, country: string, region: string, bio = '', deceased = false): Person => ({
    id, full_name, age, birthday: null, country, region, bio, photo_url: null, deceased, created_at: new Date().toISOString(),
  });
  const people = [
    mk('g1', 'Grandpa Joseph', null, 'United States', 'Georgia', 'Retired teacher. Loved football and long stories.', true),
    mk('g2', 'Grandma Grace', 84, 'United States', 'Georgia', 'Matriarch. Makes the best Sunday dinner, no debate.'),
    mk('p1', 'Uncle David', 58, 'United States', 'Texas', 'Engineer in Houston.'),
    mk('p2', 'Aunt Sarah', 55, 'United Kingdom', 'London', 'Nurse, mother of two.'),
    mk('c1', 'Chris', 27, 'United States', 'Texas', 'Software developer. Ask me to fix your printer.'),
    mk('c2', 'Maya', 24, 'Canada', 'Ontario', 'Grad student studying public health.'),
    mk('p3', 'Aunt Linda', 56, 'United States', 'Texas', 'Married to David. Runs a bakery.'),
    mk('c3', 'Ben', 22, 'United States', 'Texas'),
    mk('p4', 'Uncle Mark', 57, 'United Kingdom', 'London'),
    mk('lp', 'Grandpa Walter', 82, 'United States', 'Ohio'),
    mk('ls', 'Uncle Frank', 52, 'United States', 'Ohio'),
    mk('lc', 'Cousin Jess', 25, 'United States', 'Ohio'),
    mk('x1', 'Robert Mills', 79, 'Jamaica', 'Kingston'),
    mk('x2', 'Helen Mills', 77, 'Jamaica', 'Kingston'),
    mk('x3', 'Tom Mills', 50, 'United States', 'Florida', 'Probably related to Grandma Grace? Still figuring it out.'),
    mk('z1', 'Cousin Ray', 40, 'Ghana', 'Accra', 'Not sure where I fit yet!'),
    // "we know we're cousins, but not how": Anayo & Nnamdi are brothers, Julia & Martin cousins
    mk('ue', 'Uncle Emeka Durugo', 60, 'Nigeria', 'Enugu'),
    mk('jd', 'Julia Durugo', 30, 'Nigeria', 'Lagos'),
    mk('ua', 'Uncle Anayo', 62, 'Nigeria', 'Enugu'),
    mk('nn', 'Uncle Nnamdi', 58, 'United Kingdom', 'London'),
    mk('mo', 'Martin Okoro', 33, 'Nigeria', 'Abuja'),
  ];
  const r = (from_id: string, to_id: string, type: RelType): Relationship => ({ id: `${from_id}-${to_id}-${type}`, from_id, to_id, type });
  const families: Family[] = [
    { id: 'f1', name: 'The Carter Family', invite_code: 'carter-demo' },
    { id: 'f2', name: 'The Bennett Family', invite_code: 'bennett-demo' },
    { id: 'f3', name: 'The Mills Family', invite_code: 'mills-demo' },
  ];
  const tag = (family_id: string, ...ids: string[]) => ids.map(person_id => ({ person_id, family_id }));
  return {
    people: people.sort((a, b) => a.full_name.localeCompare(b.full_name)),
    relationships: [
      r('g1', 'g2', 'spouse_of'),
      r('g1', 'p1', 'parent_of'), r('g2', 'p1', 'parent_of'),
      r('g1', 'p2', 'parent_of'), r('g2', 'p2', 'parent_of'),
      r('p1', 'c1', 'parent_of'),
      r('p2', 'c2', 'parent_of'),
      r('p1', 'p3', 'spouse_of'), r('p1', 'c3', 'parent_of'), r('p3', 'c3', 'parent_of'),
      r('p2', 'p4', 'spouse_of'), r('p4', 'c2', 'parent_of'),
      // Linda's side: her father and brother, and her brother's daughter
      r('lp', 'p3', 'parent_of'), r('lp', 'ls', 'parent_of'), r('ls', 'lc', 'parent_of'),
      r('x1', 'x2', 'spouse_of'), r('x1', 'x3', 'parent_of'), r('x2', 'x3', 'parent_of'),
      r('ue', 'jd', 'parent_of'), r('ua', 'mo', 'parent_of'), r('nn', 'ua', 'sibling_of'), r('jd', 'mo', 'cousin_of'),
    ],
    families,
    memberships: [
      ...tag('f1', 'g1', 'g2', 'p1', 'p2', 'c1', 'c2'),
      ...tag('f2', 'p3', 'lp', 'ls', 'lc'),
      // Linda married into the Carters, so her children are Carters
      { person_id: 'p3', family_id: 'f1', kind: 'married' as const },
      ...tag('f3', 'x1', 'x2', 'x3'),
    ],
  };
}

export const api: Api = url && key ? supabaseApi() : demoApi();

/** Shrink photos before upload so phones on slow data don't struggle. */
export async function resizeImage(file: File, max = 800): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise((res, rej) =>
    canvas.toBlob(b => (b ? res(b) : rej(new Error('Could not process image'))), 'image/jpeg', 0.85),
  );
}
