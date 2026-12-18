import { useState } from 'react';
import { useAuth } from '../auth.jsx';
import { ErrorNote } from '../components/Feedback.jsx';

export default function Login() {
  const { authenticate } = useAuth();
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    if (mode === 'register' && form.password !== confirmPassword) {
      setError(new Error('Passwords do not match.'));
      return;
    }

    setBusy(true);
    try {
      const payload = mode === 'login' ? { email: form.email, password: form.password } : form;
      await authenticate(mode === 'login' ? 'login' : 'register', payload);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login">
      <form onSubmit={submit} className="panel login-card">
        <h1>FeatureFlag Hub</h1>
        <p className="muted">Turn features on for the right people, and off again in seconds.</p>
        {mode === 'register' && (
          <label>Name<input value={form.name} onChange={set('name')} autoComplete="name" required /></label>
        )}
        <label>Email<input type="email" value={form.email} onChange={set('email')} autoComplete="email" required /></label>
        <label>Password
          <input type="password" value={form.password} onChange={set('password')} minLength={mode === 'register' ? 8 : 1}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required />
        </label>
        {mode === 'register' && (
          <label>Confirm password
            <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password" required />
          </label>
        )}
        <ErrorNote error={error} />
        <button className="primary" disabled={busy}>{mode === 'login' ? 'Sign in' : 'Create account'}</button>
        <button type="button" className="link" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(null); setConfirmPassword(''); }}>
          {mode === 'login' ? 'Need an account? Create one' : 'Have an account? Sign in'}
        </button>
        {mode === 'register' && <p className="muted small">The first account becomes the admin. Later accounts are read-only viewers.</p>}
      </form>
    </div>
  );
}
