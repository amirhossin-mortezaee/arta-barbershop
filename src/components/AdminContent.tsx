import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Check,
  Clock,
  HelpCircle,
  Image as ImageIcon,
  Loader2,
  MessageSquareQuote,
  Plus,
  RotateCcw,
  Save,
  Scissors,
  Store,
  Trash2,
  Type,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import {
  GALLERY_CATEGORIES,
  resetContent,
  resolveImage,
  saveContent,
  useContent,
  type FaqItem,
  type SiteContent,
  type SiteStat,
  type SiteTexts,
  type Testimonial,
  type WhyItem,
} from '../lib/content';
import { ApiError, getErrorMessage } from '../lib/apiError';
import { formatPrice, toPersianDigits } from '../lib/format';
import type { Barber, GalleryItem, OpeningHours, Service, ToastFn } from '../types';

interface AdminContentProps {
  adminKey: string;
  onDirtyChange: (dirty: boolean) => void;
  onAuthFailure: () => void;
  toast: ToastFn;
}

type SectionId = 'general' | 'hours' | 'services' | 'barbers' | 'gallery' | 'reviews' | 'faq' | 'texts';

const SECTIONS: Array<{ id: SectionId; label: string; icon: LucideIcon }> = [
  { id: 'general', label: 'اطلاعات و تصاویر', icon: Store },
  { id: 'hours', label: 'ساعات و رزرو', icon: Clock },
  { id: 'services', label: 'خدمات', icon: Scissors },
  { id: 'barbers', label: 'آرایشگرها', icon: Users },
  { id: 'gallery', label: 'نمونه‌کارها', icon: ImageIcon },
  { id: 'reviews', label: 'نظرات', icon: MessageSquareQuote },
  { id: 'faq', label: 'سوالات متداول', icon: HelpCircle },
  { id: 'texts', label: 'متن‌ها و بخش‌ها', icon: Type },
];

/** JS weekday order used by bookings: 6 = Saturday … 5 = Friday. */
const WEEK_DAYS: Array<{ day: number; label: string }> = [
  { day: 6, label: 'شنبه' },
  { day: 0, label: 'یکشنبه' },
  { day: 1, label: 'دوشنبه' },
  { day: 2, label: 'سه‌شنبه' },
  { day: 3, label: 'چهارشنبه' },
  { day: 4, label: 'پنجشنبه' },
  { day: 5, label: 'جمعه' },
];

const SERVICE_ICONS: Array<{ id: string; label: string }> = [
  { id: 'scissors', label: 'قیچی' },
  { id: 'sparkles', label: 'درخشش' },
  { id: 'crown', label: 'تاج' },
  { id: 'smile', label: 'لبخند' },
  { id: 'palette', label: 'پالت رنگ' },
  { id: 'droplets', label: 'قطره / پوست' },
];

const WHY_ICON_OPTIONS: Array<{ id: WhyItem['icon']; label: string }> = [
  { id: 'calendar', label: 'تقویم' },
  { id: 'message', label: 'پیام / مشاوره' },
  { id: 'shield', label: 'سپر / بهداشت' },
];

const TEXT_FIELDS: Array<{ key: keyof SiteTexts; label: string; group: string; multiline?: boolean; hint?: string }> = [
  { key: 'heroEyebrow', label: 'بالای عنوان (ایبرو)', group: 'بخش هیرو' },
  { key: 'heroLocation', label: 'موقعیت کنار ایبرو', group: 'بخش هیرو' },
  { key: 'heroTitleTop', label: 'عنوان — خط اول', group: 'بخش هیرو' },
  { key: 'heroTitleAccent', label: 'عنوان — کلمهٔ برجسته', group: 'بخش هیرو' },
  { key: 'heroTitleBottom', label: 'عنوان — خط آخر', group: 'بخش هیرو' },
  { key: 'heroLead', label: 'متن معرفی', group: 'بخش هیرو', multiline: true },
  { key: 'heroRating', label: 'امتیاز (مثلاً ۴٫۹ از ۵)', group: 'بخش هیرو' },
  { key: 'heroReviewsCount', label: 'تعداد نظرات (روی دایرهٔ آخر)', group: 'بخش هیرو' },
  { key: 'heroCardLabel', label: 'برچسب کارت امتیاز', group: 'بخش هیرو' },
  { key: 'heroSlotTitle', label: 'کارت نوبت — تیتر', group: 'بخش هیرو' },
  { key: 'heroSlotSub', label: 'کارت نوبت — زیرنویس', group: 'بخش هیرو' },

  { key: 'aboutEyebrow', label: 'ایبرو', group: 'بخش دربارهٔ ما' },
  { key: 'aboutTitle', label: 'عنوان (برای خط جدید Enter بزن)', group: 'بخش دربارهٔ ما', multiline: true },
  { key: 'aboutLead', label: 'پاراگراف اول', group: 'بخش دربارهٔ ما', multiline: true },
  { key: 'aboutBody', label: 'پاراگراف دوم', group: 'بخش دربارهٔ ما', multiline: true },
  { key: 'aboutSignatureName', label: 'نام امضاکننده', group: 'بخش دربارهٔ ما' },
  { key: 'aboutSignatureRole', label: 'سمت امضاکننده', group: 'بخش دربارهٔ ما' },
  { key: 'aboutBadgeValue', label: 'نشان — مقدار', group: 'بخش دربارهٔ ما' },
  { key: 'aboutBadgeLabel', label: 'نشان — برچسب', group: 'بخش دربارهٔ ما' },

  { key: 'servicesEyebrow', label: 'ایبرو', group: 'بخش خدمات' },
  { key: 'servicesTitle', label: 'عنوان', group: 'بخش خدمات' },
  { key: 'servicesLead', label: 'متن معرفی', group: 'بخش خدمات', multiline: true },

  { key: 'galleryEyebrow', label: 'ایبرو', group: 'بخش نمونه‌کارها' },
  { key: 'galleryTitle', label: 'عنوان', group: 'بخش نمونه‌کارها' },
  { key: 'galleryLead', label: 'متن معرفی', group: 'بخش نمونه‌کارها', multiline: true },

  { key: 'teamEyebrow', label: 'ایبرو', group: 'بخش تیم ما' },
  { key: 'teamTitle', label: 'عنوان', group: 'بخش تیم ما' },
  { key: 'teamLead', label: 'متن معرفی', group: 'بخش تیم ما', multiline: true },

  { key: 'reviewsEyebrow', label: 'ایبرو', group: 'بخش نظرات' },
  { key: 'reviewsTitle', label: 'عنوان', group: 'بخش نظرات' },
  { key: 'reviewsLead', label: 'متن معرفی', group: 'بخش نظرات', multiline: true },

  { key: 'faqEyebrow', label: 'ایبرو', group: 'بخش سوالات متداول' },
  { key: 'faqTitle', label: 'عنوان', group: 'بخش سوالات متداول' },
  { key: 'faqLead', label: 'متن معرفی', group: 'بخش سوالات متداول', multiline: true },

  { key: 'locationEyebrow', label: 'ایبرو', group: 'بخش آدرس' },
  { key: 'locationTitle', label: 'عنوان', group: 'بخش آدرس' },
  { key: 'locationLead', label: 'متن معرفی', group: 'بخش آدرس', multiline: true },

  { key: 'footerAbout', label: 'متن دربارهٔ ما در فوتر', group: 'فوتر', multiline: true },
];

function cloneContent(doc: SiteContent): SiteContent {
  return JSON.parse(JSON.stringify(doc)) as SiteContent;
}

function moveItem<T>(list: T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction;
  if (target < 0 || target >= list.length) return list;
  const next = [...list];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

function toLines(list: string[]): string {
  return list.join('\n');
}

function fromLines(value: string): string[] {
  return value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

/** Client-side validation so the static (localStorage) mode is just as safe as the server. */
function validateDraft(doc: SiteContent): string | null {
  if (!doc.shop.name.trim()) return 'نام آرایشگاه نمی‌تواند خالی باشد.';
  if (!doc.services.length) return 'حداقل یک خدمت لازم است.';
  const serviceIds = new Set<string>();
  for (const service of doc.services) {
    const title = service.title.trim();
    if (!service.id.trim() || !title) return 'هر خدمت باید شناسه و عنوان داشته باشد.';
    if (serviceIds.has(service.id.trim())) return `شناسهٔ خدمت «${service.id}» تکراری است.`;
    serviceIds.add(service.id.trim());
    if (!Number.isFinite(service.price) || service.price < 0) return `قیمت خدمت «${title}» معتبر نیست.`;
    if (!Number.isFinite(service.duration) || service.duration < 5 || service.duration > 480) {
      return `مدت خدمت «${title}» باید بین ۵ تا ۴۸۰ دقیقه باشد.`;
    }
  }
  if (!doc.barbers.length) return 'حداقل یک آرایشگر لازم است.';
  const barberIds = new Set<string>();
  for (const barber of doc.barbers) {
    const name = barber.name.trim();
    if (!barber.id.trim() || !name) return 'هر آرایشگر باید شناسه و نام داشته باشد.';
    if (barberIds.has(barber.id.trim())) return `شناسهٔ آرایشگر «${barber.id}» تکراری است.`;
    barberIds.add(barber.id.trim());
    if (!barber.workDays.length) return `برای «${name}» حداقل یک روز کاری انتخاب کنید.`;
  }
  if (doc.hours.length !== 7) return 'ساعات کاری باید برای هر ۷ روز هفته تعریف شود.';
  const time = /^([01]\d|2[0-3]):[0-5]\d$/;
  for (const entry of doc.hours) {
    if (!time.test(entry.open) || !time.test(entry.close)) return `ساعت روز «${entry.label}» باید به شکل HH:MM باشد.`;
    if (entry.open >= entry.close) return `ساعت شروع روز «${entry.label}» باید قبل از پایان باشد.`;
  }
  const { booking } = doc;
  if (booking.slotStepMinutes < 5 || booking.slotStepMinutes > 120) return 'فاصلهٔ زمانی نوبت‌ها باید بین ۵ تا ۱۲۰ دقیقه باشد.';
  if (booking.windowDays < 1 || booking.windowDays > 90) return 'بازهٔ رزرو باید بین ۱ تا ۹۰ روز باشد.';
  if (booking.minLeadMinutes < 0 || booking.minLeadMinutes > 1440) return 'حداقل زمان قبل از رزرو باید بین ۰ تا ۱۴۴۰ دقیقه باشد.';
  if (booking.cancelDeadlineMinutes < 0 || booking.cancelDeadlineMinutes > 4320) return 'مهلت لغو باید بین ۰ تا ۴۳۲۰ دقیقه باشد.';
  return null;
}

/* -------------------------------------------------------------------------- */
/*  Small form primitives                                                     */
/* -------------------------------------------------------------------------- */

function Field({
  label,
  hint,
  wide = false,
  children,
}: {
  label: string;
  hint?: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <label className={`ac-field${wide ? ' ac-field--wide' : ''}`}>
      <span className="ac-field__label">{label}</span>
      {children}
      {hint && <span className="ac-field__hint">{hint}</span>}
    </label>
  );
}

function IconButton({
  label,
  onClick,
  disabled,
  tone = 'neutral',
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  tone?: 'neutral' | 'danger';
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={`ac-iconbtn ac-iconbtn--${tone}`}
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
    >
      {children}
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/*  Editor                                                                    */
/* -------------------------------------------------------------------------- */

export default function AdminContent({ adminKey, onDirtyChange, onAuthFailure, toast }: AdminContentProps) {
  const live = useContent();
  const [draft, setDraft] = useState<SiteContent>(() => cloneContent(live));
  const [section, setSection] = useState<SectionId>('general');
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);

  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(live), [draft, live]);

  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);

  useEffect(() => {
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  const patch = (updater: (current: SiteContent) => SiteContent) => {
    setDraft((current) => updater(current));
    setError(null);
    setJustSaved(false);
    setConfirmReset(false);
  };

  const handleSave = async () => {
    if (saving || resetting) return;
    const problem = validateDraft(draft);
    if (problem) {
      setError(problem);
      toast(problem, 'error');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const saved = await saveContent(draft, adminKey);
      setDraft(cloneContent(saved));
      setJustSaved(true);
      toast('تغییرات سایت ذخیره شد و همین حالا اعمال شد.', 'success');
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onAuthFailure();
        return;
      }
      const message = getErrorMessage(err);
      setError(message);
      toast(message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (saving || resetting) return;
    setResetting(true);
    setError(null);
    try {
      const restored = await resetContent(adminKey);
      setDraft(cloneContent(restored));
      setConfirmReset(false);
      setJustSaved(true);
      toast('همهٔ تغییرات محتوا بازگردانی شد.', 'success');
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onAuthFailure();
        return;
      }
      const message = getErrorMessage(err);
      setError(message);
      toast(message, 'error');
    } finally {
      setResetting(false);
    }
  };

  const discardChanges = () => {
    setDraft(cloneContent(live));
    setError(null);
    setConfirmReset(false);
    setJustSaved(false);
  };

  /* ------------------------------ generic updaters ------------------------------ */

  const setShop = <K extends keyof SiteContent['shop']>(key: K, value: SiteContent['shop'][K]) =>
    patch((d) => ({ ...d, shop: { ...d.shop, [key]: value } }));

  const setImage = (key: keyof SiteContent['images'], value: string) =>
    patch((d) => ({ ...d, images: { ...d.images, [key]: value } }));

  const setBooking = <K extends keyof SiteContent['booking']>(key: K, value: SiteContent['booking'][K]) =>
    patch((d) => ({ ...d, booking: { ...d.booking, [key]: value } }));

  const setText = (key: keyof SiteTexts, value: string) =>
    patch((d) => ({ ...d, texts: { ...d.texts, [key]: value } }));

  const setHour = (day: number, key: 'label' | 'open' | 'close', value: string) =>
    patch((d) => ({ ...d, hours: d.hours.map((h) => (h.day === day ? { ...h, [key]: value } : h)) }));

  const setServiceField = <K extends keyof Service>(index: number, key: K, value: Service[K]) =>
    patch((d) => ({ ...d, services: d.services.map((s, i) => (i === index ? { ...s, [key]: value } : s)) }));

  const setBarberField = <K extends keyof Barber>(index: number, key: K, value: Barber[K]) =>
    patch((d) => ({ ...d, barbers: d.barbers.map((b, i) => (i === index ? { ...b, [key]: value } : b)) }));

  const setGalleryField = <K extends keyof GalleryItem>(index: number, key: K, value: GalleryItem[K]) =>
    patch((d) => ({ ...d, gallery: d.gallery.map((g, i) => (i === index ? { ...g, [key]: value } : g)) }));

  const setTestimonialField = <K extends keyof Testimonial>(index: number, key: K, value: Testimonial[K]) =>
    patch((d) => ({
      ...d,
      testimonials: d.testimonials.map((t, i) => (i === index ? { ...t, [key]: value } : t)),
    }));

  const setFaqField = (index: number, key: keyof FaqItem, value: string) =>
    patch((d) => ({ ...d, faqs: d.faqs.map((f, i) => (i === index ? { ...f, [key]: value } : f)) }));

  const setStatField = (index: number, key: keyof SiteStat, value: string) =>
    patch((d) => ({ ...d, stats: d.stats.map((s, i) => (i === index ? { ...s, [key]: value } : s)) }));

  const setWhyField = <K extends keyof WhyItem>(index: number, key: K, value: WhyItem[K]) =>
    patch((d) => ({ ...d, whyUs: d.whyUs.map((w, i) => (i === index ? { ...w, [key]: value } : w)) }));

  /* ------------------------------ add / remove ------------------------------ */

  const addService = () => {
    const id = `service-${Date.now().toString(36)}`;
    const item: Service = {
      id,
      title: 'خدمت جدید',
      subtitle: '',
      description: '',
      includes: [],
      price: 100000,
      duration: 30,
      icon: 'scissors',
      popular: false,
    };
    patch((d) => ({ ...d, services: [...d.services, item] }));
    setSection('services');
  };

  const addBarber = () => {
    const id = `barber-${Date.now().toString(36)}`;
    const item: Barber = {
      id,
      name: 'آرایشگر جدید',
      role: '',
      experienceYears: 1,
      bio: '',
      avatar: '/images/barber-1.jpg',
      specialties: [],
      workDays: [6, 0, 1, 2, 3],
      instagram: '',
    };
    patch((d) => ({ ...d, barbers: [...d.barbers, item] }));
    setSection('barbers');
  };

  const addGallery = () => {
    const id = `g${Date.now().toString(36)}`;
    const item: GalleryItem = {
      id,
      title: 'نمونه‌کار جدید',
      category: 'haircut',
      categoryLabel: 'کوتاهی',
      barberName: '',
      image: '/images/gallery-1.jpg',
      alt: '',
    };
    patch((d) => ({ ...d, gallery: [...d.gallery, item] }));
    setSection('gallery');
  };

  const addTestimonial = () => {
    const item: Testimonial = {
      id: `t${Date.now().toString(36)}`,
      name: '',
      tag: '',
      service: '',
      rating: 5,
      text: '',
    };
    patch((d) => ({ ...d, testimonials: [...d.testimonials, item] }));
    setSection('reviews');
  };

  const addFaq = () => {
    patch((d) => ({ ...d, faqs: [...d.faqs, { q: '', a: '' }] }));
    setSection('faq');
  };

  /* ------------------------------ render helpers ------------------------------ */

  const listToolbar = (
    <div className="ac-listbar">
      <div className="ac-listbar__status" aria-live="polite">
        {dirty ? (
          <span className="ac-status ac-status--dirty">
            <span className="ac-status__dot" aria-hidden="true" />
            تغییرات ذخیره‌نشده
          </span>
        ) : justSaved ? (
          <span className="ac-status ac-status--saved">
            <Check size={15} aria-hidden="true" />
            ذخیره شد و روی سایت اعمال شد
          </span>
        ) : (
          <span className="ac-status ac-status--clean">همه‌چیز مثل سایت فعلی است</span>
        )}
      </div>
      <div className="ac-listbar__actions">
        {dirty && (
          <button type="button" className="ac-btn ac-btn--ghost" onClick={discardChanges} disabled={saving || resetting}>
            <X size={16} aria-hidden="true" />
            لغو تغییرات
          </button>
        )}
        {confirmReset ? (
          <span className="ac-confirm" role="alertdialog" aria-label="تأیید بازگردانی محتوا">
            <span>مطمئنی؟ همهٔ تغییرات پاک می‌شه.</span>
            <button type="button" className="ac-btn ac-btn--danger ac-btn--sm" onClick={() => void handleReset()} disabled={resetting}>
              {resetting ? <Loader2 size={15} className="admin-spin" aria-hidden="true" /> : <RotateCcw size={15} aria-hidden="true" />}
              بله، بازگردان
            </button>
            <button type="button" className="ac-btn ac-btn--ghost ac-btn--sm" onClick={() => setConfirmReset(false)} disabled={resetting}>
              نه
            </button>
          </span>
        ) : (
          <button type="button" className="ac-btn ac-btn--ghost" onClick={() => setConfirmReset(true)} disabled={saving || resetting}>
            <RotateCcw size={16} aria-hidden="true" />
            بازگردانی به حالت اولیه
          </button>
        )}
        <button type="button" className="ac-btn ac-btn--primary" onClick={() => void handleSave()} disabled={saving || resetting || !dirty}>
          {saving ? <Loader2 size={17} className="admin-spin" aria-hidden="true" /> : <Save size={17} aria-hidden="true" />}
          {saving ? 'در حال ذخیره…' : 'ذخیره و انتشار'}
        </button>
      </div>
    </div>
  );

  const renderSection = () => {
    switch (section) {
      /* ------------------------------------------------------------------ */
      case 'general':
        return (
          <div className="ac-stack">
            <section className="ac-card">
              <header className="ac-card__head">
                <h4 className="ac-card__title">اطلاعات آرایشگاه</h4>
                <p className="ac-card__desc">نام، تلفن‌ها و آدرس در هدر، فوتر، صفحه و مینی‌اپ نمایش داده می‌شود.</p>
              </header>
              <div className="ac-grid">
                <Field label="نام آرایشگاه">
                  <input className="ac-input" value={draft.shop.name} onChange={(e) => setShop('name', e.target.value)} />
                </Field>
                <Field label="نام لاتین">
                  <input className="ac-input" dir="ltr" value={draft.shop.latinName} onChange={(e) => setShop('latinName', e.target.value)} />
                </Field>
                <Field label="شعار کوتاه" wide>
                  <input className="ac-input" value={draft.shop.tagline} onChange={(e) => setShop('tagline', e.target.value)} />
                </Field>
                <Field label="تلفن ثابت (فقط رقم)" hint="مثال: 02122334455">
                  <input className="ac-input" dir="ltr" inputMode="tel" value={draft.shop.phone} onChange={(e) => setShop('phone', e.target.value)} />
                </Field>
                <Field label="نمایش تلفن ثابت">
                  <input className="ac-input" value={draft.shop.phoneDisplay} onChange={(e) => setShop('phoneDisplay', e.target.value)} />
                </Field>
                <Field label="موبایل (فقط رقم)" hint="مثال: 09121234567">
                  <input className="ac-input" dir="ltr" inputMode="tel" value={draft.shop.mobile} onChange={(e) => setShop('mobile', e.target.value)} />
                </Field>
                <Field label="نمایش موبایل">
                  <input className="ac-input" value={draft.shop.mobileDisplay} onChange={(e) => setShop('mobileDisplay', e.target.value)} />
                </Field>
                <Field label="آدرس کامل" wide>
                  <textarea className="ac-input ac-textarea" rows={2} value={draft.shop.address} onChange={(e) => setShop('address', e.target.value)} />
                </Field>
                <Field label="آدرس کوتاه (برای فوتر)" wide>
                  <input className="ac-input" value={draft.shop.addressShort} onChange={(e) => setShop('addressShort', e.target.value)} />
                </Field>
                <Field label="لینک نقشه (گوگل مپ یا نشان)">
                  <input className="ac-input" dir="ltr" value={draft.shop.mapUrl} onChange={(e) => setShop('mapUrl', e.target.value)} />
                </Field>
                <Field label="سال تأسیس (میلادی، مثلاً 2013)" hint="در متن‌ها به‌صورت خودکار با ارقام فارسی نمایش داده می‌شود.">
                  <input
                    className="ac-input"
                    dir="ltr"
                    type="number"
                    min={1300}
                    max={2100}
                    value={draft.shop.established}
                    onChange={(e) => setShop('established', Number(e.target.value) || 0)}
                  />
                </Field>
              </div>
            </section>

            <section className="ac-card">
              <header className="ac-card__head">
                <h4 className="ac-card__title">مختصات روی نقشه</h4>
                <p className="ac-card__desc">نقشهٔ داخل سایت از این مختصات استفاده می‌کند (عرض و طول جغرافیایی).</p>
              </header>
              <div className="ac-grid">
                <Field label="عرض جغرافیایی (Latitude)">
                  <input
                    className="ac-input"
                    dir="ltr"
                    type="number"
                    step="0.0001"
                    value={draft.shop.coordinates.lat}
                    onChange={(e) =>
                      setShop('coordinates', { ...draft.shop.coordinates, lat: Number(e.target.value) || 0 })
                    }
                  />
                </Field>
                <Field label="طول جغرافیایی (Longitude)">
                  <input
                    className="ac-input"
                    dir="ltr"
                    type="number"
                    step="0.0001"
                    value={draft.shop.coordinates.lng}
                    onChange={(e) =>
                      setShop('coordinates', { ...draft.shop.coordinates, lng: Number(e.target.value) || 0 })
                    }
                  />
                </Field>
              </div>
            </section>

            <section className="ac-card">
              <header className="ac-card__head">
                <h4 className="ac-card__title">شبکه‌های اجتماعی و پیام‌رسان‌ها</h4>
                <p className="ac-card__desc">لینک‌ها در فوتر و بخش تماس استفاده می‌شوند. اگر یکی را خالی بگذاری، آیکونش نمایش داده نمی‌شود.</p>
              </header>
              <div className="ac-grid">
                <Field label="اینستاگرام (لینک کامل)">
                  <input className="ac-input" dir="ltr" value={draft.shop.instagram} onChange={(e) => setShop('instagram', e.target.value)} />
                </Field>
                <Field label="آیدی اینستاگرام (بدون @)">
                  <input className="ac-input" dir="ltr" value={draft.shop.instagramHandle} onChange={(e) => setShop('instagramHandle', e.target.value)} />
                </Field>
                <Field label="واتساپ">
                  <input className="ac-input" dir="ltr" value={draft.shop.whatsapp} onChange={(e) => setShop('whatsapp', e.target.value)} />
                </Field>
                <Field label="تلگرام">
                  <input className="ac-input" dir="ltr" value={draft.shop.telegram} onChange={(e) => setShop('telegram', e.target.value)} />
                </Field>
                <Field label="بله" wide>
                  <input className="ac-input" dir="ltr" value={draft.shop.bale} onChange={(e) => setShop('bale', e.target.value)} />
                </Field>
              </div>
            </section>

            <section className="ac-card">
              <header className="ac-card__head">
                <h4 className="ac-card__title">تصاویر اصلی سایت</h4>
                <p className="ac-card__desc">
                  مسیر فایل (مثل <code dir="ltr">/images/hero.jpg</code>) یا لینک کامل تصویر را وارد کن. تصاویر بخش نمونه‌کارها و آرایشگرها از تب‌های خودشان تغییر می‌کنند.
                </p>
              </header>
              <div className="ac-grid">
                {([
                  { key: 'hero', label: 'تصویر بزرگ بالای سایت (هیرو)' },
                  { key: 'about', label: 'تصویر بخش دربارهٔ ما' },
                ] as Array<{ key: keyof SiteContent['images']; label: string }>).map((item) => (
                  <div className="ac-media-field" key={item.key}>
                    <Field label={item.label}>
                      <input
                        className="ac-input"
                        dir="ltr"
                        value={draft.images[item.key]}
                        onChange={(e) => setImage(item.key, e.target.value)}
                        placeholder="/images/hero.jpg"
                      />
                    </Field>
                    <span className="ac-thumb ac-thumb--wide">
                      <img src={resolveImage(draft.images[item.key])} alt="" loading="lazy" />
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        );

      /* ------------------------------------------------------------------ */
      case 'hours':
        return (
          <div className="ac-stack">
            <section className="ac-card">
              <header className="ac-card__head">
                <h4 className="ac-card__title">ساعات کاری هفته</h4>
                <p className="ac-card__desc">ساعت شروع باید قبل از ساعت پایان باشد. این ساعت‌ها مبنای محاسبهٔ نوبت‌های خالی و بخش «کجاییم؟» هستند.</p>
              </header>
              <div className="ac-hours">
                {[...draft.hours]
                  .sort((a, b) => WEEK_DAYS.findIndex((d) => d.day === a.day) - WEEK_DAYS.findIndex((d) => d.day === b.day))
                  .map((entry) => (
                    <div className="ac-hour" key={entry.day}>
                      <span className="ac-hour__day">
                        <input
                          className="ac-input ac-input--sm"
                          aria-label={`نام روز ${entry.day}`}
                          value={draft.hours.find((h) => h.day === entry.day)?.label ?? entry.label}
                          onChange={(e) => setHour(entry.day, 'label', e.target.value)}
                        />
                      </span>
                      <label className="ac-hour__time">
                        <span>از</span>
                        <input
                          className="ac-input ac-input--sm"
                          dir="ltr"
                          type="time"
                          value={draft.hours.find((h) => h.day === entry.day)?.open ?? entry.open}
                          onChange={(e) => setHour(entry.day, 'open', e.target.value)}
                        />
                      </label>
                      <label className="ac-hour__time">
                        <span>تا</span>
                        <input
                          className="ac-input ac-input--sm"
                          dir="ltr"
                          type="time"
                          value={draft.hours.find((h) => h.day === entry.day)?.close ?? entry.close}
                          onChange={(e) => setHour(entry.day, 'close', e.target.value)}
                        />
                      </label>
                    </div>
                  ))}
              </div>
            </section>

            <section className="ac-card">
              <header className="ac-card__head">
                <h4 className="ac-card__title">قوانین رزرو آنلاین</h4>
                <p className="ac-card__desc">این مقادیر روی تقویم رزرو، ساعت‌های قابل انتخاب، مهلت لغو و وضعیت تأیید خودکار نوبت‌ها اثر می‌گذارند.</p>
              </header>
              <div className="ac-grid">
                <Field label="فاصلهٔ شروع نوبت‌ها (دقیقه)" hint="۵ تا ۱۲۰ — مثلاً ۳۰ یعنی نوبت‌ها رأس و نیم‌ساعت شروع می‌شوند.">
                  <input
                    className="ac-input"
                    dir="ltr"
                    type="number"
                    min={5}
                    max={120}
                    step={5}
                    value={draft.booking.slotStepMinutes}
                    onChange={(e) => setBooking('slotStepMinutes', Number(e.target.value) || 0)}
                  />
                </Field>
                <Field label="بازهٔ رزرو از امروز (روز)" hint="۱ تا ۹۰ — چند روز آینده در تقویم قابل انتخاب باشد.">
                  <input
                    className="ac-input"
                    dir="ltr"
                    type="number"
                    min={1}
                    max={90}
                    value={draft.booking.windowDays}
                    onChange={(e) => setBooking('windowDays', Number(e.target.value) || 0)}
                  />
                </Field>
                <Field label="حداقل فاصله تا شروع نوبت (دقیقه)" hint="۰ تا ۱۴۴۰ — مثلاً ۶۰ یعنی تا یک ساعت قبل هم می‌شود رزرو کرد.">
                  <input
                    className="ac-input"
                    dir="ltr"
                    type="number"
                    min={0}
                    max={1440}
                    step={15}
                    value={draft.booking.minLeadMinutes}
                    onChange={(e) => setBooking('minLeadMinutes', Number(e.target.value) || 0)}
                  />
                </Field>
                <Field label="مهلت لغو نوبت توسط مشتری (دقیقه)" hint="۰ تا ۴۳۲۰ — مثلاً ۱۲۰ یعنی تا ۲ ساعت قبل از نوبت.">
                  <input
                    className="ac-input"
                    dir="ltr"
                    type="number"
                    min={0}
                    max={4320}
                    step={30}
                    value={draft.booking.cancelDeadlineMinutes}
                    onChange={(e) => setBooking('cancelDeadlineMinutes', Number(e.target.value) || 0)}
                  />
                </Field>
                <div className="ac-switchrow ac-field--wide">
                  <label className="ac-switch">
                    <input
                      type="checkbox"
                      checked={draft.booking.autoConfirm}
                      onChange={(e) => setBooking('autoConfirm', e.target.checked)}
                    />
                    <span className="ac-switch__track" aria-hidden="true">
                      <span className="ac-switch__thumb" />
                    </span>
                    <span className="ac-switch__text">
                      <strong>تأیید خودکار نوبت‌ها</strong>
                      <small>
                        {draft.booking.autoConfirm
                          ? 'نوبت جدید بلافاصله «تأیید شده» ثبت می‌شود.'
                          : 'نوبت جدید «در انتظار تأیید» ثبت می‌شود و از پنل تأییدش می‌کنی.'}
                      </small>
                    </span>
                  </label>
                </div>
              </div>
            </section>
          </div>
        );

      /* ------------------------------------------------------------------ */
      case 'services':
        return (
          <div className="ac-stack">
            <div className="ac-addbar">
              <div>
                <h4 className="ac-card__title">خدمات ({toPersianDigits(draft.services.length)})</h4>
                <p className="ac-card__desc">ترتیب همین لیست در سایت و مرحلهٔ اول رزرو نمایش داده می‌شود. قیمت‌ها به تومان است.</p>
              </div>
              <button type="button" className="ac-btn ac-btn--primary" onClick={addService}>
                <Plus size={17} aria-hidden="true" />
                افزودن خدمت
              </button>
            </div>
            {draft.services.map((service, index) => (
              <section className="ac-card ac-card--item" key={`${service.id}-${index}`}>
                <header className="ac-card__head ac-card__head--row">
                  <div>
                    <span className="ac-item__index">خدمت {toPersianDigits(index + 1)}</span>
                    <h4 className="ac-card__title">{service.title || 'بدون عنوان'}</h4>
                    <p className="ac-card__desc">
                      {formatPrice(service.price)} · {toPersianDigits(service.duration)} دقیقه
                    </p>
                  </div>
                  <div className="ac-item__tools">
                    <IconButton label="انتقال به بالا" onClick={() => patch((d) => ({ ...d, services: moveItem(d.services, index, -1) }))} disabled={index === 0}>
                      <ArrowUp size={16} aria-hidden="true" />
                    </IconButton>
                    <IconButton label="انتقال به پایین" onClick={() => patch((d) => ({ ...d, services: moveItem(d.services, index, 1) }))} disabled={index === draft.services.length - 1}>
                      <ArrowDown size={16} aria-hidden="true" />
                    </IconButton>
                    <IconButton label={`حذف خدمت ${service.title}`} tone="danger" onClick={() => patch((d) => ({ ...d, services: d.services.filter((_, i) => i !== index) }))}>
                      <Trash2 size={16} aria-hidden="true" />
                    </IconButton>
                  </div>
                </header>
                <div className="ac-grid">
                  <Field label="عنوان خدمت">
                    <input className="ac-input" value={service.title} onChange={(e) => setServiceField(index, 'title', e.target.value)} />
                  </Field>
                  <Field label="شناسه (انگلیسی، بدون فاصله)" hint="برای رزروهای قبلی بهتر است شناسهٔ فعلی را عوض نکنی.">
                    <input className="ac-input" dir="ltr" value={service.id} onChange={(e) => setServiceField(index, 'id', e.target.value.trim())} />
                  </Field>
                  <Field label="زیرعنوان">
                    <input className="ac-input" value={service.subtitle} onChange={(e) => setServiceField(index, 'subtitle', e.target.value)} />
                  </Field>
                  <Field label="آیکون">
                    <select className="ac-input" value={service.icon} onChange={(e) => setServiceField(index, 'icon', e.target.value)}>
                      {SERVICE_ICONS.map((icon) => (
                        <option key={icon.id} value={icon.id}>
                          {icon.label}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="قیمت (تومان)">
                    <input
                      className="ac-input"
                      dir="ltr"
                      type="number"
                      min={0}
                      step={10000}
                      value={service.price}
                      onChange={(e) => setServiceField(index, 'price', Number(e.target.value) || 0)}
                    />
                  </Field>
                  <Field label="مدت زمان (دقیقه)" hint="بین ۵ تا ۴۸۰ دقیقه">
                    <input
                      className="ac-input"
                      dir="ltr"
                      type="number"
                      min={5}
                      max={480}
                      step={5}
                      value={service.duration}
                      onChange={(e) => setServiceField(index, 'duration', Number(e.target.value) || 0)}
                    />
                  </Field>
                  <Field label="توضیحات کامل" wide>
                    <textarea
                      className="ac-input ac-textarea"
                      rows={3}
                      value={service.description}
                      onChange={(e) => setServiceField(index, 'description', e.target.value)}
                    />
                  </Field>
                  <Field label="موارد شامل خدمت (هر خط یک مورد)" wide>
                    <textarea
                      className="ac-input ac-textarea"
                      rows={3}
                      value={toLines(service.includes)}
                      onChange={(e) => setServiceField(index, 'includes', fromLines(e.target.value))}
                    />
                  </Field>
                  <label className="ac-check ac-field--wide">
                    <input
                      type="checkbox"
                      checked={service.popular}
                      onChange={(e) => setServiceField(index, 'popular', e.target.checked)}
                    />
                    <span>نمایش نشان «پیشنهاد آرتا» روی این خدمت</span>
                  </label>
                </div>
              </section>
            ))}
          </div>
        );

      /* ------------------------------------------------------------------ */
      case 'barbers':
        return (
          <div className="ac-stack">
            <div className="ac-addbar">
              <div>
                <h4 className="ac-card__title">آرایشگرها ({toPersianDigits(draft.barbers.length)})</h4>
                <p className="ac-card__desc">فقط آرایشگرهایی که در روز انتخابی مشتری کار می‌کنند در مرحلهٔ رزرو نمایش داده می‌شوند.</p>
              </div>
              <button type="button" className="ac-btn ac-btn--primary" onClick={addBarber}>
                <Plus size={17} aria-hidden="true" />
                افزودن آرایشگر
              </button>
            </div>
            {draft.barbers.map((barber, index) => (
              <section className="ac-card ac-card--item" key={`${barber.id}-${index}`}>
                <header className="ac-card__head ac-card__head--row">
                  <div className="ac-person">
                    <span className="ac-thumb ac-thumb--avatar">
                      <img src={resolveImage(barber.avatar)} alt="" loading="lazy" />
                    </span>
                    <div>
                      <span className="ac-item__index">آرایشگر {toPersianDigits(index + 1)}</span>
                      <h4 className="ac-card__title">{barber.name || 'بدون نام'}</h4>
                      <p className="ac-card__desc">{barber.role || 'بدون سمت'}</p>
                    </div>
                  </div>
                  <div className="ac-item__tools">
                    <IconButton label="انتقال به بالا" onClick={() => patch((d) => ({ ...d, barbers: moveItem(d.barbers, index, -1) }))} disabled={index === 0}>
                      <ArrowUp size={16} aria-hidden="true" />
                    </IconButton>
                    <IconButton label="انتقال به پایین" onClick={() => patch((d) => ({ ...d, barbers: moveItem(d.barbers, index, 1) }))} disabled={index === draft.barbers.length - 1}>
                      <ArrowDown size={16} aria-hidden="true" />
                    </IconButton>
                    <IconButton label={`حذف آرایشگر ${barber.name}`} tone="danger" onClick={() => patch((d) => ({ ...d, barbers: d.barbers.filter((_, i) => i !== index) }))}>
                      <Trash2 size={16} aria-hidden="true" />
                    </IconButton>
                  </div>
                </header>
                <div className="ac-grid">
                  <Field label="نام و نام خانوادگی">
                    <input className="ac-input" value={barber.name} onChange={(e) => setBarberField(index, 'name', e.target.value)} />
                  </Field>
                  <Field label="شناسه (انگلیسی)">
                    <input className="ac-input" dir="ltr" value={barber.id} onChange={(e) => setBarberField(index, 'id', e.target.value.trim())} />
                  </Field>
                  <Field label="سمت / تخصص اصلی">
                    <input className="ac-input" value={barber.role} onChange={(e) => setBarberField(index, 'role', e.target.value)} />
                  </Field>
                  <Field label="سابقه (سال)">
                    <input
                      className="ac-input"
                      dir="ltr"
                      type="number"
                      min={0}
                      max={80}
                      value={barber.experienceYears}
                      onChange={(e) => setBarberField(index, 'experienceYears', Number(e.target.value) || 0)}
                    />
                  </Field>
                  <Field label="آدرس تصویر پروفایل" wide hint="مثل /images/barber-1.jpg یا لینک کامل تصویر">
                    <input className="ac-input" dir="ltr" value={barber.avatar} onChange={(e) => setBarberField(index, 'avatar', e.target.value)} />
                  </Field>
                  <Field label="بیوگرافی کوتاه" wide>
                    <textarea className="ac-input ac-textarea" rows={3} value={barber.bio} onChange={(e) => setBarberField(index, 'bio', e.target.value)} />
                  </Field>
                  <Field label="تخصص‌ها (هر خط یک مورد)">
                    <textarea
                      className="ac-input ac-textarea"
                      rows={3}
                      value={toLines(barber.specialties)}
                      onChange={(e) => setBarberField(index, 'specialties', fromLines(e.target.value))}
                    />
                  </Field>
                  <Field label="اینستاگرام (لینک کامل)">
                    <input className="ac-input" dir="ltr" value={barber.instagram} onChange={(e) => setBarberField(index, 'instagram', e.target.value)} />
                  </Field>
                  <div className="ac-field ac-field--wide">
                    <span className="ac-field__label">روزهای کاری</span>
                    <div className="ac-days">
                      {WEEK_DAYS.map((day) => {
                        const checked = barber.workDays.includes(day.day);
                        return (
                          <label key={day.day} className={`ac-day${checked ? ' is-on' : ''}`}>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                const next = e.target.checked
                                  ? [...barber.workDays, day.day]
                                  : barber.workDays.filter((value) => value !== day.day);
                                setBarberField(index, 'workDays', [...new Set(next)].sort((a, b) => a - b));
                              }}
                            />
                            <span>{draft.hours.find((h) => h.day === day.day)?.label || day.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </section>
            ))}
          </div>
        );

      /* ------------------------------------------------------------------ */
      case 'gallery':
        return (
          <div className="ac-stack">
            <div className="ac-addbar">
              <div>
                <h4 className="ac-card__title">نمونه‌کارها ({toPersianDigits(draft.gallery.length)})</h4>
                <p className="ac-card__desc">تصاویر با نسبت حدوداً ۴:۵ بهترین نمایش را دارند. دسته‌بندی، فیلترهای بالای گالری را می‌سازد.</p>
              </div>
              <button type="button" className="ac-btn ac-btn--primary" onClick={addGallery}>
                <Plus size={17} aria-hidden="true" />
                افزودن نمونه‌کار
              </button>
            </div>
            {draft.gallery.map((item, index) => (
              <section className="ac-card ac-card--item" key={`${item.id}-${index}`}>
                <header className="ac-card__head ac-card__head--row">
                  <div className="ac-person">
                    <span className="ac-thumb">
                      <img src={resolveImage(item.image)} alt="" loading="lazy" />
                    </span>
                    <div>
                      <span className="ac-item__index">تصویر {toPersianDigits(index + 1)}</span>
                      <h4 className="ac-card__title">{item.title || 'بدون عنوان'}</h4>
                      <p className="ac-card__desc">{item.categoryLabel || item.category}</p>
                    </div>
                  </div>
                  <div className="ac-item__tools">
                    <IconButton label="انتقال به بالا" onClick={() => patch((d) => ({ ...d, gallery: moveItem(d.gallery, index, -1) }))} disabled={index === 0}>
                      <ArrowUp size={16} aria-hidden="true" />
                    </IconButton>
                    <IconButton label="انتقال به پایین" onClick={() => patch((d) => ({ ...d, gallery: moveItem(d.gallery, index, 1) }))} disabled={index === draft.gallery.length - 1}>
                      <ArrowDown size={16} aria-hidden="true" />
                    </IconButton>
                    <IconButton label={`حذف تصویر ${item.title}`} tone="danger" onClick={() => patch((d) => ({ ...d, gallery: d.gallery.filter((_, i) => i !== index) }))}>
                      <Trash2 size={16} aria-hidden="true" />
                    </IconButton>
                  </div>
                </header>
                <div className="ac-grid">
                  <Field label="عنوان">
                    <input className="ac-input" value={item.title} onChange={(e) => setGalleryField(index, 'title', e.target.value)} />
                  </Field>
                  <Field label="دسته‌بندی">
                    <select
                      className="ac-input"
                      value={item.category}
                      onChange={(e) => {
                        const category = e.target.value;
                        const label = GALLERY_CATEGORIES.find((c) => c.id === category)?.label ?? category;
                        setGalleryField(index, 'categoryLabel', label);
                        setGalleryField(index, 'category', category);
                      }}
                    >
                      {GALLERY_CATEGORIES.filter((c) => c.id !== 'all').map((category) => (
                        <option key={category.id} value={category.id}>
                          {category.label}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="نام آرایشگر">
                    <input className="ac-input" value={item.barberName} onChange={(e) => setGalleryField(index, 'barberName', e.target.value)} />
                  </Field>
                  <Field label="شناسه">
                    <input className="ac-input" dir="ltr" value={item.id} onChange={(e) => setGalleryField(index, 'id', e.target.value.trim())} />
                  </Field>
                  <Field label="آدرس تصویر" wide hint="مثل /images/gallery-1.jpg یا لینک کامل تصویر">
                    <input className="ac-input" dir="ltr" value={item.image} onChange={(e) => setGalleryField(index, 'image', e.target.value)} />
                  </Field>
                  <Field label="متن جایگزین تصویر (برای دسترس‌پذیری و سئو)" wide>
                    <input className="ac-input" value={item.alt} onChange={(e) => setGalleryField(index, 'alt', e.target.value)} />
                  </Field>
                </div>
              </section>
            ))}
          </div>
        );

      /* ------------------------------------------------------------------ */
      case 'reviews':
        return (
          <div className="ac-stack">
            <div className="ac-addbar">
              <div>
                <h4 className="ac-card__title">نظرات مشتری‌ها ({toPersianDigits(draft.testimonials.length)})</h4>
                <p className="ac-card__desc">این نظرات در بخش «نظر مشتری‌ها» نمایش داده می‌شوند.</p>
              </div>
              <button type="button" className="ac-btn ac-btn--primary" onClick={addTestimonial}>
                <Plus size={17} aria-hidden="true" />
                افزودن نظر
              </button>
            </div>
            {draft.testimonials.map((item, index) => (
              <section className="ac-card ac-card--item" key={`${item.id}-${index}`}>
                <header className="ac-card__head ac-card__head--row">
                  <div>
                    <span className="ac-item__index">نظر {toPersianDigits(index + 1)}</span>
                    <h4 className="ac-card__title">{item.name || 'بدون نام'}</h4>
                    <p className="ac-card__desc">{item.tag || '—'}</p>
                  </div>
                  <div className="ac-item__tools">
                    <IconButton label="انتقال به بالا" onClick={() => patch((d) => ({ ...d, testimonials: moveItem(d.testimonials, index, -1) }))} disabled={index === 0}>
                      <ArrowUp size={16} aria-hidden="true" />
                    </IconButton>
                    <IconButton label="انتقال به پایین" onClick={() => patch((d) => ({ ...d, testimonials: moveItem(d.testimonials, index, 1) }))} disabled={index === draft.testimonials.length - 1}>
                      <ArrowDown size={16} aria-hidden="true" />
                    </IconButton>
                    <IconButton label={`حذف نظر ${item.name}`} tone="danger" onClick={() => patch((d) => ({ ...d, testimonials: d.testimonials.filter((_, i) => i !== index) }))}>
                      <Trash2 size={16} aria-hidden="true" />
                    </IconButton>
                  </div>
                </header>
                <div className="ac-grid">
                  <Field label="نام مشتری">
                    <input className="ac-input" value={item.name} onChange={(e) => setTestimonialField(index, 'name', e.target.value)} />
                  </Field>
                  <Field label="برچسب (مثلاً مشتری ثابت، ۲ سال)">
                    <input className="ac-input" value={item.tag} onChange={(e) => setTestimonialField(index, 'tag', e.target.value)} />
                  </Field>
                  <Field label="خدمت">
                    <input className="ac-input" value={item.service} onChange={(e) => setTestimonialField(index, 'service', e.target.value)} />
                  </Field>
                  <Field label="امتیاز">
                    <select className="ac-input" value={item.rating} onChange={(e) => setTestimonialField(index, 'rating', Number(e.target.value) || 5)}>
                      {[5, 4, 3, 2, 1].map((rating) => (
                        <option key={rating} value={rating}>
                          {toPersianDigits(rating)} از ۵
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="متن نظر" wide>
                    <textarea className="ac-input ac-textarea" rows={3} value={item.text} onChange={(e) => setTestimonialField(index, 'text', e.target.value)} />
                  </Field>
                </div>
              </section>
            ))}
          </div>
        );

      /* ------------------------------------------------------------------ */
      case 'faq':
        return (
          <div className="ac-stack">
            <div className="ac-addbar">
              <div>
                <h4 className="ac-card__title">سوالات متداول ({toPersianDigits(draft.faqs.length)})</h4>
                <p className="ac-card__desc">سوال و جواب‌ها به همین ترتیب در بخش «سوال‌های پرتکرار» نمایش داده می‌شوند.</p>
              </div>
              <button type="button" className="ac-btn ac-btn--primary" onClick={addFaq}>
                <Plus size={17} aria-hidden="true" />
                افزودن سوال
              </button>
            </div>
            {draft.faqs.map((item, index) => (
              <section className="ac-card ac-card--item" key={index}>
                <header className="ac-card__head ac-card__head--row">
                  <div>
                    <span className="ac-item__index">سوال {toPersianDigits(index + 1)}</span>
                    <h4 className="ac-card__title">{item.q || 'بدون عنوان'}</h4>
                  </div>
                  <div className="ac-item__tools">
                    <IconButton label="انتقال به بالا" onClick={() => patch((d) => ({ ...d, faqs: moveItem(d.faqs, index, -1) }))} disabled={index === 0}>
                      <ArrowUp size={16} aria-hidden="true" />
                    </IconButton>
                    <IconButton label="انتقال به پایین" onClick={() => patch((d) => ({ ...d, faqs: moveItem(d.faqs, index, 1) }))} disabled={index === draft.faqs.length - 1}>
                      <ArrowDown size={16} aria-hidden="true" />
                    </IconButton>
                    <IconButton label="حذف سوال" tone="danger" onClick={() => patch((d) => ({ ...d, faqs: d.faqs.filter((_, i) => i !== index) }))}>
                      <Trash2 size={16} aria-hidden="true" />
                    </IconButton>
                  </div>
                </header>
                <div className="ac-grid">
                  <Field label="سوال" wide>
                    <input className="ac-input" value={item.q} onChange={(e) => setFaqField(index, 'q', e.target.value)} />
                  </Field>
                  <Field label="جواب" wide>
                    <textarea className="ac-input ac-textarea" rows={3} value={item.a} onChange={(e) => setFaqField(index, 'a', e.target.value)} />
                  </Field>
                </div>
              </section>
            ))}
          </div>
        );

      /* ------------------------------------------------------------------ */
      case 'texts': {
        const groups = [...new Set(TEXT_FIELDS.map((field) => field.group))];
        return (
          <div className="ac-stack">
            {groups.map((group) => (
              <section className="ac-card" key={group}>
                <header className="ac-card__head">
                  <h4 className="ac-card__title">{group}</h4>
                </header>
                <div className="ac-grid">
                  {TEXT_FIELDS.filter((field) => field.group === group).map((field) =>
                    field.multiline ? (
                      <Field key={field.key} label={field.label} hint={field.hint} wide>
                        <textarea
                          className="ac-input ac-textarea"
                          rows={3}
                          value={draft.texts[field.key]}
                          onChange={(e) => setText(field.key, e.target.value)}
                        />
                      </Field>
                    ) : (
                      <Field key={field.key} label={field.label} hint={field.hint}>
                        <input className="ac-input" value={draft.texts[field.key]} onChange={(e) => setText(field.key, e.target.value)} />
                      </Field>
                    ),
                  )}
                </div>
              </section>
            ))}

            <section className="ac-card">
              <header className="ac-card__head">
                <h4 className="ac-card__title">آمار و اعداد (نوار پایین هیرو)</h4>
                <p className="ac-card__desc">هر آیتم یک مقدار و یک برچسب دارد؛ مثلاً «۱۲+» و «سال تجربه».</p>
              </header>
              <div className="ac-simplelist">
                {draft.stats.map((stat, index) => (
                  <div className="ac-simplelist__row" key={index}>
                    <input
                      className="ac-input ac-input--value"
                      aria-label={`مقدار آمار ${index + 1}`}
                      value={stat.value}
                      onChange={(e) => setStatField(index, 'value', e.target.value)}
                    />
                    <input
                      className="ac-input"
                      aria-label={`برچسب آمار ${index + 1}`}
                      value={stat.label}
                      onChange={(e) => setStatField(index, 'label', e.target.value)}
                    />
                    <IconButton label="انتقال به بالا" onClick={() => patch((d) => ({ ...d, stats: moveItem(d.stats, index, -1) }))} disabled={index === 0}>
                      <ArrowUp size={16} aria-hidden="true" />
                    </IconButton>
                    <IconButton label="انتقال به پایین" onClick={() => patch((d) => ({ ...d, stats: moveItem(d.stats, index, 1) }))} disabled={index === draft.stats.length - 1}>
                      <ArrowDown size={16} aria-hidden="true" />
                    </IconButton>
                    <IconButton label="حذف آمار" tone="danger" onClick={() => patch((d) => ({ ...d, stats: d.stats.filter((_, i) => i !== index) }))}>
                      <Trash2 size={16} aria-hidden="true" />
                    </IconButton>
                  </div>
                ))}
              </div>
              <button
                type="button"
                className="ac-btn ac-btn--ghost ac-btn--sm ac-addinline"
                onClick={() => patch((d) => ({ ...d, stats: [...d.stats, { value: '', label: '' }] }))}
              >
                <Plus size={15} aria-hidden="true" />
                افزودن آمار
              </button>
            </section>

            <section className="ac-card">
              <header className="ac-card__head">
                <h4 className="ac-card__title">مزیت‌های کوتاه هیرو (تراشه‌ها)</h4>
                <p className="ac-card__desc">موارد کوتاه کنار دکمهٔ رزرو در بالای سایت.</p>
              </header>
              <div className="ac-simplelist">
                {draft.trustPoints.map((point, index) => (
                  <div className="ac-simplelist__row" key={index}>
                    <input
                      className="ac-input"
                      aria-label={`مزیت ${index + 1}`}
                      value={point}
                      onChange={(e) =>
                        patch((d) => ({ ...d, trustPoints: d.trustPoints.map((p, i) => (i === index ? e.target.value : p)) }))
                      }
                    />
                    <IconButton label="حذف مزیت" tone="danger" onClick={() => patch((d) => ({ ...d, trustPoints: d.trustPoints.filter((_, i) => i !== index) }))}>
                      <Trash2 size={16} aria-hidden="true" />
                    </IconButton>
                  </div>
                ))}
              </div>
              <button
                type="button"
                className="ac-btn ac-btn--ghost ac-btn--sm ac-addinline"
                onClick={() => patch((d) => ({ ...d, trustPoints: [...d.trustPoints, ''] }))}
              >
                <Plus size={15} aria-hidden="true" />
                افزودن مزیت
              </button>
            </section>

            <section className="ac-card">
              <header className="ac-card__head">
                <h4 className="ac-card__title">چرا آرتا؟ (کارت‌های بخش دربارهٔ ما)</h4>
                <p className="ac-card__desc">هر کارت یک آیکون، عنوان و متن دارد.</p>
              </header>
              <div className="ac-stack ac-stack--inner">
                {draft.whyUs.map((item, index) => (
                  <div className="ac-subcard" key={index}>
                    <div className="ac-subcard__head">
                      <span className="ac-item__index">کارت {toPersianDigits(index + 1)}</span>
                      <div className="ac-item__tools">
                        <IconButton label="انتقال به بالا" onClick={() => patch((d) => ({ ...d, whyUs: moveItem(d.whyUs, index, -1) }))} disabled={index === 0}>
                          <ArrowUp size={16} aria-hidden="true" />
                        </IconButton>
                        <IconButton label="انتقال به پایین" onClick={() => patch((d) => ({ ...d, whyUs: moveItem(d.whyUs, index, 1) }))} disabled={index === draft.whyUs.length - 1}>
                          <ArrowDown size={16} aria-hidden="true" />
                        </IconButton>
                        <IconButton label="حذف کارت" tone="danger" onClick={() => patch((d) => ({ ...d, whyUs: d.whyUs.filter((_, i) => i !== index) }))}>
                          <Trash2 size={16} aria-hidden="true" />
                        </IconButton>
                      </div>
                    </div>
                    <div className="ac-grid">
                      <Field label="آیکون">
                        <select
                          className="ac-input"
                          value={item.icon}
                          onChange={(e) => setWhyField(index, 'icon', e.target.value as WhyItem['icon'])}
                        >
                          {WHY_ICON_OPTIONS.map((option) => (
                            <option key={option.id} value={option.id}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <Field label="عنوان">
                        <input className="ac-input" value={item.title} onChange={(e) => setWhyField(index, 'title', e.target.value)} />
                      </Field>
                      <Field label="متن" wide>
                        <textarea className="ac-input ac-textarea" rows={2} value={item.text} onChange={(e) => setWhyField(index, 'text', e.target.value)} />
                      </Field>
                    </div>
                  </div>
                ))}
              </div>
              <button
                type="button"
                className="ac-btn ac-btn--ghost ac-btn--sm ac-addinline"
                onClick={() => patch((d) => ({ ...d, whyUs: [...d.whyUs, { icon: 'calendar', title: '', text: '' }] }))}
              >
                <Plus size={15} aria-hidden="true" />
                افزودن کارت
              </button>
            </section>
          </div>
        );
      }

      default:
        return null;
    }
  };

  return (
    <section className="admin-content" aria-label="ویرایش محتوای سایت">
      <div className="admin-head">
        <div className="admin-head__text">
          <span className="admin-eyebrow">مدیریت محتوای سایت</span>
          <h3 className="admin-head__title">هر چیزی که توی سایت می‌بینی، از همین‌جا تغییر می‌ده</h3>
        </div>
      </div>

      <div className="ac-toolbar">{listToolbar}</div>

      {error && (
        <div className="ac-error" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <div className="ac-layout">
        <nav className="ac-nav" aria-label="بخش‌های محتوا">
          {SECTIONS.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`ac-nav__item${active ? ' is-active' : ''}`}
                aria-current={active ? 'true' : undefined}
                onClick={() => setSection(item.id)}
              >
                <Icon size={17} aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="ac-editor">{renderSection()}</div>
      </div>

      <div className="ac-toolbar ac-toolbar--bottom">{listToolbar}</div>
    </section>
  );
}
