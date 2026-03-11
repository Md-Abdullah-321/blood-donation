const BANGLA_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function toBanglaDigits(value) {
  return String(value ?? '').replace(/\d/g, (digit) => BANGLA_DIGITS[Number(digit)]);
}

export function localizeDigits(value, language) {
  if (!language?.startsWith('bn')) return String(value ?? '');
  return toBanglaDigits(value);
}

export function formatNumber(value, language) {
  const number = Number(value);
  if (!Number.isFinite(number)) return localizeDigits(value, language);
  return new Intl.NumberFormat(language?.startsWith('bn') ? 'bn-BD' : 'en-US').format(number);
}
