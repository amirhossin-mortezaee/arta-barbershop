import { useSyncExternalStore } from 'react';
import rawCatalog from '../../shared/catalog.json';
import type { Barber, BookingRules, Catalog, GalleryItem, OpeningHours, Service, ShopInfo } from '../types';
import { asset } from './asset';
import { ApiError } from './apiError';
import { warmupDataMode } from './api';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export interface SiteStat {
  value: string;
  label: string;
}

export interface WhyItem {
  icon: 'calendar' | 'message' | 'shield';
  title: string;
  text: string;
}

export interface FaqItem {
  q: string;
  a: string;
}

export interface Testimonial {
  id: string;
  name: string;
  tag: string;
  service: string;
  rating: number;
  text: string;
}

export interface SiteTexts {
  heroEyebrow: string;
  heroTitleTop: string;
  heroTitleAccent: string;
  heroTitleBottom: string;
  heroLead: string;
  aboutEyebrow: string;
  aboutTitle: string;
  aboutLead: string;
  aboutBody: string;
  servicesEyebrow: string;
  servicesTitle: string;
  servicesLead: string;
  galleryEyebrow: string;
  galleryTitle: string;
  galleryLead: string;
  teamEyebrow: string;
  teamTitle: string;
  teamLead: string;
  reviewsEyebrow: string;
  reviewsTitle: string;
  reviewsLead: string;
  faqEyebrow: string;
  faqTitle: string;
  faqLead: string;
  locationEyebrow: string;
  locationTitle: string;
  locationLead: string;
  footerAbout: string;
  heroLocation: string;
  heroRating: string;
  heroReviewsCount: string;
  heroCardLabel: string;
  heroSlotTitle: string;
  heroSlotSub: string;
  aboutSignatureName: string;
  aboutSignatureRole: string;
  aboutBadgeValue: string;
  aboutBadgeLabel: string;
}

export interface SiteImages {
  hero: string;
  about: string;
}

export interface SiteContent {
  version: number;
  shop: ShopInfo;
  booking: BookingRules;
  hours: OpeningHours[];
  services: Service[];
  barbers: Barber[];
  gallery: GalleryItem[];
  testimonials: Testimonial[];
  faqs: FaqItem[];
  stats: SiteStat[];
  trustPoints: string[];
  whyUs: WhyItem[];
  texts: SiteTexts;
  images: SiteImages;
}

/* ------------------------------------------------------------------ */
/*  Defaults (the content that ships with the build)                   */
/* ------------------------------------------------------------------ */

const catalog = rawCatalog as unknown as Catalog;

/** Strips Vite's base path so stored content stays portable between domains. */
function toRawPath(url: string): string {
  if (!url || /^(https?:|data:|blob:)/i.test(url)) return url;
  const base = import.meta.env.BASE_URL || '/';
  if (base !== '/' && url.startsWith(base)) return '/' + url.slice(base.length);
  return url;
}

/** Resolves a stored image path (or absolute URL / data URL) to a usable src. */
export function resolveImage(path: string | undefined): string {
  if (!path) return '';
  if (/^(https?:|data:|blob:)/i.test(path)) return path;
  return asset(path);
}

const domain = catalog.shop.instagram?.match(/instagram\.com\/([^/?#]+)/)?.[1] ?? '';

export const defaultContent: SiteContent = {
  version: 1,
  shop: { ...catalog.shop },
  booking: { ...catalog.booking },
  hours: catalog.hours.map((day) => ({ ...day })),
  services: catalog.services.map((service) => ({ ...service, includes: [...service.includes] })),
  barbers: catalog.barbers.map((barber) => ({
    ...barber,
    specialties: [...barber.specialties],
    workDays: [...barber.workDays],
    avatar: toRawPath(barber.avatar),
  })),
  gallery: [
    { id: 'g1', title: 'فید پوستی با کراپ مدرن', category: 'haircut', categoryLabel: 'کوتاهی', barberName: 'سینا مرادی', image: '/images/gallery-1.jpg', alt: 'نمونه کار کوتاهی موی کراپ مدرن با فید پوستی' },
    { id: 'g2', title: 'کلاسیک ساید پارت', category: 'haircut', categoryLabel: 'کوتاهی', barberName: 'آرمان راد', image: '/images/gallery-2.jpg', alt: 'نمونه کار کوتاهی موی کلاسیک ساید پارت' },
    { id: 'g3', title: 'طراحی ریش و خط گونه', category: 'beard', categoryLabel: 'ریش', barberName: 'آرمان راد', image: '/images/gallery-3.jpg', alt: 'نمونه کار طراحی و خط‌اندازی ریش مردانه' },
    { id: 'g4', title: 'اصلاح سنتی با حولهٔ گرم', category: 'beard', categoryLabel: 'ریش', barberName: 'رضا کیانی', image: '/images/gallery-4.jpg', alt: 'اصلاح سنتی ریش با حولهٔ گرم و تیغ' },
    { id: 'g5', title: 'رنگ دودی و مش', category: 'color', categoryLabel: 'رنگ و مش', barberName: 'رضا کیانی', image: '/images/gallery-5.jpg', alt: 'نمونه کار رنگ دودی و مش موی مردانه' },
    { id: 'g6', title: 'پکیج کامل داماد', category: 'package', categoryLabel: 'پکیج', barberName: 'آرمان راد', image: '/images/gallery-6.jpg', alt: 'نمونه کار پکیج کامل داماد شامل کوتاهی مو و اصلاح ریش' },
  ],
  testimonials: [
    {
      id: 't1',
      name: 'امیرحسین کریمی',
      tag: 'مشتری ثابت، ۲ سال',
      service: 'کوتاهی مو',
      rating: 5,
      text: 'برای اولین بار بود که می‌رفتم آرتا؛ دقیقاً همون چیزی شد که توی ذهنم بود. وقت هم سر وقت بود و اصلاً معطل نشدم.',
    },
    {
      id: 't2',
      name: 'محمد طاهری',
      tag: 'مشتری ثابت، ۱ سال',
      service: 'فید پوستی',
      rating: 5,
      text: 'سینا فید می‌زنه که توی منطقه کم پیدا می‌شه. رزرو آنلاین‌شون هم خیلی کار رو راحت کرده؛ دو دقیقه‌ای نوبت می‌گیرم.',
    },
    {
      id: 't3',
      name: 'سعید رضایی',
      tag: 'پکیج داماد',
      service: 'پکیج کامل',
      rating: 5,
      text: 'پکیج داماد رو گرفتم؛ از مشاوره تا اصلاح ریش عالی بود. توی مراسم همه پرسیدن کجا رفتی! قطعاً دوباره میام.',
    },
  ],
  faqs: [
    {
      q: 'چطور نوبت رزرو کنم؟',
      a: 'روی دکمهٔ «رزرو نوبت» بزن؛ خدمت، آرایشگر، روز و ساعت رو انتخاب کن و شماره موبایلت رو وارد کن. کد پیگیری بلافاصله صادر می‌شه و می‌تونی از بخش «نوبت‌های من» وضعیتش رو ببینی.',
    },
    {
      q: 'امکان لغو یا جابه‌جایی نوبت هست؟',
      a: 'تا ۲ ساعت قبل از نوبت می‌تونی از بخش «نوبت‌های من» نوبتت رو لغو کنی. برای جابه‌جایی یا تغییر ساعت، با شمارهٔ آرایشگاه تماس بگیر تا در سریع‌ترین زمان هماهنگ کنیم.',
    },
    {
      q: 'اگه چند دقیقه دیر برسم چی می‌شه؟',
      a: 'تا ۱۰ دقیقه بعد از ساعت نوبت منتظرت هستیم. بیشتر از اون، برای اینکه نوبت بقیهٔ مشتری‌ها هم رعایت بشه، ممکنه نوبت به نفر بعدی داده بشه.',
    },
    {
      q: 'پرداخت آنلاین دارید؟',
      a: 'در حال حاضر پرداخت در محل و با کارت‌خوان یا نقدی انجام می‌شه. درگاه پرداخت آنلاین هم به‌زودی اضافه می‌شه تا بتونی هزینه رو همون موقع رزرو پرداخت کنی.',
    },
    {
      q: 'برای کودک هم نوبت می‌دید؟',
      a: 'بله! کوتاهی کودک با ابزار بی‌صدا، حوصله و برخورد صبورانه انجام می‌شه و آخرش هم یک جایزهٔ کوچیک داره.',
    },
    {
      q: 'آرایشگاه کجاست و چه ساعتی بازه؟',
      a: 'تهران، سعادت‌آباد، بلوار دریا، خیابان مطهری، پلاک ۱۲۴، طبقهٔ همکف. شنبه تا چهارشنبه ۱۰ تا ۲۱، پنجشنبه ۱۰ تا ۲۲ و جمعه ۱۲ تا ۲۰ پذیرای شماییم.',
    },
  ],
  stats: [
    { value: '۱۲+', label: 'سال تجربه' },
    { value: '۲۴۰۰+', label: 'مشتری ثابت' },
    { value: '۴٫۹', label: 'امتیاز رضایت' },
    { value: '۳', label: 'استایلیست حرفه‌ای' },
  ],
  trustPoints: ['نوبت آنلاین ۲۴ ساعته', 'مشاورهٔ رایگان استایل', 'ابزار استریل و بهداشتی'],
  whyUs: [
    {
      icon: 'calendar',
      title: 'وقتت محترمه',
      text: 'نوبت‌دهی دقیق و بدون معطلی؛ سر ساعت وارد صندلی می‌شی و با تیپ تازه بیرون میای.',
    },
    {
      icon: 'message',
      title: 'مشاورهٔ قبل از کار',
      text: 'قبل از شروع، فرم صورت، جنس مو و سلیقه‌ات رو بررسی می‌کنیم تا نتیجه دقیقاً همونی بشه که می‌خوای.',
    },
    {
      icon: 'shield',
      title: 'بهداشت درجه‌یک',
      text: 'ابزار استریل، حولهٔ یک‌بارمصرف و محصولات معتبر؛ خیالت از تمیزی و امنیت راحته.',
    },
  ],
  texts: {
    heroEyebrow: 'آرایشگاه مردانهٔ آرتا',
    heroTitleTop: 'تیپت رو',
    heroTitleAccent: 'حرفه‌ای',
    heroTitleBottom: 'بساز.',
    heroLead:
      'رزرو آنلاین نوبت، مشاورهٔ تخصصی قبل از شروع کار و بدون معطلی سر صندلی؛ توی آرتا تیپت رو دقیقاً همونی می‌کنیم که لایقشی.',
    aboutEyebrow: 'چرا آرتا؟',
    aboutTitle: 'فقط یه کوتاهی مو نیست؛\nیه تجربه‌ست.',
    aboutLead:
      'از سال ۱۳۹۲ توی سعادت‌آباد کنار هم‌محلی‌هامون بودیم و یاد گرفتیم چیزی که مشتری دنبالشه، فقط کوتاهی مو نیست؛ حس خوبِ بیرون اومدن از صندلیه.',
    aboutBody: 'در آرتا هر نوبت با مشاوره شروع می‌شه و با یک استایل تمیز و هم‌خوان با فرم صورتت تموم می‌شه.',
    servicesEyebrow: 'خدمات ما',
    servicesTitle: 'هر چی برای یه تیپ تمیز لازم داری',
    servicesLead: 'از کوتاهی سریع تا پکیج کامل داماد؛ همهٔ خدمات با قیمت شفاف و زمان مشخص.',
    galleryEyebrow: 'نمونه‌کارها',
    galleryTitle: 'کارهایی که با افتخار امضا می‌کنیم',
    galleryLead: 'چند نمونه از کوتاهی‌ها و استایل‌هایی که توی آرتا انجام دادیم.',
    teamEyebrow: 'تیم ما',
    teamTitle: 'آدم‌هایی که قیچی رو بلدند',
    teamLead: 'هر کدوم از بچه‌های آرتا یه تخصص خاص دارن؛ آرایشگری رو انتخاب کن که استایل تو رو بهتر می‌فهمه.',
    reviewsEyebrow: 'نظر مشتری‌ها',
    reviewsTitle: 'حرف دل مشتری‌ها',
    reviewsLead: 'بیش از ۲۴۰۰ مشتری ثابت؛ چندتا از نظرهاشون رو بخون.',
    faqEyebrow: 'سؤال‌های پرتکرار',
    faqTitle: 'هر چی می‌خوای بدونی',
    faqLead: 'اگه جواب سوالت رو پیدا نکردی، یه تماس کوتاه کافیه.',
    locationEyebrow: 'کجاییم؟',
    locationTitle: 'بیا سر بزن',
    locationLead: 'توی قلب سعادت‌آباد، با دسترسی راحت و پارکینگ نزدیک.',
    footerAbout: 'آرایشگاه مردانهٔ آرتا؛ تیپ مردونه رو جدی می‌گیریم.',
    heroLocation: 'سعادت‌آباد، تهران',
    heroRating: '۴٫۹ از ۵',
    heroReviewsCount: '۲۴۰+',
    heroCardLabel: 'رضایت مشتری‌ها',
    heroSlotTitle: 'نوبت آنلاین ۲۴ ساعته',
    heroSlotSub: 'بدون معطلی، سر وقت',
    aboutSignatureName: 'آرمان راد',
    aboutSignatureRole: 'بنیان‌گذار آرتا',
    aboutBadgeValue: '۱۲+',
    aboutBadgeLabel: 'سال تجربه',
  },
  images: {
    hero: '/images/hero.jpg',
    about: '/images/shop.jpg',
  },
};

/* ------------------------------------------------------------------ */
/*  Merge / sanitize                                                   */
/* ------------------------------------------------------------------ */

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Deep-merges stored content over the defaults so new fields never disappear. */
export function mergeContent(base: SiteContent, patch: unknown): SiteContent {
  if (!isObject(patch)) return base;
  const merge = (target: unknown, source: unknown): unknown => {
    if (Array.isArray(source)) return source.map((item) => (isObject(item) ? merge({}, item) : item));
    if (!isObject(target) || !isObject(source)) return source;
    const out: Record<string, unknown> = { ...target };
    for (const [key, value] of Object.entries(source)) {
      out[key] = key in target ? merge(target[key], value) : value;
    }
    return out;
  };
  const merged = merge(base, patch) as SiteContent;
  merged.version = base.version;
  // Never let a bad file break the public site.
  if (!Array.isArray(merged.services) || merged.services.length === 0) merged.services = base.services;
  if (!Array.isArray(merged.barbers) || merged.barbers.length === 0) merged.barbers = base.barbers;
  if (!Array.isArray(merged.hours) || merged.hours.length !== 7) merged.hours = base.hours;
  if (!Array.isArray(merged.gallery)) merged.gallery = base.gallery;
  if (!Array.isArray(merged.testimonials)) merged.testimonials = base.testimonials;
  if (!Array.isArray(merged.faqs)) merged.faqs = base.faqs;
  if (!Array.isArray(merged.stats)) merged.stats = base.stats;
  if (!Array.isArray(merged.trustPoints)) merged.trustPoints = base.trustPoints;
  if (!Array.isArray(merged.whyUs)) merged.whyUs = base.whyUs;
  if (!isObject(merged.texts)) merged.texts = base.texts;
  merged.texts = { ...base.texts, ...merged.texts };
  merged.images = { ...base.images, ...(isObject(merged.images) ? merged.images : {}) };
  merged.shop = { ...base.shop, ...(isObject(merged.shop) ? merged.shop : {}) };
  merged.booking = { ...base.booking, ...(isObject(merged.booking) ? merged.booking : {}) };
  return merged;
}

/* ------------------------------------------------------------------ */
/*  Tiny external store                                                */
/* ------------------------------------------------------------------ */

const LOCAL_KEY = 'arta.content.v1';

let current: SiteContent = defaultContent;
let loaded = false;
let loading: Promise<SiteContent> | null = null;
let mode: 'server' | 'local' = 'local';
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function readLocal(): unknown {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeLocal(doc: SiteContent): void {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(doc));
  } catch {
    // Quota or private mode — the in-memory copy still works for this session.
  }
}

/** Loads stored content once (server or browser) and exposes it to React. */
export function initContent(): Promise<SiteContent> {
  if (loaded) return Promise.resolve(current);
  if (!loading) {
    loading = (async () => {
      const dataMode = await warmupDataMode();
      mode = dataMode === 'server' ? 'server' : 'local';
      try {
        const source: unknown =
          mode === 'server'
            ? await fetchJson<{ content?: unknown }>('/api/content').then((data) => data?.content ?? null)
            : readLocal();
        current = mergeContent(defaultContent, source ?? {});
      } catch {
        current = defaultContent;
      }
      loaded = true;
      emit();
      return current;
    })();
  }
  return loading;
}

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: { Accept: 'application/json', ...(init?.headers as Record<string, string> | undefined) },
  });
  const data = (await response.json().catch(() => null)) as { message?: string; code?: string } | null;
  if (!response.ok) {
    throw new ApiError(data?.message || 'ذخیرهٔ تغییرات ناموفق بود.', response.status, data?.code);
  }
  return data as T;
}

export function getContent(): SiteContent {
  return current;
}

export function getContentMode(): 'server' | 'local' {
  return mode;
}

export function subscribeContent(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** React hook: the whole editable site content, re-rendering on every save. */
export function useContent(): SiteContent {
  return useSyncExternalStore(subscribeContent, getContent, getContent);
}

/** Persists a full content document. In server mode the admin key is required. */
export async function saveContent(next: SiteContent, adminKey?: string): Promise<SiteContent> {
  const doc = mergeContent(defaultContent, next);
  doc.version = defaultContent.version;
  if (mode === 'server') {
    const result = await fetchJson<{ content?: unknown }>('/api/content', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...(adminKey ? { 'x-admin-key': adminKey } : {}) },
      body: JSON.stringify({ content: doc }),
    });
    current = mergeContent(defaultContent, result?.content ?? doc);
  } else {
    if (!adminKey) throw new ApiError('برای ذخیرهٔ تغییرات ابتدا وارد شوید.', 401, 'ADMIN_REQUIRED');
    current = doc;
    writeLocal(doc);
  }
  loaded = true;
  emit();
  return current;
}

/** Restores the content that ships with the build. */
export async function resetContent(adminKey?: string): Promise<SiteContent> {
  if (mode === 'server') {
    const result = await fetchJson<{ content?: unknown }>('/api/content', {
      method: 'DELETE',
      headers: adminKey ? { 'x-admin-key': adminKey } : {},
    });
    current = mergeContent(defaultContent, result?.content ?? {});
  } else {
    if (!adminKey) throw new ApiError('برای بازگردانی ابتدا وارد شوید.', 401, 'ADMIN_REQUIRED');
    try {
      localStorage.removeItem(LOCAL_KEY);
    } catch {
      // ignore
    }
    current = defaultContent;
  }
  emit();
  return current;
}

/** Helpers used by booking logic and cards. */
export function contentService(id: string | undefined | null): Service | undefined {
  if (!id) return undefined;
  return current.services.find((service) => service.id === id);
}

export function contentBarber(id: string | undefined | null): Barber | undefined {
  if (!id) return undefined;
  return current.barbers.find((barber) => barber.id === id);
}

export function contentHours(day: number): OpeningHours | undefined {
  return current.hours.find((entry) => entry.day === day);
}

/** Category options used by the gallery editor and filters. */
export const GALLERY_CATEGORIES: Array<{ id: string; label: string }> = [
  { id: 'all', label: 'همه' },
  { id: 'haircut', label: 'کوتاهی' },
  { id: 'beard', label: 'ریش' },
  { id: 'color', label: 'رنگ و مش' },
  { id: 'package', label: 'پکیج' },
];

export { domain as instagramHandleDefault };
