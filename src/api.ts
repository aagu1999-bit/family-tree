import { createClient } from '@supabase/supabase-js';
import type { Person, PersonInput, RelType, Relationship, Tree } from './types';

export interface Api {
  demo: boolean;
  setupStatus(): Promise<'new' | 'ready'>;
  setup(familyName: string, code: string): Promise<void>;
  checkCode(code: string): Promise<string | null>;
  load(code: string): Promise<Tree>;
  savePerson(code: string, p: PersonInput): Promise<string>;
  deletePerson(code: string, id: string): Promise<void>;
  addRelationship(code: string, from: string, to: string, type: RelType): Promise<void>;
  deleteRelationship(code: string, id: string): Promise<void>;
  uploadPhoto(img: Blob): Promise<string>;
}

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

function supabaseApi(): Api {
  const sb = createClient(url!, key!);
  const rpc = async <T>(fn: string, args: Record<string, unknown>): Promise<T> => {
    const { data, error } = await sb.rpc(fn, args);
    if (error) throw new Error(error.message);
    return data as T;
  };
  return {
    demo: false,
    setupStatus: () => rpc<'new' | 'ready'>('ft_setup_status', {}),
    setup: (familyName, code) => rpc('ft_setup', { p_name: familyName, p_code: code }),
    checkCode: code => rpc<string | null>('ft_check_code', { p_code: code }),
    async load(code) {
      const [people, relationships] = await Promise.all([
        rpc<Person[]>('ft_list_people', { p_code: code }),
        rpc<Relationship[]>('ft_list_relationships', { p_code: code }),
      ]);
      return { people, relationships };
    },
    savePerson: (code, p) => rpc<string>('ft_save_person', { p_code: code, p }),
    deletePerson: (code, id) => rpc('ft_delete_person', { p_code: code, p_id: id }),
    addRelationship: (code, from, to, type) =>
      rpc('ft_add_relationship', { p_code: code, p_from: from, p_to: to, p_type: type }),
    deleteRelationship: (code, id) => rpc('ft_delete_relationship', { p_code: code, p_id: id }),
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
  const KEY = 'ft-demo-tree';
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
  return {
    demo: true,
    setupStatus: async () => 'ready',
    setup: async () => {},
    checkCode: async code => (code.trim().toLowerCase() === 'demo' ? 'Demo Family' : null),
    load: async () => read(),
    async savePerson(_c, p) {
      const t = read();
      if (p.id) {
        t.people = t.people.map(x => (x.id === p.id ? { ...x, ...p, id: x.id } : x));
      } else {
        const id = crypto.randomUUID();
        t.people.push({ ...p, id, created_at: new Date().toISOString() });
        p = { ...p, id };
      }
      t.people.sort((a, b) => a.full_name.localeCompare(b.full_name));
      write(t);
      return p.id!;
    },
    async deletePerson(_c, id) {
      const t = read();
      t.people = t.people.filter(p => p.id !== id);
      t.relationships = t.relationships.filter(r => r.from_id !== id && r.to_id !== id);
      write(t);
    },
    async addRelationship(_c, from, to, type) {
      const t = read();
      if (['spouse_of', 'sibling_of', 'cousin_of'].includes(type) && from > to) [from, to] = [to, from];
      if (!t.relationships.some(r => r.from_id === from && r.to_id === to && r.type === type))
        t.relationships.push({ id: crypto.randomUUID(), from_id: from, to_id: to, type });
      write(t);
    },
    async deleteRelationship(_c, id) {
      const t = read();
      t.relationships = t.relationships.filter(r => r.id !== id);
      write(t);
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
    mk('x1', 'Robert Mills', 79, 'Jamaica', 'Kingston'),
    mk('x2', 'Helen Mills', 77, 'Jamaica', 'Kingston'),
    mk('x3', 'Tom Mills', 50, 'United States', 'Florida', 'Probably related to Grandma Grace? Still figuring it out.'),
    mk('z1', 'Cousin Ray', 40, 'Ghana', 'Accra', 'Not sure where I fit yet!'),
  ];
  const r = (from_id: string, to_id: string, type: RelType): Relationship => ({ id: `${from_id}-${to_id}-${type}`, from_id, to_id, type });
  return {
    people: people.sort((a, b) => a.full_name.localeCompare(b.full_name)),
    relationships: [
      r('g1', 'g2', 'spouse_of'),
      r('g1', 'p1', 'parent_of'), r('g2', 'p1', 'parent_of'),
      r('g1', 'p2', 'parent_of'), r('g2', 'p2', 'parent_of'),
      r('p1', 'c1', 'parent_of'),
      r('p2', 'c2', 'parent_of'),
      r('c1', 'c2', 'cousin_of'),
      r('p1', 'p3', 'spouse_of'), r('p1', 'c3', 'parent_of'), r('p3', 'c3', 'parent_of'),
      r('p2', 'p4', 'spouse_of'), r('p4', 'c2', 'parent_of'),
      r('x1', 'x2', 'spouse_of'), r('x1', 'x3', 'parent_of'), r('x2', 'x3', 'parent_of'),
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
