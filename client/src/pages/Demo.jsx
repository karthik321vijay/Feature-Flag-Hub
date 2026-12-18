import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../auth.jsx';
import { useToast } from '../components/Toast.jsx';
import BucketStrip from '../components/BucketStrip.jsx';
import { api } from '../api.js';
import { ErrorNote } from '../components/Feedback.jsx';

const FLAG = 'one-tap-reorder';
const USERS = [
  { id: 'user_1150', name: 'Ravi', email: 'ravi@gmail.com' },
  { id: 'user_1167', name: 'Priya', email: 'priya@gmail.com' },
  { id: 'user_1177', name: 'Ananya', email: 'ananya@outlook.com' },
  { id: 'user_5502', name: 'Karan', email: 'karan@gmail.com' },
  { id: 'user_2040', name: 'Meera', email: 'meera@yahoo.com' },
  { id: 'staff_01', name: 'Dev (QuickBite staff)', email: 'dev@quickbite.com' },
];
const ORDERS = [
  { id: '#10482', place: 'Spice Route', items: 'Paneer butter masala, 2 naan', total: '₹420' },
  { id: '#10391', place: 'Noodle Bar', items: 'Veg hakka noodles, spring rolls', total: '₹360' },
];

export default function Demo() {
  const { isAdmin } = useAuth();
  const toast = useToast();
  const timer = useRef(null);
  const [pct, setPct] = useState(0);
  const [env, setEnv] = useState('prod');
  const [selected, setSelected] = useState(USERS[0].id);
  const [results, setResults] = useState({});
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const f = await api.get(`/flags/${FLAG}`);
      setPct(f.flag.environments[env].rolloutPercentage);
      const entries = await Promise.all(USERS.map(async (u) => {
        const r = await api.post('/playground/evaluate', { flag: FLAG, environment: env, user: { id: u.id, email: u.email } });
        return [u.id, r];
      }));
      setResults(Object.fromEntries(entries));
    } catch (err) { setError(err); setResults({}); }
  }, [env]);

  useEffect(() => { load(); }, [load]);

  const changePct = (v) => {
    setPct(v);
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      try {
        await api.put(`/flags/${FLAG}/environments/${env}`, { enabled: true, rolloutPercentage: v });
        toast(`${env} rollout set to ${v}%`);
        await load();
      } catch (err) { setError(err); }
    }, 350);
  };

  const user = USERS.find((u) => u.id === selected);
  const mine = results[selected];

  return (
    <>
      <header className="page-head"><h1>QuickBite demo</h1></header>
      <p className="muted">
        A pretend food delivery app that asks FeatureFlag Hub whether to show the <code>{FLAG}</code> button.
        Drag the live rollout slider, or switch users, and watch the button appear.
      </p>
      <ErrorNote error={error} />
      {error?.status === 404 && <p className="note">Run <code>npm run seed</code> in the server folder to create the <code>{FLAG}</code> flag.</p>}

      <div className="toolbar">
        <label className="check">Environment
          <select value={env} onChange={(e) => setEnv(e.target.value)}>
            <option value="dev">dev</option><option value="staging">staging</option><option value="prod">prod</option>
          </select>
        </label>
        <button className="ghost" onClick={load}>Refresh</button>
      </div>

      <div className="demo-grid">
        <section className="panel phone" aria-label="QuickBite order history">
          <div className="phone-head">
            <span>QuickBite</span>
            <select value={selected} onChange={(e) => setSelected(e.target.value)} aria-label="Signed-in user">
              {USERS.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </div>
          <h2>Your orders, {user.name.split(' ')[0]}</h2>
          {ORDERS.map((o) => (
            <article key={o.id} className="order">
              <div><b>{o.place}</b> <span className="muted">{o.id}</span><p className="small muted">{o.items}</p></div>
              <div className="order-actions">
                <span>{o.total}</span>
                {mine?.enabled
                  ? <button key="new" className="primary pop">Reorder in one tap</button>
                  : <button className="ghost">View order</button>}
              </div>
            </article>
          ))}
          {mine && <p className="small muted">Flag says <b>{mine.enabled ? 'on' : 'off'}</b> for this user.</p>}
        </section>

        <section className="panel">
          {isAdmin && (
            <div className="live">
              <label className="slider">Live rollout for {env}: <b>{pct}%</b>
                <input type="range" min="0" max="100" value={pct} onChange={(e) => changePct(Number(e.target.value))} />
              </label>
              <BucketStrip percentage={pct} />
              <p className="muted small">Drag to change the real flag. The table updates by itself.</p>
            </div>
          )}
          <h2>Who gets the button</h2>
          <table className="table compact">
            <thead><tr><th>User</th><th>Bucket</th><th>Result</th></tr></thead>
            <tbody>
              {USERS.map((u) => {
                const r = results[u.id];
                return (
                  <tr key={u.id} className={u.id === selected ? 'sel' : ''}>
                    <td>{u.name}</td>
                    <td>{r ? (r.bucket ?? 'rule') : '…'}</td>
                    <td>{r ? <span className={`pill ${r.enabled ? 'on' : ''}`}>{r.enabled ? 'Gets the button' : 'Old flow'}</span> : '…'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="muted small">Refresh as often as you like: every user gets the same answer until you change the flag.</p>
        </section>
      </div>
    </>
  );
}
