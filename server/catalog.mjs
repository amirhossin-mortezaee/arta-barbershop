import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Absolute path of the project root (parent of `server/`). */
export const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const catalogPath = path.join(PROJECT_ROOT, 'shared', 'catalog.json');
const catalog = JSON.parse(readFileSync(catalogPath, 'utf8'));

/** The content that ships with the build (before any admin edits). */
export const defaults = Object.freeze({
  ...catalog,
  gallery: [],
  testimonials: [],
  faqs: [],
  stats: [],
  trustPoints: [],
  whyUs: [],
  texts: {},
});

/*
 * These bindings stay live: when the admin saves new content, `applyContent`
 * reassigns them and every importer (routes, bots, availability, store) sees
 * the new values without a restart.
 */
export let shop = catalog.shop;
export let rules = catalog.booking;
export let hours = catalog.hours;
export let services = catalog.services;
export let barbers = catalog.barbers;

/** Applies a normalized content document to the runtime catalog. */
export function applyContent(doc) {
  if (!doc || typeof doc !== 'object') return;
  if (doc.shop) shop = doc.shop;
  if (doc.booking) rules = doc.booking;
  if (Array.isArray(doc.hours) && doc.hours.length === 7) hours = doc.hours;
  if (Array.isArray(doc.services) && doc.services.length > 0) services = doc.services;
  if (Array.isArray(doc.barbers) && doc.barbers.length > 0) barbers = doc.barbers;
}

export default catalog;

export function getService(id) {
  const key = String(id ?? '');
  return services.find((service) => service.id === key);
}

export function getBarber(id) {
  const key = String(id ?? '');
  return barbers.find((barber) => barber.id === key);
}

/** Opening hours for a JS weekday (0 = Sunday … 6 = Saturday), or undefined when closed. */
export function hoursForDay(day) {
  return hours.find((item) => item.day === day);
}
