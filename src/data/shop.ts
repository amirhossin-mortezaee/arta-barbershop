import rawCatalog from '../../shared/catalog.json';
import type { Barber, Catalog, GalleryItem, OpeningHours, Service, ShopInfo } from '../types';
import { asset } from '../lib/asset';

export const catalog = rawCatalog as unknown as Catalog;
export const shop: ShopInfo = catalog.shop;
export const services: Service[] = catalog.services;
export const barbers: Barber[] = catalog.barbers.map((barber) => ({ ...barber, avatar: asset(barber.avatar) }));
export const openingHours: OpeningHours[] = catalog.hours;
export const bookingRules = catalog.booking;

export function getService(id: string | undefined | null): Service | undefined {
  return services.find((service) => service.id === id);
}

export function getBarber(id: string | undefined | null): Barber | undefined {
  return barbers.find((barber) => barber.id === id);
}

export const navLinks = [
  { label: 'خانه', href: '#home' },
  { label: 'خدمات', href: '#services' },
  { label: 'نمونه‌کارها', href: '#gallery' },
  { label: 'دربارهٔ ما', href: '#about' },
  { label: 'تیم ما', href: '#team' },
  { label: 'نظرات', href: '#reviews' },
  { label: 'تماس و آدرس', href: '#contact' },
];

export const stats = [
  { value: '۱۲+', label: 'سال تجربه' },
  { value: '۲۴۰۰+', label: 'مشتری ثابت' },
  { value: '۴٫۹', label: 'امتیاز رضایت' },
  { value: '۳', label: 'استایلیست حرفه‌ای' },
];

export interface WhyUsItem {
  icon: 'calendar' | 'message' | 'shield';
  title: string;
  text: string;
}

export const whyUs: WhyUsItem[] = [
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
];

export interface GalleryCategory {
  id: string;
  label: string;
}

export const galleryCategories: GalleryCategory[] = [
  { id: 'all', label: 'همه' },
  { id: 'haircut', label: 'کوتاهی' },
  { id: 'beard', label: 'ریش' },
  { id: 'color', label: 'رنگ و مش' },
  { id: 'package', label: 'پکیج' },
];

export const galleryItems: GalleryItem[] = [
  {
    id: 'g1',
    title: 'فید پوستی با کراپ مدرن',
    category: 'haircut',
    categoryLabel: 'کوتاهی',
    barberName: 'سینا مرادی',
    image: asset('/images/gallery-1.jpg'),
    alt: 'نمونه کار کوتاهی موی کراپ مدرن با فید پوستی',
  },
  {
    id: 'g2',
    title: 'کلاسیک ساید پارت',
    category: 'haircut',
    categoryLabel: 'کوتاهی',
    barberName: 'آرمان راد',
    image: asset('/images/gallery-2.jpg'),
    alt: 'نمونه کار کوتاهی موی کلاسیک ساید پارت',
  },
  {
    id: 'g3',
    title: 'طراحی ریش و خط گونه',
    category: 'beard',
    categoryLabel: 'ریش',
    barberName: 'آرمان راد',
    image: asset('/images/gallery-3.jpg'),
    alt: 'نمونه کار طراحی و خط‌اندازی ریش مردانه',
  },
  {
    id: 'g4',
    title: 'اصلاح سنتی با حولهٔ گرم',
    category: 'beard',
    categoryLabel: 'ریش',
    barberName: 'رضا کیانی',
    image: asset('/images/gallery-4.jpg'),
    alt: 'اصلاح سنتی ریش با حولهٔ گرم و تیغ',
  },
  {
    id: 'g5',
    title: 'رنگ دودی و مش',
    category: 'color',
    categoryLabel: 'رنگ و مش',
    barberName: 'رضا کیانی',
    image: asset('/images/gallery-5.jpg'),
    alt: 'نمونه کار رنگ دودی و مش موی مردانه',
  },
  {
    id: 'g6',
    title: 'پکیج کامل داماد',
    category: 'package',
    categoryLabel: 'پکیج',
    barberName: 'آرمان راد',
    image: asset('/images/gallery-6.jpg'),
    alt: 'نمونه کار پکیج کامل داماد شامل کوتاهی مو و اصلاح ریش',
  },
];

export interface Testimonial {
  id: string;
  name: string;
  tag: string;
  service: string;
  rating: number;
  text: string;
}

export const testimonials: Testimonial[] = [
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
];

export interface FaqItem {
  q: string;
  a: string;
}

export const faqs: FaqItem[] = [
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
];

export const trustPoints = ['نوبت آنلاین ۲۴ ساعته', 'مشاورهٔ رایگان استایل', 'ابزار استریل و بهداشتی'];
