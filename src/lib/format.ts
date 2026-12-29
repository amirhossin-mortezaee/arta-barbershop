const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';

export const TEHRAN_TZ = 'Asia/Tehran';

export interface TehranNow {
  date: string;
  time: string;
  minutes: number;
}

export interface UpcomingDay {
  date: string;
  weekday: string;
  day: string;
  month: string;
  isToday: boolean;
  dayOfWeek: number;
}

export function toPersianDigits(value: string | number): string {
  return String(value).replace(/\d/g, (digit) => FA_DIGITS[Number(digit)]);
}

export function toEnglishDigits(value: string): string {
  return value
    .replace(/[۰-۹]/g, (digit) => String(FA_DIGITS.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String(AR_DIGITS.indexOf(digit)));
}

export function formatNumber(value: number): string {
  try {
    return new Intl.NumberFormat('fa-IR').format(value);
  } catch {
    return toPersianDigits(String(Math.round(value))).replace(/\B(?=(\d{3})+(?!\d))/g, '٬');
  }
}

export function formatPrice(value: number): string {
  return `${formatNumber(value)} تومان`;
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${toPersianDigits(minutes)} دقیقه`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!rest) return `${toPersianDigits(hours)} ساعت`;
  return `${toPersianDigits(hours)} ساعت و ${toPersianDigits(rest)} دقیقه`;
}

export function formatTime(time: string): string {
  return toPersianDigits(time);
}

export function normalizePhone(input: string): string {
  let digits = toEnglishDigits(input).replace(/[^\d+]/g, '');
  digits = digits.replace(/^\+?0098/, '0').replace(/^\+?98/, '0');
  if (digits.startsWith('9') && digits.length === 10) digits = `0${digits}`;
  return digits.replace(/\D/g, '');
}

export function isValidIranMobile(input: string): boolean {
  return /^09\d{9}$/.test(normalizePhone(input));
}

export function formatPhoneDisplay(phone: string): string {
  const p = normalizePhone(phone);
  if (p.length !== 11) return toPersianDigits(phone);
  return toPersianDigits(`${p.slice(0, 4)} ${p.slice(4, 7)} ${p.slice(7)}`);
}

export function minutesFromTime(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function timeFromMinutes(total: number): string {
  const normalized = ((total % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function addMinutesToTime(time: string, minutes: number): string {
  return timeFromMinutes(minutesFromTime(time) + minutes);
}

export function isValidDateString(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function addDays(date: string, delta: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta, 12)).toISOString().slice(0, 10);
}

export function diffInDays(from: string, to: string): number {
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  const a = Date.UTC(fy, fm - 1, fd, 12);
  const b = Date.UTC(ty, tm - 1, td, 12);
  return Math.round((b - a) / 86_400_000);
}

/** Iran has no DST since 2022, so Asia/Tehran is a fixed UTC+03:30. */
export function tehranDateTimeToEpochMs(date: string, time = '00:00'): number {
  return Date.parse(`${date}T${time}:00+03:30`);
}

export function getTehranNow(now: Date = new Date()): TehranNow {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TEHRAN_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const pick = (type: string) => parts.find((part) => part.type === type)?.value ?? '00';
  const date = `${pick('year')}-${pick('month')}-${pick('day')}`;
  const hour = Number(pick('hour')) % 24;
  const minute = Number(pick('minute'));
  return {
    date,
    time: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
    minutes: hour * 60 + minute,
  };
}

function persianDateParts(date: string): Record<string, string> {
  const formatter = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const parts = formatter.formatToParts(new Date(`${date}T12:00:00Z`));
  const result: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') result[part.type] = part.value;
  }
  return result;
}

export function formatDateLong(date: string): string {
  const p = persianDateParts(date);
  return `${p.weekday} ${p.day} ${p.month} ${p.year}`;
}

export function formatDateShort(date: string): string {
  const p = persianDateParts(date);
  return `${p.weekday} ${p.day} ${p.month}`;
}

export function formatDateCompact(date: string): string {
  const p = persianDateParts(date);
  return `${p.day} ${p.month}`;
}

export function getWeekdayLabel(date: string): string {
  return persianDateParts(date).weekday;
}

export function getDayOfWeek(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay();
}

export function getUpcomingDays(count: number, fromDate?: string): UpcomingDay[] {
  const today = fromDate ?? getTehranNow().date;
  const days: UpcomingDay[] = [];
  for (let i = 0; i < count; i += 1) {
    const date = addDays(today, i);
    const p = persianDateParts(date);
    days.push({
      date,
      weekday: p.weekday,
      day: p.day,
      month: p.month,
      isToday: i === 0,
      dayOfWeek: getDayOfWeek(date),
    });
  }
  return days;
}

export function getInitials(name: string): string {
  const clean = name.trim();
  if (!clean) return '؟';
  return clean.slice(0, 1);
}

export function classNames(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ');
}
