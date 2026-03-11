import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { gsap } from 'gsap';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import api from '../../utils/api';
import { TimeAgo } from './UI';
import { localizeDigits } from '../../utils/locale';

function buildNotificationContent(item, t) {
  const data = item.metadata || {};

  if (item.type === 'new_request') {
    return {
      title: t('notifications.newRequestTitle', data),
      body: t('notifications.newRequestBody', data),
    };
  }
  if (item.type === 'emergency_request') {
    return {
      title: t('notifications.emergencyRequestTitle', data),
      body: t('notifications.emergencyRequestBody', data),
    };
  }
  if (item.type === 'donor_applied') {
    return {
      title: t('notifications.donorAppliedTitle', data),
      body: t('notifications.donorAppliedBody', data),
    };
  }
  if (item.type === 'request_fulfilled') {
    return {
      title: t('notifications.requestFulfilledTitle'),
      body: t('notifications.requestFulfilledBody'),
    };
  }
  if (item.type === 'donation_reminder') {
    return {
      title: t('notifications.donationReminderTitle'),
      body: t('notifications.donationReminderBody'),
    };
  }
  if (item.type === 'request_removed_admin') {
    return {
      title: t('notifications.requestRemovedAdminTitle'),
      body: t('notifications.requestRemovedAdminBody', data),
    };
  }
  if (item.type === 'report_deleted_admin') {
    return {
      title: t('notifications.reportDeletedAdminTitle'),
      body: t('notifications.reportDeletedAdminBody', data),
    };
  }
  if (item.type === 'user_removed_admin') {
    return {
      title: t('notifications.userRemovedAdminTitle'),
      body: t('notifications.userRemovedAdminBody', data),
    };
  }

  return { title: item.title, body: item.message };
}

export default function NotificationPanel({ user }) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState([]);
  const panelRef = useRef(null);

  const unreadCount = useMemo(() => items.filter((item) => !item.is_read).length, [items]);

  const loadNotifications = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await api.get('/auth/notifications');
      setItems(res.data || []);
    } catch (err) {
      toast.error(t('toasts.notificationsLoadFailed'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) loadNotifications();
  }, [user]);

  useEffect(() => {
    if (!open || !panelRef.current) return;
    gsap.fromTo(
      panelRef.current,
      { opacity: 0, y: -10, scale: 0.98 },
      { opacity: 1, y: 0, scale: 1, duration: 0.22, ease: 'power2.out' }
    );
  }, [open]);

  const handleToggle = async () => {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (nextOpen && !items.length) {
      await loadNotifications();
    }
  };

  const markAllRead = async () => {
    try {
      await api.put('/auth/notifications/read');
      setItems((prev) => prev.map((item) => ({ ...item, is_read: true })));
      toast.success(t('toasts.notificationsRead'));
    } catch (err) {
      toast.error(t('toasts.notificationsReadFailed'));
    }
  };

  if (!user) return null;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={handleToggle}
        className="relative rounded-full border border-slate-200 bg-white p-2 text-slate-600 shadow-sm hover:bg-slate-50"
        aria-label={t('notifications.title')}
      >
        <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M12 3a6 6 0 0 0-6 6v3.8L4 16v1h16v-1l-2-3.2V9a6 6 0 0 0-6-6Z" />
          <path d="M9.5 18.5a2.5 2.5 0 0 0 5 0" />
        </svg>
        {unreadCount > 0 ? (
          <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-blood-700 px-1 text-center text-[10px] font-bold text-white">
            {unreadCount > 9 ? localizeDigits('9+', i18n.language) : localizeDigits(unreadCount, i18n.language)}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          ref={panelRef}
          className="absolute right-0 z-40 mt-2 w-[min(92vw,26rem)] rounded-2xl border border-slate-200 bg-white shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <p className="font-semibold text-slate-800">{t('notifications.title')}</p>
            <button
              type="button"
              onClick={markAllRead}
              className="text-xs font-medium text-blood-700 hover:text-blood-800"
            >
              {t('notifications.markAllRead')}
            </button>
          </div>

          <div className="max-h-96 overflow-auto p-2">
            {loading ? (
              <p className="p-3 text-sm text-slate-500">{t('common.loading')}</p>
            ) : items.length === 0 ? (
              <p className="p-3 text-sm text-slate-500">{t('notifications.empty')}</p>
            ) : (
              items.map((item) => {
                const content = buildNotificationContent(item, t);
                const requestId = item.metadata?.request_id;
                return (
                  <Link
                    key={item.id}
                    to={requestId ? `/requests/${requestId}` : '/dashboard'}
                    onClick={() => setOpen(false)}
                    className={`mb-1 block rounded-xl border p-3 transition hover:bg-slate-50 ${
                      item.is_read ? 'border-slate-100 bg-white' : 'border-blood-100 bg-blood-50/50'
                    }`}
                  >
                    <p className="text-sm font-semibold text-slate-700">{content.title}</p>
                    <p className="mt-1 text-xs text-slate-500">{content.body}</p>
                    <div className="mt-2">
                      <TimeAgo date={item.created_at} />
                    </div>
                  </Link>
                );
              })
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
