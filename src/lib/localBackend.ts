import type {
  AdminBookingsResponse,
  AdminRange,
  AdminStats,
  AvailabilityResponse,
  AvailabilitySlot,
  Barber,
  Booking,
  BookingStatus,
  CreateBookingInput,
  Service,
} from '../types';
import { bookingRules, getBarber, getService, openingHours, services, barbers } from '../data/shop';
import {
  addMinutesToTime,
  diffInDays,
  getDayOfWeek,
  getTehranNow,
  isValidDateString,
  isValidIranMobile,
  minutesFromTime,
  normalizePhone,
  tehranDateTimeToEpochMs,
  timeFromMinutes,
  toEnglishDigits,
} from './format';
import { ApiError } from './apiError';

/**
 * Browser-only demo backend. It mirrors the real API in `server/` so the
 * prototype keeps working when it is hosted as a pure static site.
 */
export const LOCAL_ADMIN_KEY = '1234';
const DB_KEY = 'arta.bookings.v1';
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const STATUSES: BookingStatus[] = ['pending', 'confirmed', 'completed', 'cancelled'];

interface LocalDb {
  bookings: Booking[];
}

function readDb(): LocalDb {
  if (typeof localStorage === 'undefined') return { bookings: [] };
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (!raw) return { bookings: [] };
    const parsed = JSON.parse(raw) as Partial<LocalDb>;
    if (!parsed || !Array.isArray(parsed.bookings)) return { bookings: [] };
    return { bookings: parsed.bookings };
  } catch {
    return { bookings: [] };
  }
}

function writeDb(db: LocalDb): void {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(db));
  } catch {
    // Storage can be unavailable (private mode / full quota). The UI still works for the session.
  }
}

function randomCode(existing: Booking[]): string {
  const taken = new Set(existing.map((booking) => booking.code));
  for (let attempt = 0; attempt < 30; attempt += 1) {
    let suffix = '';
    const cryptoObj = typeof crypto !== 'undefined' ? crypto : undefined;
    if (cryptoObj?.getRandomValues) {
      const bytes = new Uint8Array(6);
      cryptoObj.getRandomValues(bytes);
      for (const byte of bytes) suffix += CODE_ALPHABET[byte % CODE_ALPHABET.length];
    } else {
      for (let i = 0; i < 6; i += 1) suffix += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    }
    const code = `AR-${suffix}`;
    if (!taken.has(code)) return code;
  }
  return `AR-${Date.now().toString(36).toUpperCase().slice(-6)}`;
}

function nextWorkingDate(barber: Barber, startOffset: number): string | null {
  const today = getTehranNow().date;
  for (let offset = Math.max(0, startOffset); offset < bookingRules.windowDays; offset += 1) {
    const date = dateFromToday(today, offset);
    if (barber.workDays.includes(getDayOfWeek(date))) return date;
  }
  return null;
}

function dateFromToday(today: string, offset: number): string {
  const [y, m, d] = today.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + offset, 12)).toISOString().slice(0, 10);
}

function makeSeed(
  serviceId: string,
  barberId: string,
  offset: number,
  time: string,
  customerName: string,
  customerPhone: string,
  note = '',
): Booking | null {
  const service = getService(serviceId);
  const barber = getBarber(barberId);
  if (!service || !barber) return null;
  const date = nextWorkingDate(barber, offset);
  if (!date) return null;
  const today = getTehranNow().date;
  // Do not seed a slot that would already be in the past (or inside the lead-time window).
  if (tehranDateTimeToEpochMs(date, time) < Date.now() + bookingRules.minLeadMinutes * 60_000) return null;
  const hours = openingHours.find((item) => item.day === getDayOfWeek(date));
  if (!hours) return null;
  if (minutesFromTime(time) + service.duration > minutesFromTime(hours.close)) return null;
  const start = minutesFromTime(time);
  return {
    code: randomCode([]),
    serviceId,
    barberId,
    serviceTitle: service.title,
    barberName: barber.name,
    date,
    time,
    endTime: addMinutesToTime(time, service.duration),
    durationMinutes: service.duration,
    price: service.price,
    customerName,
    customerPhone,
    note,
    status: 'confirmed',
    platform: 'web',
    createdAt: new Date(Date.now() - (offset + 1) * 3_600_000).toISOString(),
  };
}

function ensureDb(): LocalDb {
  const db = readDb();
  if (db.bookings.length > 0) return db;

  const seeded = [
    makeSeed('combo', 'arman', 1, '17:00', 'امیرحسین کریمی', '09121112233'),
    makeSeed('haircut', 'sina', 2, '11:00', 'محمد طاهری', '09122223344'),
    makeSeed('color', 'reza', 3, '15:00', 'سعید رضایی', '09123334455', 'رنگ دودی، نه خیلی تیره'),
    makeSeed('beard', 'arman', 2, '12:30', 'پویا احمدی', '09124445566'),
    makeSeed('kids', 'sina', 0, '16:00', 'کیان محمدی', '09125556677', 'با پدرش میاد'),
  ].filter((item): item is Booking => Boolean(item));

  // Guarantee unique codes even in the extremely unlikely case of a collision.
  const seen = new Set<string>();
  for (const booking of seeded) {
    while (seen.has(booking.code)) booking.code = randomCode(seeded);
    seen.add(booking.code);
  }

  db.bookings = seeded;
  writeDb(db);
  return db;
}

function findBooking(db: LocalDb, code: string): Booking {
  const normalized = toEnglishDigits(String(code || '')).trim().toUpperCase();
  const booking = db.bookings.find((item) => item.code === normalized);
  if (!booking) throw new ApiError('نوبتی با این کد پیدا نشد.', 404, 'NOT_FOUND');
  return booking;
}

function buildAvailability(date: string, barberId: string, serviceId: string, db: LocalDb): AvailabilityResponse {
  const service = getService(serviceId);
  const barber = getBarber(barberId);
  if (!service) throw new ApiError('خدمت انتخاب‌شده معتبر نیست.', 400, 'INVALID_SERVICE');
  if (!barber) throw new ApiError('آرایشگر انتخاب‌شده معتبر نیست.', 400, 'INVALID_BARBER');
  if (!isValidDateString(date)) throw new ApiError('تاریخ انتخاب‌شده معتبر نیست.', 400, 'INVALID_DATE');

  const today = getTehranNow().date;
  const dayOffset = diffInDays(today, date);
  if (dayOffset < 0) throw new ApiError('تاریخ انتخاب‌شده گذشته است.', 400, 'DATE_IN_PAST');
  if (dayOffset >= bookingRules.windowDays) {
    throw new ApiError(`رزرو آنلاین فقط تا ${toEnglishDigits(String(bookingRules.windowDays))} روز آینده امکان‌پذیره.`, 400, 'DATE_TOO_FAR');
  }

  const dayOfWeek = getDayOfWeek(date);
  const hours = openingHours.find((item) => item.day === dayOfWeek);
  if (!hours) {
    return { date, barberId, serviceId, isWorkingDay: false, slots: [], message: 'این روز آرایشگاه تعطیله؛ لطفاً روز دیگه‌ای رو انتخاب کن.' };
  }
  if (!barber.workDays.includes(dayOfWeek)) {
    return {
      date,
      barberId,
      serviceId,
      isWorkingDay: false,
      slots: [],
      message: `«${barber.name}» این روز تعطیله؛ روز دیگه‌ای رو امتحان کن یا آرایشگر دیگه‌ای انتخاب کن.`,
    };
  }

  const openMinutes = minutesFromTime(hours.open);
  const closeMinutes = minutesFromTime(hours.close);
  const step = bookingRules.slotStepMinutes;
  const minStartEpoch = Date.now() + bookingRules.minLeadMinutes * 60_000;
  const dayBookings = db.bookings.filter(
    (booking) => booking.barberId === barberId && booking.date === date && booking.status !== 'cancelled',
  );

  const slots: AvailabilitySlot[] = [];
  for (let start = openMinutes; start + service.duration <= closeMinutes; start += step) {
    const time = timeFromMinutes(start);
    const startEpoch = tehranDateTimeToEpochMs(date, time);
    const endMinutes = start + service.duration;
    const overlaps = dayBookings.some((booking) => {
      const bookedStart = minutesFromTime(booking.time);
      const bookedEnd = bookedStart + (booking.durationMinutes || 30);
      return bookedStart < endMinutes && start < bookedEnd;
    });
    slots.push({ time, available: startEpoch >= minStartEpoch && !overlaps });
  }

  const anyAvailable = slots.some((slot) => slot.available);
  return {
    date,
    barberId,
    serviceId,
    isWorkingDay: true,
    slots,
    message: anyAvailable
      ? undefined
      : 'برای این روز نوبت آزادی نمونده؛ لطفاً روز یا ساعت دیگه‌ای رو انتخاب کن.',
  };
}

export function getAvailabilityLocal(params: { date: string; barberId: string; serviceId: string }): AvailabilityResponse {
  return buildAvailability(params.date, params.barberId, params.serviceId, ensureDb());
}

function validateBookingInput(input: CreateBookingInput): { name: string; phone: string; note: string } {
  const name = String(input.customerName ?? '').trim();
  const phone = normalizePhone(String(input.customerPhone ?? ''));
  const note = String(input.note ?? '').trim();
  if (name.length < 2) throw new ApiError('نام و نام خانوادگی رو کامل وارد کن.', 400, 'INVALID_NAME');
  if (name.length > 60) throw new ApiError('نام واردشده خیلی طولانیه.', 400, 'INVALID_NAME');
  if (!isValidIranMobile(phone)) throw new ApiError('شمارهٔ موبایل معتبر نیست؛ نمونهٔ درست: ۰۹۱۲۱۲۳۴۵۶۷', 400, 'INVALID_PHONE');
  if (note.length > 300) throw new ApiError('توضیحات حداکثر می‌تونه ۳۰۰ کاراکتر باشه.', 400, 'NOTE_TOO_LONG');
  if (!/^\d{2}:\d{2}$/.test(String(input.time ?? ''))) throw new ApiError('ساعت انتخاب‌شده معتبر نیست.', 400, 'INVALID_TIME');
  return { name, phone, note };
}

export function createBookingLocal(input: CreateBookingInput): Booking {
  const service = getService(input.serviceId);
  const barber = getBarber(input.barberId);
  if (!service) throw new ApiError('خدمت انتخاب‌شده معتبر نیست.', 400, 'INVALID_SERVICE');
  if (!barber) throw new ApiError('آرایشگر انتخاب‌شده معتبر نیست.', 400, 'INVALID_BARBER');
  const { name, phone, note } = validateBookingInput(input);

  const db = ensureDb();
  const availability = buildAvailability(input.date, input.barberId, input.serviceId, db);
  const chosen = availability.slots.find((slot) => slot.time === input.time);
  if (!chosen || !chosen.available) {
    throw new ApiError(availability.message || 'این نوبت همین الان پر شد؛ لطفاً ساعت دیگه‌ای رو انتخاب کن.', 409, 'SLOT_UNAVAILABLE');
  }

  const booking: Booking = {
    code: randomCode(db.bookings),
    serviceId: service.id,
    barberId: barber.id,
    serviceTitle: service.title,
    barberName: barber.name,
    date: input.date,
    time: input.time,
    endTime: addMinutesToTime(input.time, service.duration),
    durationMinutes: service.duration,
    price: service.price,
    customerName: name,
    customerPhone: phone,
    note,
    status: bookingRules.autoConfirm ? 'confirmed' : 'pending',
    platform: input.platform ?? 'web',
    createdAt: new Date().toISOString(),
  };
  db.bookings.push(booking);
  writeDb(db);
  return booking;
}

export function getBookingLocal(code: string): Booking {
  return findBooking(ensureDb(), code);
}

export function lookupBookingsLocal(codes: string[]): Booking[] {
  const db = ensureDb();
  const found: Booking[] = [];
  for (const code of codes) {
    const normalized = toEnglishDigits(String(code)).trim().toUpperCase();
    const booking = db.bookings.find((item) => item.code === normalized);
    if (booking) found.push(booking);
  }
  return found.sort((a, b) => `${b.date}T${b.time}`.localeCompare(`${a.date}T${a.time}`));
}

export function cancelBookingLocal(code: string): Booking {
  const db = ensureDb();
  const booking = findBooking(db, code);
  if (booking.status === 'cancelled') throw new ApiError('این نوبت قبلاً لغو شده است.', 409, 'ALREADY_CANCELLED');
  if (booking.status === 'completed') throw new ApiError('این نوبت انجام شده و قابل لغو نیست.', 409, 'ALREADY_COMPLETED');
  const deadline = bookingRules.cancelDeadlineMinutes * 60_000;
  if (tehranDateTimeToEpochMs(booking.date, booking.time) - Date.now() < deadline) {
    throw new ApiError('لغو نوبت فقط تا ۲ ساعت قبل از زمان نوبت امکان‌پذیره.', 409, 'TOO_LATE_TO_CANCEL');
  }
  booking.status = 'cancelled';
  booking.updatedAt = new Date().toISOString();
  writeDb(db);
  return booking;
}

function assertLocalAdmin(key: string): void {
  if (String(key || '').trim() !== LOCAL_ADMIN_KEY) {
    throw new ApiError('رمز مدیریت اشتباهه.', 401, 'INVALID_ADMIN_KEY');
  }
}

export function adminLoginLocal(key: string): { ok: true } {
  assertLocalAdmin(key);
  return { ok: true };
}

function computeStats(bookings: Booking[]): AdminStats {
  const stats: AdminStats = { total: bookings.length, pending: 0, confirmed: 0, completed: 0, cancelled: 0, revenue: 0 };
  for (const booking of bookings) {
    stats[booking.status] += 1;
    if (booking.status === 'confirmed' || booking.status === 'completed') stats.revenue += booking.price;
  }
  return stats;
}

export function adminGetBookingsLocal(key: string, range: AdminRange = 'upcoming'): AdminBookingsResponse {
  assertLocalAdmin(key);
  const db = ensureDb();
  const today = getTehranNow().date;
  const byDateTimeAsc = (a: Booking, b: Booking) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`);

  let filtered: Booking[];
  if (range === 'today') {
    filtered = db.bookings.filter((booking) => booking.date === today).sort(byDateTimeAsc);
  } else if (range === 'upcoming') {
    filtered = db.bookings
      .filter(
        (booking) =>
          booking.date >= today && booking.status !== 'cancelled' && booking.status !== 'completed',
      )
      .sort(byDateTimeAsc);
  } else {
    filtered = [...db.bookings].sort((a, b) => byDateTimeAsc(b, a));
  }

  return { bookings: filtered, stats: computeStats(db.bookings), date: today, range };
}

export function adminUpdateBookingStatusLocal(key: string, code: string, status: BookingStatus): Booking {
  assertLocalAdmin(key);
  if (!STATUSES.includes(status)) throw new ApiError('وضعیت انتخاب‌شده معتبر نیست.', 400, 'INVALID_STATUS');
  const db = ensureDb();
  const booking = findBooking(db, code);
  booking.status = status;
  booking.updatedAt = new Date().toISOString();
  writeDb(db);
  return booking;
}

/** Small helper used by the admin UI to preview demo data state. */
export function resetLocalDemoData(): void {
  try {
    localStorage.removeItem(DB_KEY);
  } catch {
    // ignore
  }
}

// Keep the imports used for typing/docs only intentionally referenced.
export const localDemoCatalog = { services: services as Service[], barbers: barbers as Barber[] };
