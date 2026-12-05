import { useState } from 'react';
import { useApp, go, familyCore, theFamily, callName } from '../store';
import Bi from './Bi';
import { TITLES } from '../igbo';
import { unsolvedLinks } from '../connect';
import MyFamily from './MyFamily';
import FamilySides from './FamilySides';
import Avatar from './Avatar';
import InviteBox from './InviteBox';

export default function Home() {
  const { tree, meId, byId, setMe, familyName, bloodKin } = useApp();
  const toSolve = unsolvedLinks(tree.relationships, bloodKin).length;
  const unnamed = tree.people.filter(p => p.placeholder).length;
  const [claiming, setClaiming] = useState(false);
  const [q, setQ] = useState('');
  const me = meId ? byId.get(meId) : null;

  if (me) {
    return (
      <>
        <div className="hello">
          <Bi text={TITLES.hello(callName(me.full_name))} after={' 👋'} />
          <div className="actions">
            <a className="btn primary" href="#/add">+ Add a relative</a>
            <a className="btn" href="#/tree">See the whole tree</a>
          </div>
        </div>
        {(toSolve > 0 || unnamed > 0) && (
          <a className="card solve-teaser" href="#/tree">
            🧩 {toSolve > 0 && <><b>{toSolve}</b> {toSolve === 1 ? 'connection' : 'connections'} to solve</>}{toSolve > 0 && unnamed > 0 && ' · '}
            {unnamed > 0 && <><b>{unnamed}</b> {unnamed === 1 ? 'ancestor' : 'ancestors'} not named yet</>}. Help fill in the tree →
          </a>
        )}
        <FamilySides id={me.id} />
        <MyFamily id={me.id} />
        <p className="muted center">{tree.people.length} people in {theFamily(familyName)} tree · tap anyone to explore their branch</p>
        <InviteBox />
      </>
    );
  }

  const matches = tree.people.filter(p => p.full_name.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
    <section className="card welcome">
      <Bi text={TITLES.welcome(familyCore(familyName))} />
      <Bi as="p" className="proverb" text={TITLES.proverb} />
      <p className="muted">
        {tree.people.length
          ? `${tree.people.length} relatives have been added so far. Add yourself, then connect to the people you know.`
          : 'No one has been added yet. Be the first!'}
      </p>
      <div className="actions">
        <button className="btn primary" onClick={() => go('/add/me')}>Add myself</button>
        {tree.people.length > 0 && <a className="btn" href="#/tree">Browse the whole tree</a>}
        {tree.people.length > 0 && <button className="btn" onClick={() => setClaiming(c => !c)}>A relative already added me</button>}
      </div>
      {claiming && (
        <div className="claim">
          <input placeholder="Search your name" value={q} onChange={e => setQ(e.target.value)} autoFocus />
          <ul className="list">
            {matches.map(p => (
              <li key={p.id}>
                <button className="row-btn" onClick={() => { setMe(p.id); go(`/edit/${p.id}`); }}>
                  <Avatar person={p} size={36} /> <span>{p.full_name}</span> <span className="muted">That's me →</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
    <InviteBox />
    </>
  );
}
