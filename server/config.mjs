import 'dotenv/config';
import path from 'node:path';
import { PROJECT_ROOT, rules } from './catalog.mjs';

function boolEnv(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(raw.trim().toLowerCase());
}

function textEnv(name, fallback = '') {
  const raw = process.env[name];
  return raw === undefined ? fallback : raw.trim();
}

function stripTrailingSlashes(value) {
  return value.replace(/\/+$/, '');
}

const port = Number.parseInt(textEnv('PORT', '8787'), 10) || 8787;
const host = textEnv('HOST', '0.0.0.0') || '0.0.0.0';
const dataFile = path.resolve(PROJECT_ROOT, textEnv('DATA_FILE', 'server/data/bookings.json') || 'server/data/bookings.json');
const contentFile = path.resolve(PROJECT_ROOT, textEnv('CONTENT_FILE', 'server/data/content.json') || 'server/data/content.json');
const publicUrl = stripTrailingSlashes(textEnv('PUBLIC_URL', `http://localhost:${port}`) || `http://localhost:${port}`);
const webAppUrl = textEnv('WEBAPP_URL') || `${publicUrl}/`;

export const config = Object.freeze({
  port,
  host,
  dataFile,
  contentFile,
  adminKey: textEnv('ADMIN_KEY') || '1234',
  autoConfirm: boolEnv('AUTO_CONFIRM', rules.autoConfirm),
  publicUrl,
  webAppUrl,
  webhookSecret: textEnv('WEBHOOK_SECRET'),
  seedDemo: boolEnv('SEED_DEMO', true),
  bots: Object.freeze({
    telegram: Object.freeze({
      token: textEnv('TELEGRAM_BOT_TOKEN'),
      apiBase: stripTrailingSlashes(textEnv('TELEGRAM_API_BASE', 'https://api.telegram.org') || 'https://api.telegram.org'),
      adminChatId: textEnv('TELEGRAM_ADMIN_CHAT_ID'),
    }),
    bale: Object.freeze({
      token: textEnv('BALE_BOT_TOKEN'),
      apiBase: stripTrailingSlashes(textEnv('BALE_API_BASE', 'https://tapi.bale.ai') || 'https://tapi.bale.ai'),
      adminChatId: textEnv('BALE_ADMIN_CHAT_ID'),
    }),
  }),
});
