import { randomInt } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { config } from './config.mjs';
import { getBarber, getService, hoursForDay, rules } from './catalog.mjs';
import {
  addDays,
  addMinutesToTime,
  getDayOfWeek,
  getTehranNow,
  minutesFromTime,
  tehranDateTimeToEpochMs,
} from './time.mjs';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 6;

/** @type {{ bookings: any[] } | null} */
let db = null;

function log(message) {
  console.log(`[store] ${message}`);
}

function warn(message) {
  console.warn(`[store] ${message}`);
}

/** Random booking code like `AR-K7M2QX`, guaranteed not to collide with `existing`. */
export function generateCode(existing = []) {
  const taken = new Set(existing.map((booking) => booking?.code));
  for (let attempt = 0; attempt < 100; attempt += 1) {
    let suffix = '';
    for (let i = 0; i < CODE_LENGTH; i += 1) suffix += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
    const code = `AR-${suffix}`;
    if (!taken.has(code)) return code;
  }
  // Practically unreachable (32^6 ≈ 1.07 billion combinations).
  throw new Error('Could not generate a unique booking code.');
}

function nextWorkingDate(barber, startOffset, today) {
  for (let offset = Math.max(0, startOffset); offset < rules.windowDays; offset += 1) {
    const date = addDays(today, offset);
    if (barber.workDays.includes(getDayOfWeek(date))) return date;
  }
  return null;
}

function makeSeed(serviceId, barberId, offset, time, customerName, customerPhone, note, taken, nowMs) {
  const service = getService(serviceId);
  const barber = getBarber(barberId);
  if (!service || !barber) return null;
  const today = getTehranNow(new Date(nowMs)).date;
  const date = nextWorkingDate(barber, offset, today);
  if (!date) return null;
  // Never seed a slot that is already in the past or inside the lead-time window.
  if (tehranDateTimeToEpochMs(date, time) < nowMs + rules.minLeadMinutes * 60_000) return null;
  const hours = hoursForDay(getDayOfWeek(date));
  if (!hours) return null;
  const start = minutesFromTime(time);
  if (start + service.duration > minutesFromTime(hours.close)) return null;

  const code = generateCode(taken);
  taken.push({ code });
  return {
    code,
    serviceId: service.id,
    barberId: barber.id,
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
    createdAt: new Date(nowMs - (offset + 1) * 3_600_000).toISOString(),
  };
}

/** Five realistic demo bookings, relative to "today" in Tehran. */
export function seedBookings(nowMs = Date.now()) {
  const taken = [];
  const seeds = [
    makeSeed('combo', 'arman', 1, '17:00', 'امیرحسین کریمی', '09121112233', '', taken, nowMs),
    makeSeed('haircut', 'sina', 2, '11:00', 'محمد طاهری', '09122223344', '', taken, nowMs),
    makeSeed('color', 'reza', 3, '15:00', 'سعید رضایی', '09123334455', 'رنگ دودی، نه خیلی تیره', taken, nowMs),
    makeSeed('beard', 'arman', 2, '12:30', 'پویا احمدی', '09124445566', '', taken, nowMs),
    makeSeed('kids', 'sina', 0, '16:00', 'کیان محمدی', '09125556677', 'با پدرش میاد', taken, nowMs),
  ].filter(Boolean);
  return seeds;
}

function persist() {
  const target = config.dataFile;
  const dir = path.dirname(target);
  mkdirSync(dir, { recursive: true });
  const tmp = `${target}.${process.pid}.tmp`;
  const payload = `${JSON.stringify({ version: 1, bookings: db.bookings }, null, 2)}\n`;
  writeFileSync(tmp, payload, 'utf8');
  try {
    renameSync(tmp, target);
  } catch (error) {
    try {
      unlinkSync(tmp);
    } catch {
      // ignore cleanup failure
    }
    throw error;
  }
}

function backupCorruptFile() {
  const dir = path.dirname(config.dataFile);
  const base = path.basename(config.dataFile, path.extname(config.dataFile));
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backup = path.join(dir, `${base}.corrupt-${stamp}.json`);
  try {
    renameSync(config.dataFile, backup);
    warn(`Data file was corrupt; moved it to ${path.basename(backup)} and re-seeding.`);
  } catch (error) {
    warn(`Data file was corrupt and could not be backed up (${error.message}); overwriting with fresh seed data.`);
  }
}

function seedOrEmpty() {
  db = { bookings: config.seedDemo ? seedBookings() : [] };
  persist();
  if (config.seedDemo) log(`Seeded ${db.bookings.length} demo booking(s) into ${config.dataFile}`);
  return db;
}

function load() {
  if (!existsSync(config.dataFile)) {
    return seedOrEmpty();
  }

  let parsed;
  try {
    parsed = JSON.parse(readFileSync(config.dataFile, 'utf8'));
  } catch (error) {
    warn(`Could not parse data file: ${error.message}`);
    backupCorruptFile();
    return seedOrEmpty();
  }

  const validShape =
    parsed &&
    typeof parsed === 'object' &&
    Array.isArray(parsed.bookings) &&
    parsed.bookings.every((item) => item && typeof item === 'object' && typeof item.code === 'string');

  if (!validShape) {
    backupCorruptFile();
    return seedOrEmpty();
  }

  if (parsed.bookings.length === 0) {
    return seedOrEmpty();
  }

  db = { bookings: parsed.bookings };
  return db;
}

/** Loads (and if needed seeds) the database once per process. All operations are synchronous. */
export function getDb() {
  if (!db) load();
  return db;
}

/** Persists the in-memory database atomically (temp file + rename). */
export function saveDb() {
  getDb();
  persist();
}

/** Case-insensitive lookup by booking code (Persian digits tolerated). */
export function normalizeCode(code) {
  return String(code ?? '')
    .replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
    .trim()
    .toUpperCase();
}

export function findBookingByCode(code) {
  const normalized = normalizeCode(code);
  return getDb().bookings.find((booking) => normalizeCode(booking.code) === normalized) ?? null;
}
