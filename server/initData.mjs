import { createHmac, timingSafeEqual } from 'node:crypto';
import { ApiError } from './errors.mjs';

const MAX_AGE_SECONDS = 24 * 60 * 60;
const MAX_FUTURE_SKEW_SECONDS = 5 * 60;

function hmacSha256(key, message) {
  return createHmac('sha256', key).update(message).digest();
}

function parseParams(initData) {
  try {
    return new URLSearchParams(String(initData ?? ''));
  } catch {
    return null;
  }
}

/** Extracts the `user` object from initData. Never trust the result unless `verifyInitData` passed. */
export function parseInitDataUser(initData) {
  const params = parseParams(initData);
  if (!params) return null;
  const raw = params.get('user');
  if (!raw) return null;
  try {
    const user = JSON.parse(raw);
    return user && typeof user === 'object' ? user : null;
  } catch {
    return null;
  }
}

/**
 * Validates initData per the Bale / Telegram Mini App docs:
 *   data-check-string = all key=value pairs except `hash` (and `signature` on Telegram),
 *                       sorted alphabetically and joined with "\n"
 *   secret_key        = HMAC_SHA256(key = botToken, message = "WebAppData")
 *   computed          = hex(HMAC_SHA256(key = secret_key, message = data-check-string))
 *   valid             = computed === hash  &&  auth_date is within the last 24 hours
 */
export function verifyInitData({ platform, initData, botToken, nowMs = Date.now() }) {
  if (typeof initData !== 'string' || initData.trim() === '') return { valid: false, reason: 'missing' };
  if (typeof botToken !== 'string' || botToken === '') return { valid: false, reason: 'no-token' };

  const params = parseParams(initData);
  if (!params) return { valid: false, reason: 'unparseable' };

  const hash = params.get('hash');
  if (!hash || !/^[0-9a-f]{64}$/i.test(hash)) return { valid: false, reason: 'bad-hash' };

  const authDate = Number(params.get('auth_date'));
  if (!Number.isFinite(authDate) || authDate <= 0) return { valid: false, reason: 'bad-auth-date' };
  const ageSeconds = Math.floor(nowMs / 1000) - authDate;
  if (ageSeconds > MAX_AGE_SECONDS) return { valid: false, reason: 'expired' };
  if (ageSeconds < -MAX_FUTURE_SKEW_SECONDS) return { valid: false, reason: 'from-future' };

  const pairs = [];
  for (const [key, value] of params.entries()) {
    if (key === 'hash') continue;
    if (platform === 'telegram' && key === 'signature') continue;
    pairs.push(`${key}=${value}`);
  }
  pairs.sort();
  const dataCheckString = pairs.join('\n');

  const secretKey = hmacSha256(botToken, 'WebAppData');
  const computed = createHmac('sha256', secretKey).update(dataCheckString).digest();
  const received = Buffer.from(hash, 'hex');
  if (computed.length !== received.length || !timingSafeEqual(computed, received)) {
    return { valid: false, reason: 'bad-signature' };
  }
  return { valid: true };
}

/**
 * Resolves who is making a booking from the request's `platform` + `initData`.
 * - web: no messenger identity.
 * - bale/telegram with a configured bot token: initData is mandatory and verified (401 otherwise).
 * - bale/telegram without a token: guest booking allowed; user info is parsed as an untrusted hint.
 */
export function resolveBookingIdentity({ platform, initData, platformConfig, nowMs = Date.now() }) {
  if (platform !== 'bale' && platform !== 'telegram') {
    return { platformUserId: '', platformUsername: '', verified: false };
  }

  const user = parseInitDataUser(initData);
  const identity = {
    platformUserId: user?.id !== undefined && user?.id !== null ? String(user.id) : '',
    platformUsername: typeof user?.username === 'string' ? user.username.slice(0, 64) : '',
    verified: false,
  };

  if (!platformConfig?.token) return identity;

  const result = verifyInitData({ platform, initData, botToken: platformConfig.token, nowMs });
  if (!result.valid) {
    throw new ApiError(
      'اطلاعات ورود از پیام‌رسان معتبر نیست؛ لطفاً مینی‌اپ رو از داخل ربات دوباره باز کن.',
      401,
      'INVALID_INIT_DATA',
    );
  }
  identity.verified = true;
  return identity;
}
