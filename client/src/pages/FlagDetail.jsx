import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import BucketStrip from '../components/BucketStrip.jsx';
import { ErrorNote } from '../components/Feedback.jsx';
import { useToast } from '../components/Toast.jsx';

const ENVS = ['dev', 'staging', 'prod'];
const OPERATORS = [
  ['equals', 'equals'], ['not_equals', 'does not equal'], ['contains', 'contains'],
  ['starts_with', 'starts with'], ['ends_with', 'ends with'], ['in', 'is one of (comma separated)'],
];

function ClientUsage({ flagKey }) {
  const toast = useToast();
  const [environment, setEnvironment] = useState('dev');
  const [apiKey, setApiKey] = useState('');
  const [apiUrl, setApiUrl] = useState('http://localhost:5000');
  const endpoint = `${apiUrl.trim().replace(/\/+$/, '')}/api/evaluate`;
  const payload = { flag: flagKey, environment, user: { id: 'user-123' } };
  const curlExample = `curl -X POST "${endpoint}" \\
  -H "x-api-key: ${apiKey || 'YOUR_API_KEY'}" \\
  -H "Content-Type: application/json" \\
  -d '${JSON.stringify(payload)}'`;
  const javascriptExample = `const endpoint = ${JSON.stringify(endpoint)};
const apiKey = ${JSON.stringify(apiKey || 'YOUR_API_KEY')};
const payload = ${JSON.stringify(payload, null, 2)};

const response = await fetch(endpoint, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'x-api-key': apiKey,
  },
  body: JSON.stringify(payload),
});

if (!response.ok) throw new Error(\`Evaluation failed: \${response.status}\`);
const result = await response.json();
console.log(result.enabled);`;

  const copy = async (label, text) => {
    try {
      if (!navigator.clipboard) throw new Error('Clipboard access is unavailable in this browser.');
      await navigator.clipboard.writeText(text);
      toast(`${label} copied`);
    } catch (err) {
      toast(err.message || 'Could not copy to clipboard', 'warn');
    }
  };

  return (
    <section className="panel client-usage">
      <div className="page-head tight">
        <h2>Use this flag in your app</h2>
        <code>{flagKey}</code>
      </div>
      <p className="muted small">Add an API key for the selected environment. Keys are shown only once when created.</p>
      <div className="usage-settings">
        <label>Environment
          <select value={environment} onChange={(e) => setEnvironment(e.target.value)}>
            {ENVS.map((env) => <option key={env} value={env}>{env}</option>)}
          </select>
        </label>
        <label>API key
          <input type="password" autoComplete="off" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder="Paste your environment API key" />
        </label>
        <label>API base URL
          <input value={apiUrl} onChange={(e) => setApiUrl(e.target.value)} placeholder="http://localhost:5000" />
        </label>
      </div>
      <p className="muted small">Use an API key created for <b>{environment}</b>. The key is included in the snippets, but is not saved by the dashboard.</p>
      <div className="usage-examples">
        <div>
          <div className="usage-example-head"><h3>cURL</h3><button className="ghost" type="button" disabled={!apiKey.trim() || !apiUrl.trim()} onClick={() => copy('cURL example', curlExample)}>Copy</button></div>
          <pre><code>{curlExample}</code></pre>
        </div>
        <div>
          <div className="usage-example-head"><h3>JavaScript</h3><button className="ghost" type="button" disabled={!apiKey.trim() || !apiUrl.trim()} onClick={() => copy('JavaScript example', javascriptExample)}>Copy</button></div>
          <pre><code>{javascriptExample}</code></pre>
        </div>
      </div>
    </section>
  );
}

const toDraft = (cfg) => ({
  enabled: cfg.enabled,
  rolloutPercentage: cfg.rolloutPercentage,
  rules: cfg.rules.map((r) => ({ ...r, value: Array.isArray(r.value) ? r.value.join(', ') : r.value })),
});

function toPayload(draft) {
  return {
    enabled: draft.enabled,
    rolloutPercentage: Number(draft.rolloutPercentage),
    rules: draft.rules.map((r) => ({
      attribute: r.attribute,
      operator: r.operator,
      value: r.operator === 'in' ? String(r.value).split(',').map((v) => v.trim()).filter(Boolean) : String(r.value),
    })),
  };
}

function EnvEditor({ flag, env, canEdit, onSaved }) {
  const toast = useToast();
  const [draft, setDraft] = useState(() => toDraft(flag.environments[env]));
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { setDraft(toDraft(flag.environments[env])); }, [flag, env]);

  const dirty = JSON.stringify(draft) !== JSON.stringify(toDraft(flag.environments[env]));
  const change = (patch) => setDraft({ ...draft, ...patch });
  const setRule = (i, patch) => change({ rules: draft.rules.map((r, j) => (j === i ? { ...r, ...patch } : r)) });

  const save = async () => {
    setBusy(true); setError(null);
    try {
      const d = await api.put(`/flags/${flag.key}/environments/${env}`, toPayload(draft));
      onSaved(d.flag);
      toast(`${env} saved`);
    } catch (err) { setError(err); } finally { setBusy(false); }
  };

  return (
    <section className={`panel env ${dirty ? 'dirty' : ''} ${draft.enabled ? 'is-on' : ''}`}>
      <div className="env-head">
        <h2>{env}</h2>
        <label className="switch">
          <input type="checkbox" checked={draft.enabled} disabled={!canEdit} onChange={(e) => change({ enabled: e.target.checked })} />
          <span>{draft.enabled ? 'On' : 'Off'}</span>
        </label>
      </div>

      <label className="slider">
        Roll out to <b>{draft.rolloutPercentage}%</b> of users
        <input type="range" min="0" max="100" value={draft.rolloutPercentage} disabled={!canEdit}
          onChange={(e) => change({ rolloutPercentage: Number(e.target.value) })} />
      </label>
      <BucketStrip percentage={draft.enabled ? draft.rolloutPercentage : 0} />
      <p className="muted small">Each cell is one bucket. A user lands in the same bucket every time, so raising the percentage only adds users.</p>

      <h3>Always on for</h3>
      {draft.rules.length === 0 && <p className="muted small">No targeting rules. Only the rollout percentage applies.</p>}
      {draft.rules.map((r, i) => (
        <div className="rule" key={i}>
          <input value={r.attribute} disabled={!canEdit} placeholder="email" aria-label="Attribute" onChange={(e) => setRule(i, { attribute: e.target.value })} />
          <select value={r.operator} disabled={!canEdit} aria-label="Operator" onChange={(e) => setRule(i, { operator: e.target.value })}>
            {OPERATORS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <input value={r.value} disabled={!canEdit} placeholder="@company.com" aria-label="Value" onChange={(e) => setRule(i, { value: e.target.value })} />
          {canEdit && <button className="ghost" onClick={() => change({ rules: draft.rules.filter((_, j) => j !== i) })}>Remove</button>}
        </div>
      ))}
      {canEdit && (
        <button className="ghost" onClick={() => change({ rules: [...draft.rules, { attribute: 'email', operator: 'ends_with', value: '' }] })}>
          Add rule
        </button>
      )}

      <ErrorNote error={error} />
      {canEdit && (
        <div className="row">
          <button className="primary" disabled={!dirty || busy} onClick={save}>Save {env}</button>
          {dirty && <button className="ghost" onClick={() => setDraft(toDraft(flag.environments[env]))}>Discard changes</button>}
        </div>
      )}
    </section>
  );
}

export default function FlagDetail() {
  const { key } = useParams();
  const { isAdmin } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [flag, setFlag] = useState(null);
  const [error, setError] = useState(null);
  const [history, setHistory] = useState([]);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const loadHistory = useCallback(() => {
    api.get(`/audit?entityKey=${key}&limit=5`).then((d) => setHistory(d.data)).catch(() => {});
  }, [key]);

  useEffect(() => {
    api.get(`/flags/${key}`).then((d) => setFlag(d.flag)).catch(setError);
    loadHistory();
  }, [key, loadHistory]);

  const update = (f) => { setFlag(f); loadHistory(); };
  const run = (fn) => async () => { setError(null); try { await fn(); } catch (err) { setError(err); } };

  const toggleKill = run(async () => {
    const f = (await api.post(`/flags/${key}/kill`, { killed: !flag.killed })).flag;
    update(f);
    toast(f.killed ? 'Kill switch on: flag is off everywhere' : 'Flag is back on', f.killed ? 'warn' : 'ok');
  });
  const toggleArchive = run(async () => update((await api.post(`/flags/${key}/archive`, { archived: !flag.archived })).flag));
  const remove = run(async () => { await api.del(`/flags/${key}`); navigate('/'); });

  if (error && !flag) return <><ErrorNote error={error} /><Link to="/">Back to flags</Link></>;
  if (!flag) return <p className="muted">Loading…</p>;

  const canEdit = isAdmin && !flag.archived;

  return (
    <>
      <Link to="/" className="back">Back to flags</Link>
      <header className="page-head">
        <div>
          <h1>{flag.name}</h1>
          <code>{flag.key}</code>
          {flag.description && <p className="muted">{flag.description}</p>}
        </div>
        {isAdmin && (
          <div className="row">
            <button className={flag.killed ? 'primary' : 'danger'} onClick={toggleKill}>
              {flag.killed ? 'Turn flag back on' : 'Kill switch'}
            </button>
            <button className="ghost" onClick={toggleArchive}>{flag.archived ? 'Restore' : 'Archive'}</button>
          </div>
        )}
      </header>

      {flag.killed && <p className="note error">This flag is killed. It returns off in every environment until you turn it back on.</p>}
      {flag.archived && <p className="note">This flag is archived and returns off. Restore it to edit.</p>}
      <ErrorNote error={error} />

      <div className="env-grid">
        {ENVS.map((e) => <EnvEditor key={e} flag={flag} env={e} canEdit={canEdit} onSaved={update} />)}
      </div>

      <ClientUsage flagKey={flag.key} />

      <section className="panel">
        <div className="page-head tight">
          <h2>Recent changes</h2>
          <Link to={`/audit?flag=${flag.key}`}>See all</Link>
        </div>
        {history.length === 0 && <p className="muted">No changes recorded.</p>}
        <ul className="plain">
          {history.map((h) => (
            <li key={h._id}><b>{h.action}</b> by {h.actor} <span className="muted">{new Date(h.createdAt).toLocaleString()}</span></li>
          ))}
        </ul>
      </section>

      {isAdmin && (
        <section className="panel danger-zone">
          <h2>Delete flag</h2>
          <p className="muted">Deleting removes the flag for good. Client apps asking for it will get a 404. Archive it instead if you may need it again.</p>
          {!confirmDelete
            ? <button className="danger" onClick={() => setConfirmDelete(true)}>Delete flag</button>
            : <div className="row"><button className="danger" onClick={remove}>Yes, delete {flag.key}</button><button className="ghost" onClick={() => setConfirmDelete(false)}>Keep it</button></div>}
        </section>
      )}
    </>
  );
}
