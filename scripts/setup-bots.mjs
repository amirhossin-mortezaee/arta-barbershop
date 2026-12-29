/**
 * Registers webhooks, bot commands and (for Telegram) the mini-app menu button
 * for every platform whose token is configured in `.env` (`npm run setup:bots`).
 *
 * Exit codes: 0 = all configured platforms succeeded, 1 = setup failed / misconfigured,
 * 2 = no bot tokens configured (nothing to do).
 */
import 'dotenv/config';

const COMMANDS = [
  { command: 'start', description: 'شروع و رزرو نوبت' },
  { command: 'book', description: 'رزرو نوبت آنلاین' },
  { command: 'mybookings', description: 'نوبت‌های من' },
  { command: 'hours', description: 'ساعات کاری و آدرس' },
  { command: 'help', description: 'راهنما' },
];

function stripSlashes(value) {
  return String(value ?? '').trim().replace(/\/+$/, '');
}

function maskToken(token) {
  if (!token) return '(خالی)';
  return token.length <= 6 ? '…' : `${token.slice(0, 6)}…`;
}

function sanitize(text, token) {
  const value = String(text ?? '');
  return token ? value.split(token).join('***') : value;
}

const PLATFORMS = [
  {
    key: 'telegram',
    label: 'تلگرام',
    token: String(process.env.TELEGRAM_BOT_TOKEN ?? '').trim(),
    apiBase: stripSlashes(process.env.TELEGRAM_API_BASE || 'https://api.telegram.org'),
  },
  {
    key: 'bale',
    label: 'بله',
    token: String(process.env.BALE_BOT_TOKEN ?? '').trim(),
    apiBase: stripSlashes(process.env.BALE_API_BASE || 'https://tapi.bale.ai'),
  },
];

async function callApi(platform, method, payload) {
  const url = `${platform.apiBase}/bot${platform.token}/${method}`;
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    });
    let data = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }
    if (!response.ok || data?.ok === false) {
      return {
        ok: false,
        error: sanitize(data?.description || `HTTP ${response.status}`, platform.token),
      };
    }
    return { ok: true, result: data?.result ?? data ?? null };
  } catch (error) {
    const reason = error?.name === 'TimeoutError' ? 'timeout (10s)' : sanitize(error?.cause?.code || error?.message || 'network error', platform.token);
    return { ok: false, error: reason };
  }
}

function printNoTokensHelp() {
  console.log('⚠️  هیچ توکن رباتی در فایل .env تنظیم نشده است؛ چیزی برای راه‌اندازی وبهوک انجام نشد.');
  console.log('');
  console.log('مراحل:');
  console.log('  1) فایل .env.example را به .env کپی کن:  copy .env.example .env');
  console.log('  2) مقادیر BALE_BOT_TOKEN و/یا TELEGRAM_BOT_TOKEN (و در صورت نیاز ADMIN_CHAT_ID‌ها) را پر کن.');
  console.log('  3) PUBLIC_URL را روی آدرس HTTPS عمومی سرور بگذار (WEBHOOK_SECRET هم توصیه می‌شود).');
  console.log('  4) دوباره دستور «npm run setup:bots» را اجرا کن.');
  console.log('راهنمای کامل: docs/BOTS.md');
}

function printMissingPublicUrl() {
  console.log('❌ متغیر PUBLIC_URL تنظیم نشده است.');
  console.log('   PUBLIC_URL باید آدرس HTTPS عمومی سرور باشد؛ مثلاً: PUBLIC_URL=https://arta.example.com');
  console.log('   این آدرس برای ثبت وبهوک و ساخت لینک مینی‌اپ استفاده می‌شود.');
}

function validatePublicUrl(publicUrl) {
  let parsed;
  try {
    parsed = new URL(publicUrl);
  } catch {
    console.log(`❌ PUBLIC_URL معتبر نیست: ${publicUrl}`);
    return false;
  }
  const host = parsed.hostname.toLowerCase();
  const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]';
  if (parsed.protocol === 'https:') return true;
  if (parsed.protocol === 'http:' && isLocal) {
    console.log('⚠️  PUBLIC_URL روی http لوکال است. بله و تلگرام برای وبهوک و دکمهٔ web_app به HTTPS عمومی نیاز دارند؛');
    console.log('   ثبت وبهوک احتمالاً شکست می‌خورد. برای تست لوکال از تونل (cloudflared/ngrok) استفاده کن: docs/BOTS.md');
    return true;
  }
  console.log('❌ PUBLIC_URL باید با https:// شروع شود (یا برای تست لوکال http://localhost باشد).');
  console.log('   وبهوک بله فقط روی HTTPS و پورت‌های 443 یا 88 پذیرفته می‌شود.');
  return false;
}

async function setupPlatform(platform, context) {
  const { publicUrl, webAppUrl, webhookSecret } = context;
  console.log(`\n── ${platform.label} (توکن: ${maskToken(platform.token)}) ──`);

  const secretSuffix = webhookSecret ? `/${encodeURIComponent(webhookSecret)}` : '';
  const webhookPath = `/api/bots/${platform.key}/webhook${secretSuffix}`;
  const webhookUrl = `${publicUrl}${webhookPath}`;
  const displayUrl = `${publicUrl}/api/bots/${platform.key}/webhook${webhookSecret ? '/***' : ''}`;

  let failed = false;

  const setWebhook = await callApi(platform, 'setWebhook', { url: webhookUrl });
  if (setWebhook.ok) {
    console.log(`  ✅ setWebhook موفق — ${displayUrl}`);
  } else {
    failed = true;
    console.log(`  ❌ setWebhook ناموفق — ${setWebhook.error}`);
    console.log('     بررسی کن PUBLIC_URL از اینترنت باز باشد، HTTPS معتبر باشد و مسیر وبهوک به همین سرور برسد.');
  }

  const setMyCommands = await callApi(platform, 'setMyCommands', { commands: COMMANDS });
  if (setMyCommands.ok) {
    console.log('  ✅ setMyCommands موفق (منوی دستورها تنظیم شد)');
  } else {
    console.log(`  ⚠️  setMyCommands انجام نشد — ${setMyCommands.error}`);
    console.log('     اشکالی ندارد؛ دستورها دستی هم کار می‌کنند (ممکن است این پلتفرم از setMyCommands پشتیبانی نکند).');
  }

  if (platform.key === 'telegram') {
    if (!/^https:\/\//i.test(webAppUrl)) {
      console.log('  ⚠️  دکمهٔ منوی مینی‌اپ تنظیم نشد چون WEBAPP_URL باید https باشد.');
    } else {
      const menu = await callApi(platform, 'setChatMenuButton', {
        menu_button: { type: 'web_app', text: 'رزرو نوبت', web_app: { url: webAppUrl } },
      });
      if (menu.ok) {
        console.log(`  ✅ setChatMenuButton موفق — دکمهٔ «رزرو نوبت» به ${webAppUrl} وصل شد`);
      } else {
        console.log(`  ⚠️  setChatMenuButton انجام نشد — ${menu.error}`);
        console.log('     می‌تونی از @BotFather با /setmenubutton دکمهٔ منو را دستی تنظیم کنی.');
      }
    }
  } else {
    console.log('  ℹ️  برای بله منوی مینی‌اپ را دستی در @BotFather (ble.ir/botfather) تنظیم کن؛ این اسکریپت API منو را صدا نمی‌زند.');
  }

  return !failed;
}

async function main() {
  console.log('آرایشگاه آرتا — راه‌اندازی ربات‌ها (وبهوک، دستورها، دکمهٔ مینی‌اپ)');

  const configured = PLATFORMS.filter((platform) => platform.token);
  if (configured.length === 0) {
    printNoTokensHelp();
    return 2;
  }

  const publicUrl = stripSlashes(process.env.PUBLIC_URL);
  if (!publicUrl) {
    printMissingPublicUrl();
    return 1;
  }
  if (!validatePublicUrl(publicUrl)) return 1;

  const webAppUrl = String(process.env.WEBAPP_URL ?? '').trim() || `${publicUrl}/`;
  const webhookSecret = String(process.env.WEBHOOK_SECRET ?? '').trim();

  console.log(`  PUBLIC_URL: ${publicUrl}`);
  console.log(`  WEBAPP_URL: ${webAppUrl}`);
  console.log(`  WEBHOOK_SECRET: ${webhookSecret ? 'تنظیم شده ✅' : 'خالی ⚠️ (توصیه می‌شود تنظیم شود)'}`);
  if (!/^https:\/\//i.test(webAppUrl)) {
    console.log('  ⚠️  WEBAPP_URL با https شروع نمی‌شود؛ دکمه‌های web_app در پیام‌رسان‌ها کار نمی‌کنند.');
  }

  const results = [];
  for (const platform of configured) {
    results.push(await setupPlatform(platform, { publicUrl, webAppUrl, webhookSecret }));
  }

  const failedCount = results.filter((ok) => !ok).length;
  console.log('');
  if (failedCount > 0) {
    console.log(`❌ راه‌اندازی ${failedCount} پلتفرم ناموفق بود. پیام‌های بالا را بررسی کن.`);
    return 1;
  }
  console.log('✅ راه‌اندازی ربات‌ها با موفقیت تمام شد. حالا در پیام‌رسان به ربات /start بده و مینی‌اپ را باز کن.');
  return 0;
}

let code = 1;
try {
  code = await main();
} catch (error) {
  console.error(`❌ خطای غیرمنتظره: ${error?.message ?? error}`);
  code = 1;
}
process.exit(code);
