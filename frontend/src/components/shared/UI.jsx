import { useEffect, useRef } from 'react';
import { gsap } from 'gsap';
import { useTranslation } from 'react-i18next';
import { getBloodGroupClass } from '../../utils/bloodGroup';

export function BloodGroupBadge({ group, size = 'md' }) {
  const sizes = {
    sm: 'text-xs px-2.5 py-1',
    md: 'text-sm px-3 py-1.5',
    lg: 'text-base px-3.5 py-1.5',
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border font-semibold ${sizes[size]} ${getBloodGroupClass(group)}`}
    >
      {group}
    </span>
  );
}

export function StatusBadge({ status }) {
  const { t } = useTranslation();
  const styles = {
    open: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    fulfilled: 'bg-blue-100 text-blue-800 border-blue-200',
    closed: 'bg-slate-100 text-slate-700 border-slate-200',
    review: 'bg-amber-100 text-amber-800 border-amber-200',
    removed: 'bg-rose-100 text-rose-800 border-rose-200',
    pending: 'bg-amber-100 text-amber-800 border-amber-200',
    processing: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    sent: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    failed: 'bg-rose-100 text-rose-800 border-rose-200',
    confirmed: 'bg-sky-100 text-sky-800 border-sky-200',
    completed: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    cancelled: 'bg-slate-100 text-slate-600 border-slate-200',
    active: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    banned: 'bg-rose-100 text-rose-800 border-rose-200',
  };

  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${styles[status] || styles.closed}`}>
      {t(`status.${status}`, status)}
    </span>
  );
}

export function Spinner({ className = '' }) {
  return (
    <div className={`flex min-h-48 items-center justify-center ${className}`}>
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-blood-300 border-t-transparent" />
    </div>
  );
}

export function EmptyState({ title, message }) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 bg-white/80 p-10 text-center">
      <h3 className="text-lg font-semibold text-slate-700">{title}</h3>
      {message ? <p className="mt-1 text-sm text-slate-500">{message}</p> : null}
    </div>
  );
}

export function TimeAgo({ date }) {
  const { t, i18n } = useTranslation();
  const parsed = new Date(date);
  const diff = Date.now() - parsed.getTime();
  const mins = Math.floor(diff / 60000);

  if (mins < 1) {
    return <span className="text-xs text-slate-400">{t('time.justNow')}</span>;
  }
  if (mins < 60) {
    return <span className="text-xs text-slate-400">{t('time.minutesAgo', { count: mins })}</span>;
  }
  const hours = Math.floor(mins / 60);
  if (hours < 24) {
    return <span className="text-xs text-slate-400">{t('time.hoursAgo', { count: hours })}</span>;
  }

  return (
    <span className="text-xs text-slate-400">
      {parsed.toLocaleDateString(i18n.language === 'bn' ? 'bn-BD' : 'en-US')}
    </span>
  );
}

export function Modal({ open, title, onClose, children, footer }) {
  const dialogRef = useRef(null);
  const overlayRef = useRef(null);

  useEffect(() => {
    if (!open || !dialogRef.current || !overlayRef.current) return;

    gsap.fromTo(
      overlayRef.current,
      { opacity: 0 },
      { opacity: 1, duration: 0.18, ease: 'power1.out' }
    );
    gsap.fromTo(
      dialogRef.current,
      { opacity: 0, y: 14, scale: 0.98 },
      { opacity: 1, y: 0, scale: 1, duration: 0.22, ease: 'power2.out' }
    );
  }, [open]);

  if (!open) return null;

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 px-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h3 className="text-base font-semibold text-slate-800">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-2 py-1 text-sm text-slate-500 hover:bg-slate-100 hover:text-slate-700"
          >
            x
          </button>
        </div>
        <div className="px-5 py-4">{children}</div>
        {footer ? <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-4">{footer}</div> : null}
      </div>
    </div>
  );
}
