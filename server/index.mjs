import express from 'express';
import { createHash, timingSafeEqual } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { config } from './config.mjs';
import { PROJECT_ROOT, getBarber, getService, rules, shop } from './catalog.mjs';
import { getContentDocument, loadContent, resetContentDocument, saveContent } from './content.mjs';
import { ApiError } from './errors.mjs';
import { addMinutesToTime, getTehranNow, isValidIranMobile, normalizePhone } from './time.mjs';
import { bookingStartEpoch, buildAvailability } from './availability.mjs';
import { findBookingByCode, generateCode, getDb, saveDb } from './store.mjs';
import { resolveBookingIdentity } from './initData.mjs';
import {
  handleUpdate,
  hasBotToken,
  notifyBookingCancelled,
  notifyBookingStatusChanged,
  notifyNewBooking,
} from './bots.mjs';

const STATUSES = ['pending', 'confirmed', 'completed', 'cancelled'];
const RANGES = ['upcoming', 'today', 'all'];
const PLATFORMS = ['web', 'bale', 'telegram'];
const WEBHOOK_PLATFORMS = new Set(['telegram', 'bale']);

const app = express();
app.disable('x-powered-by');

/* -------------------------------------------------------------------------- */
/*                          Security headers & parsing                        */
/* -------------------------------------------------------------------------- */

app.use((req, res, next) => {
  // Bale requires frame-ancestors for https://*.bale.ai and no X-Frame-Options.
  // Telegram Web mini apps are iframed from telegram.org domains.
  res.setHeader(
    'Content-Security-Policy',
    "frame-ancestors 'self' https://*.bale.ai https://bale.ai https://*.telegram.org https://telegram.org;",
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (req.path === '/api' || req.path.startsWith('/api/')) res.setHeader('Cache-Control', 'no-store');
  next();
});

app.use(express.json({ limit: '100kb' }));

/* -------------------------------------------------------------------------- */
/*                                  Helpers                                   */
/* -------------------------------------------------------------------------- */

/** Constant-time comparison of two secrets (hashing first hides the length). */
function safeEqualText(a, b) {
  const digestA = createHash('sha256').update(String(a ?? ''), 'utf8').digest();
  const digestB = createHash('sha256').update(String(b ?? ''), 'utf8').digest();
  return timingSafeEqual(digestA, digestB);
}

function firstString(value) {
  return typeof value === 'string' ? value : '';
}

function getProvidedAdminKey(req) {
  const headerKey = req.get('x-admin-key');
  if (typeof headerKey === 'string' && headerKey.trim() !== '') return headerKey.trim();
  const authorization = req.get('authorization') ?? '';
  const match = /^Bearer\s+(.+)$/i.exec(authorization.trim());
  return match ? match[1].trim() : '';
}

function computeStats(bookings) {
  const stats = { total: bookings.length, pending: 0, confirmed: 0, completed: 0, cancelled: 0, revenue: 0 };
  for (const booking of bookings) {
    if (booking.status === 'pending' || booking.status === 'confirmed' || booking.status === 'completed' || booking.status === 'cancelled') {
      stats[booking.status] += 1;
    }
    if (booking.status === 'confirmed' || booking.status === 'completed') stats.revenue += Number(booking.price) || 0;
  }
  return stats;
}

function byDateTimeAsc(a, b) {
  return `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`);
}

/* -------------------------------------------------------------------------- */
/*                                  Health                                    */
/* -------------------------------------------------------------------------- */

app.get('/api/health', (req, res) => {
  res.json({ ok: true, service: 'arta-api', time: new Date().toISOString(), autoConfirm: effectiveAutoConfirm() });
});

/** AUTO_CONFIRM=false in .env can force manual approval; otherwise the admin setting wins. */
function effectiveAutoConfirm() {
  if (config.autoConfirm === false) return false;
  return rules.autoConfirm !== false;
}

/* -------------------------------------------------------------------------- */
/*                              Site content                                  */
/* -------------------------------------------------------------------------- */

// Public: the frontend merges this document over its bundled defaults.
app.get('/api/content', (req, res) => {
  res.json({ ...getContentDocument(), autoConfirm: effectiveAutoConfirm() });
});

app.put('/api/content', requireAdmin, (req, res) => {
  const content = req.body?.content;
  try {
    res.json({ ...saveContent(content), autoConfirm: effectiveAutoConfirm() });
  } catch (error) {
    throw new ApiError(error.message || 'ذخیرهٔ محتوا ناموفق بود.', 400, 'INVALID_CONTENT');
  }
});

app.delete('/api/content', requireAdmin, (req, res) => {
  res.json({ ...resetContentDocument(), autoConfirm: effectiveAutoConfirm() });
});

/* -------------------------------------------------------------------------- */
/*                                Availability                                */
/* -------------------------------------------------------------------------- */

app.get('/api/availability', (req, res) => {
  const params = {
    date: firstString(req.query.date),
    barberId: firstString(req.query.barberId),
    serviceId: firstString(req.query.serviceId),
  };
  const availability = buildAvailability(params, getDb().bookings);
  res.json(availability);
});

/* -------------------------------------------------------------------------- */
/*                                  Bookings                                  */
/* -------------------------------------------------------------------------- */

app.post('/api/bookings', (req, res) => {
  const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};

  const service = getService(body.serviceId);
  const barber = getBarber(body.barberId);
  if (!service) throw new ApiError('خدمت انتخاب‌شده معتبر نیست.', 400, 'INVALID_SERVICE');
  if (!barber) throw new ApiError('آرایشگر انتخاب‌شده معتبر نیست.', 400, 'INVALID_BARBER');

  const platformInput = body.platform === undefined || body.platform === null || body.platform === '' ? 'web' : body.platform;
  if (!PLATFORMS.includes(platformInput)) throw new ApiError('پلتفرم انتخاب‌شده معتبر نیست.', 400, 'INVALID_PLATFORM');
  const platform = platformInput;

  const customerName = String(body.customerName ?? '').trim();
  const customerPhone = normalizePhone(String(body.customerPhone ?? ''));
  const note = String(body.note ?? '').trim();
  const time = typeof body.time === 'string' ? body.time.trim() : '';
  const date = typeof body.date === 'string' ? body.date.trim() : '';

  if (customerName.length < 2) throw new ApiError('نام و نام خانوادگی رو کامل وارد کن.', 400, 'INVALID_NAME');
  if (customerName.length > 60) throw new ApiError('نام واردشده خیلی طولانیه.', 400, 'INVALID_NAME');
  if (!isValidIranMobile(customerPhone)) {
    throw new ApiError('شمارهٔ موبایل معتبر نیست؛ نمونهٔ درست: ۰۹۱۲۱۲۳۴۵۶۷', 400, 'INVALID_PHONE');
  }
  if (note.length > 300) throw new ApiError('توضیحات حداکثر می‌تونه ۳۰۰ کاراکتر باشه.', 400, 'NOTE_TOO_LONG');
  if (!/^\d{2}:\d{2}$/.test(time)) throw new ApiError('ساعت انتخاب‌شده معتبر نیست.', 400, 'INVALID_TIME');

  // Messenger identity: verified initData is mandatory when a bot token is configured.
  const identity = resolveBookingIdentity({
    platform,
    initData: body.initData,
    platformConfig: config.bots[platform],
  });

  const db = getDb();
  const availability = buildAvailability({ date, barberId: barber.id, serviceId: service.id }, db.bookings);
  const chosen = availability.slots.find((slot) => slot.time === time);
  if (!chosen || !chosen.available) {
    throw new ApiError(
      availability.message || 'این نوبت همین الان پر شد؛ لطفاً ساعت دیگه‌ای رو انتخاب کن.',
      409,
      'SLOT_UNAVAILABLE',
    );
  }

  const booking = {
    code: generateCode(db.bookings),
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
    status: effectiveAutoConfirm() ? 'confirmed' : 'pending',
    platform,
    createdAt: new Date().toISOString(),
  };
  if (identity.platformUserId) booking.platformUserId = identity.platformUserId;
  if (identity.platformUsername) booking.platformUsername = identity.platformUsername;

  db.bookings.push(booking);
  try {
    saveDb();
  } catch (error) {
    db.bookings.pop();
    throw error;
  }

  res.status(201).json(booking);
  notifyNewBooking(booking);
});

app.get('/api/bookings/:code', (req, res) => {
  const booking = findBookingByCode(req.params.code);
  if (!booking) throw new ApiError('نوبتی با این کد پیدا نشد.', 404, 'NOT_FOUND');
  res.json(booking);
});

app.post('/api/bookings/:code/cancel', (req, res) => {
  const booking = findBookingByCode(req.params.code);
  if (!booking) throw new ApiError('نوبتی با این کد پیدا نشد.', 404, 'NOT_FOUND');
  if (booking.status === 'cancelled') throw new ApiError('این نوبت قبلاً لغو شده است.', 409, 'ALREADY_CANCELLED');
  if (booking.status === 'completed') throw new ApiError('این نوبت انجام شده و قابل لغو نیست.', 409, 'ALREADY_COMPLETED');

  const deadlineMs = rules.cancelDeadlineMinutes * 60_000;
  if (bookingStartEpoch(booking) - Date.now() < deadlineMs) {
    throw new ApiError('لغو نوبت فقط تا ۲ ساعت قبل از زمان نوبت امکان‌پذیره.', 409, 'TOO_LATE_TO_CANCEL');
  }

  booking.status = 'cancelled';
  booking.updatedAt = new Date().toISOString();
  saveDb();
  res.json(booking);
  notifyBookingCancelled(booking);
});

/* -------------------------------------------------------------------------- */
/*                                   Admin                                    */
/* -------------------------------------------------------------------------- */

app.post('/api/admin/login', (req, res) => {
  const key = String(req.body?.key ?? '').trim();
  if (!safeEqualText(key, config.adminKey)) {
    throw new ApiError('رمز مدیریت اشتباهه.', 401, 'INVALID_ADMIN_KEY');
  }
  res.json({ ok: true });
});

function requireAdmin(req, res, next) {
  const provided = getProvidedAdminKey(req);
  if (!provided || !safeEqualText(provided, config.adminKey)) {
    next(new ApiError('رمز مدیریت اشتباهه.', 401, 'INVALID_ADMIN_KEY'));
    return;
  }
  next();
}

app.get('/api/admin/bookings', requireAdmin, (req, res) => {
  const range = req.query.range === undefined || req.query.range === '' ? 'upcoming' : req.query.range;
  if (typeof range !== 'string' || !RANGES.includes(range)) {
    throw new ApiError('بازهٔ انتخاب‌شده معتبر نیست.', 400, 'INVALID_RANGE');
  }

  const bookings = getDb().bookings;
  const today = getTehranNow().date;
  let filtered;
  if (range === 'today') {
    filtered = bookings.filter((booking) => booking.date === today).sort(byDateTimeAsc);
  } else if (range === 'upcoming') {
    filtered = bookings
      .filter(
        (booking) =>
          booking.date >= today &&
          booking.status !== 'cancelled' &&
          booking.status !== 'completed' &&
          /^\d{2}:\d{2}$/.test(String(booking.time ?? '')),
      )
      .sort(byDateTimeAsc);
  } else {
    filtered = [...bookings].sort((a, b) => byDateTimeAsc(b, a));
  }

  res.json({ bookings: filtered, stats: computeStats(bookings), date: today, range });
});

app.patch('/api/admin/bookings/:code', requireAdmin, (req, res) => {
  const status = req.body?.status;
  if (typeof status !== 'string' || !STATUSES.includes(status)) {
    throw new ApiError('وضعیت انتخاب‌شده معتبر نیست.', 400, 'INVALID_STATUS');
  }
  const booking = findBookingByCode(req.params.code);
  if (!booking) throw new ApiError('نوبتی با این کد پیدا نشد.', 404, 'NOT_FOUND');

  booking.status = status;
  booking.updatedAt = new Date().toISOString();
  saveDb();
  res.json(booking);
  notifyBookingStatusChanged(booking);
});

/* -------------------------------------------------------------------------- */
/*                                Bot webhooks                                */
/* -------------------------------------------------------------------------- */

function webhookSecretMatches(req) {
  if (!config.webhookSecret) return true;
  const fromPath = typeof req.params.secret === 'string' ? req.params.secret : '';
  const fromHeader = req.get('x-webhook-secret') ?? '';
  if (fromPath && safeEqualText(fromPath, config.webhookSecret)) return true;
  if (fromHeader && safeEqualText(fromHeader, config.webhookSecret)) return true;
  return false;
}

function webhookHandler(req, res) {
  const platform = req.params.platform;
  if (!WEBHOOK_PLATFORMS.has(platform)) {
    throw new ApiError('پلتفرم انتخاب‌شده معتبر نیست.', 404, 'INVALID_PLATFORM');
  }
  if (!webhookSecretMatches(req)) throw new ApiError('دسترسی غیرمجاز است.', 403, 'FORBIDDEN');

  // Acknowledge immediately so messengers never retry a slow/failing update.
  res.status(200).json({ ok: true });
  if (!hasBotToken(platform)) return;
  void handleUpdate(platform, req.body);
}

app.post('/api/bots/:platform/webhook', webhookHandler);
app.post('/api/bots/:platform/webhook/:secret', webhookHandler);

/* -------------------------------------------------------------------------- */
/*                            Static files & 404s                             */
/* -------------------------------------------------------------------------- */

const distDir = path.join(PROJECT_ROOT, 'dist');
const distIndex = path.join(distDir, 'index.html');

app.use(
  express.static(distDir, {
    index: false,
    setHeaders(res, filePath) {
      if (/[\\/]assets[\\/]/.test(filePath)) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      }
    },
  }),
);

app.use('/api', (req, res, next) => {
  next(new ApiError('این آدرس در API وجود ندارد.', 404, 'NOT_FOUND'));
});

function setupPageHtml() {
  const title = 'API آرایشگاه آرتا در حال اجراست';
  return `<!doctype html>
<html lang="fa" dir="rtl">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${title}</title>
    <style>
      body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #0d0c0a; color: #f5f0e6;
             font-family: Tahoma, 'Segoe UI', system-ui, sans-serif; line-height: 1.9; }
      main { max-width: 40rem; padding: 2rem; }
      h1 { font-size: 1.4rem; margin: 0 0 1rem; }
      code { background: #2a261f; padding: 0.1rem 0.4rem; border-radius: 0.3rem; direction: ltr; display: inline-block; }
      .en { direction: ltr; text-align: left; opacity: 0.75; font-size: 0.9rem; border-top: 1px solid #3a342b; margin-top: 1.5rem; padding-top: 1rem; }
      a { color: #e8b45a; }
    </style>
  </head>
  <body>
    <main>
      <h1>✅ ${title}</h1>
      <p>بک‌اند و API آرایشگاه «آرتا» ({shop.name}) در حال اجراست، اما خروجی فرانت‌اند هنوز ساخته نشده است.</p>
      <p>برای ساخت سایت ابتدا دستور <code>npm run build</code> را اجرا کن و سپس این صفحه را دوباره باز کن.</p>
      <p>وضعیت سرویس: <a href="/api/health">/api/health</a></p>
      <div class="en">
        <p>The Arta Barbershop API is running, but the frontend has not been built yet. Run <code>npm run build</code>, then reload this page.</p>
      </div>
    </main>
  </body>
</html>
`;
}

// SPA fallback for non-API HTML requests (keeps /admin and deep links working).
app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  if (req.path === '/api' || req.path.startsWith('/api/')) return next();
  if (!req.accepts('html')) return next();

  if (!existsSync(distIndex)) {
    res.status(200).set('Cache-Control', 'no-store').type('html').send(setupPageHtml());
    return;
  }
  res.setHeader('Cache-Control', 'no-store');
  res.sendFile(distIndex, (error) => {
    if (error) next(error);
  });
});

app.use((req, res) => {
  res.status(404).json({ ok: false, message: 'آدرس مورد نظر پیدا نشد.', code: 'NOT_FOUND' });
});

/* -------------------------------------------------------------------------- */
/*                              Error middleware                              */
/* -------------------------------------------------------------------------- */

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);

  if (err instanceof ApiError) {
    res.status(err.status).json({ ok: false, message: err.message, code: err.code });
    return;
  }
  if (err?.type === 'entity.parse.failed' || (err instanceof SyntaxError && err?.status === 400 && 'body' in err)) {
    res.status(400).json({ ok: false, message: 'ساختار JSON درخواست معتبر نیست.', code: 'INVALID_JSON' });
    return;
  }
  if (err?.type === 'entity.too.large') {
    res.status(413).json({ ok: false, message: 'حجم درخواست بیش از حد مجاز است.', code: 'PAYLOAD_TOO_LARGE' });
    return;
  }

  console.error('[api] unhandled error:', err);
  if (req.path === '/api' || req.path.startsWith('/api/')) {
    res.status(500).json({ ok: false, message: 'خطای داخلی سرور؛ لطفاً کمی بعد دوباره تلاش کن.', code: 'INTERNAL_ERROR' });
    return;
  }
  res.status(500).type('text/plain; charset=utf-8').send('خطای داخلی سرور');
});

/* -------------------------------------------------------------------------- */
/*                                  Startup                                   */
/* -------------------------------------------------------------------------- */

// Load edited site content first: seed bookings depend on the current services.
try {
  loadContent();
} catch (error) {
  console.error('[arta-api] failed to load site content:', error);
  process.exit(1);
}

// Load (and seed / repair) the data file eagerly so problems surface at boot, not on the first request.
try {
  getDb();
} catch (error) {
  console.error('[arta-api] failed to initialize the data store:', error);
  process.exit(1);
}

const server = app.listen(config.port, config.host, () => {
  const bots = ['telegram', 'bale']
    .map((platform) => `${platform}:${config.bots[platform].token ? 'on' : 'off'}`)
    .join(' ');
  console.log(`[arta-api] listening on http://${config.host}:${config.port}`);
  console.log(`[arta-api] data file: ${config.dataFile}`);
  console.log(`[arta-api] autoConfirm=${effectiveAutoConfirm()} seedDemo=${config.seedDemo} webApp=${config.webAppUrl}`);
  console.log(`[arta-api] content file: ${config.contentFile}`);
  console.log(`[arta-api] bots ${bots} | webhookSecret=${config.webhookSecret ? 'on' : 'off'}`);
  const demoHost = /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(config.publicUrl);
  if (!demoHost && (config.adminKey === '1234' || !config.webhookSecret)) {
    console.warn('[arta-api] WARNING: production deployment with default ADMIN_KEY or empty WEBHOOK_SECRET. See .env.example');
  }
});

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`[arta-api] port ${config.port} is already in use. Set PORT in .env to a free port.`);
  } else {
    console.error('[arta-api] failed to start:', error);
  }
  process.exit(1);
});
