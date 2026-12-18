import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import Flags from './pages/Flags.jsx';
import FlagDetail from './pages/FlagDetail.jsx';
import ApiKeys from './pages/ApiKeys.jsx';
import Audit from './pages/Audit.jsx';
import Playground from './pages/Playground.jsx';
import Demo from './pages/Demo.jsx';

export default function App() {
  const { user, loading } = useAuth();
  if (loading) return <p className="center-note">Loading…</p>;
  if (!user) return <Login />;

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Flags />} />
        <Route path="/flags/:key" element={<FlagDetail />} />
        <Route path="/keys" element={<ApiKeys />} />
        <Route path="/audit" element={<Audit />} />
        <Route path="/playground" element={<Playground />} />
        <Route path="/demo" element={<Demo />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}
