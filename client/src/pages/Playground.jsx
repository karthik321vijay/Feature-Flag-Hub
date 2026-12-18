import { useEffect, useState } from 'react';
import { api } from '../api.js';
import BucketStrip from '../components/BucketStrip.jsx';
import { ErrorNote } from '../components/Feedback.jsx';

const REASONS = {
  ARCHIVED: 'The flag is archived.',
  KILLED: 'The kill switch is on.',
  ENVIRONMENT_OFF: 'This environment is switched off.',
  RULE_MATCH: 'The user matched a targeting rule.',
  ROLLOUT_FULL: 'The rollout is at 100%.',
  ROLLOUT_ZERO: 'The rollout is at 0% and no rule matched.',
  ROLLOUT_IN: 'The user’s bucket is inside the rollout.',
  ROLLOUT_OUT: 'The user’s bucket is outside the rollout.',
  NO_USER_ID: 'A partial rollout needs a user id.',
};

export default function Playground() {
  const [flags, setFlags] = useState([]);
  const [form, setForm] = useState({ flag: '', environment: 'prod', id: 'user_1150', email: '', attrKey: '', attrValue: '' });
  const [result, setResult] = useState(null);
  const [pct, setPct] = useState(0);
  const [error, setError] = useState(null);

  useEffect(() => {
    api.get('/flags?limit=100').then((d) => {
      setFlags(d.data);
      if (d.data[0]) setForm((f) => ({ ...f, flag: f.flag || d.data[0].key }));
    }).catch(setError);
  }, []);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const run = async (e) => {
    e.preventDefault(); setError(null);
    const user = { id: form.id || undefined, email: form.email || undefined };
    if (form.attrKey) user.attributes = { [form.attrKey]: form.attrValue };
    try {
      const r = await api.post('/playground/evaluate', { flag: form.flag, environment: form.environment, user });
      const f = flags.find((x) => x.key === form.flag);
      setPct(f ? f.environments[form.environment].rolloutPercentage : 0);
      setResult(r);
    } catch (err) { setError(err); setResult(null); }
  };

  return (
    <>
      <header className="page-head"><h1>Playground</h1></header>
      <p className="muted">Check what a specific user would see. This does not count towards usage analytics.</p>
      <form className="panel form-grid" onSubmit={run}>
        <label>Flag
          <select value={form.flag} onChange={set('flag')} required>
            {flags.map((f) => <option key={f.key} value={f.key}>{f.name} ({f.key})</option>)}
          </select>
        </label>
        <label>Environment
          <select value={form.environment} onChange={set('environment')}>
            <option value="dev">dev</option><option value="staging">staging</option><option value="prod">prod</option>
          </select>
        </label>
        <label>User id<input value={form.id} onChange={set('id')} /></label>
        <label>User email<input value={form.email} onChange={set('email')} placeholder="dev@quickbite.com" /></label>
        <label>Custom attribute name<input value={form.attrKey} onChange={set('attrKey')} placeholder="country" /></label>
        <label>Custom attribute value<input value={form.attrValue} onChange={set('attrValue')} placeholder="IN" /></label>
        <div className="row"><button className="primary" disabled={!form.flag}>Evaluate</button></div>
      </form>
      <ErrorNote error={error} />
      {result && (
        <section className={`panel result ${result.enabled ? 'yes' : 'no'}`}>
          <h2>{result.enabled ? 'Enabled' : 'Disabled'}</h2>
          <p>{REASONS[result.reason] || result.reason}</p>
          {result.bucket !== undefined && (
            <>
              <p className="muted">This user’s bucket is <b>{result.bucket}</b>. The rollout covers buckets 0 to {Math.max(pct - 1, 0)}.</p>
              <BucketStrip percentage={pct} bucket={result.bucket} />
            </>
          )}
        </section>
      )}
    </>
  );
}
