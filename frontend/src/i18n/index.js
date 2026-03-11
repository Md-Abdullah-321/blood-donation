import i18n from 'i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';
import bn from './locales/bn.json';
import { toBanglaDigits } from '../utils/locale';

const defaultLanguage =
  typeof window !== 'undefined' ? localStorage.getItem('bdp_lang') || 'bn' : 'bn';

const digitPostProcessor = {
  name: 'digitLocalizer',
  type: 'postProcessor',
  process(value, key, options, translator) {
    if (!translator.language?.startsWith('bn')) return value;
    if (typeof value !== 'string') return value;
    return toBanglaDigits(value);
  },
};

i18n
  .use(LanguageDetector)
  .use(digitPostProcessor)
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: en },
      bn: { translation: bn },
    },
    lng: defaultLanguage,
    fallbackLng: 'bn',
    supportedLngs: ['en', 'bn'],
    interpolation: {
      escapeValue: false,
    },
    detection: {
      order: ['localStorage'],
      caches: ['localStorage'],
      lookupLocalStorage: 'bdp_lang',
    },
    postProcess: ['digitLocalizer'],
  });

if (typeof document !== 'undefined') {
  document.documentElement.lang = i18n.resolvedLanguage || 'bn';
  i18n.on('languageChanged', (lng) => {
    document.documentElement.lang = lng;
  });
}

export default i18n;
