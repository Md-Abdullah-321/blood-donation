const BANGLA_TO_ENGLISH_DIGIT = {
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

const BD_PHONE_REGEX = /^\+8801[3-9]\d{8}$/;

const normalizeDigits = (value) =>
  String(value || '')
    .split('')
    .map((char) => BANGLA_TO_ENGLISH_DIGIT[char] || char)
    .join('');

const normalizeBangladeshiPhone = (value) => {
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

const isValidBangladeshiPhone = (value) => BD_PHONE_REGEX.test(normalizeBangladeshiPhone(value));

module.exports = {
  BD_PHONE_REGEX,
  normalizeBangladeshiPhone,
  isValidBangladeshiPhone,
};
