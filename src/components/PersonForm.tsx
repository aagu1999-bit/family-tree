import { useMemo, useState } from 'react';
import { api, resizeImage } from '../api';
import { COUNTRIES } from '../countries';
import { findSimilar, toEdge } from '../relationships';
import { go, useApp } from '../store';
import type { PersonInput } from '../types';
import Avatar from './Avatar';
import FamilyPicker from './FamilyPicker';
import { PersonSelect, RelSelect, type Link } from './RelationPicker';

type Mode = 'self' | 'relative' | 'edit';

function ageFrom(birthday: string): number | null {
  if (!birthday) return null;
  const b = new Date(birthday + 'T00:00:00'), now = new Date();
  let a = now.getFullYear() - b.getFullYear();
  if (now < new Date(now.getFullYear(), b.getMonth(), b.getDate())) a--;
  return a >= 0 && a <= 130 ? a : null;
}

export default function PersonForm({ mode, editId }: { mode: Mode; editId?: string }) {
  const { code, tree, byId, meId, setMe, refresh, familiesOf, marriedTicked, joinedFamilyId } = useApp();
  const existing = editId ? byId.get(editId) : undefined;
  const isSelf = mode === 'self' || (mode === 'edit' && editId === meId);

  const [f, setF] = useState({
    full_name: existing?.placeholder ? '' : existing?.full_name ?? '',
    age: existing?.age?.toString() ?? '',
    birthday: existing?.birthday ?? '',
    country: existing?.country ?? '',
    region: existing?.region ?? '',
    bio: existing?.bio ?? '',
    deceased: existing?.deceased ?? false,
  });
  const [photoUrl, setPhotoUrl] = useState(existing?.photo_url ?? null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [links, setLinks] = useState<Link[]>([{ personId: mode === 'relative' && meId ? meId : '', rel: '' }]);
  const [families, setFamilies] = useState<string[]>(() =>
    existing ? familiesOf(existing.id).map(f => f.id) : joinedFamilyId ? [joinedFamilyId] : []);
  const [married, setMarried] = useState<string[]>(() => (existing ? marriedTicked(existing.id) : []));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF(s => ({ ...s, [k]: v }));
  const similar = useMemo(
    () => (mode === 'self' ? findSimilar(f.full_name, tree.people) : []),
    [mode, f.full_name, tree.people],
  );
  const ageRequired = isSelf && !f.birthday;

  const pickPhoto = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) return setErr('Please choose an image file.');
    setPhotoFile(file);
    setPreview(URL.createObjectURL(file));
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    const age = f.birthday ? ageFrom(f.birthday) : f.age ? parseInt(f.age, 10) : null;
    if (!f.full_name.trim()) return setErr('Please enter a name.');
    if (ageRequired && (age === null || isNaN(age))) return setErr('Please enter an age (or a birthday).');
    if (isSelf && !f.country) return setErr('Please choose the country you live in.');
    const partial = links.filter(l => !!l.personId !== !!l.rel);
    if (partial.length) return setErr('Each connection needs both a person and a relationship (or clear the row).');

    setBusy(true);
    try {
      let photo_url = photoUrl;
      if (photoFile) photo_url = await api.uploadPhoto(await resizeImage(photoFile));
      const input: PersonInput = {
        id: existing?.id,
        full_name: f.full_name.trim(),
        age: age !== null && !isNaN(age) ? age : null,
        birthday: f.birthday || null,
        country: f.country || null,
        region: f.region.trim() || null,
        bio: f.bio.trim() || null,
        photo_url,
        deceased: isSelf ? false : f.deceased,
        placeholder: false,
      };
      const id = await api.savePerson(code, input);
      const key = (ids: string[], m: string[]) => ids.map(x => x + (m.includes(x) ? ':m' : '')).sort().join();
      const before = existing ? key(familiesOf(existing.id).map(f => f.id), marriedTicked(existing.id)) : '';
      if (key(families, married) !== before) await api.setPersonFamilies(code, id, families, married);
      for (const l of links) {
        if (!l.personId || !l.rel) continue;
        // self:     "<selected> is my <rel>"            -> selected relative to the new person
        // relative: "this person is <selected>'s <rel>" -> new person relative to selected
        const e = mode === 'self' ? toEdge(id, l.personId, l.rel) : toEdge(l.personId, id, l.rel);
        await api.addRelationship(code, e.from, e.to, e.type);
      }
      if (mode === 'self') setMe(id);
      await refresh();
      go(`/person/${id}`);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  const title = mode === 'self' ? 'Add yourself' : mode === 'relative' ? 'Add a relative' : existing?.placeholder ? 'Name this person' : `Edit ${existing?.full_name}`;
  const shown = preview ?? photoUrl;

  return (
    <form className="card form" onSubmit={submit}>
      <h2>{title}</h2>
      {mode === 'relative' && <p className="muted">For someone who isn't on here yet, like a grandparent who has passed or a child too young to fill it in.</p>}

      <div className="photo-row">
        {shown ? <img className="avatar" src={shown} alt="" style={{ width: 88, height: 88 }} />
          : existing ? <Avatar person={existing} size={88} /> : <span className="avatar placeholder" style={{ width: 88, height: 88 }}>📷</span>}
        <div>
          <label className="btn small">
            {shown ? 'Change photo' : 'Add a photo'}
            <input type="file" accept="image/*" hidden onChange={e => pickPhoto(e.target.files?.[0])} />
          </label>
          {shown && <button type="button" className="linklike" onClick={() => { setPhotoFile(null); setPreview(null); setPhotoUrl(null); }}>Remove</button>}
          <div className="hint">Optional</div>
        </div>
      </div>

      <label>Full name <span className="req">*</span>
        <input value={f.full_name} onChange={e => set('full_name', e.target.value)} placeholder="e.g. Grace Johnson" autoComplete="name" />
      </label>

      {similar.length > 0 && (
        <div className="notice">
          <b>Already in the tree?</b> A relative may have added you:
          {similar.map(p => (
            <button type="button" key={p.id} className="row-btn" onClick={() => { setMe(p.id); go(`/edit/${p.id}`); }}>
              <Avatar person={p} size={32} /> {p.full_name} <span className="muted">That's me →</span>
            </button>
          ))}
        </div>
      )}

      <div className="two">
        <label>Age {ageRequired && <span className="req">*</span>}
          <input type="number" inputMode="numeric" min={0} max={130}
            value={f.birthday ? ageFrom(f.birthday) ?? '' : f.age} disabled={!!f.birthday}
            onChange={e => set('age', e.target.value)} />
        </label>
        <label>Birthday <span className="opt">optional</span>
          <input type="date" value={f.birthday} max={new Date().toISOString().slice(0, 10)} onChange={e => set('birthday', e.target.value)} />
        </label>
      </div>

      <div className="two">
        <label>Country {isSelf && <span className="req">*</span>}
          <select value={f.country} onChange={e => set('country', e.target.value)}>
            <option value="">Choose…</option>
            {COUNTRIES.map(c => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label>State / region
          <input value={f.region} onChange={e => set('region', e.target.value)} placeholder="e.g. Texas, Lagos, Ontario" />
        </label>
      </div>

      <label>About {isSelf ? 'you' : 'them'} <span className="opt">optional</span>
        <textarea rows={4} maxLength={2000} value={f.bio} onChange={e => set('bio', e.target.value)}
          placeholder={isSelf ? 'What do you do, where did you grow up, what should family know about you?' : 'A few words about them'} />
      </label>

      <fieldset>
        <legend>Family name{isSelf ? 's you belong to' : ''} <span className="opt">optional</span></legend>
        <FamilyPicker value={families} onChange={setFamilies} married={married} onMarried={setMarried} personId={existing?.id} />
        <p className="hint">Pick the family {isSelf ? 'you were' : 'they were'} born into, and any {isSelf ? 'you' : 'they'} married into. Children can be left blank: they take their parents' families.</p>
      </fieldset>

      {!isSelf && (
        <label className="check"><input type="checkbox" checked={f.deceased} onChange={e => set('deceased', e.target.checked)} /> Has passed away</label>
      )}

      {mode !== 'edit' && tree.people.length > 0 && (
        <fieldset>
          <legend>{mode === 'self' ? 'How are you connected to people already in the tree?' : 'How is this person connected?'}</legend>
          {links.map((l, i) => {
            const upd = (patch: Partial<Link>) => setLinks(ls => ls.map((x, j) => (j === i ? { ...x, ...patch } : x)));
            return (
              <div className="link-row" key={i}>
                {mode === 'self' ? (
                  <>
                    <PersonSelect value={l.personId} onChange={v => upd({ personId: v })} people={tree.people} />
                    <span className="link-word">is my</span>
                    <RelSelect value={l.rel} onChange={v => upd({ rel: v })} />
                  </>
                ) : (
                  <>
                    <span className="link-word">This person is</span>
                    <PersonSelect value={l.personId} onChange={v => upd({ personId: v })} people={tree.people} placeholder="whose…" />
                    <span className="link-word">'s</span>
                    <RelSelect value={l.rel} onChange={v => upd({ rel: v })} />
                  </>
                )}
                {links.length > 1 && <button type="button" className="icon-btn" aria-label="Remove row" onClick={() => setLinks(ls => ls.filter((_, j) => j !== i))}>×</button>}
              </div>
            );
          })}
          <button type="button" className="linklike" onClick={() => setLinks(ls => [...ls, { personId: '', rel: '' }])}>+ Add another connection</button>
          <p className="hint">You only need one or two. Linking parents is the most useful: grandparents and siblings then show up automatically.</p>
        </fieldset>
      )}

      {err && <p className="error">{err}</p>}
      <div className="actions">
        <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        <button type="button" className="btn" onClick={() => history.back()}>Cancel</button>
      </div>
    </form>
  );
}
