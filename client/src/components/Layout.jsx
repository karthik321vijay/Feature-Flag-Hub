import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../auth.jsx';

const links = [
  { to: '/', label: 'Flags', end: true },
  { to: '/playground', label: 'Playground' },
  { to: '/demo', label: 'QuickBite demo' },
  { to: '/keys', label: 'API keys' },
  { to: '/audit', label: 'Audit log' },
];

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const [theme, setTheme] = useState(document.documentElement.dataset.theme || 'light');
  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    localStorage.setItem('ffh_theme', next);
    setTheme(next);
  };
  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">FeatureFlag Hub</div>
        <nav>
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} className={({ isActive }) => (isActive ? 'active' : '')}>
              {l.label}
            </NavLink>
          ))}
        </nav>
        <div className="who">
          <div>{user.name}</div>
          <div className="muted small">{user.email} · {user.role}</div>
          <div className="row">
            <button className="link" onClick={toggleTheme}>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</button>
            <button className="link" onClick={logout}>Sign out</button>
          </div>
        </div>
      </aside>
      <main className="content">{children}</main>
    </div>
  );
}
