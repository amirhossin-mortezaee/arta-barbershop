import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Ban,
  CalendarDays,
  CalendarPlus,
  CalendarX2,
  Check,
  Clock,
  Copy,
  Crown,
  Droplets,
  Info,
  Loader2,
  Palette,
  Plus,
  RefreshCw,
  Scissors,
  Smile,
  Sparkles,
  StickyNote,
  Ticket,
  UserRound,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react';
import { contentService, useContent } from '../lib/content';
import {
  formatDateLong,
  formatDuration,
  formatPrice,
  formatTime,
  tehranDateTimeToEpochMs,
  toPersianDigits,
} from '../lib/format';
import { cancelBooking, lookupBookings } from '../lib/api';
import { ApiError, getErrorMessage } from '../lib/apiError';
import { haptic, hideBackButton, showBackButton } from '../lib/platform';
import type { Booking, BookingStatus, ToastFn } from '../types';

interface MyBookingsModalProps {
  open: boolean;
  version: number;
  onClose: () => void;
  onBook: () => void;
  toast: ToastFn;
}

const MY_BOOKINGS_KEY = 'arta.myBookings.v1';

const SERVICE_ICONS: Record<string, LucideIcon> = {
  scissors: Scissors,
  sparkles: Sparkles,
  crown: Crown,
  smile: Smile,
  palette: Palette,
  droplets: Droplets,
};

const STATUS_META: Record<BookingStatus, { label: string; icon: LucideIcon }> = {
  confirmed: { label: 'تأیید شده', icon: Check },
  pending: { label: 'در انتظار تأیید', icon: Clock },
  completed: { label: 'انجام شده', icon: Check },
  cancelled: { label: 'لغو شده', icon: Ban },
};

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

function readStoredCodes(): string[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(MY_BOOKINGS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const codes: string[] = [];
    for (const item of parsed) {
      if (typeof item !== 'string') continue;
      const code = item.trim().toUpperCase();
      if (!code || seen.has(code)) continue;
      seen.add(code);
      codes.push(code);
    }
    return codes;
  } catch {
    return [];
  }
}

function bookingEpoch(booking: Booking): number {
  return tehranDateTimeToEpochMs(booking.date, booking.time);
}

function byDateTimeAsc(a: Booking, b: Booking): number {
  return `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`);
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

export default function MyBookingsModal({ open, version, onClose, onBook, toast }: MyBookingsModalProps) {
  const { shop, booking: bookingRules } = useContent();
  const [codes, setCodes] = useState<string[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmCode, setConfirmCode] = useState<string | null>(null);
  const [cancellingCode, setCancellingCode] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());

  const overlayRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const requestRef = useRef(0);
  const copiedTimerRef = useRef<number | null>(null);
  const cancellingRef = useRef<string | null>(null);

  const load = useCallback(async (options: { silent?: boolean } = {}) => {
    const stored = readStoredCodes();
    setCodes(stored);
    setConfirmCode(null);
    setNowTick(Date.now());

    const requestId = ++requestRef.current;
    if (stored.length === 0) {
      setBookings([]);
      setError(null);
      setLoading(false);
      return;
    }
    if (!options.silent) {
      setLoading(true);
      setError(null);
      setBookings([]);
    }
    try {
      const found = await lookupBookings(stored);
      if (requestId !== requestRef.current) return;
      setBookings(found);
      setError(null);
      setLoading(false);
    } catch (err: unknown) {
      if (requestId !== requestRef.current) return;
      setLoading(false);
      if (!options.silent) setError(getErrorMessage(err));
    }
  }, []);

  /* Reload whenever the modal opens or a new booking was made elsewhere. */
  useEffect(() => {
    if (!open) return;
    void load();
  }, [open, version, load]);

  useEffect(() => {
    if (!open) return;
    setCopiedCode(null);
    setConfirmCode(null);
    setCancellingCode(null);
    cancellingRef.current = null;
    if (copiedTimerRef.current) {
      window.clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = null;
    }
  }, [open]);

  /* Refresh relative time ("is this still upcoming?") every minute while open. */
  useEffect(() => {
    if (!open) return;
    const timer = window.setInterval(() => setNowTick(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, [open]);

  /* ---------- Body scroll lock ---------- */
  useEffect(() => {
    if (!open) return;
    document.body.classList.add('no-scroll');
    return () => {
      document.body.classList.remove('no-scroll');
    };
  }, [open]);

  /* ---------- Native back button ---------- */
  useEffect(() => {
    if (!open) return;
    showBackButton(onClose);
    return () => hideBackButton(onClose);
  }, [open, onClose]);

  /* ---------- Escape, Tab trap & focus restore ---------- */
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const raf = window.requestAnimationFrame(() => headingRef.current?.focus({ preventScroll: true }));

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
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
    return () => {
      window.cancelAnimationFrame(raf);
      document.removeEventListener('keydown', onKeyDown);
      if (previous && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, [open, onClose]);

  useEffect(
    () => () => {
      if (copiedTimerRef.current) window.clearTimeout(copiedTimerRef.current);
    },
    [],
  );

  const { upcoming, history } = useMemo(() => {
    const upcomingList: Booking[] = [];
    const historyList: Booking[] = [];
    for (const booking of bookings) {
      const active = booking.status === 'confirmed' || booking.status === 'pending';
      if (active && bookingEpoch(booking) >= nowTick) upcomingList.push(booking);
      else historyList.push(booking);
    }
    upcomingList.sort(byDateTimeAsc);
    historyList.sort((a, b) => byDateTimeAsc(b, a));
    return { upcoming: upcomingList, history: historyList };
  }, [bookings, nowTick]);

  const handleCopy = async (code: string) => {
    const ok = await copyToClipboard(code);
    if (!ok) {
      toast('کپی خودکار ممکن نشد؛ کد رو دستی یادداشت کن.', 'error');
      return;
    }
    setCopiedCode(code);
    haptic('light');
    toast('کد پیگیری کپی شد', 'success');
    if (copiedTimerRef.current) window.clearTimeout(copiedTimerRef.current);
    copiedTimerRef.current = window.setTimeout(() => setCopiedCode((current) => (current === code ? null : current)), 2200);
  };

  const handleBookNew = () => {
    haptic('light');
    onBook();
    onClose();
  };

  const handleAskCancel = (code: string) => {
    haptic('light');
    setConfirmCode(code);
  };

  const handleConfirmCancel = async (code: string) => {
    if (cancellingRef.current) return;
    cancellingRef.current = code;
    setCancellingCode(code);
    try {
      const updated = await cancelBooking(code);
      cancellingRef.current = null;
      setCancellingCode(null);
      setConfirmCode(null);
      setNowTick(Date.now());
      setBookings((current) => current.map((item) => (item.code === updated.code ? updated : item)));
      haptic('success');
      toast('نوبتت لغو شد', 'success');
      // Recompute upcoming/history from the source of truth without flashing a skeleton.
      void load({ silent: true });
    } catch (err: unknown) {
      cancellingRef.current = null;
      setCancellingCode(null);
      setConfirmCode(null);
      const message = getErrorMessage(err);
      haptic('error');
      toast(message, 'error');
      if (err instanceof ApiError && err.status === 404) {
        void load({ silent: true });
      } else {
        // Sync with the server (e.g. the deadline passed, or it was already cancelled).
        void load({ silent: true });
      }
    }
  };

  const canCancel = (booking: Booking) =>
    bookingEpoch(booking) - Date.now() >= bookingRules.cancelDeadlineMinutes * 60_000;

  if (!open) return null;

  const hasStoredCodes = codes.length > 0;
  const showInitialLoading = loading && bookings.length === 0;
  const foundNothing = !loading && !error && hasStoredCodes && bookings.length === 0;

  const renderCard = (booking: Booking, isUpcoming: boolean) => {
    const service = contentService(booking.serviceId);
    const ServiceIcon = (service?.icon && SERVICE_ICONS[service.icon]) || Ticket;
    const status = STATUS_META[booking.status];
    const StatusIcon = status.icon;
    const eligible = isUpcoming && canCancel(booking);
    const confirming = confirmCode === booking.code;
    const cancelling = cancellingCode === booking.code;

    return (
      <article
        key={booking.code}
        className={`mybookings-card${isUpcoming ? '' : ' is-past'}${confirming ? ' is-confirming' : ''}`}
      >
        <div className="mybookings-card__top">
          <div className="mybookings-card__identity">
            <span className="mybookings-card__icon" aria-hidden="true">
              <ServiceIcon size={20} />
            </span>
            <div className="mybookings-card__titles">
              <h3 className="mybookings-card__title">{booking.serviceTitle}</h3>
              <p className="mybookings-card__barber">
                <UserRound size={14} aria-hidden="true" />
                {booking.barberName}
              </p>
            </div>
          </div>
          <span className={`mybookings-status mybookings-status--${booking.status}`}>
            <StatusIcon size={13} aria-hidden="true" />
            {status.label}
          </span>
        </div>

        <dl className="mybookings-card__meta">
          <div className="mybookings-card__meta-item">
            <dt>
              <CalendarDays size={14} aria-hidden="true" />
              تاریخ
            </dt>
            <dd>{formatDateLong(booking.date)}</dd>
          </div>
          <div className="mybookings-card__meta-item">
            <dt>
              <Clock size={14} aria-hidden="true" />
              ساعت
            </dt>
            <dd>
              {formatTime(booking.time)} تا {formatTime(booking.endTime)}
            </dd>
          </div>
          <div className="mybookings-card__meta-item">
            <dt>
              <Wallet size={14} aria-hidden="true" />
              هزینه
            </dt>
            <dd className="mybookings-card__price">{formatPrice(booking.price)}</dd>
          </div>
        </dl>

        {booking.note && (
          <p className="mybookings-card__note">
            <StickyNote size={14} aria-hidden="true" />
            <span>{booking.note}</span>
          </p>
        )}

        <div className="mybookings-card__foot">
          <div className="mybookings-code">
            <span className="mybookings-code__label">کد پیگیری</span>
            <span className="mybookings-code__value font-display" dir="ltr">
              {booking.code}
            </span>
            <button
              type="button"
              className={`mybookings-code__copy${copiedCode === booking.code ? ' is-copied' : ''}`}
              onClick={() => void handleCopy(booking.code)}
              aria-label={`کپی کد پیگیری ${booking.code}`}
              title="کپی کد پیگیری"
            >
              {copiedCode === booking.code ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
            </button>
          </div>

          {isUpcoming && eligible && !confirming && (
            <button
              type="button"
              className="mybookings-cancel-link"
              onClick={() => handleAskCancel(booking.code)}
              disabled={cancellingCode !== null}
            >
              <Ban size={15} aria-hidden="true" />
              لغو نوبت
            </button>
          )}
        </div>

        {isUpcoming && !eligible && (
          <p className="mybookings-deadline">
            <Info size={14} aria-hidden="true" />
            لغو فقط تا {formatDuration(bookingRules.cancelDeadlineMinutes)} قبل از نوبت امکان‌پذیره
          </p>
        )}

        {confirming && (
          <div className="mybookings-confirm" role="group" aria-label="تأیید لغو نوبت">
            <p className="mybookings-confirm__text">
              <AlertCircle size={17} aria-hidden="true" />
              مطمئنی می‌خوای لغو کنی؟ این کار برگشت‌پذیر نیست.
            </p>
            <div className="mybookings-confirm__actions">
              <button
                type="button"
                className="btn btn--sm mybookings-btn--danger"
                onClick={() => void handleConfirmCancel(booking.code)}
                disabled={cancelling}
              >
                {cancelling ? (
                  <Loader2 size={16} className="mybookings-spin" aria-hidden="true" />
                ) : (
                  <Check size={16} aria-hidden="true" />
                )}
                {cancelling ? 'در حال لغو…' : 'بله، لغو کن'}
              </button>
              <button
                type="button"
                className="btn btn--sm btn--ghost"
                onClick={() => setConfirmCode(null)}
                disabled={cancelling}
              >
                انصراف
              </button>
            </div>
          </div>
        )}
      </article>
    );
  };

  return (
    <div
      className="mybookings-overlay"
      ref={overlayRef}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="mybookings-dialog"
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="mybookings-title"
        dir="rtl"
      >
        <div className="mybookings-grab" aria-hidden="true" />

        <header className="mybookings-head">
          <div className="mybookings-head__text">
            <span className="mybookings-head__kicker">
              <CalendarDays size={14} aria-hidden="true" />
              پیگیری نوبت‌ها
            </span>
            <h2 id="mybookings-title" ref={headingRef} tabIndex={-1} className="mybookings-head__title">
              نوبت‌های من
            </h2>
            <p className="mybookings-head__sub">
              وضعیت نوبت‌هات رو ببین، کد پیگیری رو کپی کن یا تا {formatDuration(bookingRules.cancelDeadlineMinutes)} قبل از
              نوبت لغوش کن.
            </p>
          </div>
          <div className="mybookings-head__tools">
            {hasStoredCodes && (
              <button
                type="button"
                className="mybookings-iconbtn"
                onClick={() => void load()}
                disabled={loading || cancellingCode !== null}
                aria-label="به‌روزرسانی نوبت‌ها"
                title="به‌روزرسانی نوبت‌ها"
              >
                <RefreshCw size={18} className={loading ? 'mybookings-spin' : undefined} aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              className="mybookings-iconbtn mybookings-iconbtn--close"
              onClick={onClose}
              aria-label="بستن نوبت‌های من"
              title="بستن"
            >
              <X size={19} aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className="mybookings-body">
          {!hasStoredCodes && (
            <div className="mybookings-empty">
              <span className="mybookings-empty__art" aria-hidden="true">
                <CalendarPlus size={34} />
              </span>
              <h3 className="mybookings-empty__title">هنوز نوبتی ثبت نکردی</h3>
              <p className="mybookings-empty__text">
                اولین نوبتت رو رزرو کن تا اینجا دم دستت باشه؛ کد پیگیری، وضعیت نوبت و امکان لغو تا{' '}
                {formatDuration(bookingRules.cancelDeadlineMinutes)} قبل از نوبت، همه از همین‌جا.
              </p>
              <button type="button" className="btn btn--primary btn--block mybookings-empty__cta" onClick={handleBookNew}>
                <Plus size={18} aria-hidden="true" />
                رزرو اولین نوبت
              </button>
              <p className="mybookings-empty__hint">
                <Sparkles size={14} aria-hidden="true" />
                {toPersianDigits(6)} خدمت، {toPersianDigits(3)} استایلیست حرفه‌ای، رزرو در کمتر از {toPersianDigits(2)} دقیقه
              </p>
            </div>
          )}

          {hasStoredCodes && error && (
            <div className="mybookings-error" role="alert">
              <span className="mybookings-error__icon" aria-hidden="true">
                <AlertCircle size={24} />
              </span>
              <h3 className="mybookings-error__title">نتونستیم نوبت‌هات رو بگیریم</h3>
              <p className="mybookings-error__text">{error}</p>
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => void load()}>
                <RefreshCw size={15} aria-hidden="true" />
                تلاش دوباره
              </button>
            </div>
          )}

          {hasStoredCodes && showInitialLoading && (
            <div className="mybookings-loading" aria-live="polite">
              <p className="mybookings-loading__text">
                <Loader2 size={17} className="mybookings-spin" aria-hidden="true" />
                داریم نوبت‌هات رو چک می‌کنیم…
              </p>
              {[0, 1].map((item) => (
                <div key={item} className="mybookings-skel" aria-hidden="true">
                  <div className="mybookings-skel__top">
                    <span className="mybookings-skel__bar mybookings-skel__bar--icon" />
                    <span className="mybookings-skel__bar mybookings-skel__bar--title" />
                    <span className="mybookings-skel__bar mybookings-skel__bar--badge" />
                  </div>
                  <div className="mybookings-skel__meta">
                    <span className="mybookings-skel__bar" />
                    <span className="mybookings-skel__bar" />
                    <span className="mybookings-skel__bar" />
                  </div>
                  <div className="mybookings-skel__foot">
                    <span className="mybookings-skel__bar mybookings-skel__bar--code" />
                    <span className="mybookings-skel__bar mybookings-skel__bar--action" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {!loading && !error && foundNothing && (
            <div className="mybookings-empty">
              <span className="mybookings-empty__art mybookings-empty__art--muted" aria-hidden="true">
                <CalendarX2 size={34} />
              </span>
              <p className="mybookings-note">
                <Info size={15} aria-hidden="true" />
                نوبتی با کدهای ذخیره‌شده پیدا نشد
              </p>
              <h3 className="mybookings-empty__title">نوبتی پیدا نشد</h3>
              <p className="mybookings-empty__text">
                شاید کد پیگیری پاک شده یا نوبت از سمت آرایشگاه حذف شده. می‌تونی یه نوبت جدید رزرو کنی.
              </p>
              <button type="button" className="btn btn--primary btn--block mybookings-empty__cta" onClick={handleBookNew}>
                <Plus size={18} aria-hidden="true" />
                رزرو نوبت جدید
              </button>
            </div>
          )}

          {!loading && !error && bookings.length > 0 && (
            <>
              {upcoming.length > 0 && (
                <section className="mybookings-section" aria-label="نوبت‌های پیش رو">
                  <div className="mybookings-section__head">
                    <h3 className="mybookings-section__title">
                      <CalendarDays size={16} aria-hidden="true" />
                      نوبت‌های پیش رو
                    </h3>
                    <span className="mybookings-section__count">{toPersianDigits(upcoming.length)} نوبت</span>
                  </div>
                  <div className="mybookings-list">{upcoming.map((booking) => renderCard(booking, true))}</div>
                </section>
              )}

              {history.length > 0 && (
                <section
                  className={`mybookings-section${upcoming.length > 0 ? ' mybookings-section--history' : ''}`}
                  aria-label="گذشته و لغوشده‌ها"
                >
                  <div className="mybookings-section__head">
                    <h3 className="mybookings-section__title mybookings-section__title--muted">
                      <Clock size={16} aria-hidden="true" />
                      گذشته / لغوشده‌ها
                    </h3>
                    <span className="mybookings-section__count">{toPersianDigits(history.length)} نوبت</span>
                  </div>
                  <div className="mybookings-list">{history.map((booking) => renderCard(booking, false))}</div>
                </section>
              )}

              <p className="mybookings-foot-note">
                <Info size={14} aria-hidden="true" />
                برای جابه‌جایی زمان نوبت، اول نوبت فعلی رو لغو کن و بعد دوباره رزرو کن؛ یا با آرایشگاه تماس بگیر:{' '}
                <a href={`tel:${shop.phone}`} dir="ltr">
                  {shop.phoneDisplay}
                </a>
              </p>
            </>
          )}
        </div>

        {hasStoredCodes && bookings.length > 0 && !error && (
          <footer className="mybookings-foot">
            <button type="button" className="btn btn--primary btn--block" onClick={handleBookNew}>
              <Plus size={18} aria-hidden="true" />
              رزرو نوبت جدید
            </button>
          </footer>
        )}
      </div>
    </div>
  );
}
