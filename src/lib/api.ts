import type {
  AdminBookingsResponse,
  AdminRange,
  AvailabilityResponse,
  Booking,
  BookingStatus,
  CreateBookingInput,
} from '../types';
import { ApiError } from './apiError';
import { toEnglishDigits } from './format';
import * as local from './localBackend';
import { getInitData, getPlatform } from './platform';

export type DataMode = 'server' | 'local' | 'unknown';

let detectedMode: DataMode = 'unknown';
let detectionPromise: Promise<'server' | 'local'> | null = null;

async function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit = {}, timeoutMs = 12_000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function detectMode(): Promise<'server' | 'local'> {
  if (detectedMode !== 'unknown') return detectedMode;
  if (!detectionPromise) {
    detectionPromise = (async (): Promise<'server' | 'local'> => {
      try {
        const response = await fetchWithTimeout('/api/health', { headers: { Accept: 'application/json' } }, 3500);
        if (response.ok) {
          const data = (await response.json()) as { ok?: boolean; service?: string };
          if (data?.ok === true && data?.service === 'arta-api') return 'server';
        }
      } catch {
        // Any network / proxy / HTML-fallback failure means we are in static demo mode.
      }
      return 'local';
    })();
  }
  detectedMode = await detectionPromise;
  return detectedMode;
}

/** Exposed for the admin panel so it can show whether data is persisted on the server or in this browser. */
export function getDataMode(): DataMode {
  return detectedMode;
}

async function serverJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');

  let response: Response;
  try {
    response = await fetchWithTimeout(path, { ...init, headers });
  } catch (error) {
    if ((error as Error)?.name === 'AbortError') {
      throw new ApiError('پاسخی از سرور دریافت نشد؛ لطفاً دوباره تلاش کن.', 408, 'TIMEOUT');
    }
    throw new ApiError('ارتباط با سرور برقرار نشد؛ اتصالت رو بررسی کن و دوباره تلاش کن.', 0, 'NETWORK');
  }

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  const body = (data ?? {}) as { message?: string; code?: string };

  if (!response.ok) {
    throw new ApiError(body.message || 'درخواست با خطا مواجه شد؛ لطفاً دوباره تلاش کن.', response.status, body.code);
  }
  return data as T;
}

interface AdminPayload {
  key: string;
}

function adminHeaders(key: string): HeadersInit {
  return { 'x-admin-key': key };
}

export async function getAvailability(params: {
  date: string;
  barberId: string;
  serviceId: string;
}): Promise<AvailabilityResponse> {
  return withData(
    () =>
      serverJson<AvailabilityResponse>(
        `/api/availability?date=${encodeURIComponent(params.date)}&barberId=${encodeURIComponent(params.barberId)}&serviceId=${encodeURIComponent(params.serviceId)}`,
      ),
    () => local.getAvailabilityLocal(params),
  );
}

export async function createBooking(input: CreateBookingInput): Promise<Booking> {
  const platform = input.platform ?? getPlatform().kind;
  const initData = input.initData ?? getInitData();
  return withData(
    () =>
      serverJson<Booking>('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({ ...input, platform, ...(initData ? { initData } : {}) }),
      }),
    () => local.createBookingLocal({ ...input, platform }),
  );
}

export async function getBooking(code: string): Promise<Booking> {
  const cleaned = toEnglishDigits(String(code || '')).trim().toUpperCase();
  return withData(
    () => serverJson<Booking>(`/api/bookings/${encodeURIComponent(cleaned)}`),
    () => local.getBookingLocal(cleaned),
  );
}

export async function cancelBooking(code: string): Promise<Booking> {
  const cleaned = toEnglishDigits(String(code || '')).trim().toUpperCase();
  return withData(
    () => serverJson<Booking>(`/api/bookings/${encodeURIComponent(cleaned)}/cancel`, { method: 'POST' }),
    () => local.cancelBookingLocal(cleaned),
  );
}

export async function lookupBookings(codes: string[]): Promise<Booking[]> {
  const cleaned = codes.map((code) => String(code).trim().toUpperCase()).filter(Boolean);
  if (cleaned.length === 0) return [];
  return withData(
    async () => {
      const results = await Promise.allSettled(cleaned.map((code) => getBooking(code)));
      const found: Booking[] = [];
      for (const result of results) {
        if (result.status === 'fulfilled' && result.value) found.push(result.value);
      }
      return found.sort((a, b) => `${b.date}T${b.time}`.localeCompare(`${a.date}T${a.time}`));
    },
    () => local.lookupBookingsLocal(cleaned),
  );
}

export async function adminLogin(key: string): Promise<{ ok: true }> {
  return withData(
    () => serverJson<{ ok: true }>('/api/admin/login', { method: 'POST', body: JSON.stringify({ key }) }),
    () => local.adminLoginLocal(key),
  );
}

export async function adminGetBookings(key: string, range: AdminRange = 'upcoming'): Promise<AdminBookingsResponse> {
  return withData(
    () =>
      serverJson<AdminBookingsResponse>(`/api/admin/bookings?range=${encodeURIComponent(range)}`, {
        headers: adminHeaders(key),
      }),
    () => local.adminGetBookingsLocal(key, range),
  );
}

export async function adminUpdateBookingStatus(key: string, code: string, status: BookingStatus): Promise<Booking> {
  const cleaned = toEnglishDigits(String(code || '')).trim().toUpperCase();
  return withData(
    () =>
      serverJson<Booking>(`/api/admin/bookings/${encodeURIComponent(cleaned)}`, {
        method: 'PATCH',
        headers: adminHeaders(key),
        body: JSON.stringify({ status }),
      }),
    () => local.adminUpdateBookingStatusLocal(key, cleaned, status),
  );
}

/** Optional: warm up server-vs-local detection before the first user interaction. */
export async function warmupDataMode(): Promise<DataMode> {
  await detectMode();
  return detectedMode;
}

async function withData<T>(serverCall: () => Promise<T>, localCall: () => T | Promise<T>): Promise<T> {
  const mode = await detectMode();
  if (mode === 'local') return localCall();
  return serverCall();
}

// Re-export for callers that want to type admin credentials without importing localBackend.
export type { AdminPayload };
