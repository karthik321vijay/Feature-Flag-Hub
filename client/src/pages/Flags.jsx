import { useCallback, useEffect, useRef, useState } from 'react';
import { useToast } from '../components/Toast.jsx';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { ErrorNote, Pager } from '../components/Feedback.jsx';
import BucketStrip from '../components/BucketStrip.jsx';

const ENVS = ['dev', 'staging', 'prod'];

function EnvState({ env, cfg, killed }) {
  let label = 'Off';
  let cls = 'off';
  if (killed) { label = 'Killed'; cls = 'killed'; }
  else if (cfg.enabled) { label = `${cfg.rolloutPercentage}%`; cls = 'on'; }
  return <span className={`pill ${cls}`}><b>{env}</b> {label}</span>;
}

function Summary() {
  const [s, setS] = useState(null);
  useEffect(() => { api.get('/stats/summary').then(setS).catch(() => {}); }, []);
  if (!s) return null;
  const max = Math.max(1, ...s.evaluationsLast7Days.map((d) => d.enabled + d.disabled));
  const total = s.evaluationsLast7Days.reduce((n, d) => n + d.enabled + d.disabled, 0);
  return (
    <section className="summary">
      <div><span className="big">{s.flags.active}</span> active flags</div>
      <div><span className="big">{s.flags.killed}</span> killed</div>
      <div><span className="big">{s.activeApiKeys}</span> active API keys</div>
      <div className="spark">
        <span className="big">{total}</span> evaluations in 7 days
        <div className="bars" aria-hidden="true">
          {s.evaluationsLast7Days.map((d) => (
            <span key={d.day} title={`${d.day}: ${d.enabled} on, ${d.disabled} off`}
              style={{ height: `${Math.max(8, ((d.enabled + d.disabled) / max) * 100)}%` }} />
          ))}
        </div>
      </div>
    </section>
  );
}

export default function Flags() {
  const { isAdmin } = useAuth();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [search, setSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [page, setPage] = useState(1);
  const [error, setError] = useState(null);
  const [importError, setImportError] = useState(null);
  const [exportBusy, setExportBusy] = useState(false);
  const [importBusy, setImportBusy] = useState(false);
  const [form, setForm] = useState(null); // null = closed
  const [formError, setFormError] = useState(null);
  const importInput = useRef(null);

  const load = useCallback(() => {
    const q = new URLSearchParams({ page, limit: 10, archived: showArchived ? 'true' : 'false' });
    if (search) q.set('search', search);
    api.get(`/flags?${q}`).then(setData).catch(setError);
  }, [page, search, showArchived]);

  useEffect(() => {
    const t = setTimeout(load, 200); // debounce typing in the search box
    return () => clearTimeout(t);
  }, [load]);

  const create = async (e) => {
    e.preventDefault();
    setFormError(null);
    try {
      await api.post('/flags', form);
      toast(`Flag ${form.key} created`);
      setForm(null);
      load();
    } catch (err) { setFormError(err); }
  };

  const exportFlags = async () => {
    setError(null);
    setExportBusy(true);
    try {
      const data = await api.get('/flags/export');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `feature-flags-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
      toast(`${data.flags.length} flags exported`);
    } catch (err) { setError(err); } finally { setExportBusy(false); }
  };

  const importFlags = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setImportError(null);
    setImportBusy(true);
    try {
      const content = JSON.parse(await file.text());
      const result = await api.post('/flags/import', content);
      toast(`${result.imported} flags imported; ${result.skipped} skipped`);
      load();
    } catch (err) {
      setImportError(err instanceof SyntaxError ? new Error('The selected file is not valid JSON.') : err);
    } finally { setImportBusy(false); }
  };

  return (
    <>
      <header className="page-head">
        <h1>Flags</h1>
        <div className="row">
          <button className="ghost" disabled={exportBusy} onClick={exportFlags}>{exportBusy ? 'Exporting…' : 'Export JSON'}</button>
          {isAdmin && (
            <>
              <input ref={importInput} type="file" accept=".json,application/json" hidden onChange={importFlags} />
              <button className="ghost" disabled={importBusy} onClick={() => importInput.current?.click()}>{importBusy ? 'Importing…' : 'Import JSON'}</button>
              <button className="primary" onClick={() => setForm({ key: '', name: '', description: '' })}>New flag</button>
            </>
          )}
        </div>
      </header>

      <Summary />
      <ErrorNote error={importError} />

      {form && (
        <form className="panel form-grid" onSubmit={create}>
          <label>Flag key
            <input value={form.key} onChange={(e) => setForm({ ...form, key: e.target.value })} placeholder="new-checkout" required />
            <span className="muted small">Lowercase letters, numbers, - or _. Your code uses this key.</span>
          </label>
          <label>Name
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="New checkout flow" required />
          </label>
          <label className="wide">Description
            <input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </label>
          <ErrorNote error={formError} />
          <div className="row">
            <button className="primary">Create flag</button>
            <button type="button" className="ghost" onClick={() => setForm(null)}>Cancel</button>
          </div>
        </form>
      )}

      <div className="toolbar">
        <input type="search" placeholder="Search by key or name" value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }} aria-label="Search flags" />
        <label className="check">
          <input type="checkbox" checked={showArchived} onChange={(e) => { setShowArchived(e.target.checked); setPage(1); }} />
          Show archived
        </label>
      </div>

      <ErrorNote error={error} />
      {!data && !error && <p className="muted">Loading flags…</p>}
      {data && data.data.length === 0 && (
        <div className="empty">
          <p>{search ? `No flags match "${search}".` : showArchived ? 'No archived flags.' : 'No flags yet.'}</p>
          {isAdmin && !search && !showArchived && <p className="muted">Create your first flag to start rolling out features.</p>}
        </div>
      )}
      <ul className="flag-list">
        {data?.data.map((f) => (
          <li key={f._id} className="panel flag-row">
            <div className="flag-main">
              <Link to={`/flags/${f.key}`} className="flag-name">{f.name}</Link>
              <code>{f.key}</code>
              {f.description && <p className="muted small">{f.description}</p>}
            </div>
            <div className="flag-envs">
              {ENVS.map((e) => <EnvState key={e} env={e} cfg={f.environments[e]} killed={f.killed} />)}
            </div>
            <BucketStrip percentage={f.killed ? 0 : f.environments.prod.enabled ? f.environments.prod.rolloutPercentage : 0} compact />
          </li>
        ))}
      </ul>
      {data && <Pager page={data.page} pages={data.pages} onChange={setPage} />}
    </>
  );
}
