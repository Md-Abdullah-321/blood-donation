const BN_TO_EN_DIGIT = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

export const BD_PHONE_REGEX = /^\+8801[3-9]\d{8}$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const normalizeDigits = (value) =>
  String(value || '')
    .split('')
    .map((char) => BN_TO_EN_DIGIT[char] || char)
    .join('');

export const normalizeBangladeshiPhoneInput = (value) => {
  const digits = normalizeDigits(value).replace(/\D/g, '');
  if (!digits) return '+88';

  let normalizedDigits = digits;
  if (digits.startsWith('880')) {
    normalizedDigits = digits.slice(0, 13);
  } else if (digits.startsWith('01')) {
    normalizedDigits = `880${digits.slice(1)}`.slice(0, 13);
  } else if (digits.startsWith('1')) {
    normalizedDigits = `880${digits}`.slice(0, 13);
  } else if (digits.startsWith('88')) {
    normalizedDigits = digits.slice(0, 13);
  } else {
    normalizedDigits = `88${digits}`.slice(0, 13);
  }

  return `+${normalizedDigits}`;
};

export const isValidBangladeshiPhone = (value) => BD_PHONE_REGEX.test(normalizeBangladeshiPhoneInput(value));
export const isValidEmail = (value) => EMAIL_REGEX.test(String(value || '').trim());
