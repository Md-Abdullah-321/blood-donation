import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { gsap } from 'gsap';
import { useTranslation } from 'react-i18next';
import api from '../utils/api';
import { BLOOD_GROUPS, getBloodGroupClass } from '../utils/bloodGroup';
import { BloodGroupBadge, EmptyState, Spinner, StatusBadge, TimeAgo } from '../components/shared/UI';

const LIMIT = 12;

export default function RequestsPage() {
  const { t } = useTranslation();
  const [requests, setRequests] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ blood_group: '', city: '', emergency: '' });
  const gridRef = useRef(null);

  const totalPages = useMemo(() => Math.max(1, Math.ceil(total / LIMIT)), [total]);
  const sortedRequests = useMemo(
    () =>
      [...requests].sort((a, b) => {
        const aImportant = a.is_emergency && Number(a.bags_remaining) > 0 ? 1 : 0;
        const bImportant = b.is_emergency && Number(b.bags_remaining) > 0 ? 1 : 0;
        if (aImportant !== bImportant) return bImportant - aImportant;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }),
    [requests]
  );

  useEffect(() => {
    setLoading(true);

    const params = new URLSearchParams({
      page: String(page),
      limit: String(LIMIT),
      ...filters,
    });

    Object.keys(filters).forEach((key) => {
      if (!filters[key]) params.delete(key);
    });

    api
      .get(`/requests?${params.toString()}`)
      .then((res) => {
        setRequests(res.data.requests || []);
        setTotal(res.data.total || 0);
      })
      .catch(() => {
        setRequests([]);
        setTotal(0);
      })
      .finally(() => setLoading(false));
  }, [page, filters]);

  useEffect(() => {
    if (!gridRef.current || loading || !requests.length) return;
    gsap.fromTo(
      '.request-card',
      { opacity: 0, y: 16 },
      { opacity: 1, y: 0, duration: 0.35, stagger: 0.06, ease: 'power2.out' }
    );
  }, [loading, requests]);

  const updateFilter = (key, value) => {
    setPage(1);
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">{t('requests.title')}</h1>
          <p className="text-sm text-slate-500">{t('requests.subtitle', { count: total })}</p>
        </div>
        <Link
          to="/requests/new"
          className="inline-flex items-center justify-center rounded-xl bg-blood-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blood-800"
        >
          {t('requests.postRequest')}
        </Link>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => updateFilter('blood_group', '')}
            className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
              filters.blood_group ? 'border-slate-200 text-slate-600 hover:bg-slate-50' : 'border-blood-700 bg-blood-700 text-white'
            }`}
          >
            {t('common.all')}
          </button>
          {BLOOD_GROUPS.map((group) => (
            <button
              key={group}
              type="button"
              onClick={() => updateFilter('blood_group', filters.blood_group === group ? '' : group)}
              className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${getBloodGroupClass(group)} ${
                filters.blood_group === group ? 'ring-2 ring-slate-300' : 'opacity-85 hover:opacity-100'
              }`}
            >
              {group}
            </button>
          ))}
        </div>

        <div className="grid gap-3 md:grid-cols-[1fr_auto]">
          <input
            type="text"
            value={filters.city}
            onChange={(event) => updateFilter('city', event.target.value)}
            placeholder={t('requests.filterCity')}
            className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none transition focus:border-blood-500 focus:ring-2 focus:ring-blood-100"
          />
          <button
            type="button"
            onClick={() => updateFilter('emergency', filters.emergency ? '' : 'true')}
            className={`rounded-xl border px-4 py-2.5 text-sm font-semibold transition ${
              filters.emergency ? 'border-rose-600 bg-rose-600 text-white' : 'border-slate-300 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {t('requests.emergencyOnly')}
          </button>
        </div>
      </div>

      {loading ? (
        <Spinner />
      ) : requests.length === 0 ? (
        <EmptyState title={t('requests.noRequestsTitle')} message={t('requests.noRequestsMessage')} />
      ) : (
        <div ref={gridRef} className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {sortedRequests.map((request) => {
            const progressPercent = Math.min(100, (request.bags_fulfilled / request.bags_needed) * 100);
            const isEmergency = Boolean(request.is_emergency);
            return (
              <Link
                key={request.id}
                to={`/requests/${request.id}`}
                className={`request-card glass-card rounded-2xl border p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg ${
                  isEmergency
                    ? 'border-rose-300 bg-gradient-to-br from-rose-50/90 to-white shadow-rose-100'
                    : 'border-slate-200'
                }`}
              >
                {isEmergency ? (
                  <div className="mb-4 flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-3 py-2">
                    <div className="flex items-center gap-2">
                      <span className="relative flex h-2.5 w-2.5">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-80" />
                        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-rose-600" />
                      </span>
                      <p className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-rose-700">
                        {t('requests.emergencyBadge')}
                      </p>
                    </div>
                    <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-semibold text-white">!</span>
                  </div>
                ) : null}
                <div className="mb-4 flex items-start justify-between gap-3">
                  <BloodGroupBadge group={request.blood_group} size="lg" />
                  <StatusBadge status={request.status} />
                </div>
                <h3 className="line-clamp-1 text-lg font-semibold text-slate-800">{request.hospital_name}</h3>
                <p className="mt-1 line-clamp-1 text-sm text-slate-500">{request.hospital_city}</p>
                <p className="mt-3 text-sm text-slate-600">
                  {t('requests.bagsNeeded', {
                    count: request.bags_remaining,
                    remaining: request.bags_remaining,
                    needed: request.bags_needed,
                  })}
                </p>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
                  <div
                    className={`h-full rounded-full bg-gradient-to-r ${isEmergency ? 'from-rose-500 to-blood-700' : 'from-blood-600 to-blood-800'}`}
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                <div className="mt-3 flex items-center justify-between">
                  <span className="text-xs text-slate-500">
                    {t('requests.progress', { fulfilled: request.bags_fulfilled, needed: request.bags_needed })}
                  </span>
                  <TimeAgo date={request.created_at} />
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {total > LIMIT ? (
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            disabled={page === 1}
            onClick={() => setPage((prev) => Math.max(1, prev - 1))}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {t('requests.prev')}
          </button>
          <span className="text-sm text-slate-500">{t('requests.pageLabel', { page, totalPages })}</span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {t('requests.next')}
          </button>
        </div>
      ) : null}
    </section>
  );
}
