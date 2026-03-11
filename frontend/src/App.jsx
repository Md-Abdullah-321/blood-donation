import { Navigate, Route, Routes } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from './context/AuthContext';
import Navbar from './components/shared/Navbar';
import { Spinner } from './components/shared/UI';

import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import RequestsPage from './pages/RequestsPage';
import RequestDetailPage from './pages/RequestDetailPage';
import NewRequestPage from './pages/NewRequestPage';
import DashboardPage from './pages/DashboardPage';
import AdminPage from './pages/AdminPage';

function PrivateRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <Spinner />;
  return user ? children : <Navigate to="/login" replace />;
}

function AdminRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <Spinner />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'admin') return <Navigate to="/requests" replace />;
  return children;
}

export default function App() {
  const { t } = useTranslation();

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-slate-50 text-slate-900">
      <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top_left,_#fee2e2_0%,_transparent_45%),radial-gradient(ellipse_at_bottom_right,_#dbeafe_0%,_transparent_45%)]" />
      <Navbar />
      <main className="mx-auto w-full max-w-7xl px-4 py-6 md:px-6 md:py-8">
        <Routes>
          <Route path="/" element={<Navigate to="/requests" replace />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/requests" element={<RequestsPage />} />
          <Route path="/requests/:id" element={<RequestDetailPage />} />
          <Route
            path="/requests/new"
            element={
              <PrivateRoute>
                <NewRequestPage />
              </PrivateRoute>
            }
          />
          <Route
            path="/dashboard"
            element={
              <PrivateRoute>
                <DashboardPage />
              </PrivateRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <AdminRoute>
                <AdminPage />
              </AdminRoute>
            }
          />
          <Route
            path="*"
            element={
              <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
                <h2 className="text-2xl font-bold text-slate-800">{t('errors.pageNotFound')}</h2>
                <p className="mt-2 text-sm text-slate-500">{t('errors.routeMissing')}</p>
              </div>
            }
          />
        </Routes>
      </main>
      <footer className="border-t border-white/40 bg-white/70 py-4 text-center text-xs text-slate-500">
        {t('app.name')} - {t('app.footer')}
      </footer>
    </div>
  );
}
