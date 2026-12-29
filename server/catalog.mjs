import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Absolute path of the project root (parent of `server/`). */
export const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const catalogPath = path.join(PROJECT_ROOT, 'shared', 'catalog.json');
const catalog = JSON.parse(readFileSync(catalogPath, 'utf8'));

export default catalog;
export const shop = catalog.shop;
export const rules = catalog.booking;
export const hours = catalog.hours;
export const services = catalog.services;
export const barbers = catalog.barbers;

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
