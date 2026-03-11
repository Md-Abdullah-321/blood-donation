import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { gsap } from 'gsap';
import { useTranslation } from 'react-i18next';
import api from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { BloodGroupBadge, EmptyState, Spinner, StatusBadge, TimeAgo } from '../components/shared/UI';
import { formatNumber } from '../utils/locale';

export default function DashboardPage() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const [data, setData] = useState({ requests: [], applications: [], reports: [] });
  const [tab, setTab] = useState('requests');
  const [requestView, setRequestView] = useState('active');
  const [loading, setLoading] = useState(true);
  const statRef = useRef(null);

  useEffect(() => {
    setLoading(true);
    Promise.all([api.get('/requests/my'), api.get('/auth/reports')])
      .then(([activityRes, reportsRes]) => {
        setData({
          requests: activityRes.data.requests || [],
          applications: activityRes.data.applications || [],
          reports: reportsRes.data || [],
        });
      })
      .catch(() => {
        setData({ requests: [], applications: [], reports: [] });
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!statRef.current || loading) return;
    gsap.fromTo('.dashboard-stat', { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.28, stagger: 0.06 });
  }, [loading]);

  const completed = useMemo(
    () => data.applications.filter((item) => item.status === 'completed').length,
    [data.applications]
  );

  const sortedMyRequests = useMemo(
    () =>
      [...data.requests].sort((a, b) => {
        const aImportant = a.is_emergency && a.status === 'open' && Number(a.bags_remaining) > 0 ? 1 : 0;
        const bImportant = b.is_emergency && b.status === 'open' && Number(b.bags_remaining) > 0 ? 1 : 0;
        if (aImportant !== bImportant) return bImportant - aImportant;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }),
    [data.requests]
  );
  const activePosts = useMemo(
    () =>
      sortedMyRequests.filter(
        (request) =>
          !request.deleted_by_admin &&
          !request.deleted_by_user &&
          (request.status === 'open' || request.status === 'review')
      ),
    [sortedMyRequests]
  );
  const archivedPosts = useMemo(
    () =>
      sortedMyRequests.filter(
        (request) =>
          request.deleted_by_admin ||
          request.deleted_by_user ||
          !['open', 'review'].includes(request.status)
      ),
    [sortedMyRequests]
  );
  const visiblePosts = requestView === 'archive' ? archivedPosts : activePosts;

  const activeReports = useMemo(
    () => data.reports.filter((report) => !report.is_deleted),
    [data.reports]
  );
  const archivedReports = useMemo(
    () => data.reports.filter((report) => report.is_deleted),
    [data.reports]
  );

  if (loading) return <Spinner />;

  return (
    <section className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-800">{t('dashboard.title')}</h1>
            <p className="text-sm text-slate-500">{user?.email}</p>
          </div>
          <BloodGroupBadge group={user?.blood_group} size="lg" />
        </div>

        <div ref={statRef} className="mt-5 grid gap-3 sm:grid-cols-3">
          <div className="dashboard-stat rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-2xl font-bold text-slate-800">{formatNumber(data.requests.length, i18n.language)}</p>
            <p className="text-sm text-slate-500">{t('dashboard.postedRequests')}</p>
          </div>
          <div className="dashboard-stat rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-2xl font-bold text-slate-800">{formatNumber(data.applications.length, i18n.language)}</p>
            <p className="text-sm text-slate-500">{t('dashboard.donationApplications')}</p>
          </div>
          <div className="dashboard-stat rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-2xl font-bold text-slate-800">{formatNumber(completed, i18n.language)}</p>
            <p className="text-sm text-slate-500">{t('dashboard.completed')}</p>
          </div>
        </div>
      </div>

      <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
        <button
          type="button"
          onClick={() => setTab('requests')}
          className={`rounded-lg px-3 py-2 text-sm font-semibold ${
            tab === 'requests' ? 'bg-blood-700 text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          {t('dashboard.requestsTab', { count: data.requests.length })}
        </button>
        <button
          type="button"
          onClick={() => setTab('applications')}
          className={`rounded-lg px-3 py-2 text-sm font-semibold ${
            tab === 'applications' ? 'bg-blood-700 text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          {t('dashboard.applicationsTab', { count: data.applications.length })}
        </button>
        <button
          type="button"
          onClick={() => setTab('reports')}
          className={`rounded-lg px-3 py-2 text-sm font-semibold ${
            tab === 'reports' ? 'bg-blood-700 text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          {t('dashboard.reportsTab', { count: data.reports.length })}
        </button>
      </div>

      {tab === 'requests' ? (
        sortedMyRequests.length === 0 ? (
          <EmptyState title={t('dashboard.noRequests')} />
        ) : (
          <div className="space-y-3">
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
              <button
                type="button"
                onClick={() => setRequestView('active')}
                className={`rounded-lg px-3 py-2 text-xs font-semibold ${
                  requestView === 'active' ? 'bg-blood-700 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {t('dashboard.activePosts', { count: activePosts.length })}
              </button>
              <button
                type="button"
                onClick={() => setRequestView('archive')}
                className={`rounded-lg px-3 py-2 text-xs font-semibold ${
                  requestView === 'archive' ? 'bg-blood-700 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {t('dashboard.archivedPosts', { count: archivedPosts.length })}
              </button>
            </div>
            {visiblePosts.length === 0 ? (
              <EmptyState
                title={requestView === 'archive' ? t('dashboard.noArchivedPosts') : t('dashboard.noActivePosts')}
              />
            ) : (
              <div className="space-y-2">
                {visiblePosts.map((request) => (
              <Link
                key={request.id}
                to={`/requests/${request.id}`}
                className="block rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:shadow-md"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <BloodGroupBadge group={request.blood_group} />
                    <div>
                      <p className="text-sm font-semibold text-slate-800">{request.hospital_name}</p>
                      <p className="text-xs text-slate-500">{request.hospital_city}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <p className="text-xs text-slate-500">
                      {t('dashboard.donorProgress', { fulfilled: request.bags_fulfilled, needed: request.bags_needed })}
                    </p>
                    <StatusBadge status={request.status} />
                  </div>
                </div>
              </Link>
                ))}
              </div>
            )}
          </div>
        )
      ) : null}

      {tab === 'applications' ? (
        data.applications.length === 0 ? (
          <EmptyState title={t('dashboard.noApplications')} />
        ) : (
          <div className="space-y-2">
            {data.applications.map((item) => (
              <Link
                key={item.id}
                to={`/requests/${item.request_id}`}
                className="block rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:shadow-md"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <BloodGroupBadge group={item.blood_group} />
                    <div>
                      <p className="text-sm font-semibold text-slate-800">{item.hospital_name}</p>
                      <p className="text-xs text-slate-500">
                        {item.hospital_city} - <TimeAgo date={item.created_at} />
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={item.request_status} />
                    <StatusBadge status={item.status} />
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )
      ) : null}

      {tab === 'reports' ? (
        data.reports.length === 0 ? (
          <EmptyState title={t('dashboard.noReports')} />
        ) : (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <h2 className="text-sm font-semibold text-slate-800">
                {t('dashboard.activeReports', { count: activeReports.length })}
              </h2>
              {activeReports.length === 0 ? (
                <p className="mt-2 text-sm text-slate-500">{t('dashboard.noActiveReports')}</p>
              ) : (
                <div className="mt-3 space-y-2">
                  {activeReports.map((report) => (
                    <div key={report.id} className="rounded-xl border border-slate-200 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <BloodGroupBadge group={report.blood_group} size="sm" />
                          <StatusBadge status={report.request_status} />
                        </div>
                        <TimeAgo date={report.created_at} />
                      </div>
                      <p className="mt-2 text-sm font-semibold text-slate-800">{report.hospital_name}</p>
                      <p className="mt-1 text-sm text-slate-600">{report.reason}</p>
                      <Link
                        to={`/requests/${report.request_id}`}
                        className="mt-2 inline-flex rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        {t('dashboard.openReportedRequest')}
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <h2 className="text-sm font-semibold text-slate-800">
                {t('dashboard.archivedReports', { count: archivedReports.length })}
              </h2>
              {archivedReports.length === 0 ? (
                <p className="mt-2 text-sm text-slate-500">{t('dashboard.noArchivedReports')}</p>
              ) : (
                <div className="mt-3 space-y-2">
                  {archivedReports.map((report) => (
                    <div key={report.id} className="rounded-xl border border-rose-200 bg-rose-50 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <BloodGroupBadge group={report.blood_group} size="sm" />
                          <StatusBadge status="removed" />
                        </div>
                        <TimeAgo date={report.deleted_at || report.created_at} />
                      </div>
                      <p className="mt-2 text-sm font-semibold text-slate-800">{report.hospital_name}</p>
                      <p className="mt-1 text-sm text-slate-600">{report.reason}</p>
                      <p className="mt-1 text-xs text-rose-700">
                        {t('dashboard.archivedReason')} {report.admin_delete_reason || t('admin.noReason')}
                      </p>
                      <Link
                        to={`/requests/${report.request_id}`}
                        className="mt-2 inline-flex rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-white"
                      >
                        {t('dashboard.openReportedRequest')}
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )
      ) : null}
    </section>
  );
}
