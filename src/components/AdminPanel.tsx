import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  BadgeCheck,
  Ban,
  CalendarClock,
  CalendarDays,
  Check,
  CheckCheck,
  CircleCheck,
  CircleX,
  ClipboardList,
  Clock,
  Copy,
  Eye,
  EyeOff,
  HardDrive,
  Hourglass,
  Info,
  KeyRound,
  Loader2,
  LockKeyhole,
  LogIn,
  LogOut,
  PenLine,
  RefreshCw,
  RotateCcw,
  Scissors,
  ScrollText,
  Search,
  SearchX,
  ShieldCheck,
  StickyNote,
  UserRound,
  Wallet,
  Wifi,
  X,
  type LucideIcon,
} from 'lucide-react';
import {
  formatDateLong,
  formatDateShort,
  formatPhoneDisplay,
  formatPrice,
  formatTime,
  getTehranNow,
  normalizePhone,
  toEnglishDigits,
  toPersianDigits,
} from '../lib/format';
import {
  adminGetBookings,
  adminLogin,
  adminUpdateBookingStatus,
  getDataMode,
  type DataMode,
} from '../lib/api';
import { ApiError, getErrorMessage } from '../lib/apiError';
import { haptic, hideBackButton, showBackButton } from '../lib/platform';
import AdminContent from './AdminContent';
import type { AdminRange, AdminStats, Booking, BookingStatus, ToastFn } from '../types';

interface AdminPanelProps {
  open: boolean;
  onClose: () => void;
  toast: ToastFn;
}

const ADMIN_SESSION_KEY = 'arta.adminKey';

const EMPTY_STATS: AdminStats = { total: 0, pending: 0, confirmed: 0, completed: 0, cancelled: 0, revenue: 0 };

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

interface StatusStyle {
  label: string;
  icon: LucideIcon;
}

const STATUS_META: Record<BookingStatus, StatusStyle> = {
  pending: { label: 'در انتظار تأیید', icon: Hourglass },
  confirmed: { label: 'تأیید شده', icon: CircleCheck },
  completed: { label: 'انجام شده', icon: BadgeCheck },
  cancelled: { label: 'لغو شده', icon: CircleX },
};

type ActionTone = 'primary' | 'success' | 'danger' | 'neutral';

interface StatusAction {
  status: BookingStatus;
  label: string;
  tone: ActionTone;
  icon: LucideIcon;
  toastMessage: string;
}

const STATUS_ACTIONS: Record<BookingStatus, StatusAction[]> = {
  pending: [
    { status: 'confirmed', label: 'تأیید', tone: 'primary', icon: Check, toastMessage: 'نوبت تأیید شد.' },
    { status: 'cancelled', label: 'لغو', tone: 'danger', icon: Ban, toastMessage: 'نوبت لغو شد.' },
  ],
  confirmed: [
    { status: 'completed', label: 'انجام شد', tone: 'success', icon: CheckCheck, toastMessage: 'نوبت انجام‌شده ثبت شد.' },
    { status: 'cancelled', label: 'لغو', tone: 'danger', icon: Ban, toastMessage: 'نوبت لغو شد.' },
  ],
  cancelled: [
    { status: 'confirmed', label: 'بازفعالی', tone: 'neutral', icon: RotateCcw, toastMessage: 'نوبت دوباره فعال شد.' },
  ],
  completed: [
    {
      status: 'confirmed',
      label: 'بازگردانی به تأیید',
      tone: 'neutral',
      icon: RotateCcw,
      toastMessage: 'نوبت به وضعیت تأییدشده برگشت.',
    },
  ],
};

const RANGE_TABS: Array<{ id: AdminRange; label: string; icon: LucideIcon }> = [
  { id: 'upcoming', label: 'پیش رو', icon: CalendarClock },
  { id: 'today', label: 'امروز', icon: CalendarDays },
  { id: 'all', label: 'همه', icon: ScrollText },
];

const EMPTY_COPY: Record<AdminRange, { title: string; text: string }> = {
  upcoming: {
    title: 'نوبت پیش‌رویی وجود نداره',
    text: 'نوبت‌های تأییدشده و در انتظار از امروز به بعد، همین‌جا نمایش داده می‌شن.',
  },
  today: {
    title: 'برای امروز نوبتی ثبت نشده',
    text: 'هر نوبتی که برای امروز ثبت بشه، بلافاصله توی این لیست ظاهر می‌شه.',
  },
  all: {
    title: 'هنوز هیچ نوبتی ثبت نشده',
    text: 'اولین نوبتی که از سایت یا مینی‌اپ ثبت بشه، اینجا نمایش داده می‌شه.',
  },
};

function readStoredKey(): string {
  try {
    if (typeof sessionStorage === 'undefined') return '';
    return (sessionStorage.getItem(ADMIN_SESSION_KEY) || '').trim();
  } catch {
    return '';
  }
}

function storeKey(key: string): void {
  try {
    if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(ADMIN_SESSION_KEY, key);
  } catch {
    // Private mode or blocked storage: the session still lives in React state.
  }
}

function clearStoredKey(): void {
  try {
    if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(ADMIN_SESSION_KEY);
  } catch {
    // ignore
  }
}

function normalizeSearchText(value: string): string {
  return toEnglishDigits(value.toLowerCase())
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/\u200c/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function telHref(phone: string): string {
  const normalized = normalizePhone(phone);
  if (!normalized) return 'tel:';
  if (normalized.startsWith('0')) return `tel:+98${normalized.slice(1)}`;
  return `tel:${normalized}`;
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

export default function AdminPanel({ open, onClose, toast }: AdminPanelProps) {
  const [adminKey, setAdminKey] = useState<string>(() => readStoredKey());
  const [mode, setMode] = useState<DataMode>(() => getDataMode());
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loggingIn, setLoggingIn] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const [range, setRange] = useState<AdminRange>('upcoming');
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [serverDate, setServerDate] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [updatingCode, setUpdatingCode] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [view, setView] = useState<'bookings' | 'content'>('bookings');
  const [contentDirty, setContentDirty] = useState(false);

  const overlayRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const loadReqRef = useRef(0);
  const copiedTimerRef = useRef<number | null>(null);
  const loggingInRef = useRef(false);
  const updatingRef = useRef(false);

  const isAuthed = Boolean(adminKey);

  /* ---------- Sync stored admin key & reset transient login UI on open ---------- */
  useEffect(() => {
    if (!open) return;
    setPassword('');
    setLoginError(null);
    setShowPassword(false);
    setSearch('');
    setCopiedCode(null);
    setMode(getDataMode());
    setAdminKey(readStoredKey());
    setView('bookings');
    setContentDirty(false);
  }, [open]);

  /* ---------- Keep the data-mode chip fresh (mode resolves after the first API call) ---------- */
  useEffect(() => {
    if (!open) return;
    const sync = () => {
      const current = getDataMode();
      setMode((previous) => (previous === current ? previous : current));
      return current;
    };
    if (sync() !== 'unknown') return;
    const timer = window.setInterval(() => {
      if (sync() !== 'unknown') window.clearInterval(timer);
    }, 300);
    return () => window.clearInterval(timer);
  }, [open, mode]);

  /* ---------- Body scroll lock ---------- */
  useEffect(() => {
    if (!open) return;
    document.body.classList.add('no-scroll');
    return () => {
      document.body.classList.remove('no-scroll');
    };
  }, [open]);

  const handleAuthFailure = useCallback(() => {
    clearStoredKey();
    setAdminKey('');
    setBookings([]);
    setStats(null);
    setError(null);
    setLoading(false);
    setLoginError(null);
    setUpdatingCode(null);
    updatingRef.current = false;
    setView('bookings');
    setContentDirty(false);
    haptic('warning');
    toast('نشست منقضی شد؛ دوباره وارد شو', 'info');
  }, [toast]);

  const loadBookings = useCallback(
    async (options: { silent?: boolean } = {}) => {
      if (!adminKey) return;
      const requestId = ++loadReqRef.current;
      if (!options.silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const response = await adminGetBookings(adminKey, range);
        if (requestId !== loadReqRef.current) return;
        setBookings(response.bookings);
        setStats(response.stats);
        setServerDate(response.date);
        setError(null);
        setLoading(false);
        setMode(getDataMode());
      } catch (err: unknown) {
        if (requestId !== loadReqRef.current) return;
        setLoading(false);
        if (err instanceof ApiError && err.status === 401) {
          handleAuthFailure();
          return;
        }
        if (!options.silent) {
          setError(getErrorMessage(err));
          haptic('error');
        } else {
          toast(getErrorMessage(err), 'error');
        }
      }
    },
    [adminKey, range, handleAuthFailure, toast],
  );

  /* ---------- Load bookings on open / login / range change / manual refresh ---------- */
  useEffect(() => {
    if (!open || !adminKey) return;
    void loadBookings();
  }, [open, adminKey, range, refreshTick, loadBookings]);

  /* ---------- Native back button & guarded close ---------- */
  const requestClose = useCallback(() => {
    if (loggingInRef.current) return;
    if (view === 'content' && contentDirty) {
      const ok = window.confirm('تغییرات ذخیره‌نشده از بین می‌رود. بدون ذخیره ببندی؟');
      if (!ok) return;
    }
    onClose();
  }, [onClose, view, contentDirty]);

  useEffect(() => {
    if (!open) return;
    showBackButton(requestClose);
    return () => hideBackButton(requestClose);
  }, [open, requestClose]);

  const handleViewChange = (next: 'bookings' | 'content') => {
    if (next === view) return;
    if (view === 'content' && contentDirty) {
      haptic('warning');
      toast('اول تغییرات رو ذخیره یا لغو کن؛ بعد می‌تونی به نوبت‌ها برگردی.', 'error');
      return;
    }
    haptic('selection');
    setView(next);
  };

  /* ---------- Focus management, Escape & Tab trap ---------- */
  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(() => {
      if (isAuthed) titleRef.current?.focus({ preventScroll: true });
      else passwordRef.current?.focus({ preventScroll: true });
    });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (loggingInRef.current) return;
        event.preventDefault();
        requestClose();
        return;
      }
      if (event.key !== 'Tab') return;
      const root = overlayRef.current;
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
    };
  }, [open, isAuthed, requestClose]);

  useEffect(
    () => () => {
      if (copiedTimerRef.current) window.clearTimeout(copiedTimerRef.current);
    },
    [],
  );

  /* ---------- Login ---------- */
  const handleLogin = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    if (loggingInRef.current) return;
    const key = password.trim();
    if (!key) {
      setLoginError('رمز مدیریت رو وارد کن.');
      haptic('error');
      passwordRef.current?.focus();
      return;
    }
    loggingInRef.current = true;
    setLoggingIn(true);
    setLoginError(null);
    try {
      await adminLogin(key);
      loggingInRef.current = false;
      setLoggingIn(false);
      storeKey(key);
      setPassword('');
      setShowPassword(false);
      setMode(getDataMode());
      setRange('upcoming');
      setBookings([]);
      setStats(null);
      setError(null);
      setAdminKey(key);
      haptic('success');
      toast('وارد پنل مدیریت شدی.', 'success');
    } catch (err: unknown) {
      loggingInRef.current = false;
      setLoggingIn(false);
      const message = getErrorMessage(err);
      setLoginError(message);
      haptic('error');
      passwordRef.current?.focus();
      passwordRef.current?.select();
    }
  };

  const handleLogout = () => {
    if (loggingInRef.current) return;
    if (view === 'content' && contentDirty) {
      const ok = window.confirm('تغییرات ذخیره‌نشده از بین می‌رود. از حساب خارج بشی؟');
      if (!ok) return;
    }
    loadReqRef.current += 1;
    clearStoredKey();
    setAdminKey('');
    setBookings([]);
    setStats(null);
    setError(null);
    setLoading(false);
    setLoginError(null);
    setSearch('');
    setPassword('');
    setUpdatingCode(null);
    updatingRef.current = false;
    setView('bookings');
    setContentDirty(false);
    haptic('light');
    toast('از پنل مدیریت خارج شدی.', 'info');
  };

  /* ---------- Actions ---------- */
  const handleRangeChange = (next: AdminRange) => {
    if (next === range) return;
    haptic('selection');
    setRange(next);
    setBookings([]);
    setError(null);
  };

  const handleRefresh = () => {
    haptic('light');
    setRefreshTick((value) => value + 1);
  };

  const handleStatusChange = async (booking: Booking, action: StatusAction) => {
    if (!adminKey || updatingRef.current) return;
    updatingRef.current = true;
    setUpdatingCode(booking.code);
    try {
      await adminUpdateBookingStatus(adminKey, booking.code, action.status);
      haptic('success');
      toast(`نوبت ${booking.code}: ${action.toastMessage}`, 'success');
      await loadBookings({ silent: true });
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        updatingRef.current = false;
        setUpdatingCode(null);
        handleAuthFailure();
        return;
      }
      const message = getErrorMessage(err);
      haptic('error');
      toast(message, 'error');
    } finally {
      updatingRef.current = false;
      setUpdatingCode(null);
    }
  };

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

  /* ---------- Derived data ---------- */
  const normalizedQuery = useMemo(() => normalizeSearchText(search), [search]);

  const filtered = useMemo(() => {
    if (!normalizedQuery) return bookings;
    return bookings.filter((booking) => {
      const haystack = normalizeSearchText(
        [booking.code, booking.customerName, booking.customerPhone, booking.serviceTitle, booking.barberName].join(' '),
      );
      if (haystack.includes(normalizedQuery)) return true;
      const compactQuery = normalizedQuery.replace(/[\s-]/g, '');
      if (!compactQuery) return false;
      const compactHaystack = normalizeSearchText(
        [booking.code, booking.customerPhone, booking.customerName].join(' '),
      ).replace(/[\s-]/g, '');
      return compactHaystack.includes(compactQuery);
    });
  }, [bookings, normalizedQuery]);

  const todayDate = serverDate || getTehranNow().date;
  const safeStats = stats ?? EMPTY_STATS;

  if (!open) return null;

  const modeChip =
    mode === 'server' ? (
      <span className="admin-mode admin-mode--server" title="داده‌ها روی سرور ذخیره می‌شن">
        <Wifi size={14} aria-hidden="true" />
        متصل به سرور
      </span>
    ) : mode === 'local' ? (
      <span className="admin-mode admin-mode--local" title="داده‌ها فقط در همین مرورگر ذخیره می‌شن">
        <HardDrive size={14} aria-hidden="true" />
        حالت نمایشی — ذخیره در همین مرورگر
      </span>
    ) : (
      <span className="admin-mode admin-mode--unknown">
        <Loader2 size={14} className="admin-spin" aria-hidden="true" />
        در حال بررسی اتصال…
      </span>
    );

  const statCards: Array<{
    key: keyof AdminStats | 'revenue';
    label: string;
    value: string;
    icon: LucideIcon;
    tone: 'total' | 'confirmed' | 'pending' | 'completed' | 'cancelled' | 'revenue';
  }> = [
    { key: 'total', label: 'کل نوبت‌ها', value: toPersianDigits(safeStats.total), icon: ClipboardList, tone: 'total' },
    { key: 'confirmed', label: 'تأییدشده', value: toPersianDigits(safeStats.confirmed), icon: CircleCheck, tone: 'confirmed' },
    { key: 'pending', label: 'در انتظار', value: toPersianDigits(safeStats.pending), icon: Hourglass, tone: 'pending' },
    { key: 'completed', label: 'انجام‌شده', value: toPersianDigits(safeStats.completed), icon: BadgeCheck, tone: 'completed' },
    { key: 'cancelled', label: 'لغوشده', value: toPersianDigits(safeStats.cancelled), icon: CircleX, tone: 'cancelled' },
    { key: 'revenue', label: 'درآمد تأییدشده', value: formatPrice(safeStats.revenue), icon: Wallet, tone: 'revenue' },
  ];

  return (
    <div
      className="admin-overlay"
      ref={overlayRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-title"
      dir="rtl"
    >
      <header className="admin-topbar">
        <div className="admin-topbar__inner">
          <div className="admin-topbar__brand">
            <span className="admin-topbar__logo" aria-hidden="true">
              <Scissors size={20} />
            </span>
            <div className="admin-topbar__titles">
              <h2 id="admin-title" ref={titleRef} tabIndex={-1} className="admin-topbar__title">
                پنل مدیریت آرتا
              </h2>
              <p className="admin-topbar__sub">مدیریت نوبت‌ها و محتوای سایت</p>
            </div>
          </div>

          <div className="admin-topbar__actions">
            {modeChip}
            {isAuthed && (
              <>
                {view === 'bookings' && (
                  <button
                    type="button"
                    className="admin-topbtn"
                    onClick={handleRefresh}
                    disabled={loading || updatingCode !== null}
                    aria-label="به‌روزرسانی نوبت‌ها"
                    title="به‌روزرسانی نوبت‌ها"
                  >
                    <RefreshCw size={16} className={loading ? 'admin-spin' : undefined} aria-hidden="true" />
                    <span className="admin-topbtn__label">به‌روزرسانی</span>
                  </button>
                )}
                <button
                  type="button"
                  className="admin-topbtn"
                  onClick={handleLogout}
                  aria-label="خروج از حساب مدیریت"
                  title="خروج"
                >
                  <LogOut size={16} aria-hidden="true" />
                  <span className="admin-topbtn__label">خروج</span>
                </button>
              </>
            )}
            <button
              type="button"
              className="admin-topbtn admin-topbtn--close"
              onClick={requestClose}
              aria-label="بستن پنل مدیریت و بازگشت به سایت"
              title="بازگشت به سایت"
            >
              <X size={18} aria-hidden="true" />
              <span className="admin-topbtn__label">بستن</span>
            </button>
          </div>
        </div>
      </header>

      {!isAuthed && (
        <div className="admin-login-wrap">
          <div className="admin-login">
            <span className="admin-login__badge" aria-hidden="true">
              <LockKeyhole size={26} />
            </span>
            <span className="admin-login__kicker">
              <ShieldCheck size={14} aria-hidden="true" />
              ناحیهٔ مدیریت
            </span>
            <h3 className="admin-login__title">ورود مدیر</h3>
            <p className="admin-login__text">
              برای مشاهدهٔ نوبت‌ها، تغییر وضعیتشون و دیدن آمار درآمد، رمز مدیریت رو وارد کن.
            </p>

            <form className="admin-login__form" onSubmit={handleLogin} noValidate autoComplete="off">
              <label className="admin-field__label" htmlFor="admin-password">
                رمز مدیریت
              </label>
              <div className={`admin-login__control${loginError ? ' is-invalid' : ''}`}>
                <KeyRound size={17} className="admin-login__control-icon" aria-hidden="true" />
                <input
                  ref={passwordRef}
                  id="admin-password"
                  name="arta-admin-key"
                  type={showPassword ? 'text' : 'password'}
                  className="admin-input"
                  dir="ltr"
                  placeholder="••••••"
                  autoComplete="current-password"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    if (loginError) setLoginError(null);
                  }}
                  aria-required="true"
                  aria-invalid={Boolean(loginError)}
                  aria-describedby={loginError ? 'admin-login-error' : 'admin-login-hint'}
                />
                <button
                  type="button"
                  className="admin-login__toggle"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? 'مخفی کردن رمز' : 'نمایش رمز'}
                  aria-pressed={showPassword}
                  title={showPassword ? 'مخفی کردن رمز' : 'نمایش رمز'}
                >
                  {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                </button>
              </div>

              {loginError && (
                <p id="admin-login-error" className="admin-login__error" role="alert">
                  <AlertCircle size={15} aria-hidden="true" />
                  {loginError}
                </p>
              )}

              <button type="submit" className="btn btn--primary btn--block admin-login__submit" disabled={loggingIn}>
                {loggingIn ? (
                  <>
                    <Loader2 size={18} className="admin-spin" aria-hidden="true" />
                    در حال ورود…
                  </>
                ) : (
                  <>
                    <LogIn size={18} aria-hidden="true" />
                    ورود به پنل
                  </>
                )}
              </button>
            </form>

            <p id="admin-login-hint" className="admin-login__hint">
              <Info size={15} aria-hidden="true" />
              {mode === 'server'
                ? 'رمز مدیریت از مقدار ADMIN_KEY در تنظیمات سرور خونده می‌شه.'
                : 'رمز پیش‌فرض نسخهٔ نمونه: ۱۲۳۴ — در استقرار واقعی مقدار ADMIN_KEY را تغییر بده.'}
            </p>
          </div>
        </div>
      )}

      {isAuthed && (
        <main className="admin-main">
          <div className="admin-viewbar">
            <div className="admin-tabs admin-tabs--views" role="tablist" aria-label="بخش‌های پنل مدیریت">
              <button
                type="button"
                role="tab"
                aria-selected={view === 'bookings'}
                className={`admin-tab${view === 'bookings' ? ' is-active' : ''}`}
                onClick={() => handleViewChange('bookings')}
              >
                <ClipboardList size={16} aria-hidden="true" />
                نوبت‌ها
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={view === 'content'}
                className={`admin-tab${view === 'content' ? ' is-active' : ''}`}
                onClick={() => handleViewChange('content')}
              >
                <PenLine size={16} aria-hidden="true" />
                محتوای سایت
              </button>
            </div>
            <p className="admin-viewbar__hint">
              {view === 'bookings'
                ? 'نوبت‌ها رو تأیید، لغو یا تکمیل کن.'
                : 'متن‌ها، خدمات، تیم، گالری و قوانین رزرو رو ویرایش کن.'}
            </p>
          </div>

          {view === 'content' ? (
            <AdminContent
              adminKey={adminKey}
              onDirtyChange={setContentDirty}
              onAuthFailure={handleAuthFailure}
              toast={toast}
            />
          ) : (
          <>
          <section className="admin-summary" aria-label="خلاصهٔ وضعیت">
            <div className="admin-head">
              <div className="admin-head__text">
                <span className="admin-eyebrow">داشبورد نوبت‌ها</span>
                <h3 className="admin-head__title">یه نگاه سریع به امروز آرایشگاه</h3>
              </div>
              <span className="admin-today">
                <CalendarDays size={16} aria-hidden="true" />
                {formatDateLong(todayDate)}
              </span>
            </div>

            <div className="admin-stats">
              {statCards.map((card) => {
                const Icon = card.icon;
                const isRevenue = card.tone === 'revenue';
                return (
                  <div key={card.key} className={`admin-stat admin-stat--${card.tone}${isRevenue ? ' admin-stat--wide' : ''}`}>
                    <span className="admin-stat__icon" aria-hidden="true">
                      <Icon size={19} />
                    </span>
                    <div className="admin-stat__body">
                      <span className="admin-stat__label">{card.label}</span>
                      {stats ? (
                        <span className="admin-stat__value">{card.value}</span>
                      ) : (
                        <span className="admin-stat__skeleton" aria-hidden="true" />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="admin-controls" aria-label="فیلتر و جست‌وجوی نوبت‌ها">
            <div className="admin-tabs" role="tablist" aria-label="بازهٔ نمایش نوبت‌ها">
              {RANGE_TABS.map((tab) => {
                const TabIcon = tab.icon;
                const active = range === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    className={`admin-tab${active ? ' is-active' : ''}`}
                    onClick={() => handleRangeChange(tab.id)}
                  >
                    <TabIcon size={16} aria-hidden="true" />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="admin-search">
              <Search size={17} className="admin-search__icon" aria-hidden="true" />
              <input
                id="admin-search-input"
                type="search"
                className="admin-search__input"
                placeholder="جست‌وجو: کد پیگیری، نام، شماره، خدمت یا آرایشگر…"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                aria-label="جست‌وجو در نوبت‌ها"
                autoComplete="off"
                spellCheck={false}
              />
              {search && (
                <button
                  type="button"
                  className="admin-search__clear"
                  onClick={() => setSearch('')}
                  aria-label="پاک کردن جست‌وجو"
                  title="پاک کردن جست‌وجو"
                >
                  <X size={15} aria-hidden="true" />
                </button>
              )}
            </div>
          </section>

          {error && (
            <div className="admin-banner" role="alert">
              <AlertCircle size={19} aria-hidden="true" />
              <p className="admin-banner__text">{error}</p>
              <button type="button" className="btn btn--sm btn--ghost-dark" onClick={handleRefresh}>
                <RefreshCw size={15} aria-hidden="true" />
                تلاش دوباره
              </button>
            </div>
          )}

          {loading ? (
            <div className="admin-loading" aria-live="polite">
              <p className="admin-loading__text">
                <Loader2 size={17} className="admin-spin" aria-hidden="true" />
                داریم نوبت‌ها رو بارگذاری می‌کنیم…
              </p>
              <div className="admin-skeleton" aria-hidden="true">
                {[0, 1, 2, 3].map((row) => (
                  <div key={row} className="admin-skel-row">
                    <span className="admin-skel-bar admin-skel-bar--sm" />
                    <span className="admin-skel-bar admin-skel-bar--lg" />
                    <span className="admin-skel-bar admin-skel-bar--md" />
                    <span className="admin-skel-bar admin-skel-bar--md" />
                    <span className="admin-skel-bar admin-skel-bar--sm" />
                    <span className="admin-skel-bar admin-skel-bar--pill" />
                    <span className="admin-skel-bar admin-skel-bar--btn" />
                  </div>
                ))}
              </div>
            </div>
          ) : !error || bookings.length > 0 ? (
            <>
              {filtered.length === 0 ? (
                <div className="admin-empty">
                  <span className="admin-empty__art" aria-hidden="true">
                    {normalizedQuery ? <SearchX size={34} /> : <CalendarClock size={34} />}
                  </span>
                  {normalizedQuery ? (
                    <>
                      <h3 className="admin-empty__title">چیزی با این عبارت پیدا نشد</h3>
                      <p className="admin-empty__text">
                        یه عبارت دیگه رو امتحان کن؛ می‌تونی با کد پیگیری، اسم مشتری، شماره، خدمت یا اسم آرایشگر جست‌وجو کنی.
                      </p>
                      <div className="admin-empty__actions">
                        <button type="button" className="btn btn--sm btn--ghost-dark" onClick={() => setSearch('')}>
                          <X size={15} aria-hidden="true" />
                          پاک کردن جست‌وجو
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <h3 className="admin-empty__title">{EMPTY_COPY[range].title}</h3>
                      <p className="admin-empty__text">{EMPTY_COPY[range].text}</p>
                      {range !== 'all' && (
                        <div className="admin-empty__actions">
                          <button
                            type="button"
                            className="btn btn--sm btn--ghost-dark"
                            onClick={() => handleRangeChange('all')}
                          >
                            <ScrollText size={15} aria-hidden="true" />
                            دیدن همهٔ نوبت‌ها
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              ) : (
                <>
                  <div className="admin-list-meta">
                    <span>
                      {toPersianDigits(filtered.length)} نوبت
                      {normalizedQuery ? ` از ${toPersianDigits(bookings.length)} نوبت` : ''}
                    </span>
                    <span className="admin-list-meta__hint">
                      <Info size={14} aria-hidden="true" />
                      تغییر وضعیت‌ها بلافاصله ذخیره می‌شه.
                    </span>
                  </div>

                  <div className="admin-list" role="list" aria-label="لیست نوبت‌ها">
                    <div className="admin-list__head" aria-hidden="true">
                      <span>کد پیگیری</span>
                      <span>مشتری</span>
                      <span>خدمت / آرایشگر</span>
                      <span>زمان</span>
                      <span>مبلغ</span>
                      <span>وضعیت</span>
                      <span>عملیات</span>
                    </div>

                    {filtered.map((booking) => {
                      const status = STATUS_META[booking.status];
                      const StatusIcon = status.icon;
                      const actions = STATUS_ACTIONS[booking.status];
                      const isUpdating = updatingCode === booking.code;
                      const busy = updatingCode !== null;
                      return (
                        <article key={booking.code} className={`admin-row${isUpdating ? ' is-updating' : ''}`} role="listitem">
                          <div className="admin-cell admin-cell--code" data-label="کد پیگیری">
                            <span className="admin-code font-display" dir="ltr">
                              {booking.code}
                            </span>
                            <button
                              type="button"
                              className={`admin-copy${copiedCode === booking.code ? ' is-copied' : ''}`}
                              onClick={() => void handleCopy(booking.code)}
                              aria-label={`کپی کد پیگیری ${booking.code}`}
                              title="کپی کد پیگیری"
                            >
                              {copiedCode === booking.code ? (
                                <Check size={15} aria-hidden="true" />
                              ) : (
                                <Copy size={15} aria-hidden="true" />
                              )}
                            </button>
                          </div>

                          <div className="admin-cell admin-cell--customer" data-label="مشتری">
                            <span className="admin-customer__name">
                              <UserRound size={15} aria-hidden="true" />
                              {booking.customerName}
                            </span>
                            <a className="admin-customer__phone" href={telHref(booking.customerPhone)} dir="ltr">
                              <span className="sr-only">تماس با </span>
                              {formatPhoneDisplay(booking.customerPhone)}
                            </a>
                          </div>

                          <div className="admin-cell admin-cell--service" data-label="خدمت / آرایشگر">
                            <span className="admin-service__title">{booking.serviceTitle}</span>
                            <span className="admin-service__barber">
                              <Scissors size={13} aria-hidden="true" />
                              {booking.barberName}
                            </span>
                          </div>

                          <div className="admin-cell admin-cell--when" data-label="زمان">
                            <span className="admin-when__date">
                              <CalendarDays size={14} aria-hidden="true" />
                              {formatDateShort(booking.date)}
                            </span>
                            <span className="admin-when__time">
                              <Clock size={14} aria-hidden="true" />
                              {formatTime(booking.time)} تا {formatTime(booking.endTime)}
                            </span>
                          </div>

                          <div className="admin-cell admin-cell--price" data-label="مبلغ">
                            <span className="admin-price">{formatPrice(booking.price)}</span>
                          </div>

                          <div className="admin-cell admin-cell--status" data-label="وضعیت">
                            <span className={`admin-status admin-status--${booking.status}`}>
                              <StatusIcon size={13} aria-hidden="true" />
                              {status.label}
                            </span>
                          </div>

                          <div className="admin-cell admin-cell--actions" data-label="عملیات">
                            {isUpdating ? (
                              <span className="admin-row__updating" role="status">
                                <Loader2 size={16} className="admin-spin" aria-hidden="true" />
                                در حال به‌روزرسانی…
                              </span>
                            ) : (
                              <div className="admin-actions">
                                {actions.map((action) => {
                                  const ActionIcon = action.icon;
                                  return (
                                    <button
                                      key={`${action.status}-${action.label}`}
                                      type="button"
                                      className={`btn btn--sm admin-action admin-action--${action.tone}`}
                                      onClick={() => void handleStatusChange(booking, action)}
                                      disabled={busy}
                                    >
                                      <ActionIcon size={15} aria-hidden="true" />
                                      {action.label}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>

                          {booking.note && (
                            <p className="admin-note">
                              <StickyNote size={14} aria-hidden="true" />
                              <span className="sr-only">یادداشت مشتری: </span>
                              <span>{booking.note}</span>
                            </p>
                          )}
                        </article>
                      );
                    })}
                  </div>
                </>
              )}
            </>
          ) : null}

          </>
          )}

          <footer className="admin-foot">
            {view === 'content' ? (
              <p>
                <ShieldCheck size={15} aria-hidden="true" />
                تغییرات بعد از زدن «ذخیره و انتشار» بلافاصله روی سایت اعمال می‌شه. در نسخهٔ نمایشی گیت‌هاب، ذخیره فقط توی همین مرورگره.
              </p>
            ) : (
              <p>
                <ShieldCheck size={15} aria-hidden="true" />
                فقط از این دستگاه خارج نشو؛ با بستن مرورگر یا زدن «خروج»، نشست مدیریت پایان پیدا می‌کنه.
              </p>
            )}
          </footer>
        </main>
      )}
    </div>
  );
}
