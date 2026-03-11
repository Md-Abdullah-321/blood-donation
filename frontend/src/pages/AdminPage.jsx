import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import api from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { BloodGroupBadge, Modal, Spinner, StatusBadge, TimeAgo } from '../components/shared/UI';
import { formatNumber } from '../utils/locale';

export default function AdminPage() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [tab, setTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState(null);
  const [flagged, setFlagged] = useState([]);
  const [users, setUsers] = useState([]);
  const [reports, setReports] = useState([]);
  const [reportsView, setReportsView] = useState('all');
  const [reportSearch, setReportSearch] = useState('');
  const [emails, setEmails] = useState([]);
  const [emailSummary, setEmailSummary] = useState(null);
  const [emailStatus, setEmailStatus] = useState('all');
  const [emailSearch, setEmailSearch] = useState('');
  const [emailPage, setEmailPage] = useState(1);
  const [emailMeta, setEmailMeta] = useState({ total: 0, page: 1, limit: 25 });
  const [userSearch, setUserSearch] = useState('');
  const [actionReason, setActionReason] = useState('');
  const [actionModal, setActionModal] = useState(null);

  useEffect(() => {
    if (user?.role !== 'admin') {
      navigate('/requests');
      return;
    }
    loadCore();
  }, [user]);

  useEffect(() => {
    if (tab === 'users') loadUsers();
  }, [tab, userSearch]);

  useEffect(() => {
    if (tab === 'reports') loadReports();
  }, [tab]);

  useEffect(() => {
    if (tab === 'emails') loadEmails();
  }, [tab, emailStatus, emailSearch, emailPage]);

  const loadCore = async () => {
    setLoading(true);
    try {
      const [statsRes, flaggedRes, emailRes] = await Promise.all([
        api.get('/admin/stats'),
        api.get('/admin/requests?status=review'),
        api.get('/admin/emails/summary'),
      ]);
      setStats(statsRes.data);
      setFlagged(flaggedRes.data.requests || []);
      setEmailSummary(emailRes.data || null);
    } catch (err) {
      toast.error(t('toasts.adminLoadFailed'));
    } finally {
      setLoading(false);
    }
  };

  const loadUsers = async () => {
    try {
      const response = await api.get(`/admin/users?search=${encodeURIComponent(userSearch)}`);
      setUsers(response.data.users || []);
    } catch (err) {
      toast.error(t('toasts.adminLoadFailed'));
    }
  };

  const loadReports = async () => {
    try {
      const response = await api.get('/admin/reports?include_deleted=true');
      setReports(response.data || []);
    } catch (err) {
      toast.error(t('toasts.adminLoadFailed'));
    }
  };

  const loadEmails = async () => {
    try {
      const [summaryRes, queueRes] = await Promise.all([
        api.get('/admin/emails/summary'),
        api.get(
          `/admin/emails?status=${encodeURIComponent(emailStatus)}&search=${encodeURIComponent(
            emailSearch
          )}&page=${emailPage}&limit=25`
        ),
      ]);

      setEmailSummary(summaryRes.data || null);
      setEmails(queueRes.data.items || []);
      setEmailMeta({
        total: queueRes.data.total || 0,
        page: queueRes.data.page || 1,
        limit: queueRes.data.limit || 25,
      });
    } catch (err) {
      toast.error(t('toasts.adminLoadFailed'));
    }
  };

  const statCards = useMemo(
    () => [
      { key: 'totalUsers', value: stats?.total_users ?? 0 },
      { key: 'flaggedRequests', value: stats?.flagged_requests ?? 0 },
      { key: 'openEmergencies', value: stats?.open_emergencies ?? 0 },
      { key: 'totalDonations', value: stats?.total_donations ?? 0 },
    ],
    [stats]
  );
  const activeReports = useMemo(
    () => reports.filter((report) => !report.is_deleted),
    [reports]
  );
  const archivedReports = useMemo(
    () => reports.filter((report) => report.is_deleted),
    [reports]
  );
  const visibleReports = useMemo(() => {
    const base =
      reportsView === 'archive' ? archivedReports : reportsView === 'active' ? activeReports : reports;
    const search = reportSearch.trim().toLowerCase();

    if (!search) return base;

    return base.filter((report) =>
      [
        report.reporter_name,
        report.reporter_email,
        report.reason,
        report.admin_delete_reason,
        report.hospital_name,
        report.blood_group,
      ].some((value) => String(value || '').toLowerCase().includes(search))
    );
  }, [reports, reportsView, activeReports, archivedReports, reportSearch]);
  const emailTotalPages = Math.max(1, Math.ceil((emailMeta.total || 0) / (emailMeta.limit || 25)));
  const emailStatusCounts = {
    all: emailSummary?.total ?? 0,
    pending: emailSummary?.pending ?? 0,
    processing: emailSummary?.processing ?? 0,
    sent: emailSummary?.sent ?? 0,
    failed: emailSummary?.failed ?? 0,
  };

  const closeActionModal = () => {
    setActionModal(null);
    setActionReason('');
  };

  const openActionModal = (config) => {
    setActionModal(config);
    setActionReason('');
  };

  const runAction = async () => {
    if (!actionModal) return;
    try {
      if (actionModal.type === 'request') {
        await api.put(`/admin/requests/${actionModal.requestId}/action`, {
          action: actionModal.action,
          reason: actionModal.needsReason ? actionReason.trim() || undefined : undefined,
        });
        await loadCore();
      } else if (actionModal.type === 'user-ban') {
        const res = await api.put(`/admin/users/${actionModal.userId}/ban`);
        setUsers((prev) =>
          prev.map((item) => (item.id === actionModal.userId ? { ...item, is_banned: res.data.is_banned } : item))
        );
      } else if (actionModal.type === 'user-remove') {
        await api.put(`/admin/users/${actionModal.userId}/remove`, {
          reason: actionReason.trim() || undefined,
        });
        await loadUsers();
        await loadCore();
      } else if (actionModal.type === 'report-delete') {
        await api.put(`/admin/reports/${actionModal.reportId}/delete`, {
          reason: actionReason.trim() || undefined,
        });
        await loadReports();
        await loadCore();
      }
      closeActionModal();
      toast.success(t('toasts.actionSuccess'));
    } catch (err) {
      toast.error(err.response?.data?.error || t('toasts.actionFailed'));
    }
  };

  if (loading) return <Spinner />;

  return (
    <section className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-800">{t('admin.title')}</h1>
      </div>

      <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
        {['overview', 'flagged', 'reports', 'emails', 'users'].map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setTab(value)}
            className={`rounded-lg px-3 py-2 text-sm font-semibold ${
              tab === value ? 'bg-blood-700 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t(`admin.${value}`)}
          </button>
        ))}
      </div>

      {tab === 'overview' ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {statCards.map((card) => (
              <div key={card.key} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-2xl font-bold text-slate-800">{formatNumber(card.value, i18n.language)}</p>
                <p className="mt-1 text-sm text-slate-500">{t(`admin.${card.key}`)}</p>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-800">{t('admin.requestsByStatus')}</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {Object.entries(stats?.requests_by_status || {}).map(([status, count]) => (
                <div key={status} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <p className="text-xl font-bold text-slate-800">{formatNumber(count, i18n.language)}</p>
                  <StatusBadge status={status} />
                </div>
              ))}
            </div>
          </div>
        </>
      ) : null}

      {tab === 'flagged' ? (
        <div className="space-y-3">
          {flagged.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-500">
              {t('admin.noFlagged')}
            </div>
          ) : (
            flagged.map((request) => (
              <article key={request.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="mb-2 flex items-center gap-2">
                      <BloodGroupBadge group={request.blood_group} />
                      {request.is_emergency ? (
                        <span className="rounded-full bg-rose-100 px-2.5 py-1 text-xs font-semibold text-rose-800">
                          {t('requests.emergencyBadge')}
                        </span>
                      ) : null}
                    </div>
                    <p className="text-base font-semibold text-slate-800">{request.hospital_name}</p>
                    <p className="text-sm text-slate-500">
                      {request.hospital_city} - {request.requester_name}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-rose-700">
                      {t('admin.reportsCount', { count: request.report_count })}
                    </p>
                    <TimeAgo date={request.updated_at} />
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      openActionModal({
                        type: 'request',
                        requestId: request.id,
                        action: 'approve',
                        label: t('admin.approve'),
                        needsReason: false,
                      })
                    }
                    className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    {t('admin.approve')}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      openActionModal({
                        type: 'request',
                        requestId: request.id,
                        action: 'remove',
                        label: t('admin.remove'),
                        needsReason: true,
                      })
                    }
                    className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                  >
                    {t('admin.remove')}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      openActionModal({
                        type: 'request',
                        requestId: request.id,
                        action: 'close',
                        label: t('admin.closeRequest'),
                        needsReason: false,
                      })
                    }
                    className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {t('admin.closeRequest')}
                  </button>
                </div>
              </article>
            ))
          )}
        </div>
      ) : null}

      {tab === 'reports' ? (
        <div className="space-y-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setReportsView('all')}
                className={`rounded-lg px-3 py-2 text-xs font-semibold ${
                  reportsView === 'all' ? 'bg-blood-700 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {t('common.all')} ({reports.length})
              </button>
              <button
                type="button"
                onClick={() => setReportsView('active')}
                className={`rounded-lg px-3 py-2 text-xs font-semibold ${
                  reportsView === 'active' ? 'bg-blood-700 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {t('admin.activeReports', { count: activeReports.length })}
              </button>
              <button
                type="button"
                onClick={() => setReportsView('archive')}
                className={`rounded-lg px-3 py-2 text-xs font-semibold ${
                  reportsView === 'archive' ? 'bg-blood-700 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {t('admin.archivedReports', { count: archivedReports.length })}
              </button>
            </div>

            <input
              type="text"
              value={reportSearch}
              onChange={(event) => setReportSearch(event.target.value)}
              placeholder={t('common.search')}
              className="mt-3 w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none transition focus:border-blood-500 focus:ring-2 focus:ring-blood-100"
            />
          </div>

          {visibleReports.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-500">
              {reportsView === 'archive'
                ? t('admin.noArchivedReports')
                : reportsView === 'active'
                  ? t('admin.noActiveReports')
                  : t('admin.noReports')}
            </div>
          ) : (
            visibleReports.map((report) => (
              <article key={report.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-slate-800">{report.reporter_name}</p>
                    <p className="text-xs text-slate-500">{report.reporter_email}</p>
                    <p className="text-sm text-slate-700">{report.reason}</p>
                    {report.is_deleted ? (
                      <p className="text-xs text-rose-700">
                        {t('admin.deletedReasonLabel')} {report.admin_delete_reason || t('admin.noReason')}
                      </p>
                    ) : null}
                  </div>
                  <div className="text-right">
                    <div className="mb-2 flex justify-end gap-2">
                      <BloodGroupBadge group={report.blood_group} size="sm" />
                      <StatusBadge status={report.is_deleted ? 'removed' : 'active'} />
                    </div>
                    <p className="text-xs text-slate-500">{report.hospital_name}</p>
                    <TimeAgo date={report.created_at} />
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Link
                    to={`/requests/${report.request_id}`}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {t('admin.openRequest')}
                  </Link>
                  {!report.is_deleted ? (
                    <button
                      type="button"
                      onClick={() =>
                        openActionModal({
                          type: 'report-delete',
                          reportId: report.id,
                          label: t('admin.deleteReport'),
                          needsReason: true,
                        })
                      }
                      className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                    >
                      {t('admin.deleteReport')}
                    </button>
                  ) : null}
                </div>
              </article>
            ))
          )}
        </div>
      ) : null}

      {tab === 'emails' ? (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {[
              { key: 'all', label: t('admin.emailTotal') },
              { key: 'pending', label: t('admin.emailPending') },
              { key: 'processing', label: t('admin.emailProcessing') },
              { key: 'sent', label: t('admin.emailSent') },
              { key: 'failed', label: t('admin.emailFailed') },
            ].map((card) => (
              <div key={card.key} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-2xl font-bold text-slate-800">
                  {formatNumber(emailStatusCounts[card.key] || 0, i18n.language)}
                </p>
                <p className="mt-1 text-xs font-medium text-slate-500">{card.label}</p>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
            <p className="text-xs text-slate-500">
              {t('admin.emailLast24h')}:{' '}
              {formatNumber(emailSummary?.last_24h_sent || 0, i18n.language)} /{' '}
              {formatNumber(emailSummary?.last_24h_total || 0, i18n.language)}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {['all', 'pending', 'processing', 'sent', 'failed'].map((statusValue) => (
                <button
                  key={statusValue}
                  type="button"
                  onClick={() => {
                    setEmailStatus(statusValue);
                    setEmailPage(1);
                  }}
                  className={`rounded-lg px-3 py-2 text-xs font-semibold ${
                    emailStatus === statusValue
                      ? 'bg-blood-700 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {statusValue === 'all' ? t('common.all') : t(`status.${statusValue}`)} (
                  {formatNumber(emailStatusCounts[statusValue] || 0, i18n.language)})
                </button>
              ))}
            </div>

            <input
              type="text"
              value={emailSearch}
              onChange={(event) => {
                setEmailSearch(event.target.value);
                setEmailPage(1);
              }}
              placeholder={t('admin.searchEmails')}
              className="mt-3 w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none transition focus:border-blood-500 focus:ring-2 focus:ring-blood-100"
            />
          </div>

          {emails.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-500">
              {t('admin.noEmails')}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <tr>
                    <th className="px-3 py-2">{t('admin.emailRecipient')}</th>
                    <th className="px-3 py-2">{t('admin.emailType')}</th>
                    <th className="px-3 py-2">{t('admin.emailSubject')}</th>
                    <th className="px-3 py-2">{t('admin.emailAttempts')}</th>
                    <th className="px-3 py-2">{t('admin.tableStatus')}</th>
                    <th className="px-3 py-2">{t('admin.emailCreated')}</th>
                    <th className="px-3 py-2">{t('admin.emailSentAt')}</th>
                    <th className="px-3 py-2">{t('admin.emailLastError')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {emails.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2 text-slate-700">{item.to_email}</td>
                      <td className="px-3 py-2 text-slate-700">{item.email_type}</td>
                      <td className="max-w-xs px-3 py-2 text-slate-700">
                        <p className="line-clamp-2">{item.subject}</p>
                      </td>
                      <td className="px-3 py-2 text-center text-slate-700">
                        {formatNumber(item.attempts, i18n.language)} /{' '}
                        {formatNumber(item.max_attempts, i18n.language)}
                      </td>
                      <td className="px-3 py-2">
                        <StatusBadge status={item.status} />
                      </td>
                      <td className="px-3 py-2">
                        <TimeAgo date={item.created_at} />
                      </td>
                      <td className="px-3 py-2">
                        {item.sent_at ? <TimeAgo date={item.sent_at} /> : <span className="text-xs text-slate-400">-</span>}
                      </td>
                      <td className="max-w-xs px-3 py-2 text-xs text-rose-700">
                        <p className="line-clamp-2">{item.last_error || '-'}</p>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={emailPage <= 1}
              onClick={() => setEmailPage((prev) => Math.max(1, prev - 1))}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {t('requests.prev')}
            </button>
            <span className="text-xs text-slate-500">
              {t('requests.pageLabel', { page: emailPage, totalPages: emailTotalPages })}
            </span>
            <button
              type="button"
              disabled={emailPage >= emailTotalPages}
              onClick={() => setEmailPage((prev) => Math.min(emailTotalPages, prev + 1))}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {t('requests.next')}
            </button>
          </div>
        </div>
      ) : null}

      {tab === 'users' ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <input
            type="text"
            value={userSearch}
            onChange={(e) => setUserSearch(e.target.value)}
            placeholder={t('admin.searchUsers')}
            className="mb-4 w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none transition focus:border-blood-500 focus:ring-2 focus:ring-blood-100"
          />
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-3 py-2">{t('admin.tableName')}</th>
                  <th className="px-3 py-2">{t('admin.tableEmail')}</th>
                  <th className="px-3 py-2">{t('admin.tableBlood')}</th>
                  <th className="px-3 py-2">{t('admin.tableRequests')}</th>
                  <th className="px-3 py-2">{t('admin.tableDonations')}</th>
                  <th className="px-3 py-2">{t('admin.tableStatus')}</th>
                  <th className="px-3 py-2">{t('admin.tableAction')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((item) => {
                  const status = item.is_removed ? 'removed' : item.is_banned ? 'banned' : 'active';
                  return (
                    <tr key={item.id} className={item.is_removed ? 'bg-slate-100/80' : item.is_banned ? 'bg-rose-50/60' : 'hover:bg-slate-50'}>
                      <td className="px-3 py-2 font-medium text-slate-800">{item.name}</td>
                      <td className="px-3 py-2 text-slate-600">{item.email}</td>
                      <td className="px-3 py-2">
                        <BloodGroupBadge group={item.blood_group} size="sm" />
                      </td>
                      <td className="px-3 py-2 text-center text-slate-700">{formatNumber(item.request_count, i18n.language)}</td>
                      <td className="px-3 py-2 text-center text-slate-700">{formatNumber(item.donation_count, i18n.language)}</td>
                      <td className="px-3 py-2">
                        <StatusBadge status={status} />
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={item.is_removed}
                            onClick={() =>
                              openActionModal({
                                type: 'user-ban',
                                userId: item.id,
                                label: item.is_banned ? t('admin.unban') : t('admin.ban'),
                                needsReason: false,
                              })
                            }
                            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {item.is_banned ? t('admin.unban') : t('admin.ban')}
                          </button>
                          {!item.is_removed ? (
                            <button
                              type="button"
                              onClick={() =>
                                openActionModal({
                                  type: 'user-remove',
                                  userId: item.id,
                                  label: t('admin.removeUser'),
                                  needsReason: true,
                                })
                              }
                              className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                            >
                              {t('admin.removeUser')}
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!users.length ? <p className="py-6 text-center text-sm text-slate-500">{t('admin.noUsers')}</p> : null}
        </div>
      ) : null}

      <Modal
        open={Boolean(actionModal)}
        title={actionModal?.label || t('common.submit')}
        onClose={closeActionModal}
        footer={
          <>
            <button
              type="button"
              onClick={closeActionModal}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              {t('common.cancel')}
            </button>
            <button
              type="button"
              onClick={runAction}
              className="rounded-lg bg-blood-700 px-3 py-2 text-sm font-semibold text-white hover:bg-blood-800"
            >
              {t('common.submit')}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-slate-600">{t('admin.confirmAction', { action: actionModal?.label || '' })}</p>
          {actionModal?.needsReason ? (
            <textarea
              rows={3}
              value={actionReason}
              onChange={(e) => setActionReason(e.target.value)}
              placeholder={t('admin.reasonPlaceholder')}
              className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none transition focus:border-blood-500 focus:ring-2 focus:ring-blood-100"
            />
          ) : null}
        </div>
      </Modal>
    </section>
  );
}
