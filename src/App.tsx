import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from './api';
import { AppCtx, go, ls } from './store';
import type { Tree } from './types';
import JoinScreen from './components/JoinScreen';
import Home from './components/Home';
import PersonPage from './components/PersonPage';
import PersonForm from './components/PersonForm';
import Directory from './components/Directory';
import Relate from './components/Relate';
import WholeTree from './components/WholeTree';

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
  const route = useHash();

  const join = useCallback(async (c: string) => {
    setError(null);
    try {
      const name = await api.checkCode(c);
      if (!name) { setError("That family code didn't work. Check the link you were sent."); setCode(null); ls.del('ft-code'); return; }
      ls.set('ft-code', c);
      setCode(c);
      setFamilyName(name);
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
  const byId = useMemo(() => new Map((tree?.people ?? []).map(p => [p.id, p])), [tree]);

  if (!code || !familyName || !tree) {
    return <JoinScreen loading={!!code && !error} error={error} onJoin={join} />;
  }

  const me = meId && byId.has(meId) ? meId : null;
  const [, section, id] = route.split('?')[0].split('/');

  let page;
  if (section === 'person' && id && byId.has(id)) page = <PersonPage id={id} key={id} />;
  else if (section === 'add') page = <PersonForm mode={id === 'me' ? 'self' : 'relative'} key={route} />;
  else if (section === 'edit' && id && byId.has(id)) page = <PersonForm mode="edit" editId={id} key={route} />;
  else if (section === 'people') page = <Directory />;
  else if (section === 'relate') page = <Relate />;
  else if (section === 'tree') page = <WholeTree />;
  else page = <Home />;

  return (
    <AppCtx.Provider value={{ code, familyName, tree, byId, meId: me, setMe, refresh }}>
      <header className="topbar">
        <a className="brand" href="#/">🌳 {familyName}</a>
        <nav>
          <a href="#/" className={!section ? 'on' : ''}>Home</a>
          <a href="#/tree" className={section === 'tree' ? 'on' : ''}>Full tree</a>
          <a href="#/people" className={section === 'people' ? 'on' : ''}>People</a>
          <a href="#/relate" className={section === 'relate' ? 'on' : ''}>Related?</a>
        </nav>
      </header>
      {api.demo && (
        <div className="demo-banner">Demo mode: data is saved only in this browser. Connect Supabase to share with family.</div>
      )}
      <main>{page}</main>
      <footer className="foot">
        <button className="linklike" onClick={() => { ls.del('ft-code'); setMe(null); setFamilyName(null); setCode(null); go('/'); }}>
          Leave this tree on this device
        </button>
      </footer>
    </AppCtx.Provider>
  );
}
