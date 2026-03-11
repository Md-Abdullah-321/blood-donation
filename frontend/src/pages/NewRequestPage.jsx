import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import api from '../utils/api';
import { BLOOD_GROUPS, getBloodGroupClass } from '../utils/bloodGroup';
import LocationSelector from '../components/shared/LocationSelector';
import { buildLocationText, isLocationComplete } from '../data/bdLocations';
import {
  isValidBangladeshiPhone,
  normalizeBangladeshiPhoneInput,
} from '../utils/validation';

export default function NewRequestPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    patient_name: '',
    blood_group: '',
    bags_needed: 1,
    contact_number: '+88',
    hospital_name: '',
    hospital_location: { division: '', district: '', postOffice: '', area: '' },
    notes: '',
    is_emergency: false,
  });

  const setField = (key) => (event) => setForm((prev) => ({ ...prev, [key]: event.target.value }));

  const submit = async (event) => {
    event.preventDefault();
    if (!form.blood_group) {
      toast.error(t('toasts.selectBloodGroup'));
      return;
    }
    if (!isLocationComplete(form.hospital_location)) {
      toast.error(t('toasts.selectLocation'));
      return;
    }
    if (!isValidBangladeshiPhone(form.contact_number)) {
      toast.error(t('toasts.invalidBdPhone'));
      return;
    }

    setLoading(true);
    try {
      const payload = {
        ...form,
        contact_number: normalizeBangladeshiPhoneInput(form.contact_number),
        hospital_city: buildLocationText(form.hospital_location, false),
      };
      delete payload.hospital_location;

      const res = await api.post('/requests', payload);
      toast.success(t('toasts.requestPosted'));
      navigate(`/requests/${res.data.id}`);
    } catch (err) {
      toast.error(err.response?.data?.error || t('toasts.requestPostFailed'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-7">
      <button
        type="button"
        onClick={() => navigate(-1)}
        className="mb-5 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
      >
        {t('common.back')}
      </button>

      <h1 className="text-2xl font-bold text-slate-800">{t('newRequest.title')}</h1>
      <p className="mt-1 text-sm text-slate-500">{t('newRequest.subtitle')}</p>

      <form onSubmit={submit} className="mt-6 space-y-5">
        <button
          type="button"
          onClick={() => setForm((prev) => ({ ...prev, is_emergency: !prev.is_emergency }))}
          className={`w-full rounded-2xl border p-4 text-left transition ${
            form.is_emergency ? 'border-rose-300 bg-rose-50' : 'border-slate-200 bg-slate-50 hover:bg-slate-100'
          }`}
        >
          <p className="font-semibold text-slate-800">{t('newRequest.emergencyTitle')}</p>
          <p className="text-sm text-slate-500">{t('newRequest.emergencySub')}</p>
        </button>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <label className="mb-1 block text-sm font-medium text-slate-700">{t('newRequest.patientName')}</label>
            <input
              type="text"
              required
              value={form.patient_name}
              onChange={setField('patient_name')}
              className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none transition focus:border-blood-500 focus:ring-2 focus:ring-blood-100"
            />
          </div>

          <div className="md:col-span-2">
            <label className="mb-2 block text-sm font-medium text-slate-700">{t('newRequest.requiredBlood')}</label>
            <div className="grid grid-cols-4 gap-2">
              {BLOOD_GROUPS.map((group) => (
                <button
                  key={group}
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, blood_group: group }))}
                  className={`rounded-xl border px-2 py-2 text-sm font-semibold transition ${getBloodGroupClass(group)} ${
                    form.blood_group === group ? 'ring-2 ring-slate-300' : 'opacity-85 hover:opacity-100'
                  }`}
                >
                  {group}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">{t('newRequest.bagsNeeded')}</label>
            <input
              type="number"
              min={1}
              max={10}
              required
              value={form.bags_needed}
              onChange={setField('bags_needed')}
              className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none transition focus:border-blood-500 focus:ring-2 focus:ring-blood-100"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">{t('newRequest.contactNumber')}</label>
            <input
              type="tel"
              required
              value={form.contact_number}
              onChange={(event) =>
                setForm((prev) => ({
                  ...prev,
                  contact_number: normalizeBangladeshiPhoneInput(event.target.value),
                }))
              }
              inputMode="numeric"
              pattern="^\+8801[3-9][0-9]{8}$"
              placeholder="+8801XXXXXXXXX"
              className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none transition focus:border-blood-500 focus:ring-2 focus:ring-blood-100"
            />
          </div>

          <div className="md:col-span-2">
            <label className="mb-1 block text-sm font-medium text-slate-700">{t('newRequest.hospitalName')}</label>
            <input
              type="text"
              required
              value={form.hospital_name}
              onChange={setField('hospital_name')}
              className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none transition focus:border-blood-500 focus:ring-2 focus:ring-blood-100"
            />
          </div>

          <div className="md:col-span-2">
            <LocationSelector
              label={t('newRequest.hospitalCity')}
              value={form.hospital_location}
              onChange={(hospital_location) => setForm((prev) => ({ ...prev, hospital_location }))}
            />
          </div>

          <div className="md:col-span-2">
            <label className="mb-1 block text-sm font-medium text-slate-700">{t('newRequest.notes')}</label>
            <textarea
              rows={3}
              value={form.notes}
              onChange={setField('notes')}
              placeholder={t('newRequest.notesPlaceholder')}
              className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none transition focus:border-blood-500 focus:ring-2 focus:ring-blood-100"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-xl bg-blood-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blood-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? t('newRequest.posting') : t('newRequest.postButton')}
        </button>
      </form>
    </section>
  );
}
