import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { PROJECT_ROOT, applyContent, defaults as catalogDefaults } from './catalog.mjs';
import { config } from './config.mjs';

/**
 * Editable site content (shop info, hours, services, barbers, gallery, texts...).
 * The JSON file is the source of truth for both the API and the public UI; the
 * frontend merges it over its own defaults, so extra keys are safe.
 */
const contentFile = config.contentFile;

function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function deepMerge(target, source) {
  if (Array.isArray(source)) return source.map((item) => (isObject(item) ? deepMerge({}, item) : item));
  if (!isObject(target) || !isObject(source)) return source;
  const out = { ...target };
  for (const [key, value] of Object.entries(source)) {
    out[key] = key in target ? deepMerge(target[key], value) : value;
  }
  return out;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function cleanService(raw, index) {
  const service = isObject(raw) ? raw : {};
  const id = String(service.id || '').trim();
  const title = String(service.title || '').trim();
  const price = Number(service.price);
  const duration = Number(service.duration);
  if (!id || !title) throw new Error(`خدمت شمارهٔ ${index + 1} شناسه یا عنوان ندارد.`);
  if (!Number.isFinite(price) || price < 0) throw new Error(`قیمت خدمت «${title}» معتبر نیست.`);
  if (!Number.isFinite(duration) || duration < 5 || duration > 480) {
    throw new Error(`مدت خدمت «${title}» باید بین ۵ تا ۴۸۰ دقیقه باشد.`);
  }
  return {
    id,
    title,
    subtitle: String(service.subtitle || ''),
    description: String(service.description || ''),
    includes: Array.isArray(service.includes) ? service.includes.map((item) => String(item)) : [],
    price: Math.round(price),
    duration: Math.round(duration),
    icon: String(service.icon || 'scissors'),
    popular: Boolean(service.popular),
  };
}

function cleanBarber(raw, index) {
  const barber = isObject(raw) ? raw : {};
  const id = String(barber.id || '').trim();
  const name = String(barber.name || '').trim();
  if (!id || !name) throw new Error(`آرایشگر شمارهٔ ${index + 1} شناسه یا نام ندارد.`);
  const workDays = Array.isArray(barber.workDays)
    ? [...new Set(barber.workDays.map((day) => Number(day)).filter((day) => Number.isInteger(day) && day >= 0 && day <= 6))]
    : [];
  if (workDays.length === 0) throw new Error(`برای «${name}» حداقل یک روز کاری انتخاب کنید.`);
  return {
    id,
    name,
    role: String(barber.role || ''),
    experienceYears: Number(barber.experienceYears) || 0,
    bio: String(barber.bio || ''),
    avatar: String(barber.avatar || ''),
    specialties: Array.isArray(barber.specialties) ? barber.specialties.map((item) => String(item)) : [],
    workDays,
    instagram: String(barber.instagram || ''),
  };
}

function cleanHours(raw) {
  if (!Array.isArray(raw) || raw.length !== 7) throw new Error('ساعات کاری باید برای هر ۷ روز هفته تعریف شود.');
  const time = /^([01]\d|2[0-3]):[0-5]\d$/;
  return raw
    .map((entry) => ({
      day: Number(entry?.day),
      label: String(entry?.label || ''),
      open: String(entry?.open || ''),
      close: String(entry?.close || ''),
    }))
    .sort((a, b) => a.day - b.day)
    .map((entry) => {
      if (!Number.isInteger(entry.day) || entry.day < 0 || entry.day > 6) throw new Error('روز هفته در ساعات کاری معتبر نیست.');
      if (!time.test(entry.open) || !time.test(entry.close)) throw new Error(`ساعت روز «${entry.label}» باید به شکل HH:MM باشد.`);
      if (entry.open >= entry.close) throw new Error(`ساعت شروع روز «${entry.label}» باید قبل از پایان باشد.`);
      return entry;
    });
}

function cleanBooking(raw, fallback) {
  const source = isObject(raw) ? raw : {};
  const num = (value, min, max, fallbackValue) => {
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < min || parsed > max) return fallbackValue;
    return Math.round(parsed);
  };
  return {
    slotStepMinutes: num(source.slotStepMinutes, 5, 120, fallback.slotStepMinutes),
    windowDays: num(source.windowDays, 1, 90, fallback.windowDays),
    minLeadMinutes: num(source.minLeadMinutes, 0, 24 * 60, fallback.minLeadMinutes),
    cancelDeadlineMinutes: num(source.cancelDeadlineMinutes, 0, 72 * 60, fallback.cancelDeadlineMinutes),
    autoConfirm: typeof source.autoConfirm === 'boolean' ? source.autoConfirm : fallback.autoConfirm,
  };
}

/** Validates and normalizes an incoming document; throws a Persian message on bad data. */
export function normalizeContent(input) {
  const source = isObject(input) ? input : {};
  const base = catalogDefaults;
  const doc = deepMerge(clone(base), source);

  if (!isObject(doc.shop) || !String(doc.shop.name || '').trim()) throw new Error('نام آرایشگاه نمی‌تواند خالی باشد.');
  if (!Array.isArray(doc.services) || doc.services.length === 0) throw new Error('حداقل یک خدمت لازم است.');
  if (!Array.isArray(doc.barbers) || doc.barbers.length === 0) throw new Error('حداقل یک آرایشگر لازم است.');

  const services = doc.services.map(cleanService);
  const serviceIds = new Set();
  for (const service of services) {
    if (serviceIds.has(service.id)) throw new Error(`شناسهٔ خدمت «${service.id}» تکراری است.`);
    serviceIds.add(service.id);
  }
  const barbers = doc.barbers.map(cleanBarber);
  const barberIds = new Set();
  for (const barber of barbers) {
    if (barberIds.has(barber.id)) throw new Error(`شناسهٔ آرایشگر «${barber.id}» تکراری است.`);
    barberIds.add(barber.id);
  }

  for (const key of ['gallery', 'testimonials', 'faqs', 'stats', 'trustPoints', 'whyUs']) {
    if (!Array.isArray(doc[key])) doc[key] = clone(base[key] ?? []);
  }
  if (!isObject(doc.texts)) doc.texts = clone(base.texts ?? {});

  return {
    ...doc,
    shop: { ...base.shop, ...doc.shop },
    booking: cleanBooking(doc.booking, base.booking),
    hours: cleanHours(doc.hours),
    services,
    barbers,
  };
}

let doc = clone(catalogDefaults);
let updatedAt = null;

function persist(next) {
  mkdirSync(path.dirname(contentFile), { recursive: true });
  const tmp = `${contentFile}.${process.pid}.tmp`;
  const payload = `${JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), content: next }, null, 2)}\n`;
  writeFileSync(tmp, payload, 'utf8');
  try {
    renameSync(tmp, contentFile);
  } catch (error) {
    try {
      unlinkSync(tmp);
    } catch {
      // ignore
    }
    throw error;
  }
}

/** Reads the saved document (if any) and applies it to the catalog used by the API. */
export function loadContent() {
  if (!existsSync(contentFile)) {
    doc = clone(catalogDefaults);
    updatedAt = null;
    applyContent(doc);
    return doc;
  }
  try {
    const raw = JSON.parse(readFileSync(contentFile, 'utf8'));
    const parsed = isObject(raw) && 'content' in raw ? raw.content : raw;
    doc = normalizeContent(parsed);
    updatedAt = isObject(raw) && typeof raw.updatedAt === 'string' ? raw.updatedAt : null;
  } catch (error) {
    console.warn(`[content] saved content is invalid (${error.message}); falling back to defaults.`);
    doc = clone(catalogDefaults);
    updatedAt = null;
  }
  applyContent(doc);
  return doc;
}

export function getContentDocument() {
  return { content: doc, updatedAt };
}

/** Saves an edited document and makes it live immediately. */
export function saveContent(input) {
  const next = normalizeContent(input);
  persist(next);
  doc = next;
  updatedAt = new Date().toISOString();
  applyContent(doc);
  return getContentDocument();
}

/** Deletes the saved document and restores the build defaults. */
export function resetContentDocument() {
  try {
    if (existsSync(contentFile)) unlinkSync(contentFile);
  } catch (error) {
    throw new Error(`حذف فایل محتوا ناموفق بود: ${error.message}`);
  }
  doc = clone(catalogDefaults);
  updatedAt = null;
  applyContent(doc);
  return getContentDocument();
}

export const contentPath = contentFile;
