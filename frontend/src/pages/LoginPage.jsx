import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { isValidEmail } from '../utils/validation';

export default function LoginPage() {
  const { t } = useTranslation();
  const { login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '' });
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const email = form.email.trim().toLowerCase();
    if (!isValidEmail(email)) {
      toast.error(t('toasts.invalidEmail'));
      return;
    }
    setLoading(true);
    try {
      const user = await login(email, form.password);
      toast.success(t('toasts.loginSuccess', { name: user.name }));
      navigate(user.role === 'admin' ? '/admin' : '/requests');
    } catch (err) {
      toast.error(err.response?.data?.error || t('toasts.loginFailed'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto grid max-w-5xl gap-6 rounded-3xl border border-white/60 bg-white/70 p-4 shadow-xl shadow-slate-900/5 backdrop-blur md:grid-cols-2 md:p-8">
      <section className="rounded-2xl bg-gradient-to-br from-slate-900 to-slate-700 p-8 text-white">
        <p className="inline-flex rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-wide">
          {t('app.name')}
        </p>
        <h1 className="mt-4 text-3xl font-bold">{t('auth.welcomeBack')}</h1>
        <p className="mt-3 text-sm text-slate-200">{t('auth.welcomeSub')}</p>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 md:p-8">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">{t('auth.email')}</label>
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value.trimStart() }))}
              className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none transition focus:border-blood-500 focus:ring-2 focus:ring-blood-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">{t('auth.password')}</label>
            <input
              type="password"
              required
              value={form.password}
              onChange={(e) => setForm((prev) => ({ ...prev, password: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none transition focus:border-blood-500 focus:ring-2 focus:ring-blood-100"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-blood-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blood-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? t('auth.signingIn') : t('auth.signIn')}
          </button>
        </form>

        <p className="mt-4 text-sm text-slate-500">
          {t('auth.noAccount')}{' '}
          <Link to="/register" className="font-semibold text-blood-700 hover:text-blood-800">
            {t('auth.goRegister')}
          </Link>
        </p>
      </section>
    </div>
  );
}
