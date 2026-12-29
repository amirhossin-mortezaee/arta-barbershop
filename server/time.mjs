/**
 * Date, time, digit and phone helpers shared by the API and bots.
 * Mirrors `src/lib/format.ts` so the server behaves exactly like the demo backend.
 * Iran has had no DST since 2022, so Asia/Tehran is treated as a fixed UTC+03:30.
 */

const TEHRAN_TZ = 'Asia/Tehran';
const TEHRAN_OFFSET = '+03:30';
const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const DAY_MS = 86_400_000;

export function toPersianDigits(value) {
  return String(value).replace(/\d/g, (digit) => FA_DIGITS[Number(digit)]);
}

export function toEnglishDigits(value) {
  return String(value ?? '')
    .replace(/[۰-۹]/g, (digit) => String(FA_DIGITS.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String(AR_DIGITS.indexOf(digit)));
}

export function formatNumber(value) {
  try {
    return new Intl.NumberFormat('fa-IR').format(value);
  } catch {
    return toPersianDigits(String(Math.round(value))).replace(/\B(?=(\d{3})+(?!\d))/g, '٬');
  }
}

export function formatPrice(value) {
  return `${formatNumber(value)} تومان`;
}

export function formatTime(time) {
  return toPersianDigits(time);
}

/** Normalizes Iranian mobile numbers (Persian digits, +98/0098/98 prefixes, bare 9xxxxxxxxx). */
export function normalizePhone(input) {
  let digits = toEnglishDigits(input).replace(/[^\d+]/g, '');
  digits = digits.replace(/^\+?0098/, '0').replace(/^\+?98/, '0');
  if (digits.startsWith('9') && digits.length === 10) digits = `0${digits}`;
  return digits.replace(/\D/g, '');
}

export function isValidIranMobile(input) {
  return /^09\d{9}$/.test(normalizePhone(input));
}

export function minutesFromTime(time) {
  const [h, m] = String(time).split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function timeFromMinutes(total) {
  const normalized = ((total % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function addMinutesToTime(time, minutes) {
  return timeFromMinutes(minutesFromTime(time) + minutes);
}

export function isValidDateString(value) {
  const text = String(value ?? '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(`${text}T12:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
}

export function addDays(date, delta) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta, 12)).toISOString().slice(0, 10);
}

/** Whole days between two YYYY-MM-DD dates (to - from). */
export function diffInDays(from, to) {
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  const a = Date.UTC(fy, fm - 1, fd, 12);
  const b = Date.UTC(ty, tm - 1, td, 12);
  return Math.round((b - a) / DAY_MS);
}

/** Epoch milliseconds for a Tehran wall-clock date + time. */
export function tehranDateTimeToEpochMs(date, time = '00:00') {
  return Date.parse(`${date}T${time}:00${TEHRAN_OFFSET}`);
}

export function getTehranNow(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TEHRAN_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const pick = (type) => parts.find((part) => part.type === type)?.value ?? '00';
  const date = `${pick('year')}-${pick('month')}-${pick('day')}`;
  const hour = Number(pick('hour')) % 24;
  const minute = Number(pick('minute'));
  return {
    date,
    time: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
    minutes: hour * 60 + minute,
  };
}

function persianDateParts(date) {
  const formatter = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const parts = formatter.formatToParts(new Date(`${date}T12:00:00Z`));
  const result = {};
  for (const part of parts) {
    if (part.type !== 'literal') result[part.type] = part.value;
  }
  return result;
}

/** e.g. «شنبه ۱۲ مهر ۱۴۰۵» */
export function formatDateLong(date) {
  const p = persianDateParts(date);
  return `${p.weekday} ${p.day} ${p.month} ${p.year}`;
}

/** JS weekday of a YYYY-MM-DD date (0 = Sunday … 6 = Saturday). */
export function getDayOfWeek(date) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay();
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
