import { getBarber, getService, hoursForDay, rules } from './catalog.mjs';
import { ApiError } from './errors.mjs';
import {
  diffInDays,
  getDayOfWeek,
  getTehranNow,
  isValidDateString,
  minutesFromTime,
  tehranDateTimeToEpochMs,
  timeFromMinutes,
  toEnglishDigits,
} from './time.mjs';

/**
 * Computes bookable slots for one barber/service/day.
 * Mirrors `buildAvailability` in `src/lib/localBackend.ts` exactly.
 * Throws ApiError(400) for invalid service/barber/date or dates outside the window.
 */
export function buildAvailability({ date, barberId, serviceId }, bookings, nowMs = Date.now()) {
  const service = getService(serviceId);
  const barber = getBarber(barberId);
  if (!service) throw new ApiError('خدمت انتخاب‌شده معتبر نیست.', 400, 'INVALID_SERVICE');
  if (!barber) throw new ApiError('آرایشگر انتخاب‌شده معتبر نیست.', 400, 'INVALID_BARBER');

  const dateText = typeof date === 'string' ? date.trim() : '';
  if (!isValidDateString(dateText)) throw new ApiError('تاریخ انتخاب‌شده معتبر نیست.', 400, 'INVALID_DATE');

  const today = getTehranNow(new Date(nowMs)).date;
  const dayOffset = diffInDays(today, dateText);
  if (dayOffset < 0) throw new ApiError('تاریخ انتخاب‌شده گذشته است.', 400, 'DATE_IN_PAST');
  if (dayOffset >= rules.windowDays) {
    throw new ApiError(
      `رزرو آنلاین فقط تا ${toEnglishDigits(String(rules.windowDays))} روز آینده امکان‌پذیره.`,
      400,
      'DATE_TOO_FAR',
    );
  }

  const dayOfWeek = getDayOfWeek(dateText);
  const hours = hoursForDay(dayOfWeek);
  if (!hours) {
    return {
      date: dateText,
      barberId: barber.id,
      serviceId: service.id,
      isWorkingDay: false,
      slots: [],
      message: 'این روز آرایشگاه تعطیله؛ لطفاً روز دیگه‌ای رو انتخاب کن.',
    };
  }
  if (!barber.workDays.includes(dayOfWeek)) {
    return {
      date: dateText,
      barberId: barber.id,
      serviceId: service.id,
      isWorkingDay: false,
      slots: [],
      message: `«${barber.name}» این روز تعطیله؛ روز دیگه‌ای رو امتحان کن یا آرایشگر دیگه‌ای انتخاب کن.`,
    };
  }

  const openMinutes = minutesFromTime(hours.open);
  const closeMinutes = minutesFromTime(hours.close);
  const step = rules.slotStepMinutes;
  const minStartEpoch = nowMs + rules.minLeadMinutes * 60_000;
  const dayBookings = bookings.filter(
    (booking) => booking.barberId === barber.id && booking.date === dateText && booking.status !== 'cancelled',
  );

  const slots = [];
  for (let start = openMinutes; start + service.duration <= closeMinutes; start += step) {
    const time = timeFromMinutes(start);
    const startEpoch = tehranDateTimeToEpochMs(dateText, time);
    const candidateEnd = start + service.duration;
    const overlaps = dayBookings.some((booking) => {
      const bookedStart = minutesFromTime(booking.time);
      const bookedEnd = bookedStart + (booking.durationMinutes || 30);
      return bookedStart < candidateEnd && start < bookedEnd;
    });
    slots.push({ time, available: startEpoch >= minStartEpoch && !overlaps });
  }

  const result = {
    date: dateText,
    barberId: barber.id,
    serviceId: service.id,
    isWorkingDay: true,
    slots,
  };
  if (!slots.some((slot) => slot.available)) {
    result.message = 'برای این روز نوبت آزادی نمونده؛ لطفاً روز یا ساعت دیگه‌ای رو انتخاب کن.';
  }
  return result;
}

/** Epoch ms of a booking's start time in Tehran. */
export function bookingStartEpoch(booking) {
  return tehranDateTimeToEpochMs(booking.date, booking.time);
}

/** Persian label used by bots and admin messages. */
export const STATUS_LABELS = Object.freeze({
  pending: 'در انتظار تأیید',
  confirmed: 'تأیید شده',
  completed: 'انجام شده',
  cancelled: 'لغو شده',
});
