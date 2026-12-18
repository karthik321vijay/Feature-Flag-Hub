import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { ErrorNote } from '../components/Feedback.jsx';
import { useToast } from '../components/Toast.jsx';

export default function ApiKeys() {
  const { isAdmin } = useAuth();
  const toast = useToast();
  const [keys, setKeys] = useState(null);
  const [form, setForm] = useState({ name: '', environment: 'dev' });
  const [created, setCreated] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(() => api.get('/keys').then((d) => setKeys(d.data)).catch(setError), []);
  useEffect(() => { load(); }, [load]);

  const create = async (e) => {
    e.preventDefault(); setError(null);
    try {
      setCreated(await api.post('/keys', form));
      toast('API key created');
      setForm({ ...form, name: '' });
      load();
    } catch (err) { setError(err); }
  };

  const revoke = async (id) => {
    setError(null);
    try { await api.del(`/keys/${id}`); toast('Key revoked', 'warn'); load(); } catch (err) { setError(err); }
  };

  return (
    <>
      <header className="page-head"><h1>API keys</h1></header>
      <p className="muted">Client apps send a key in the <code>x-api-key</code> header. Each key works for one environment.</p>

      {isAdmin && (
        <form className="panel form-grid" onSubmit={create}>
          <label>Key name<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="QuickBite web app" required /></label>
          <label>Environment
            <select value={form.environment} onChange={(e) => setForm({ ...form, environment: e.target.value })}>
              <option value="dev">dev</option><option value="staging">staging</option><option value="prod">prod</option>
            </select>
          </label>
          <div className="row"><button className="primary">Create key</button></div>
        </form>
      )}

      {created && (
        <div className="note ok">
          <p><b>Copy this key now.</b> It will not be shown again.</p>
          <code className="secret">{created.key}</code>
          <button className="ghost" onClick={() => { navigator.clipboard?.writeText(created.key); toast('Key copied'); }}>Copy key</button>
        </div>
      )}
      <ErrorNote error={error} />

      {keys && keys.length === 0 && <div className="empty"><p>No API keys yet.</p></div>}
      {keys && keys.length > 0 && (
        <table className="table">
          <thead><tr><th>Name</th><th>Environment</th><th>Key</th><th>Last used</th><th>Status</th><th /></tr></thead>
          <tbody>
            {keys.map((k) => (
              <tr key={k._id} className={k.revoked ? 'dim' : ''}>
                <td>{k.name}</td>
                <td>{k.environment}</td>
                <td><code>{k.prefix}…</code></td>
                <td>{k.lastUsedAt ? new Date(k.lastUsedAt).toLocaleString() : 'Never'}</td>
                <td>{k.revoked ? 'Revoked' : 'Active'}</td>
                <td>{isAdmin && !k.revoked && <button className="ghost" onClick={() => revoke(k._id)}>Revoke</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
