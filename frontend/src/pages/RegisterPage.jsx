import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { BLOOD_GROUPS, getBloodGroupClass } from '../utils/bloodGroup';
import LocationSelector from '../components/shared/LocationSelector';
import { buildLocationText, isLocationComplete } from '../data/bdLocations';
import {
  isValidBangladeshiPhone,
  isValidEmail,
  normalizeBangladeshiPhoneInput,
} from '../utils/validation';

export default function RegisterPage() {
  const { t } = useTranslation();
  const { register } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '+88',
    location: { division: '', district: '', postOffice: '', area: '' },
    blood_group: '',
    password: '',
  });

  const setField = (key) => (event) => {
    setForm((prev) => ({ ...prev, [key]: event.target.value }));
  };

  const submit = async (event) => {
    event.preventDefault();
    const email = form.email.trim().toLowerCase();
    const phone = normalizeBangladeshiPhoneInput(form.phone);

    if (!isValidEmail(email)) {
      toast.error(t('toasts.invalidEmail'));
      return;
    }
    if (!isValidBangladeshiPhone(phone)) {
      toast.error(t('toasts.invalidBdPhone'));
      return;
    }
    if (!form.blood_group) {
      toast.error(t('toasts.selectBloodGroup'));
      return;
    }
    if (!isLocationComplete(form.location)) {
      toast.error(t('toasts.selectLocation'));
      return;
    }

    setLoading(true);
    try {
      await register({
        ...form,
        email,
        phone,
        city: buildLocationText(form.location, false),
      });
      toast.success(t('toasts.registerSuccess'));
      navigate('/requests');
    } catch (err) {
      toast.error(err.response?.data?.error || t('toasts.registerFailed'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto grid max-w-5xl gap-6 rounded-3xl border border-white/60 bg-white/70 p-4 shadow-xl shadow-slate-900/5 backdrop-blur md:grid-cols-2 md:p-8">
      <section className="rounded-2xl bg-gradient-to-br from-blood-700 to-blood-900 p-8 text-white">
        <p className="inline-flex rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-wide">
          {t('app.name')}
        </p>
        <h1 className="mt-4 text-3xl font-bold">{t('auth.joinTitle')}</h1>
        <p className="mt-3 text-sm text-rose-100">{t('auth.joinSub')}</p>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 md:p-8">
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">{t('auth.fullName')}</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={setField('name')}
              className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none transition focus:border-blood-500 focus:ring-2 focus:ring-blood-100"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">{t('auth.email')}</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, email: event.target.value.trimStart() }))
                }
                className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none transition focus:border-blood-500 focus:ring-2 focus:ring-blood-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">{t('auth.phone')}</label>
              <input
                type="tel"
                required
                value={form.phone}
                onChange={(event) =>
                  setForm((prev) => ({
                    ...prev,
                    phone: normalizeBangladeshiPhoneInput(event.target.value),
                  }))
                }
                inputMode="numeric"
                pattern="^\+8801[3-9][0-9]{8}$"
                placeholder="+8801XXXXXXXXX"
                className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none transition focus:border-blood-500 focus:ring-2 focus:ring-blood-100"
              />
            </div>
          </div>

          <LocationSelector
            label={t('auth.city')}
            value={form.location}
            onChange={(location) => setForm((prev) => ({ ...prev, location }))}
          />

          <div>
            <p className="mb-2 block text-sm font-medium text-slate-700">{t('auth.bloodGroup')}</p>
            <div className="grid grid-cols-4 gap-2">
              {BLOOD_GROUPS.map((group) => (
                <button
                  key={group}
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, blood_group: group }))}
                  className={`rounded-xl border px-2 py-2 text-sm font-semibold transition ${getBloodGroupClass(group)} ${
                    form.blood_group === group ? 'ring-2 ring-slate-300' : 'opacity-80 hover:opacity-100'
                  }`}
                >
                  {group}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">{t('auth.password')}</label>
            <input
              type="password"
              minLength={6}
              required
              value={form.password}
              onChange={setField('password')}
              className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none transition focus:border-blood-500 focus:ring-2 focus:ring-blood-100"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-blood-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blood-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? t('auth.creatingAccount') : t('auth.createAccount')}
          </button>
        </form>

        <p className="mt-4 text-sm text-slate-500">
          {t('auth.haveAccount')}{' '}
          <Link to="/login" className="font-semibold text-blood-700 hover:text-blood-800">
            {t('auth.goLogin')}
          </Link>
        </p>
      </section>
    </div>
  );
}
