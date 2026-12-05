import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from './api';
import { AppCtx, SUPPORT_EMAIL, go, ls, session } from './store';
import FamilyPick from './components/FamilyPick';
import Admin from './components/Admin';
import { buildKinship } from './kinship';
import { withPlaceholderNames } from './names';
import { buildFamilies } from './families';
import type { Tree } from './types';
import JoinScreen from './components/JoinScreen';
import Home from './components/Home';
import PersonPage from './components/PersonPage';
import PersonForm from './components/PersonForm';
import Directory from './components/Directory';
import Relate from './components/Relate';
import WholeTree from './components/WholeTree';
import Families from './components/Families';
import FamilyTree from './components/FamilyTree';
import BulkAdd from './components/BulkAdd';

function useHash() {
  const [hash, setHash] = useState(window.location.hash.slice(1) || '/');
  useEffect(() => {
    const on = () => { setHash(window.location.hash.slice(1) || '/'); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return hash;
}

export default function App() {
  // A family code can arrive in the share link (?code=...) or be remembered from last time.
  const [code, setCode] = useState<string | null>(() => {
    const fromUrl = new URLSearchParams(window.location.search).get('code');
    return fromUrl ?? ls.get('ft-code');
  });
  const [familyName, setFamilyName] = useState<string | null>(null);
  const [tree, setTree] = useState<Tree | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [meId, setMeId] = useState<string | null>(() => ls.get('ft-me'));
  const [joinedFamilyId, setJoinedFamilyId] = useState<string | null>(() => ls.get('ft-family'));
  // '' = not asked yet on this device, 'skip' = skipped, otherwise a family id
  const [familyChoice, setFamilyChoice] = useState<string>(() => ls.get('ft-family-choice') ?? '');
  const [adminPin, setAdminPinState] = useState<string | null>(() => session.get('ft-admin-pin'));
  const setAdminPin = useCallback((pin: string | null) => {
    setAdminPinState(pin);
    pin ? session.set('ft-admin-pin', pin) : session.del('ft-admin-pin');
  }, []);
  const pickFamily = useCallback((choice: string) => {
    setFamilyChoice(choice); ls.set('ft-family-choice', choice);
    const id = choice === 'skip' ? null : choice;
    setJoinedFamilyId(id); id ? ls.set('ft-family', id) : ls.del('ft-family');
  }, []);
  const route = useHash();

  const join = useCallback(async (c: string) => {
    setError(null);
    try {
      const info = await api.join(c);
      if (!info) { setError("That password didn't work. Check the link you were sent, or ask a relative for the family password."); setCode(null); ls.del('ft-code'); return; }
      ls.set('ft-code', c);
      setCode(c);
      setFamilyName(info.tree_name);
      setTree(await api.load(c));
      // tidy the code out of the address bar once remembered
      if (window.location.search) history.replaceState(null, '', window.location.pathname + window.location.hash);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => { if (code && !familyName) join(code); }, [code, familyName, join]);

  const refresh = useCallback(async () => { if (code) setTree(await api.load(code)); }, [code]);
  const setMe = useCallback((id: string | null) => {
    setMeId(id);
    id ? ls.set('ft-me', id) : ls.del('ft-me');
  }, []);
  // placeholders get live, descriptive names ("Parent of Cyriacus"); everything below uses this view
  const view = useMemo(() => (tree ? withPlaceholderNames(tree) : null), [tree]);
  const byId = useMemo(() => new Map((view?.people ?? []).map(p => [p.id, p])), [view]);
  const kinship = useMemo(() => buildKinship(view?.relationships ?? []), [view]);
  const kin = kinship.kin, bloodKin = kinship.blood;
  const familyHelpers = useMemo(() => buildFamilies(view ?? { people: [], relationships: [], families: [], memberships: [] }), [view]);

  if (!code || !familyName || !tree || !view) {
    return <JoinScreen loading={!!code && !error} error={error} onJoin={join} />;
  }

  const me = meId && byId.has(meId) ? meId : null;
  const ctxValue = {
    code, familyName, tree: view, byId, meId: me, setMe, refresh, kin, bloodKin, adminPin, setAdminPin,
    joinedFamilyId: joinedFamilyId && view.families.some(f => f.id === joinedFamilyId) ? joinedFamilyId : null,
    chooseFamily: () => pickFamily(''), ...familyHelpers,
  };

  // First visit on this device: "Which family are you from?" (people already linked to a profile skip it)
  if (!familyChoice && !me) {
    return <AppCtx.Provider value={ctxValue}><FamilyPick onDone={pickFamily} /></AppCtx.Provider>;
  }
  const [, section, id] = route.split('?')[0].split('/');

  let page;
  if (section === 'person' && id && byId.has(id)) page = <PersonPage id={id} key={id} />;
  else if (section === 'add') page = <PersonForm mode={id === 'me' ? 'self' : 'relative'} key={route} />;
  else if (section === 'edit' && id && byId.has(id)) page = <PersonForm mode="edit" editId={id} key={route} />;
  else if (section === 'people') page = <Directory />;
  else if (section === 'relate') page = <Relate />;
  else if (section === 'tree') page = <WholeTree />;
  else if (section === 'families') page = <Families />;
  else if (section === 'family' && id && view.families.some(f => f.id === id)) page = <FamilyTree id={id} key={id} />;
  else if (section === 'bulk') page = <BulkAdd />;
  else if (section === 'admin') page = <Admin />;
  else page = <Home />;

  return (
    <AppCtx.Provider value={ctxValue}>
      <header className="topbar">
        <a className="brand" href="#/">🌳 {familyName}</a>
        <nav>
          <a href="#/" className={!section ? 'on' : ''}>Home</a>
          <a href="#/tree" className={section === 'tree' || section === 'family' ? 'on' : ''}>Tree</a>
          <a href="#/people" className={section === 'people' ? 'on' : ''}>People</a>
          <a href="#/families" className={section === 'families' ? 'on' : ''}>Families</a>
          <a href="#/relate" className={section === 'relate' ? 'on' : ''}>Related?</a>
        </nav>
      </header>
      {api.demo && (
        <div className="demo-banner">Demo mode: data is saved only in this browser. Connect Supabase to share with family.</div>
      )}
      <main>{page}</main>
      <footer className="foot">
        <a href={`mailto:${SUPPORT_EMAIL}`} className="foot-link">Questions? {SUPPORT_EMAIL}</a>
        <a href="#/admin" className="foot-link">{adminPin ? '🔓 Admin' : 'Admin'}</a>
        <button className="linklike" onClick={() => { ls.del('ft-code'); ls.del('ft-family'); ls.del('ft-family-choice'); setFamilyChoice(''); setJoinedFamilyId(null); setAdminPin(null); setMe(null); setFamilyName(null); setCode(null); go('/'); }}>
          Leave this tree on this device
        </button>
      </footer>
    </AppCtx.Provider>
  );
}
