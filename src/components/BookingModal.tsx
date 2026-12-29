import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CalendarOff,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronLeft,
  Clock,
  Copy,
  Crown,
  Droplets,
  Info,
  Loader2,
  MapPin,
  Palette,
  Phone,
  RefreshCw,
  Scissors,
  Send,
  Smile,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  UserRound,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react';
import { contentBarber, contentService, getContent, resolveImage, useContent } from '../lib/content';
import {
  addMinutesToTime,
  formatDateLong,
  formatDateShort,
  formatDuration,
  formatPrice,
  formatTime,
  getTehranNow,
  getUpcomingDays,
  isValidIranMobile,
  minutesFromTime,
  normalizePhone,
  tehranDateTimeToEpochMs,
  toEnglishDigits,
  toPersianDigits,
  type UpcomingDay,
} from '../lib/format';
import { createBooking, getAvailability } from '../lib/api';
import { ApiError, getErrorMessage } from '../lib/apiError';
import {
  getDisplayName,
  getPlatform,
  haptic,
  hideBackButton,
  requestPhoneFromBot,
  sendToBot,
  showBackButton,
} from '../lib/platform';
import type {
  AvailabilityResponse,
  Barber,
  Booking,
  BookingPreset,
  Service,
  ToastFn,
} from '../types';

type BookingStep = 'service' | 'barber' | 'time' | 'details' | 'success';

interface BookingModalProps {
  open: boolean;
  preset?: BookingPreset;
  onClose: () => void;
  onBooked: (booking: Booking) => void;
  toast: ToastFn;
}

interface FieldErrors {
  customerName?: string;
  customerPhone?: string;
  note?: string;
}

const MY_BOOKINGS_KEY = 'arta.myBookings.v1';

const STEPS: Array<{ id: Exclude<BookingStep, 'success'>; label: string; short: string }> = [
  { id: 'service', label: 'انتخاب خدمت', short: 'خدمت' },
  { id: 'barber', label: 'انتخاب آرایشگر', short: 'آرایشگر' },
  { id: 'time', label: 'انتخاب روز و ساعت', short: 'زمان' },
  { id: 'details', label: 'تکمیل مشخصات', short: 'مشخصات' },
];

const STEP_TITLES: Record<Exclude<BookingStep, 'success'>, { title: string; lead: string }> = {
  service: { title: 'کدوم خدمت رو می‌خوای؟', lead: 'خدمتت رو انتخاب کن تا آرایشگرها و ساعت‌های خالی رو نشونت بدیم.' },
  barber: { title: 'آرایشگرت رو انتخاب کن', lead: 'هر کدوم از استایلیست‌های آرتا تخصص خودشون رو دارن؛ ببین کدوم به سلیقه‌ات نزدیک‌تره.' },
  time: { title: 'کِی میای؟', lead: 'روزت رو از تقویم انتخاب کن و بین ساعت‌های خالی، بهترین وقت رو بردار.' },
  details: { title: 'مشخصاتت رو بنویس', lead: 'فقط یه قدم مونده؛ اسم و شماره‌ات رو وارد کن تا نوبتت ثبت بشه.' },
};

const SERVICE_ICONS: Record<string, LucideIcon> = {
  scissors: Scissors,
  sparkles: Sparkles,
  crown: Crown,
  smile: Smile,
  palette: Palette,
  droplets: Droplets,
};

const SLOT_GROUPS: Array<{ id: 'morning' | 'afternoon' | 'evening'; label: string; icon: LucideIcon }> = [
  { id: 'morning', label: 'صبح', icon: Sunrise },
  { id: 'afternoon', label: 'بعدازظهر', icon: Sun },
  { id: 'evening', label: 'شب', icon: Sunset },
];

function serviceIcon(icon: string | undefined): LucideIcon {
  return (icon && SERVICE_ICONS[icon]) || Scissors;
}

function groupForTime(time: string): 'morning' | 'afternoon' | 'evening' {
  const minutes = minutesFromTime(time);
  if (minutes < 12 * 60) return 'morning';
  if (minutes < 17 * 60) return 'afternoon';
  return 'evening';
}

function rememberBookingCode(code: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const raw = localStorage.getItem(MY_BOOKINGS_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    const list = Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
    const upper = code.trim().toUpperCase();
    const next = [upper, ...list.filter((item) => item.trim().toUpperCase() !== upper)].slice(0, 20);
    localStorage.setItem(MY_BOOKINGS_KEY, JSON.stringify(next));
  } catch {
    // Storage can be unavailable (private mode / quota); the booking itself is still valid.
  }
}

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the legacy path
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '0';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function toIcsUtc(epochMs: number): string {
  const d = new Date(epochMs);
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(
    d.getUTCMinutes(),
  )}${pad(d.getUTCSeconds())}Z`;
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

/** RFC 5545 line folding at 75 UTF-8 octets without splitting multi-byte characters. */
function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let current = '';
  let bytes = 0;
  for (const ch of line) {
    const size = encoder.encode(ch).length;
    const limit = parts.length === 0 ? 75 : 74;
    if (bytes + size > limit) {
      parts.push(current);
      current = ch;
      bytes = size;
    } else {
      current += ch;
      bytes += size;
    }
  }
  if (current) parts.push(current);
  return parts.map((part, index) => (index === 0 ? part : ` ${part}`)).join('\r\n');
}

function buildIcs(booking: Booking, shopName: string, shopAddress: string): string {
  const start = tehranDateTimeToEpochMs(booking.date, booking.time);
  const end = tehranDateTimeToEpochMs(booking.date, booking.endTime);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Arta Barbershop//Booking//FA',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:arta-${booking.code}@barbershop`,
    `DTSTAMP:${toIcsUtc(Date.now())}`,
    `DTSTART:${toIcsUtc(start)}`,
    `DTEND:${toIcsUtc(end)}`,
    `SUMMARY:${escapeIcsText(`${shopName} — ${booking.serviceTitle}`)}`,
    `LOCATION:${escapeIcsText(shopAddress)}`,
    `DESCRIPTION:${escapeIcsText(`کد پیگیری: ${booking.code} — آرایشگر: ${booking.barberName}`)}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(`یادآوری نوبت ${shopName} — ${booking.serviceTitle}`)}`,
    'TRIGGER:-PT1H',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return `${lines.map(foldIcsLine).join('\r\n')}\r\n`;
}

function downloadIcs(booking: Booking, shopName: string, shopAddress: string): void {
  const blob = new Blob([buildIcs(booking, shopName, shopAddress)], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = `arta-${booking.code}.ics`;
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export default function BookingModal({ open, preset, onClose, onBooked, toast }: BookingModalProps) {
  const { shop, services, barbers, booking: bookingCfg } = useContent();
  const platform = useMemo(() => getPlatform(), []);
  const [step, setStep] = useState<BookingStep>('service');
  const [days, setDays] = useState<UpcomingDay[]>(() => getUpcomingDays(getContent().booking.windowDays));
  const [serviceId, setServiceId] = useState<string | null>(null);
  const [barberId, setBarberId] = useState<string | null>(null);
  const [date, setDate] = useState<string>(() => getTehranNow().date);
  const [time, setTime] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [note, setNote] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitConflict, setSubmitConflict] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [availability, setAvailability] = useState<AvailabilityResponse | null>(null);
  const [availLoading, setAvailLoading] = useState(false);
  const [availError, setAvailError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  const [booking, setBooking] = useState<Booking | null>(null);
  const [copied, setCopied] = useState(false);
  const [calendarAdded, setCalendarAdded] = useState(false);
  const [barberPresetOnly, setBarberPresetOnly] = useState(false);

  const overlayRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const availReqRef = useRef(0);
  const initTokenRef = useRef<string | null>(null);
  const copiedTimerRef = useRef<number | null>(null);
  const submittingRef = useRef(false);

  const service = contentService(serviceId ?? undefined);
  const barber = contentBarber(barberId ?? undefined);
  const todayTehran = getTehranNow().date;

  /* ---------- Reset the wizard whenever the modal opens or a new preset arrives ---------- */
  useEffect(() => {
    if (!open) return;
    const token = `${preset?.nonce ?? 'plain'}|${preset?.serviceId ?? ''}|${preset?.barberId ?? ''}`;
    if (initTokenRef.current === token) return;
    initTokenRef.current = token;

    const presetService = contentService(preset?.serviceId);
    const presetBarber = contentBarber(preset?.barberId);
    const upcoming = getUpcomingDays(bookingCfg.windowDays);

    let initialStep: BookingStep = 'service';
    if (presetService && presetBarber) initialStep = 'time';
    else if (presetService) initialStep = 'barber';

    setDays(upcoming);
    setServiceId(presetService?.id ?? null);
    setBarberId(presetBarber?.id ?? null);
    setBarberPresetOnly(!presetService && Boolean(presetBarber));
    setDate(upcoming[0]?.date ?? getTehranNow().date);
    setTime(null);
    setCustomerName(getDisplayName(platform.user));
    setCustomerPhone('');
    setNote('');
    setFieldErrors({});
    setSubmitError(null);
    setSubmitConflict(false);
    setSubmitting(false);
    submittingRef.current = false;
    setAvailability(null);
    setAvailError(null);
    setAvailLoading(false);
    setBooking(null);
    setCopied(false);
    setCalendarAdded(false);
    setStep(initialStep);
    setRetryTick((value) => value + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, preset, platform.user, bookingCfg.windowDays]);

  /* Reset the init token on close so reopening with the same preset starts fresh. */
  useEffect(() => {
    if (!open) initTokenRef.current = null;
  }, [open]);

  /* ---------- Body scroll lock ---------- */
  useEffect(() => {
    if (!open) return;
    document.body.classList.add('no-scroll');
    return () => {
      document.body.classList.remove('no-scroll');
    };
  }, [open]);

  /* ---------- Availability lookup for the selected day ---------- */
  useEffect(() => {
    if (!open || step !== 'time' || !date || !serviceId || !barberId) return;
    const requestId = ++availReqRef.current;
    let cancelled = false;
    setAvailLoading(true);
    setAvailError(null);
    setAvailability(null);

    getAvailability({ date, serviceId, barberId })
      .then((response) => {
        if (cancelled || requestId !== availReqRef.current) return;
        setAvailability(response);
        setAvailLoading(false);
        setTime((current) => {
          if (!current) return current;
          const match = response.slots.find((slot) => slot.time === current);
          return match && match.available ? current : null;
        });
      })
      .catch((error: unknown) => {
        if (cancelled || requestId !== availReqRef.current) return;
        setAvailError(getErrorMessage(error));
        setAvailLoading(false);
        setAvailability(null);
      });

    return () => {
      cancelled = true;
    };
  }, [open, step, date, serviceId, barberId, retryTick]);

  /* ---------- Scroll the body back to the top on every step change ---------- */
  useEffect(() => {
    if (!open) return;
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  }, [open, step]);

  /* ---------- Focus management & restore ---------- */
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const raf = window.requestAnimationFrame(() => {
      if (step === 'details' && !customerName.trim() && nameRef.current) nameRef.current.focus({ preventScroll: true });
      else headingRef.current?.focus({ preventScroll: true });
    });
    return () => {
      window.cancelAnimationFrame(raf);
      if (previous && previous.isConnected) previous.focus({ preventScroll: true });
    };
    // Only react to open/step; field values are read at focus time on purpose.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, step]);

  useEffect(
    () => () => {
      if (copiedTimerRef.current) window.clearTimeout(copiedTimerRef.current);
    },
    [],
  );

  const closeModal = useCallback(() => {
    if (submittingRef.current) return;
    onClose();
  }, [onClose]);

  /* ---------- Back button / Escape share one handler ---------- */
  const handleBack = useCallback(() => {
    if (submittingRef.current) return;
    if (step === 'success' || step === 'service') {
      onClose();
      return;
    }
    if (step === 'details') {
      setSubmitError(null);
      setSubmitConflict(false);
      setStep('time');
      return;
    }
    if (step === 'time') {
      setStep('barber');
      return;
    }
    setStep('service');
  }, [step, onClose]);

  useEffect(() => {
    if (!open) return;
    showBackButton(handleBack);
    return () => hideBackButton(handleBack);
  }, [open, handleBack]);

  /* ---------- Escape, Tab trap ---------- */
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        handleBack();
        return;
      }
      if (event.key !== 'Tab') return;
      const root = dialogRef.current;
      if (!root) return;
      const focusables = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (element) => element.getClientRects().length > 0,
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (event.shiftKey) {
        if (!active || active === first || !root.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (!active || active === last || !root.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, handleBack]);

  useEffect(() => {
    if (!open) return;
    setCopied(false);
    setCalendarAdded(false);
    if (copiedTimerRef.current) {
      window.clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = null;
    }
  }, [open]);

  /* ---------- Handlers ---------- */
  const handlePickService = (next: Service) => {
    haptic('selection');
    if (next.id !== serviceId) {
      setServiceId(next.id);
      setTime(null);
      setAvailability(null);
      setSubmitError(null);
      setSubmitConflict(false);
    }
  };

  const handlePickBarber = (next: Barber) => {
    haptic('selection');
    if (next.id !== barberId) {
      setBarberId(next.id);
      setTime(null);
      setAvailability(null);
      setSubmitError(null);
      setSubmitConflict(false);
    }
  };

  const handlePickDate = (nextDate: string) => {
    if (nextDate === date) return;
    haptic('selection');
    const picked = days.find((day) => day.date === nextDate);
    if (picked && picked.date < todayTehran) return;
    setDate(nextDate);
    setTime(null);
    setAvailability(null);
    setAvailError(null);
    setSubmitError(null);
    setSubmitConflict(false);
  };

  const handlePickTime = (nextTime: string) => {
    haptic('selection');
    setTime(nextTime);
  };

  const goNext = () => {
    setSubmitError(null);
    setSubmitConflict(false);
    if (step === 'service') {
      if (!serviceId) return;
      if (barberId && barberPresetOnly) setStep('time');
      else setStep('barber');
      haptic('light');
      return;
    }
    if (step === 'barber') {
      if (!barberId) return;
      setStep('time');
      haptic('light');
      return;
    }
    if (step === 'time') {
      if (!time) return;
      setStep('details');
      haptic('light');
    }
  };

  const goBack = () => {
    if (submittingRef.current) return;
    if (step === 'service') {
      closeModal();
      return;
    }
    haptic('light');
    handleBack();
  };

  const scrollToField = (field: 'name' | 'phone') => {
    const target = field === 'name' ? nameRef.current : phoneRef.current;
    target?.focus({ preventScroll: false });
    target?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };

  const validateDetails = (): FieldErrors => {
    const errors: FieldErrors = {};
    const name = customerName.trim();
    if (name.length === 0) errors.customerName = 'نام و نام خانوادگی رو وارد کن.';
    else if (name.length < 2) errors.customerName = 'نام و نام خانوادگی باید حداقل ۲ حرف باشه.';
    else if (name.length > 60) errors.customerName = 'نام واردشده خیلی طولانیه؛ حداکثر ۶۰ حرف.';
    if (customerPhone.trim().length === 0) errors.customerPhone = 'شمارهٔ موبایلت رو وارد کن.';
    else if (!isValidIranMobile(customerPhone))
      errors.customerPhone = 'شمارهٔ موبایل معتبر نیست؛ نمونهٔ درست: ۰۹۱۲۱۲۳۴۵۶۷';
    if (note.trim().length > 300) errors.note = 'توضیحات حداکثر می‌تونه ۳۰۰ کاراکتر باشه.';
    return errors;
  };

  const handleSubmit = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    if (submittingRef.current) return;
    setSubmitError(null);
    setSubmitConflict(false);
    const errors = validateDetails();
    setFieldErrors(errors);
    if (errors.customerName) {
      haptic('error');
      scrollToField('name');
      return;
    }
    if (errors.customerPhone) {
      haptic('error');
      scrollToField('phone');
      return;
    }
    if (!service || !barber || !date || !time) {
      setSubmitError('اطلاعات نوبت کامل نیست؛ لطفاً مراحل رو دوباره بررسی کن.');
      setStep(!service ? 'service' : !barber ? 'barber' : 'time');
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const created = await createBooking({
        serviceId: service.id,
        barberId: barber.id,
        date,
        time,
        customerName: customerName.trim(),
        customerPhone: normalizePhone(customerPhone),
        note: note.trim() || undefined,
      });
      haptic('success');
      rememberBookingCode(created.code);
      setBooking(created);
      setSubmitting(false);
      submittingRef.current = false;
      setStep('success');
      onBooked(created);
    } catch (error: unknown) {
      submittingRef.current = false;
      setSubmitting(false);
      const message = getErrorMessage(error);
      const apiError = error instanceof ApiError ? error : null;
      const conflict = Boolean(apiError && (apiError.code === 'SLOT_UNAVAILABLE' || apiError.status === 409));
      setSubmitError(message);
      setSubmitConflict(conflict);
      if (apiError?.code === 'INVALID_PHONE') setFieldErrors((current) => ({ ...current, customerPhone: message }));
      if (apiError?.code === 'INVALID_NAME') setFieldErrors((current) => ({ ...current, customerName: message }));
      haptic('error');
      toast(message, 'error');
    }
  };

  const handleConflictRetry = () => {
    haptic('light');
    setSubmitError(null);
    setSubmitConflict(false);
    setTime(null);
    setAvailability(null);
    setAvailError(null);
    setStep('time');
    setRetryTick((value) => value + 1);
  };

  const handleCopyCode = async () => {
    if (!booking) return;
    const ok = await copyToClipboard(booking.code);
    if (!ok) {
      toast('کپی خودکار ممکن نشد؛ کد رو دستی یادداشت کن.', 'error');
      return;
    }
    setCopied(true);
    haptic('light');
    toast('کد پیگیری کپی شد', 'success');
    if (copiedTimerRef.current) window.clearTimeout(copiedTimerRef.current);
    copiedTimerRef.current = window.setTimeout(() => setCopied(false), 2200);
  };

  const handleAddToCalendar = () => {
    if (!booking) return;
    try {
      downloadIcs(booking, shop.name, shop.address);
      setCalendarAdded(true);
      haptic('light');
      toast('فایل تقویم ساخته شد؛ می‌تونی توی تقویمت بازش کنی.', 'success');
    } catch {
      toast('ساختن فایل تقویم ممکن نشد؛ لطفاً دوباره تلاش کن.', 'error');
    }
  };

  const handleSendToBot = () => {
    if (!booking) return;
    const sent = sendToBot({ type: 'booking', code: booking.code });
    if (!sent) {
      toast('ارسال جزئیات به ربات در این نسخه در دسترس نیست.', 'info');
      return;
    }
    haptic('light');
  };

  const handleRequestPhone = () => {
    const supported = requestPhoneFromBot((sharedPhone) => {
      if (!sharedPhone) {
        toast('شماره‌ای دریافت نشد؛ می‌تونی دستی واردش کنی.', 'info');
        return;
      }
      setCustomerPhone(normalizePhone(sharedPhone));
      setFieldErrors((current) => ({ ...current, customerPhone: undefined }));
      haptic('selection');
    });
    if (!supported) {
      toast('این قابلیت در نسخهٔ فعلی بله در دسترس نیست', 'info');
    }
  };

  const handlePhoneChange = (value: string) => {
    setCustomerPhone(value);
    if (fieldErrors.customerPhone) setFieldErrors((current) => ({ ...current, customerPhone: undefined }));
  };

  /* ---------- Derived render data ---------- */
  const stepIndex = step === 'success' ? -1 : STEPS.findIndex((item) => item.id === step);
  const stepMeta = step === 'success' ? null : STEP_TITLES[step];
  const todayLabel = useMemo(() => formatDateLong(date), [date]);
  const selectedDay = days.find((day) => day.date === date);
  const endTime = service && time ? addMinutesToTime(time, service.duration) : null;
  const groupedSlots = useMemo(() => {
    const groups: Record<'morning' | 'afternoon' | 'evening', AvailabilityResponse['slots']> = {
      morning: [],
      afternoon: [],
      evening: [],
    };
    if (availability?.slots) {
      for (const slot of availability.slots) groups[groupForTime(slot.time)].push(slot);
    }
    return groups;
  }, [availability]);
  const availableCount = availability?.slots.filter((slot) => slot.available).length ?? 0;
  const showDayClosed = Boolean(availability && (!availability.isWorkingDay || availability.slots.length === 0));
  const showAllFull = Boolean(availability && availability.isWorkingDay && availability.slots.length > 0 && availableCount === 0);

  /* Footer summary pieces */
  let summaryNode: React.ReactNode = null;
  if (step === 'service' && service) {
    summaryNode = (
      <>
        <span className="booking-foot__sum-label">انتخاب تو</span>
        <span className="booking-foot__sum-value">{service.title}</span>
        <span className="booking-foot__sum-sep" aria-hidden="true">•</span>
        <span className="booking-foot__sum-strong">{formatPrice(service.price)}</span>
      </>
    );
  } else if (step === 'barber' && service) {
    summaryNode = (
      <>
        <span className="booking-foot__sum-label">{service.title}</span>
        <span className="booking-foot__sum-sep" aria-hidden="true">•</span>
        <span className="booking-foot__sum-strong">{formatPrice(service.price)}</span>
        {barber && (
          <>
            <span className="booking-foot__sum-sep" aria-hidden="true">•</span>
            <span className="booking-foot__sum-value">{barber.name}</span>
          </>
        )}
      </>
    );
  } else if (step === 'time' && service) {
    summaryNode = time ? (
      <>
        <span className="booking-foot__sum-label">نوبت تو</span>
        <span className="booking-foot__sum-value">
          {selectedDay ? `${selectedDay.weekday} ${selectedDay.day} ${selectedDay.month}` : formatDateShort(date)}
        </span>
        <span className="booking-foot__sum-sep" aria-hidden="true">•</span>
        <span className="booking-foot__sum-strong" dir="ltr">
          {formatTime(time)}
          {endTime ? ` – ${formatTime(endTime)}` : ''}
        </span>
      </>
    ) : (
      <>
        <span className="booking-foot__sum-label">انتخاب تو</span>
        <span className="booking-foot__sum-value">{service.title}</span>
        <span className="booking-foot__sum-sep" aria-hidden="true">•</span>
        <span className="booking-foot__sum-strong">{formatPrice(service.price)}</span>
      </>
    );
  } else if (step === 'details' && service) {
    summaryNode = (
      <>
        <span className="booking-foot__sum-label">جمع کل</span>
        <span className="booking-foot__sum-strong">{formatPrice(service.price)}</span>
        <span className="booking-foot__sum-sep" aria-hidden="true">•</span>
        <span className="booking-foot__sum-value">{formatDuration(service.duration)}</span>
      </>
    );
  }

  const primaryLabel =
    step === 'service' || step === 'barber' || step === 'time' ? 'ادامه' : step === 'details' ? 'ثبت نهایی نوبت' : '';
  const primaryDisabled =
    submitting ||
    (step === 'service' && !serviceId) ||
    (step === 'barber' && !barberId) ||
    (step === 'time' && !time) ||
    (step === 'details' && availLoading);

  if (!open) return null;

  return (
    <div
      className="booking-overlay"
      ref={overlayRef}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closeModal();
      }}
    >
      <div
        className="booking-dialog"
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-title"
        dir="rtl"
      >
        <div className="booking-grab" aria-hidden="true" />

        <header className="booking-head">
          <div className="booking-head__text">
            <span className="booking-head__kicker">
              <Sparkles size={14} aria-hidden="true" />
              رزرو نوبت آنلاین
            </span>
            {step !== 'success' && stepMeta && (
              <h2 id="booking-title" ref={headingRef} tabIndex={-1} className="booking-head__title">
                {stepMeta.title}
              </h2>
            )}
          </div>
          <button
            type="button"
            className="booking-close"
            onClick={closeModal}
            disabled={submitting}
            aria-label="بستن پنجرهٔ رزرو"
          >
            {submitting ? <Loader2 size={20} className="booking-spin" aria-hidden="true" /> : <X size={20} aria-hidden="true" />}
          </button>
        </header>

        {step !== 'success' && (
          <div className="booking-progress">
            <ol className="booking-steps" aria-label="مراحل رزرو نوبت">
              {STEPS.map((item, index) => {
                const state = index < stepIndex ? 'done' : index === stepIndex ? 'active' : 'todo';
                return (
                  <li
                    key={item.id}
                    className={`booking-steps__item is-${state}${index <= stepIndex && index > 0 ? ' has-line' : ''}`}
                    aria-current={state === 'active' ? 'step' : undefined}
                  >
                    <span className="booking-steps__dot" aria-hidden="true">
                      {state === 'done' ? <Check size={14} strokeWidth={3} /> : toPersianDigits(index + 1)}
                    </span>
                    <span className="booking-steps__label">{item.short}</span>
                    <span className="sr-only">
                      {state === 'done' ? ' (انجام شد)' : state === 'active' ? ' (مرحلهٔ فعلی)' : ''}
                    </span>
                  </li>
                );
              })}
            </ol>
            <span className="booking-progress__count">
              مرحلهٔ {toPersianDigits(Math.min(stepIndex + 1, 4))} از ۴
            </span>
          </div>
        )}

        <div className="booking-body" ref={bodyRef}>
          {step === 'service' && (
            <div className="booking-step" key="service">
              <p className="booking-step__lead">{STEP_TITLES.service.lead}</p>
              <div className="booking-services" role="radiogroup" aria-label="انتخاب خدمت">
                {services.map((item) => {
                  const Icon = serviceIcon(item.icon);
                  const selected = serviceId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      className={`booking-service${selected ? ' is-selected' : ''}`}
                      onClick={() => handlePickService(item)}
                    >
                      <span className="booking-service__top">
                        <span className="booking-service__icon" aria-hidden="true">
                          <Icon size={22} />
                        </span>
                        <span className="booking-service__heading">
                          <span className="booking-service__title-row">
                            <span className="booking-service__title">{item.title}</span>
                            {item.popular && <span className="booking-service__badge">پیشنهاد آرتا</span>}
                          </span>
                          <span className="booking-service__subtitle">{item.subtitle}</span>
                        </span>
                        <span className="booking-service__radio" aria-hidden="true">
                          {selected && <Check size={14} strokeWidth={3} />}
                        </span>
                      </span>
                      <span className="booking-service__meta">
                        <span className="booking-service__meta-item">
                          <Clock size={14} aria-hidden="true" />
                          {formatDuration(item.duration)}
                        </span>
                        <span className="booking-service__meta-item booking-service__meta-item--price">
                          <Wallet size={14} aria-hidden="true" />
                          {formatPrice(item.price)}
                        </span>
                      </span>
                      <span className="booking-service__includes">
                        {item.includes.slice(0, 3).map((include) => (
                          <span key={include} className="booking-service__include">
                            <Check size={13} aria-hidden="true" />
                            {include}
                          </span>
                        ))}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 'barber' && (
            <div className="booking-step" key="barber">
              <p className="booking-step__lead">{STEP_TITLES.barber.lead}</p>
              <div className="booking-barbers" role="radiogroup" aria-label="انتخاب آرایشگر">
                {barbers.map((item) => {
                  const selected = barberId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      className={`booking-barber${selected ? ' is-selected' : ''}`}
                      onClick={() => handlePickBarber(item)}
                    >
                      <span className="booking-barber__avatar" aria-hidden="true">
                        <span className="booking-barber__initials">{item.name.slice(0, 1)}</span>
                        <img
                          src={resolveImage(item.avatar)}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          onError={(event) => {
                            event.currentTarget.hidden = true;
                          }}
                        />
                      </span>
                      <span className="booking-barber__body">
                        <span className="booking-barber__head">
                          <span className="booking-barber__name">{item.name}</span>
                          <span className="booking-barber__exp">{toPersianDigits(item.experienceYears)} سال تجربه</span>
                        </span>
                        <span className="booking-barber__role">{item.role}</span>
                        <span className="booking-barber__chips">
                          {item.specialties.slice(0, 2).map((specialty) => (
                            <span key={specialty} className="booking-barber__chip">
                              {specialty}
                            </span>
                          ))}
                        </span>
                      </span>
                      <span className="booking-barber__radio" aria-hidden="true">
                        {selected && <Check size={14} strokeWidth={3} />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 'time' && service && barber && (
            <div className="booking-step" key="time">
              <section className="booking-time" aria-label="انتخاب روز">
                <div className="booking-time__head">
                  <h3 className="booking-time__title">روز نوبت</h3>
                  <span className="booking-time__chosen">{selectedDay ? formatDateLong(selectedDay.date) : todayLabel}</span>
                </div>
                <div className="booking-days" role="group" aria-label="روزهای پیش رو">
                  {days.map((day) => {
                    const selected = day.date === date;
                    return (
                      <button
                        key={day.date}
                        type="button"
                        className={`booking-day${selected ? ' is-selected' : ''}${day.isToday ? ' is-today' : ''}`}
                        aria-pressed={selected}
                        aria-label={`${day.weekday} ${day.day} ${day.month}${day.isToday ? '، امروز' : ''}`}
                        onClick={() => handlePickDate(day.date)}
                      >
                        <span className="booking-day__weekday">{day.weekday}</span>
                        <span className="booking-day__num">{day.day}</span>
                        <span className="booking-day__month">{day.month}</span>
                        <span className="booking-day__today">{day.isToday ? 'امروز' : '\u00A0'}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="booking-lead-note">
                  <Info size={15} aria-hidden="true" />
                  حداقل {formatDuration(bookingCfg.minLeadMinutes)} قبل از نوبت قابل رزرو است.
                </p>
              </section>

              <section className="booking-avail" aria-label="ساعت‌های قابل انتخاب" aria-live="polite">
                {availLoading && (
                  <div className="booking-avail__loading">
                    <p className="booking-avail__loading-text">
                      <Loader2 size={17} className="booking-spin" aria-hidden="true" />
                      داریم ساعت‌های خالی رو چک می‌کنیم…
                    </p>
                    <div className="booking-skel" aria-hidden="true">
                      {[0, 1, 2].map((row) => (
                        <div key={row} className="booking-skel__group">
                          <span className="booking-skel__title" />
                          <div className="booking-skel__pills">
                            {[0, 1, 2, 3].map((pill) => (
                              <span key={pill} className="booking-skel__pill" />
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {!availLoading && availError && (
                  <div className="booking-error" role="alert">
                    <span className="booking-error__icon" aria-hidden="true">
                      <AlertCircle size={22} />
                    </span>
                    <p className="booking-error__title">ساعت‌های این روز رو نتونستیم بگیریم</p>
                    <p className="booking-error__text">{availError}</p>
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => setRetryTick((v) => v + 1)}>
                      <RefreshCw size={15} aria-hidden="true" />
                      تلاش دوباره
                    </button>
                  </div>
                )}

                {!availLoading && !availError && availability && showDayClosed && (
                  <div className="booking-empty">
                    <span className="booking-empty__art" aria-hidden="true">
                      <CalendarOff size={30} />
                    </span>
                    <p className="booking-empty__title">این روز نوبت آنلاین نداره</p>
                    <p className="booking-empty__text">
                      {availability.message || 'این روز آرایشگاه تعطیله؛ لطفاً روز دیگه‌ای رو انتخاب کن.'}
                    </p>
                    <p className="booking-empty__hint">
                      <ArrowLeft size={14} aria-hidden="true" />
                      روز دیگه‌ای رو انتخاب کن
                    </p>
                  </div>
                )}

                {!availLoading && !availError && availability && showAllFull && (
                  <div className="booking-warn" role="status">
                    <AlertCircle size={17} aria-hidden="true" />
                    <span>{availability.message || 'برای این روز نوبت آزادی نمونده؛ لطفاً روز یا ساعت دیگه‌ای رو انتخاب کن.'}</span>
                  </div>
                )}

                {!availLoading && !availError && availability && !showDayClosed && (
                  <>
                    {SLOT_GROUPS.map((group) => {
                      const slots = groupedSlots[group.id];
                      if (slots.length === 0) return null;
                      const GroupIcon = group.icon;
                      const groupAvailable = slots.filter((slot) => slot.available).length;
                      return (
                        <div key={group.id} className="booking-slots-group">
                          <div className="booking-slots-group__head">
                            <span className="booking-slots-group__title">
                              <GroupIcon size={16} aria-hidden="true" />
                              {group.label}
                            </span>
                            <span className="booking-slots-group__count">
                              {groupAvailable > 0 ? `${toPersianDigits(groupAvailable)} وقت خالی` : 'تکمیل'}
                            </span>
                          </div>
                          <div className="booking-slots" role="group" aria-label={`ساعت‌های ${group.label}`}>
                            {slots.map((slot) => {
                              const selected = time === slot.time;
                              return (
                                <button
                                  key={slot.time}
                                  type="button"
                                  className={`booking-slot${selected ? ' is-selected' : ''}`}
                                  disabled={!slot.available}
                                  aria-pressed={selected}
                                  aria-label={
                                    slot.available
                                      ? `ساعت ${formatTime(slot.time)}${selected ? '، انتخاب شده' : ''}`
                                      : `ساعت ${formatTime(slot.time)}، پر شده`
                                  }
                                  onClick={() => handlePickTime(slot.time)}
                                >
                                  {formatTime(slot.time)}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                    <p className="booking-avail__foot">
                      <Info size={14} aria-hidden="true" />
                      ساعت‌های پررنگ قابل انتخاب‌اند؛ ساعت‌های خط‌خورده پر شده‌ن.
                    </p>
                  </>
                )}
              </section>
            </div>
          )}

          {step === 'details' && service && barber && (
            <div className="booking-step" key="details">
              <p className="booking-step__lead">{STEP_TITLES.details.lead}</p>

              <section className="booking-summary" aria-label="خلاصهٔ نوبت">
                <div className="booking-summary__head">
                  <span className="booking-summary__icon" aria-hidden="true">
                    {(() => {
                      const Icon = serviceIcon(service.icon);
                      return <Icon size={20} />;
                    })()}
                  </span>
                  <div className="booking-summary__headtext">
                    <span className="booking-summary__title">{service.title}</span>
                    <span className="booking-summary__sub">
                      <UserRound size={13} aria-hidden="true" />
                      {barber.name}
                      <span aria-hidden="true">•</span>
                      {formatDuration(service.duration)}
                    </span>
                  </div>
                  <span className="booking-summary__price">{formatPrice(service.price)}</span>
                </div>
                <dl className="booking-summary__rows">
                  <div className="booking-summary__row">
                    <dt>
                      <CalendarDays size={15} aria-hidden="true" />
                      تاریخ
                    </dt>
                    <dd>{formatDateLong(date)}</dd>
                  </div>
                  <div className="booking-summary__row">
                    <dt>
                      <Clock size={15} aria-hidden="true" />
                      ساعت
                    </dt>
                    <dd>
                      {time ? formatTime(time) : '—'}
                      {endTime ? ` تا ${formatTime(endTime)}` : ''}
                    </dd>
                  </div>
                  <div className="booking-summary__row">
                    <dt>
                      <Wallet size={15} aria-hidden="true" />
                      مبلغ
                    </dt>
                    <dd>{formatPrice(service.price)}</dd>
                  </div>
                </dl>
              </section>

              <form id="booking-details-form" className="booking-form" onSubmit={handleSubmit} noValidate>
                <div className={`booking-field${fieldErrors.customerName ? ' is-invalid' : ''}`}>
                  <label className="booking-field__label" htmlFor="booking-name">
                    نام و نام خانوادگی
                    <span className="booking-field__req" aria-hidden="true">*</span>
                  </label>
                  <div className="booking-field__control">
                    <UserRound size={17} className="booking-field__icon" aria-hidden="true" />
                    <input
                      ref={nameRef}
                      id="booking-name"
                      name="name"
                      type="text"
                      className="booking-input"
                      placeholder="مثلاً علی رضایی"
                      autoComplete="name"
                      maxLength={60}
                      value={customerName}
                      onChange={(event) => {
                        setCustomerName(event.target.value);
                        if (fieldErrors.customerName) setFieldErrors((current) => ({ ...current, customerName: undefined }));
                      }}
                      aria-required="true"
                      aria-invalid={Boolean(fieldErrors.customerName)}
                      aria-describedby={fieldErrors.customerName ? 'booking-name-error' : undefined}
                    />
                  </div>
                  {fieldErrors.customerName && (
                    <p id="booking-name-error" className="booking-field__error" role="alert">
                      <AlertCircle size={14} aria-hidden="true" />
                      {fieldErrors.customerName}
                    </p>
                  )}
                </div>

                <div className={`booking-field${fieldErrors.customerPhone ? ' is-invalid' : ''}`}>
                  <label className="booking-field__label" htmlFor="booking-phone">
                    شمارهٔ موبایل
                    <span className="booking-field__req" aria-hidden="true">*</span>
                  </label>
                  <div className="booking-field__control">
                    <Phone size={16} className="booking-field__icon" aria-hidden="true" />
                    <input
                      ref={phoneRef}
                      id="booking-phone"
                      name="phone"
                      type="tel"
                      inputMode="tel"
                      dir="ltr"
                      className="booking-input booking-input--ltr"
                      placeholder="۰۹۱۲۱۲۳۴۵۶۷"
                      autoComplete="tel"
                      maxLength={20}
                      value={customerPhone}
                      onChange={(event) => handlePhoneChange(event.target.value)}
                      onBlur={() => {
                        if (isValidIranMobile(customerPhone)) setCustomerPhone(normalizePhone(customerPhone));
                      }}
                      aria-required="true"
                      aria-invalid={Boolean(fieldErrors.customerPhone)}
                      aria-describedby={
                        fieldErrors.customerPhone ? 'booking-phone-error booking-phone-hint' : 'booking-phone-hint'
                      }
                    />
                  </div>
                  {fieldErrors.customerPhone ? (
                    <p id="booking-phone-error" className="booking-field__error" role="alert">
                      <AlertCircle size={14} aria-hidden="true" />
                      {fieldErrors.customerPhone}
                    </p>
                  ) : (
                    <p id="booking-phone-hint" className="booking-field__hint">
                      کد پیگیری و پیام‌های نوبت به همین شماره مربوط می‌شن.
                    </p>
                  )}
                  {platform.kind === 'bale' && (
                    <button
                      type="button"
                      className="booking-bale-btn"
                      onClick={handleRequestPhone}
                    >
                      <Send size={15} aria-hidden="true" />
                      دریافت شماره از بله
                    </button>
                  )}
                </div>

                <div className="booking-field">
                  <div className="booking-field__labelrow">
                    <label className="booking-field__label" htmlFor="booking-note">
                      توضیحات <span className="booking-field__optional">(اختیاری)</span>
                    </label>
                    <span
                      className={`booking-field__count${note.length > 280 ? ' is-near-limit' : ''}`}
                      aria-hidden="true"
                    >
                      {toPersianDigits(note.length)} از ۳۰۰
                    </span>
                  </div>
                  <textarea
                    id="booking-note"
                    name="note"
                    className="booking-textarea"
                    rows={3}
                    maxLength={300}
                    placeholder="مثلاً: مدل کوتاهی خاصی مد نظرمه، یا با کودک میام…"
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    aria-describedby="booking-note-hint"
                  />
                  <p id="booking-note-hint" className="booking-field__hint">
                    هر توضیحی که کمک می‌کنه بهتر آمادهت کنیم، همین‌جا بنویس.
                  </p>
                </div>
              </form>

              {submitError && (
                <div className="booking-alert" role="alert">
                  <span className="booking-alert__icon" aria-hidden="true">
                    <AlertCircle size={20} />
                  </span>
                  <div className="booking-alert__body">
                    <p className="booking-alert__title">
                      {submitConflict ? 'این ساعت همین الان پر شد' : 'ثبت نوبت انجام نشد'}
                    </p>
                    <p className="booking-alert__text">{submitError}</p>
                    {submitConflict && (
                      <button type="button" className="btn btn--sm btn--ghost booking-alert__action" onClick={handleConflictRetry}>
                        <Clock size={15} aria-hidden="true" />
                        انتخاب ساعت دیگر
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {step === 'success' && booking && (
            <div className="booking-step booking-success" key="success">
              <div className="booking-success__hero">
                <span
                  className={`booking-success__badge${
                    booking.status === 'pending' ? ' booking-success__badge--pending' : ''
                  }`}
                  aria-hidden="true"
                >
                  <span className="booking-success__halo" />
                  <span className="booking-success__halo booking-success__halo--delay" />
                  <span className="booking-success__check">
                    <Check size={38} strokeWidth={2.6} />
                  </span>
                </span>
                <h2 id="booking-title" ref={headingRef} tabIndex={-1} className="booking-success__title">
                  {booking.status === 'confirmed' ? 'نوبتت قطعی شد!' : 'درخواست نوبتت ثبت شد!'}
                </h2>
                <p className="booking-success__lead">
                  {booking.status === 'confirmed'
                    ? 'صندلیت رزرو شد؛ سر ساعت منتظرتیم. کد پیگیری رو یه جا نگه دار.'
                    : 'درخواستت ثبت شد و به‌زودی تأیید می‌شه. کد پیگیری رو یه جا نگه دار.'}
                </p>
              </div>

              <div className="booking-code">
                <span className="booking-code__label">کد پیگیری</span>
                <div className="booking-code__row">
                  <span className="booking-code__pill font-display" dir="ltr">
                    {booking.code}
                  </span>
                  <button
                    type="button"
                    className={`booking-code__copy${copied ? ' is-copied' : ''}`}
                    onClick={handleCopyCode}
                    aria-label="کپی کد پیگیری"
                    title="کپی کد پیگیری"
                  >
                    {copied ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
                  </button>
                </div>
              </div>

              <section className="booking-summary booking-summary--success" aria-label="جزئیات نوبت">
                <div className="booking-summary__head">
                  <span className="booking-summary__icon" aria-hidden="true">
                    {(() => {
                      const Icon = serviceIcon(contentService(booking.serviceId)?.icon);
                      return <Icon size={20} />;
                    })()}
                  </span>
                  <div className="booking-summary__headtext">
                    <span className="booking-summary__title">{booking.serviceTitle}</span>
                    <span className="booking-summary__sub">
                      <UserRound size={13} aria-hidden="true" />
                      {booking.barberName}
                    </span>
                  </div>
                  <span className={`booking-status booking-status--${booking.status}`}>{statusLabel(booking.status)}</span>
                </div>
                <dl className="booking-summary__rows">
                  <div className="booking-summary__row">
                    <dt>
                      <CalendarDays size={15} aria-hidden="true" />
                      تاریخ
                    </dt>
                    <dd>{formatDateLong(booking.date)}</dd>
                  </div>
                  <div className="booking-summary__row">
                    <dt>
                      <Clock size={15} aria-hidden="true" />
                      ساعت
                    </dt>
                    <dd>
                      {formatTime(booking.time)} تا {formatTime(booking.endTime)}
                    </dd>
                  </div>
                  <div className="booking-summary__row">
                    <dt>
                      <Wallet size={15} aria-hidden="true" />
                      مبلغ
                    </dt>
                    <dd className="booking-summary__amount">{formatPrice(booking.price)}</dd>
                  </div>
                </dl>
                <p className="booking-address">
                  <MapPin size={15} aria-hidden="true" />
                  <span>{shop.address}</span>
                </p>
              </section>

              <div className="booking-success__actions">
                <button type="button" className="btn btn--primary btn--block" onClick={onClose}>
                  <CheckCircle2 size={18} aria-hidden="true" />
                  باشه، مرسی
                </button>
                <div className="booking-success__secondary">
                  <button
                    type="button"
                    className={`btn btn--ghost booking-success__cal${calendarAdded ? ' is-done' : ''}`}
                    onClick={handleAddToCalendar}
                  >
                    {calendarAdded ? <Check size={17} aria-hidden="true" /> : <CalendarPlus size={17} aria-hidden="true" />}
                    {calendarAdded ? 'به تقویم اضافه شد' : 'افزودن به تقویم'}
                  </button>
                  {platform.isMiniApp && (
                    <button type="button" className="btn btn--ghost" onClick={handleSendToBot}>
                      <Send size={16} aria-hidden="true" />
                      ارسال جزئیات به ربات
                    </button>
                  )}
                </div>
              </div>

              <p className="booking-success__hint">
                <Info size={15} aria-hidden="true" />
                کد پیگیری رو نگه دار؛ برای مشاهده یا لغو به «نوبت‌های من» سر بزن.
              </p>
            </div>
          )}
        </div>

        {step !== 'success' && step !== 'details' && (
          <footer className="booking-foot">
            {summaryNode && <div className="booking-foot__summary">{summaryNode}</div>}
            <div className="booking-foot__actions">
              <button type="button" className="btn btn--ghost booking-foot__back" onClick={goBack}>
                <ArrowRight size={17} aria-hidden="true" />
                {step === 'service' ? 'انصراف' : 'مرحله قبل'}
              </button>
              <button
                type="button"
                className="btn btn--primary booking-foot__primary"
                onClick={goNext}
                disabled={primaryDisabled}
              >
                {primaryLabel}
                <ChevronLeft size={18} aria-hidden="true" />
              </button>
            </div>
          </footer>
        )}

        {step === 'details' && (
          <footer className="booking-foot">
            {summaryNode && <div className="booking-foot__summary">{summaryNode}</div>}
            <div className="booking-foot__actions">
              <button type="button" className="btn btn--ghost booking-foot__back" onClick={goBack} disabled={submitting}>
                <ArrowRight size={17} aria-hidden="true" />
                مرحله قبل
              </button>
              <button
                type="submit"
                form="booking-details-form"
                className="btn btn--primary booking-foot__primary"
                disabled={primaryDisabled}
              >
                {submitting ? (
                  <>
                    <Loader2 size={18} className="booking-spin" aria-hidden="true" />
                    در حال ثبت نوبت…
                  </>
                ) : (
                  <>
                    {primaryLabel}
                    <Check size={18} aria-hidden="true" />
                  </>
                )}
              </button>
            </div>
          </footer>
        )}
      </div>
    </div>
  );
}

function statusLabel(status: Booking['status']): string {
  switch (status) {
    case 'confirmed':
      return 'تأیید شده';
    case 'pending':
      return 'در انتظار تأیید';
    case 'completed':
      return 'انجام شده';
    case 'cancelled':
      return 'لغو شده';
    default:
      return '';
  }
}
