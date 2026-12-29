/**
 * End-to-end smoke test for the Arta API (`npm run test:api`).
 * Spawns `server/index.mjs` on a random-ish port with a temporary data file and
 * no bot tokens, exercises the public + admin + webhook endpoints, then cleans up.
 */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ADMIN_KEY = 'test-admin-key';
const PORT = 8799 + Math.floor(Math.random() * 400);
const BASE = `http://127.0.0.1:${PORT}`;
const CODE_PATTERN = /^AR-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;
const TEHRAN_OFFSET = '+03:30';

const catalog = JSON.parse(readFileSync(path.join(PROJECT_ROOT, 'shared', 'catalog.json'), 'utf8'));
const rules = catalog.booking;
const combo = catalog.services.find((service) => service.id === 'combo');

const tempDir = mkdtempSync(path.join(os.tmpdir(), 'arta-smoke-'));
const dataFile = path.join(tempDir, 'bookings.json');
const contentFile = path.join(tempDir, 'content.json');

let child = null;
let childLog = '';
let passed = 0;
const startedAt = Date.now();

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function addDays(date, delta) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta, 12)).toISOString().slice(0, 10);
}

function tehranToday() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tehran',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const pick = (type) => parts.find((part) => part.type === type)?.value;
  return `${pick('year')}-${pick('month')}-${pick('day')}`;
}

function tehranEpoch(date, time) {
  return Date.parse(`${date}T${time}:00${TEHRAN_OFFSET}`);
}

function addMinutesToTime(time, minutes) {
  const [h, m] = time.split(':').map(Number);
  const total = ((h * 60 + m + minutes) % 1440 + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

async function api(method, pathname, { body, headers = {}, rawBody } = {}) {
  const finalHeaders = { Accept: 'application/json', ...headers };
  const init = { method, headers: finalHeaders, signal: AbortSignal.timeout(5000) };
  if (rawBody !== undefined) {
    finalHeaders['Content-Type'] = 'application/json';
    init.body = rawBody;
  } else if (body !== undefined) {
    finalHeaders['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  const response = await fetch(`${BASE}${pathname}`, init);
  const text = await response.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: response.status, json, text, headers: response.headers };
}

async function step(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  } catch (error) {
    console.error(`  ✗ ${name}`);
    throw error;
  }
}

async function waitForHealth() {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Server exited early with code ${child.exitCode}.\n${childLog}`);
    }
    try {
      const response = await fetch(`${BASE}/api/health`, { signal: AbortSignal.timeout(1500) });
      if (response.ok) return;
    } catch {
      // not up yet
    }
    await sleep(150);
  }
  throw new Error(`Server did not become healthy within 10s.\n${childLog}`);
}

/** Finds the first available slot for a barber+service at least `minLeadMs` from now. */
async function findSlot({ barberId, serviceId, minLeadMs, exclude = null }) {
  const today = tehranToday();
  for (let offset = 0; offset < rules.windowDays; offset += 1) {
    const date = addDays(today, offset);
    const res = await api(
      'GET',
      `/api/availability?date=${date}&barberId=${barberId}&serviceId=${serviceId}`,
    );
    if (res.status !== 200 || !res.json?.isWorkingDay) continue;
    for (const slot of res.json.slots) {
      if (!slot.available) continue;
      if (tehranEpoch(date, slot.time) - Date.now() < minLeadMs) continue;
      if (exclude && exclude.date === date && exclude.time === slot.time) continue;
      return { date, time: slot.time };
    }
  }
  return null;
}

async function stopChild() {
  if (!child || child.exitCode !== null) return;
  const exited = new Promise((resolve) => child.once('exit', resolve));
  child.kill();
  const timedOut = await Promise.race([exited.then(() => false), sleep(3000).then(() => true)]);
  if (timedOut && child.exitCode === null) {
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      child.kill('SIGKILL');
    }
    await Promise.race([exited, sleep(1500)]);
  }
}

async function main() {
  console.log(`\nآرایشگاه آرتا — API smoke test (port ${PORT})`);

  const childEnv = {
    ...process.env,
    PORT: String(PORT),
    HOST: '127.0.0.1',
    DATA_FILE: dataFile,
    CONTENT_FILE: contentFile,
    ADMIN_KEY,
    AUTO_CONFIRM: 'true',
    PUBLIC_URL: 'https://example.test',
    SEED_DEMO: 'true',
    WEBAPP_URL: '',
    WEBHOOK_SECRET: '',
    TELEGRAM_BOT_TOKEN: '',
    BALE_BOT_TOKEN: '',
    TELEGRAM_ADMIN_CHAT_ID: '',
    BALE_ADMIN_CHAT_ID: '',
  };

  child = spawn(process.execPath, ['server/index.mjs'], {
    cwd: PROJECT_ROOT,
    env: childEnv,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.on('data', (chunk) => {
    childLog += chunk.toString();
  });
  child.stderr.on('data', (chunk) => {
    childLog += chunk.toString();
  });

  await waitForHealth();

  const today = tehranToday();
  const adminHeaders = { 'x-admin-key': ADMIN_KEY };
  let bookingA = null;
  let bookingB = null;

  await step('health returns service identity and security headers', async () => {
    const res = await api('GET', '/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.json.ok, true);
    assert.equal(res.json.service, 'arta-api');
    assert.equal(res.json.autoConfirm, true);
    assert.ok(!Number.isNaN(Date.parse(res.json.time)), 'time must be a valid ISO date');
    assert.match(res.headers.get('cache-control') ?? '', /no-store/);
    const csp = res.headers.get('content-security-policy') ?? '';
    assert.match(csp, /frame-ancestors/);
    assert.match(csp, /https:\/\/\*\.bale\.ai/);
    assert.match(csp, /https:\/\/\*\.telegram\.org/);
    assert.equal(res.headers.get('x-frame-options'), null);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-powered-by'), null);
  });

  await step('availability rejects invalid service, barber, date and out-of-window dates', async () => {
    const cases = [
      { query: `date=${today}&barberId=arman&serviceId=nope`, code: 'INVALID_SERVICE' },
      { query: `date=${today}&barberId=nope&serviceId=combo`, code: 'INVALID_BARBER' },
      { query: `date=2025-02-30&barberId=arman&serviceId=combo`, code: 'INVALID_DATE' },
      { query: `date=not-a-date&barberId=arman&serviceId=combo`, code: 'INVALID_DATE' },
      { query: `date=${addDays(today, -1)}&barberId=arman&serviceId=combo`, code: 'DATE_IN_PAST' },
      { query: `date=${addDays(today, rules.windowDays)}&barberId=arman&serviceId=combo`, code: 'DATE_TOO_FAR' },
    ];
    for (const item of cases) {
      const res = await api('GET', `/api/availability?${item.query}`);
      assert.equal(res.status, 400, item.query);
      assert.equal(res.json.ok, false);
      assert.equal(res.json.code, item.code);
      assert.equal(typeof res.json.message, 'string');
    }
  });

  await step('availability marks non-working days (Friday for arman) as closed', async () => {
    let friday = null;
    for (let offset = 0; offset < rules.windowDays && !friday; offset += 1) {
      const date = addDays(today, offset);
      const [y, m, d] = date.split('-').map(Number);
      if (new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay() === 5) friday = date;
    }
    assert.ok(friday, 'a Friday must exist inside the booking window');
    const res = await api('GET', `/api/availability?date=${friday}&barberId=arman&serviceId=combo`);
    assert.equal(res.status, 200);
    assert.equal(res.json.isWorkingDay, false);
    assert.deepEqual(res.json.slots, []);
    assert.equal(typeof res.json.message, 'string');
    assert.ok(res.json.message.length > 0);
  });

  await step('availability returns slots for a working day', async () => {
    const slot = await findSlot({
      barberId: 'arman',
      serviceId: 'combo',
      minLeadMs: (rules.cancelDeadlineMinutes + 30) * 60_000,
    });
    assert.ok(slot, 'expected at least one available combo slot with arman');
    const res = await api('GET', `/api/availability?date=${slot.date}&barberId=arman&serviceId=combo`);
    assert.equal(res.status, 200);
    assert.equal(res.json.date, slot.date);
    assert.equal(res.json.barberId, 'arman');
    assert.equal(res.json.serviceId, 'combo');
    assert.equal(res.json.isWorkingDay, true);
    assert.ok(res.json.slots.length > 0);
    for (const item of res.json.slots) {
      assert.match(item.time, /^\d{2}:\d{2}$/);
      assert.equal(typeof item.available, 'boolean');
    }
    assert.equal(res.json.slots.find((item) => item.time === slot.time)?.available, true);
  });

  await step('create booking returns 201 with full booking shape', async () => {
    const slot = await findSlot({
      barberId: 'arman',
      serviceId: 'combo',
      minLeadMs: (rules.cancelDeadlineMinutes + 30) * 60_000,
    });
    assert.ok(slot);
    const res = await api('POST', '/api/bookings', {
      body: {
        serviceId: 'combo',
        barberId: 'arman',
        date: slot.date,
        time: slot.time,
        customerName: '  تست کاربر  ',
        customerPhone: '۰۹۱۲۳۴۵۶۷۸۹',
        note: 'نوبت تست',
        platform: 'web',
      },
    });
    assert.equal(res.status, 201, res.text);
    const booking = res.json;
    bookingA = booking;
    assert.match(booking.code, CODE_PATTERN);
    assert.equal(booking.serviceId, 'combo');
    assert.equal(booking.barberId, 'arman');
    assert.equal(booking.serviceTitle, combo.title);
    assert.equal(booking.barberName, 'آرمان راد');
    assert.equal(booking.date, slot.date);
    assert.equal(booking.time, slot.time);
    assert.equal(booking.endTime, addMinutesToTime(slot.time, combo.duration));
    assert.equal(booking.durationMinutes, combo.duration);
    assert.equal(booking.price, combo.price);
    assert.equal(booking.customerName, 'تست کاربر');
    assert.equal(booking.customerPhone, '09123456789');
    assert.equal(booking.note, 'نوبت تست');
    assert.equal(booking.status, 'confirmed');
    assert.equal(booking.platform, 'web');
    assert.ok(!Number.isNaN(Date.parse(booking.createdAt)), 'createdAt must be ISO');

    const avail = await api('GET', `/api/availability?date=${slot.date}&barberId=arman&serviceId=combo`);
    assert.equal(avail.json.slots.find((item) => item.time === slot.time)?.available, false);
  });

  await step('duplicate slot returns 409 SLOT_UNAVAILABLE; invalid phone/JSON return 400', async () => {
    assert.ok(bookingA);
    const duplicate = await api('POST', '/api/bookings', {
      body: {
        serviceId: 'combo',
        barberId: 'arman',
        date: bookingA.date,
        time: bookingA.time,
        customerName: 'کاربر دوم',
        customerPhone: '09120000000',
      },
    });
    assert.equal(duplicate.status, 409);
    assert.equal(duplicate.json.ok, false);
    assert.equal(duplicate.json.code, 'SLOT_UNAVAILABLE');
    assert.equal(typeof duplicate.json.message, 'string');
    assert.ok(duplicate.json.message.length > 0);

    const otherSlot = await findSlot({
      barberId: 'arman',
      serviceId: 'combo',
      minLeadMs: (rules.cancelDeadlineMinutes + 30) * 60_000,
    });
    assert.ok(otherSlot);
    const badPhone = await api('POST', '/api/bookings', {
      body: {
        serviceId: 'combo',
        barberId: 'arman',
        date: otherSlot.date,
        time: otherSlot.time,
        customerName: 'کاربر سوم',
        customerPhone: '12345',
      },
    });
    assert.equal(badPhone.status, 400);
    assert.equal(badPhone.json.ok, false);
    assert.equal(badPhone.json.code, 'INVALID_PHONE');

    const otherSlotStillFree = await api('GET', `/api/availability?date=${otherSlot.date}&barberId=arman&serviceId=combo`);
    assert.equal(otherSlotStillFree.json.slots.find((item) => item.time === otherSlot.time)?.available, true);

    const badJson = await api('POST', '/api/bookings', { rawBody: '{"serviceId":' });
    assert.equal(badJson.status, 400);
    assert.equal(badJson.json.ok, false);
    assert.equal(typeof badJson.json.message, 'string');
  });

  await step('get booking by code (case-insensitive) and 404 for unknown code', async () => {
    assert.ok(bookingA);
    const res = await api('GET', `/api/bookings/${bookingA.code.toLowerCase()}`);
    assert.equal(res.status, 200);
    assert.equal(res.json.code, bookingA.code);
    assert.equal(res.json.customerName, 'تست کاربر');

    const missing = await api('GET', '/api/bookings/AR-ZZZZZZ');
    assert.equal(missing.status, 404);
    assert.equal(missing.json.ok, false);
    assert.equal(missing.json.code, 'NOT_FOUND');
    assert.equal(missing.json.message, 'نوبتی با این کد پیدا نشد.');
  });

  await step('admin login: wrong key 401, right key 200', async () => {
    const wrong = await api('POST', '/api/admin/login', { body: { key: 'wrong-key' } });
    assert.equal(wrong.status, 401);
    assert.equal(wrong.json.ok, false);
    assert.equal(wrong.json.code, 'INVALID_ADMIN_KEY');
    assert.equal(wrong.json.message, 'رمز مدیریت اشتباهه.');

    const right = await api('POST', '/api/admin/login', { body: { key: ADMIN_KEY } });
    assert.equal(right.status, 200);
    assert.deepEqual(right.json, { ok: true });
  });

  await step('admin bookings require auth; upcoming contains new booking and valid stats', async () => {
    const anonymous = await api('GET', '/api/admin/bookings?range=upcoming');
    assert.equal(anonymous.status, 401);
    assert.equal(anonymous.json.code, 'INVALID_ADMIN_KEY');

    const res = await api('GET', '/api/admin/bookings?range=upcoming', { headers: adminHeaders });
    assert.equal(res.status, 200, res.text);
    assert.equal(res.json.range, 'upcoming');
    assert.equal(res.json.date, today);
    assert.ok(Array.isArray(res.json.bookings));
    assert.ok(res.json.bookings.some((item) => item.code === bookingA.code), 'upcoming must contain booking A');
    const keys = res.json.bookings.map((item) => `${item.date}T${item.time}`);
    assert.deepEqual(keys, [...keys].sort(), 'upcoming must be sorted ascending');
    for (const item of res.json.bookings) {
      assert.ok(item.date >= today);
      assert.notEqual(item.status, 'cancelled');
      assert.notEqual(item.status, 'completed');
    }

    const stats = res.json.stats;
    assert.ok(stats.total >= res.json.bookings.length);
    assert.ok(stats.confirmed >= 1);
    assert.equal(stats.pending + stats.confirmed + stats.completed + stats.cancelled, stats.total);

    const all = await api('GET', '/api/admin/bookings?range=all', { headers: adminHeaders });
    assert.equal(all.status, 200);
    assert.equal(all.json.range, 'all');
    const allKeys = all.json.bookings.map((item) => `${item.date}T${item.time}`);
    assert.deepEqual(allKeys, [...allKeys].sort().reverse(), 'all must be sorted descending');
    assert.equal(all.json.bookings.length, all.json.stats.total);
    const expectedRevenue = all.json.bookings
      .filter((item) => item.status === 'confirmed' || item.status === 'completed')
      .reduce((sum, item) => sum + item.price, 0);
    assert.equal(all.json.stats.revenue, expectedRevenue);
    for (const status of ['pending', 'confirmed', 'completed', 'cancelled']) {
      assert.equal(all.json.stats[status], all.json.bookings.filter((item) => item.status === status).length, status);
    }
    assert.ok(all.json.bookings.some((item) => item.code === bookingA.code));
  });

  await step('admin PATCH: invalid status 400, completed works, completed booking cannot be cancelled', async () => {
    assert.ok(bookingA);
    const badStatus = await api('PATCH', `/api/admin/bookings/${bookingA.code}`, {
      headers: { Authorization: `Bearer ${ADMIN_KEY}` },
      body: { status: 'bogus' },
    });
    assert.equal(badStatus.status, 400);
    assert.equal(badStatus.json.ok, false);
    assert.equal(badStatus.json.code, 'INVALID_STATUS');

    const patched = await api('PATCH', `/api/admin/bookings/${bookingA.code}`, {
      headers: { Authorization: `Bearer ${ADMIN_KEY}` },
      body: { status: 'completed' },
    });
    assert.equal(patched.status, 200, patched.text);
    assert.equal(patched.json.status, 'completed');
    assert.ok(!Number.isNaN(Date.parse(patched.json.updatedAt)), 'updatedAt must be ISO');

    const cancel = await api('POST', `/api/bookings/${bookingA.code}/cancel`);
    assert.equal(cancel.status, 409);
    assert.equal(cancel.json.ok, false);
    assert.equal(cancel.json.code, 'ALREADY_COMPLETED');
    assert.equal(cancel.json.message, 'این نوبت انجام شده و قابل لغو نیست.');
  });

  await step('cancel before deadline works, frees the slot, and blocks a second cancel', async () => {
    const slot = await findSlot({
      barberId: 'arman',
      serviceId: 'combo',
      minLeadMs: (rules.cancelDeadlineMinutes + 30) * 60_000,
      exclude: { date: bookingA.date, time: bookingA.time },
    });
    assert.ok(slot, 'expected a second free slot far enough in the future');
    const created = await api('POST', '/api/bookings', {
      body: {
        serviceId: 'combo',
        barberId: 'arman',
        date: slot.date,
        time: slot.time,
        customerName: 'کاربر لغو',
        customerPhone: '+98 912 555 6677',
      },
    });
    assert.equal(created.status, 201, created.text);
    bookingB = created.json;
    assert.equal(bookingB.customerPhone, '09125556677');

    const cancelled = await api('POST', `/api/bookings/${bookingB.code}/cancel`);
    assert.equal(cancelled.status, 200, cancelled.text);
    assert.equal(cancelled.json.status, 'cancelled');
    assert.ok(!Number.isNaN(Date.parse(cancelled.json.updatedAt)), 'updatedAt must be ISO');

    const again = await api('POST', `/api/bookings/${bookingB.code}/cancel`);
    assert.equal(again.status, 409);
    assert.equal(again.json.ok, false);
    assert.equal(again.json.code, 'ALREADY_CANCELLED');
    assert.equal(again.json.message, 'این نوبت قبلاً لغو شده است.');

    const avail = await api('GET', `/api/availability?date=${slot.date}&barberId=arman&serviceId=combo`);
    assert.equal(avail.status, 200);
    assert.equal(avail.json.slots.find((item) => item.time === slot.time)?.available, true, 'cancelled slot must be free again');

    const upcoming = await api('GET', '/api/admin/bookings?range=upcoming', { headers: adminHeaders });
    assert.ok(!upcoming.json.bookings.some((item) => item.code === bookingB.code));
    assert.ok(!upcoming.json.bookings.some((item) => item.code === bookingA.code));

    const all = await api('GET', '/api/admin/bookings?range=all', { headers: adminHeaders });
    assert.ok(all.json.bookings.some((item) => item.code === bookingB.code && item.status === 'cancelled'));
    assert.ok(all.json.bookings.some((item) => item.code === bookingA.code && item.status === 'completed'));
    assert.ok(all.json.stats.cancelled >= 1);
    assert.ok(all.json.stats.completed >= 1);
  });

  await step('bot webhook acknowledges updates without a token and ignores unknown updates', async () => {
    const update = {
      update_id: 1,
      message: {
        message_id: 10,
        from: { id: 123456, is_bot: false, first_name: 'تست', username: 'tester' },
        chat: { id: 123456, type: 'private' },
        date: Math.floor(Date.now() / 1000),
        text: '/start',
      },
    };
    const res = await api('POST', '/api/bots/telegram/webhook', { body: update });
    assert.equal(res.status, 200);
    assert.deepEqual(res.json, { ok: true });

    const unknown = await api('POST', '/api/bots/bale/webhook/anything', { body: { update_id: 2 } });
    assert.equal(unknown.status, 200);
    assert.deepEqual(unknown.json, { ok: true });
  });

  await step('unknown API routes return 404 JSON', async () => {
    const res = await api('GET', '/api/does-not-exist');
    assert.equal(res.status, 404);
    assert.equal(res.json.ok, false);
    assert.equal(res.json.code, 'NOT_FOUND');
    assert.equal(typeof res.json.message, 'string');
    assert.match(res.headers.get('cache-control') ?? '', /no-store/);
  });

  await step('root serves HTML (setup page when dist is missing)', async () => {
    const distBuilt = existsSync(path.join(PROJECT_ROOT, 'dist', 'index.html'));
    const response = await fetch(`${BASE}/`, { headers: { Accept: 'text/html' }, signal: AbortSignal.timeout(5000) });
    const html = await response.text();
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type') ?? '', /text\/html/);
    if (!distBuilt) assert.match(html, /npm run build/);
  });

  await step('data persisted atomically to the temporary data file', async () => {
    assert.ok(existsSync(dataFile));
    const parsed = JSON.parse(readFileSync(dataFile, 'utf8'));
    assert.ok(Array.isArray(parsed.bookings));
    assert.ok(parsed.bookings.some((item) => item.code === bookingA.code && item.status === 'completed'));
    assert.ok(parsed.bookings.some((item) => item.code === bookingB.code && item.status === 'cancelled'));
  });

  await step('site content: public read, admin-only write, validation, live effect and reset', async () => {
    const initial = await api('GET', '/api/content');
    assert.equal(initial.status, 200, initial.text);
    assert.equal(initial.json.content.shop.name, catalog.shop.name);
    assert.equal(initial.json.content.services.length, catalog.services.length);
    assert.ok(Array.isArray(initial.json.content.barbers));

    const anonymous = await api('PUT', '/api/content', { body: { content: initial.json.content } });
    assert.equal(anonymous.status, 401);
    const anonymousReset = await api('DELETE', '/api/content');
    assert.equal(anonymousReset.status, 401);

    const badPrice = structuredClone(initial.json.content);
    badPrice.services[0].price = -5;
    const rejected = await api('PUT', '/api/content', { body: { content: badPrice }, headers: adminHeaders });
    assert.equal(rejected.status, 400, rejected.text);
    assert.equal(rejected.json.code, 'INVALID_CONTENT');
    assert.match(rejected.json.message, /قیمت/);

    const badHours = structuredClone(initial.json.content);
    badHours.hours[0].open = '22:00';
    badHours.hours[0].close = '10:00';
    const rejectedHours = await api('PUT', '/api/content', { body: { content: badHours }, headers: adminHeaders });
    assert.equal(rejectedHours.status, 400);
    assert.match(rejectedHours.json.message, /ساعت شروع/);

    const emptyBarbers = structuredClone(initial.json.content);
    emptyBarbers.barbers = [];
    const rejectedBarbers = await api('PUT', '/api/content', { body: { content: emptyBarbers }, headers: adminHeaders });
    assert.equal(rejectedBarbers.status, 400);
    assert.match(rejectedBarbers.json.message, /آرایشگر/);

    const edited = structuredClone(initial.json.content);
    edited.shop.name = 'آرایشگاه آرتای نو';
    edited.services[0].price = 222000;
    edited.booking.autoConfirm = false;
    edited.faqs.push({ q: 'سوال آزمایشی', a: 'جواب آزمایشی' });
    edited.testimonials.push({ id: 't-test', name: 'مشتری آزمایشی', tag: 'تست', service: 'کوتاهی', rating: 5, text: 'عالی بود' });

    const saved = await api('PUT', '/api/content', { body: { content: edited }, headers: adminHeaders });
    assert.equal(saved.status, 200, saved.text);
    assert.equal(saved.json.content.shop.name, 'آرایشگاه آرتای نو');
    assert.equal(saved.json.content.services[0].price, 222000);
    assert.equal(saved.json.autoConfirm, false);
    assert.ok(existsSync(contentFile), 'content file must be written');
    const stored = JSON.parse(readFileSync(contentFile, 'utf8'));
    assert.equal(stored.content.shop.name, 'آرایشگاه آرتای نو');
    assert.equal(stored.content.faqs.length, initial.json.content.faqs.length + 1);

    const publicAfter = await api('GET', '/api/content');
    assert.equal(publicAfter.json.content.services[0].price, 222000);
    assert.equal(publicAfter.json.content.testimonials.at(-1).name, 'مشتری آزمایشی');

    const slot = await findSlot({
      barberId: 'arman',
      serviceId: 'combo',
      minLeadMs: rules.minLeadMinutes * 60_000,
    });
    assert.ok(slot, 'expected a free slot for the auto-confirm check');
    const pending = await api('POST', '/api/bookings', {
      body: {
        serviceId: 'combo',
        barberId: 'arman',
        date: slot.date,
        time: slot.time,
        customerName: 'کاربر تأیید دستی',
        customerPhone: '09120000001',
      },
    });
    assert.equal(pending.status, 201, pending.text);
    assert.equal(pending.json.status, 'pending', 'autoConfirm=false must make new bookings pending immediately');

    const reset = await api('DELETE', '/api/content', { headers: adminHeaders });
    assert.equal(reset.status, 200, reset.text);
    assert.equal(reset.json.content.shop.name, catalog.shop.name);
    assert.equal(reset.json.autoConfirm, true);
    assert.ok(!existsSync(contentFile), 'reset must delete the content file');
    const publicReset = await api('GET', '/api/content');
    assert.equal(publicReset.json.content.services[0].price, catalog.services[0].price);
  });
}

let exitCode = 0;
try {
  await main();
  console.log(`\n✅ همهٔ ${passed} گروه تست با موفقیت پاس شد (${Date.now() - startedAt}ms)\n`);
} catch (error) {
  exitCode = 1;
  console.error('\n❌ Smoke test failed:');
  console.error(error);
  if (childLog.trim()) console.error(`\n--- server output ---\n${childLog}`);
  else console.error('\n(no server output captured)');
} finally {
  await stopChild();
  try {
    rmSync(tempDir, { recursive: true, force: true });
  } catch {
    // Windows may briefly lock the file; it lives in the OS temp dir anyway.
  }
}
process.exit(exitCode);
