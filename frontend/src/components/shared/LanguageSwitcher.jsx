import { useTranslation } from 'react-i18next';

export default function LanguageSwitcher() {
  const { i18n, t } = useTranslation();
  const current = i18n.language?.startsWith('bn') ? 'bn' : 'en';

  return (
    <div className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white p-1 shadow-sm">
      <button
        type="button"
        onClick={() => i18n.changeLanguage('en')}
        className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
          current === 'en' ? 'bg-blood-700 text-white' : 'text-slate-600 hover:bg-slate-100'
        }`}
        aria-label={t('language.en')}
      >
        {t('language.en')}
      </button>
      <button
        type="button"
        onClick={() => i18n.changeLanguage('bn')}
        className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
          current === 'bn' ? 'bg-blood-700 text-white' : 'text-slate-600 hover:bg-slate-100'
        }`}
        aria-label={t('language.bn')}
      >
        {t('language.bn')}
      </button>
    </div>
  );
}
