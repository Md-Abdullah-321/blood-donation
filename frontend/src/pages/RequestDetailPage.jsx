import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import api from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { BloodGroupBadge, Modal, Spinner, StatusBadge, TimeAgo } from '../components/shared/UI';

export default function RequestDetailPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [request, setRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [applying, setApplying] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setLoading(true);
    api
      .get(`/requests/${id}`)
      .then((res) => setRequest(res.data))
      .catch(() => {
        toast.error(t('toasts.requestNotFound'));
      })
      .finally(() => setLoading(false));
  }, [id, t]);

  const canApply = useMemo(() => {
    if (!user || !request) return false;
    return user.id !== request.requester_id && request.status === 'open' && request.bags_remaining > 0;
  }, [user, request]);
  const isOwner = Boolean(user && request && user.id === request.requester_id);
  const canDeleteOwn = Boolean(isOwner && request && !request.deleted_by_admin && !request.deleted_by_user);

  const progress = request ? Math.min(100, (request.bags_fulfilled / request.bags_needed) * 100) : 0;

  const applyToDonate = async () => {
    if (!user) {
      navigate('/login');
      return;
    }
    setApplying(true);
    try {
      await api.post(`/requests/${id}/apply`);
      setRequest((prev) => ({
        ...prev,
        bags_fulfilled: prev.bags_fulfilled + 1,
        bags_remaining: prev.bags_remaining - 1,
      }));
      toast.success(t('toasts.applySuccess'));
    } catch (err) {
      toast.error(err.response?.data?.error || t('toasts.applyFailed'));
    } finally {
      setApplying(false);
    }
  };

  const submitReport = async (event) => {
    event.preventDefault();
    if (!user) {
      navigate('/login');
      return;
    }
    setReporting(true);
    try {
      await api.post(`/requests/${id}/report`, { reason: reportReason });
      toast.success(t('toasts.reportSuccess'));
      setReportReason('');
      setReportOpen(false);
    } catch (err) {
      toast.error(err.response?.data?.error || t('toasts.reportFailed'));
    } finally {
      setReporting(false);
    }
  };

  const deleteOwnRequest = async () => {
    if (!request) return;
    setDeleting(true);
    try {
      const res = await api.put(`/requests/${request.id}/delete`);
      setRequest((prev) => ({ ...prev, ...res.data }));
      setDeleteOpen(false);
      toast.success(t('toasts.requestDeletedByUser'));
      navigate('/dashboard');
    } catch (err) {
      toast.error(err.response?.data?.error || t('toasts.requestDeleteFailed'));
    } finally {
      setDeleting(false);
    }
  };

  if (loading) return <Spinner />;
  if (!request) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-500">
        {t('toasts.requestNotFound')}
      </div>
    );
  }

  return (
    <section className="mx-auto max-w-4xl space-y-5">
      <button
        type="button"
        onClick={() => navigate(-1)}
        className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
      >
        {t('requestDetail.backToRequests')}
      </button>

      {request.is_emergency ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-rose-800">
          <p className="font-semibold">{t('requests.emergencyBadge')}</p>
          <p className="text-sm text-rose-700">{t('newRequest.emergencySub')}</p>
        </div>
      ) : null}
      {request.deleted_by_admin ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-rose-800">
          <p className="font-semibold">{t('requestDetail.deletedByAdminTitle')}</p>
          <p className="text-sm text-rose-700">
            {request.admin_delete_reason || t('requestDetail.deletedByAdminFallback')}
          </p>
        </div>
      ) : null}
      {request.deleted_by_user ? (
        <div className="rounded-2xl border border-slate-200 bg-slate-100 p-4 text-slate-700">
          <p className="font-semibold">{t('requestDetail.deletedByUserTitle')}</p>
        </div>
      ) : null}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <BloodGroupBadge group={request.blood_group} size="lg" />
            <h1 className="mt-3 text-2xl font-bold text-slate-800">
              {t('requestDetail.atHospital', { hospital: request.hospital_name })}
            </h1>
            <p className="text-sm text-slate-500">{request.hospital_city}</p>
          </div>
          <StatusBadge status={request.status} />
        </div>

        <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <p className="text-sm font-semibold text-slate-700">{t('requestDetail.requestProgressTitle')}</p>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
            <span>{t('requestDetail.foundDonors', { count: request.bags_fulfilled })}</span>
            <span>{t('requestDetail.remaining', { count: request.bags_remaining })}</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
            <div className="h-full rounded-full bg-gradient-to-r from-blood-600 to-blood-800" style={{ width: `${progress}%` }} />
          </div>
          <p className="mt-2 text-xs text-slate-500">{t('requestDetail.totalNeeded', { count: request.bags_needed })}</p>
        </div>

        <div className="mt-6 grid gap-3 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-xs text-slate-500">{t('requestDetail.patient')}</p>
            <p className="text-sm font-semibold text-slate-800">{request.patient_name}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-xs text-slate-500">{t('requestDetail.contact')}</p>
            <p className="text-sm font-semibold text-slate-800">{request.contact_number}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-xs text-slate-500">{t('requestDetail.requester')}</p>
            <p className="text-sm font-semibold text-slate-800">{request.requester_name}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-xs text-slate-500">{t('requestDetail.posted')}</p>
            <TimeAgo date={request.created_at} />
          </div>
        </div>

        {request.notes ? (
          <div className="mt-6 rounded-xl border border-blue-200 bg-blue-50 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">{t('requestDetail.notes')}</p>
            <p className="mt-1 text-sm text-slate-700">{request.notes}</p>
          </div>
        ) : null}

        <div className="mt-6 flex flex-wrap gap-2">
          {canApply ? (
            <button
              type="button"
              onClick={applyToDonate}
              disabled={applying}
              className="rounded-xl bg-blood-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blood-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {applying ? t('requestDetail.applying') : t('requestDetail.applyButton')}
            </button>
          ) : null}

          {request.status === 'fulfilled' ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-700">
              {t('requestDetail.allFound')}
            </div>
          ) : null}

          {user && user.id !== request.requester_id ? (
            <button
              type="button"
              onClick={() => setReportOpen(true)}
              className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              {t('requestDetail.reportButton')}
            </button>
          ) : null}

          {canDeleteOwn ? (
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              className="rounded-xl bg-rose-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-800"
            >
              {t('requestDetail.deleteOwnButton')}
            </button>
          ) : null}

          {isOwner && request.deleted_by_admin ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700">
              {t('requestDetail.deletedByAdminTitle')}
            </div>
          ) : null}
        </div>
      </div>

      {request.applicants?.length ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-800">
            {t('requestDetail.appliedDonors', { count: request.applicants.length })}
          </h2>
          <div className="mt-3 space-y-2">
            {request.applicants.map((applicant) => (
              <div key={applicant.id} className="flex items-center justify-between rounded-xl border border-slate-200 p-3">
                <div>
                  <p className="text-sm font-semibold text-slate-800">{applicant.name}</p>
                  <p className="text-xs text-slate-500">
                    {applicant.phone} - {applicant.blood_group}
                  </p>
                </div>
                <StatusBadge status={applicant.status} />
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <Modal
        open={reportOpen}
        title={t('requestDetail.reportTitle')}
        onClose={() => setReportOpen(false)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setReportOpen(false)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              form="report-form"
              disabled={reporting}
              className="rounded-lg bg-blood-700 px-3 py-2 text-sm font-semibold text-white hover:bg-blood-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {reporting ? t('requestDetail.submitting') : t('requestDetail.submitReport')}
            </button>
          </>
        }
      >
        <form id="report-form" onSubmit={submitReport}>
          <textarea
            rows={4}
            required
            value={reportReason}
            onChange={(event) => setReportReason(event.target.value)}
            placeholder={t('requestDetail.reportPlaceholder')}
            className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none transition focus:border-blood-500 focus:ring-2 focus:ring-blood-100"
          />
        </form>
      </Modal>

      <Modal
        open={deleteOpen}
        title={t('requestDetail.deleteOwnTitle')}
        onClose={() => setDeleteOpen(false)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setDeleteOpen(false)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              {t('common.cancel')}
            </button>
            <button
              type="button"
              onClick={deleteOwnRequest}
              disabled={deleting}
              className="rounded-lg bg-rose-700 px-3 py-2 text-sm font-semibold text-white hover:bg-rose-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {deleting ? t('requestDetail.deletingOwn') : t('requestDetail.deleteOwnButton')}
            </button>
          </>
        }
      >
        <p className="text-sm text-slate-600">{t('requestDetail.deleteOwnConfirm')}</p>
      </Modal>
    </section>
  );
}
