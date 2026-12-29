import { config } from './config.mjs';
import { hours, shop } from './catalog.mjs';
import { findBookingByCode, getDb } from './store.mjs';
import { STATUS_LABELS } from './availability.mjs';
import {
  escapeHtml,
  formatDateLong,
  formatPrice,
  formatTime,
  tehranDateTimeToEpochMs,
  toPersianDigits,
} from './time.mjs';

const PLATFORM_LABELS = { web: 'وب‌سایت', bale: 'بله', telegram: 'تلگرام' };
const WEBAPP_BUTTON_TEXT = '✂️ رزرو نوبت آنلاین';
const COMMANDS = [
  { command: 'start', description: 'شروع و رزرو نوبت' },
  { command: 'book', description: 'رزرو نوبت آنلاین' },
  { command: 'mybookings', description: 'نوبت‌های من' },
  { command: 'hours', description: 'ساعات کاری و آدرس' },
  { command: 'help', description: 'راهنما' },
];

/** Never let a bot token reach logs or error messages. */
function sanitize(text, token) {
  const value = String(text ?? '');
  return token ? value.split(token).join('***') : value;
}

function platformLabel(platform) {
  return PLATFORM_LABELS[platform] ?? platform;
}

/** Calls a Bot API method. Returns the `result` field or `null` on any failure (never throws). */
async function callBotApi(platform, method, payload) {
  const cfg = config.bots[platform];
  if (!cfg || !cfg.token) return null;
  const url = `${cfg.apiBase}/bot${cfg.token}/${method}`;
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8000),
    });
    let data = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }
    if (!response.ok || data?.ok === false) {
      const reason = sanitize(data?.description || `HTTP ${response.status}`, cfg.token);
      console.warn(`[bots:${platform}] ${method} failed: ${reason}`);
      return null;
    }
    return data?.result ?? data ?? null;
  } catch (error) {
    const reason = error?.name === 'TimeoutError' ? 'timeout' : sanitize(error?.message || 'network error', cfg.token);
    console.warn(`[bots:${platform}] ${method} failed: ${reason}`);
    return null;
  }
}

export function sendMessage(platform, chatId, text, options = {}) {
  // Only the most widely supported Bot API fields are sent, for Bale compatibility.
  return callBotApi(platform, 'sendMessage', {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
    ...options,
  });
}

function answerCallbackQuery(platform, callbackQueryId, text) {
  return callBotApi(platform, 'answerCallbackQuery', { callback_query_id: callbackQueryId, text });
}

/** Attaches the web_app inline button on HTTPS, otherwise falls back to a plain link in the text. */
function withWebAppButton(text) {
  const url = config.webAppUrl;
  if (/^https:\/\//i.test(url)) {
    return {
      text,
      options: { reply_markup: { inline_keyboard: [[{ text: WEBAPP_BUTTON_TEXT, web_app: { url } }]] } },
    };
  }
  return {
    text: `${text}\n\n🌐 برای رزرو آنلاین این آدرس رو باز کن:\n${escapeHtml(url)}`,
    options: {},
  };
}

function formatPhoneDisplay(phone) {
  const digits = String(phone ?? '');
  if (!/^09\d{9}$/.test(digits)) return toPersianDigits(digits);
  return toPersianDigits(`${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`);
}

function formatDateTimeLine(booking) {
  return `📅 تاریخ: ${escapeHtml(formatDateLong(booking.date))}\n⏰ ساعت: ${escapeHtml(formatTime(booking.time))} تا ${escapeHtml(formatTime(booking.endTime))}`;
}

/** Customer-facing booking summary. */
export function formatBookingSummary(booking) {
  const status = STATUS_LABELS[booking.status] ?? booking.status;
  const lines = [
    '✂️ <b>نوبت شما در آرایشگاه آرتا</b>',
    '',
    `🔖 کد نوبت: <code>${escapeHtml(booking.code)}</code>`,
    `💈 خدمت: ${escapeHtml(booking.serviceTitle)}`,
    `👤 آرایشگر: ${escapeHtml(booking.barberName)}`,
    formatDateTimeLine(booking),
    `💳 مبلغ: ${escapeHtml(formatPrice(booking.price))}`,
    `📌 وضعیت: <b>${escapeHtml(status)}</b>`,
  ];
  if (booking.note) lines.push(`📝 یادداشت: ${escapeHtml(booking.note)}`);
  lines.push('', `📍 آدرس: ${escapeHtml(shop.address)}`);
  return lines.join('\n');
}

function formatAdminNewBooking(booking) {
  const lines = [
    '🔔 <b>نوبت جدید ثبت شد</b>',
    '',
    `🔖 کد نوبت: <code>${escapeHtml(booking.code)}</code>`,
    `💈 خدمت: ${escapeHtml(booking.serviceTitle)}`,
    `👤 آرایشگر: ${escapeHtml(booking.barberName)}`,
    formatDateTimeLine(booking),
    `💳 مبلغ: ${escapeHtml(formatPrice(booking.price))}`,
    `📌 وضعیت: <b>${escapeHtml(STATUS_LABELS[booking.status] ?? booking.status)}</b>`,
    `🧑 مشتری: ${escapeHtml(booking.customerName)}`,
    `📞 موبایل: ${escapeHtml(formatPhoneDisplay(booking.customerPhone))}`,
  ];
  if (booking.note) lines.push(`📝 یادداشت: ${escapeHtml(booking.note)}`);
  lines.push(`🌐 پلتفرم: ${escapeHtml(platformLabel(booking.platform))}`);
  if (booking.platformUserId) {
    const username = booking.platformUsername ? ` (@${escapeHtml(booking.platformUsername)})` : '';
    lines.push(`🆔 شناسه کاربر: <code>${escapeHtml(booking.platformUserId)}</code>${username}`);
  }
  return lines.join('\n');
}

function formatStatusChange(booking) {
  return [
    '🔔 <b>وضعیت نوبت شما تغییر کرد</b>',
    '',
    `🔖 کد نوبت: <code>${escapeHtml(booking.code)}</code>`,
    `📌 وضعیت جدید: <b>${escapeHtml(STATUS_LABELS[booking.status] ?? booking.status)}</b>`,
    `💈 خدمت: ${escapeHtml(booking.serviceTitle)}`,
    formatDateTimeLine(booking),
    `👤 آرایشگر: ${escapeHtml(booking.barberName)}`,
  ].join('\n');
}

function formatAdminCancelled(booking) {
  return [
    '❌ <b>یک نوبت لغو شد</b>',
    '',
    `🔖 کد نوبت: <code>${escapeHtml(booking.code)}</code>`,
    `💈 خدمت: ${escapeHtml(booking.serviceTitle)}`,
    formatDateTimeLine(booking),
    `🧑 مشتری: ${escapeHtml(booking.customerName)}`,
    `📞 موبایل: ${escapeHtml(formatPhoneDisplay(booking.customerPhone))}`,
  ].join('\n');
}

function sendBookingToUser(booking, text) {
  const cfg = config.bots[booking.platform];
  if (!cfg?.token || !booking.platformUserId) return;
  void sendMessage(booking.platform, booking.platformUserId, text);
}

function sendToAdmin(booking, text) {
  const cfg = config.bots[booking.platform];
  if (!cfg?.token || !cfg.adminChatId) return;
  void sendMessage(booking.platform, cfg.adminChatId, text);
}

/** Fire-and-forget: confirmation to the customer (if they started the bot) + alert to the admin chat. */
export function notifyNewBooking(booking) {
  try {
    sendBookingToUser(booking, formatBookingSummary(booking));
    sendToAdmin(booking, formatAdminNewBooking(booking));
  } catch (error) {
    console.warn(`[bots] notifyNewBooking failed: ${error.message}`);
  }
}

/** Fire-and-forget: tells the customer their booking status changed (admin PATCH). */
export function notifyBookingStatusChanged(booking) {
  try {
    sendBookingToUser(booking, formatStatusChange(booking));
  } catch (error) {
    console.warn(`[bots] notifyBookingStatusChanged failed: ${error.message}`);
  }
}

/** Fire-and-forget: customer + admin are told about a cancellation. */
export function notifyBookingCancelled(booking) {
  try {
    sendBookingToUser(booking, formatStatusChange(booking));
    sendToAdmin(booking, formatAdminCancelled(booking));
  } catch (error) {
    console.warn(`[bots] notifyBookingCancelled failed: ${error.message}`);
  }
}

/* -------------------------------------------------------------------------- */
/*                                 Webhook                                    */
/* -------------------------------------------------------------------------- */

function helpText() {
  const lines = COMMANDS.map((item) => `/${item.command} — ${item.description}`);
  return ['📖 <b>راهنمای ربات آرایشگاه آرتا</b>', '', ...lines].join('\n');
}

function welcomeText(from) {
  const name = escapeHtml(from?.first_name || 'دوست عزیز');
  return [
    `سلام ${name} 👋`,
    'به ربات <b>آرایشگاه آرتا</b> خوش اومدی ✂️',
    '',
    'از این‌جا می‌تونی نوبت کوتاهی مو، اصلاح ریش، رنگ و مش یا پاکسازی پوست رو آنلاین رزرو کنی.',
    'برای شروع روی دکمهٔ زیر بزن:',
  ].join('\n');
}

function bookText() {
  return [
    '✂️ <b>رزرو نوبت آنلاین</b>',
    '',
    'برای دیدن ساعت‌های آزاد و ثبت نوبت، مینی‌اپ آرایشگاه آرتا رو باز کن:',
  ].join('\n');
}

function unknownText() {
  return [
    'متوجه نشدم چی گفتی 🙂',
    'من فقط به این دستورها جواب می‌دم:',
    '',
    ...COMMANDS.map((item) => `/${item.command} — ${item.description}`),
  ].join('\n');
}

function hoursText() {
  const lines = ['🕒 <b>ساعات کاری آرایشگاه آرتا</b>', ''];
  for (const item of hours) {
    lines.push(`${escapeHtml(item.label)}: ${escapeHtml(formatTime(item.open))} تا ${escapeHtml(formatTime(item.close))}`);
  }
  lines.push(
    '',
    `📍 آدرس: ${escapeHtml(shop.address)}`,
    `☎️ تلفن: ${escapeHtml(shop.phoneDisplay)}`,
    `📱 موبایل: ${escapeHtml(shop.mobileDisplay)}`,
    `🗺 <a href="${escapeHtml(shop.mapUrl)}">مسیریابی روی نقشه</a>`,
  );
  return lines.join('\n');
}

function myBookingsText(platform, from) {
  const userId = from?.id !== undefined && from?.id !== null ? String(from.id) : '';
  const now = Date.now();
  const list = userId
    ? getDb()
        .bookings.filter(
          (booking) =>
            booking.platform === platform &&
            String(booking.platformUserId ?? '') === userId &&
            (booking.status === 'pending' || booking.status === 'confirmed') &&
            tehranDateTimeToEpochMs(booking.date, booking.time) >= now,
        )
        .sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`))
    : [];

  if (list.length === 0) {
    return [
      '📭 <b>نوبت فعالی برای شما ثبت نشده</b>',
      '',
      'هر وقت خواستی می‌تونی از دکمهٔ زیر نوبت جدید رزرو کنی:',
    ].join('\n');
  }

  const max = 20;
  const lines = ['📋 <b>نوبت‌های پیش‌روی شما</b>', ''];
  list.slice(0, max).forEach((booking, index) => {
    lines.push(
      `${toPersianDigits(index + 1)}. کد <code>${escapeHtml(booking.code)}</code> — ${escapeHtml(booking.serviceTitle)}`,
      `   📅 ${escapeHtml(formatDateLong(booking.date))} | ⏰ ${escapeHtml(formatTime(booking.time))}`,
      `   👤 ${escapeHtml(booking.barberName)} | 📌 ${escapeHtml(STATUS_LABELS[booking.status] ?? booking.status)}`,
      '',
    );
  });
  if (list.length > max) lines.push(`و ${toPersianDigits(list.length - max)} نوبت دیگه…`);
  lines.push('برای لغو یا پیگیری، کد نوبت رو در مینی‌اپ وارد کن.');
  return lines.join('\n').trim();
}

async function handleText(platform, message) {
  const chatId = message.chat?.id;
  if (chatId === undefined || chatId === null) return;
  const text = String(message.text ?? '').trim();
  const match = /^\/([a-zA-Z0-9_]+)(?:@\S+)?(?:\s|$)/.exec(text);
  const command = match ? match[1].toLowerCase() : '';

  let body;
  switch (command) {
    case 'start':
      body = withWebAppButton(welcomeText(message.from));
      break;
    case 'book':
      body = withWebAppButton(bookText());
      break;
    case 'help':
      body = withWebAppButton(helpText());
      break;
    case 'hours':
      body = { text: hoursText(), options: {} };
      break;
    case 'mybookings':
      body = withWebAppButton(myBookingsText(platform, message.from));
      break;
    default:
      body = withWebAppButton(unknownText());
      break;
  }
  await sendMessage(platform, chatId, body.text, body.options);
}

async function handleWebAppData(platform, message) {
  const chatId = message.chat?.id;
  if (chatId === undefined || chatId === null) return;
  let payload = null;
  try {
    payload = JSON.parse(String(message.web_app_data?.data ?? ''));
  } catch {
    payload = null;
  }

  if (!payload || typeof payload !== 'object' || payload.type !== 'booking' || typeof payload.code !== 'string') {
    await sendMessage(
      platform,
      chatId,
      '⚠️ داده‌های دریافتی معتبر نیست؛ لطفاً دوباره از داخل مینی‌اپ تلاش کن.',
    );
    return;
  }

  const booking = findBookingByCode(payload.code);
  if (!booking) {
    await sendMessage(platform, chatId, '❌ نوبتی با این کد پیدا نشد.');
    return;
  }
  await sendMessage(platform, chatId, formatBookingSummary(booking));
}

async function handleCallbackQuery(platform, callbackQuery) {
  if (!callbackQuery?.id) return;
  await answerCallbackQuery(platform, callbackQuery.id, '✅ ممنون!');
}

/** Processes one Bot API update. Errors are caught and logged; this never throws. */
export async function handleUpdate(platform, update) {
  try {
    if (!update || typeof update !== 'object') return;
    if (update.callback_query) {
      await handleCallbackQuery(platform, update.callback_query);
      return;
    }
    const message = update.message;
    if (!message) return;
    if (message.web_app_data) {
      await handleWebAppData(platform, message);
      return;
    }
    if (typeof message.text === 'string') {
      await handleText(platform, message);
    }
  } catch (error) {
    console.warn(`[bots:${platform}] update processing failed: ${sanitize(error?.message, config.bots[platform]?.token)}`);
  }
}

/** True when a bot token is configured for the platform (webhooks stay silent without one). */
export function hasBotToken(platform) {
  return Boolean(config.bots[platform]?.token);
}
