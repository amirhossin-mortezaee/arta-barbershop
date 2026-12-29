import type { PlatformKind } from '../types';

/* eslint-disable @typescript-eslint/no-explicit-any */

declare global {
  interface Window {
    Telegram?: { WebApp?: any };
    Bale?: { WebApp?: any };
  }
}

export interface PlatformUser {
  id?: string | number;
  firstName?: string;
  lastName?: string;
  username?: string;
  photoUrl?: string;
}

export interface PlatformInfo {
  kind: PlatformKind;
  isMiniApp: boolean;
  user?: PlatformUser;
  startParam?: string;
  colorScheme?: 'light' | 'dark';
  version?: string;
  platformLabel: string;
}

export type HapticKind =
  | 'light'
  | 'medium'
  | 'heavy'
  | 'success'
  | 'warning'
  | 'error'
  | 'selection';

let cachedPlatform: PlatformInfo | null = null;
let currentBackHandler: (() => void) | null = null;
let initPromise: Promise<PlatformInfo> | null = null;

/**
 * The Bale and Telegram SDK scripts are loaded with `async` so a blocked or
 * slow third-party domain can never freeze the site. We wait a short, bounded
 * time for them to initialise before the first React render.
 */
function waitForMessengerSdks(timeoutMs = 1500): Promise<void> {
  if (typeof document === 'undefined') return Promise.resolve();
  const scripts = ['bale-sdk', 'telegram-sdk']
    .map((id) => document.getElementById(id))
    .filter((el): el is HTMLScriptElement => Boolean(el));
  if (scripts.length === 0) return Promise.resolve();

  return new Promise((resolve) => {
    let finished = false;
    let pending = scripts.length;
    const finish = () => {
      if (finished) return;
      finished = true;
      window.clearTimeout(timer);
      resolve();
    };
    const oneDone = () => {
      pending -= 1;
      if (pending <= 0) finish();
    };
    const timer = window.setTimeout(finish, timeoutMs);
    const checkLoaded = (script: HTMLScriptElement) =>
      script.dataset.loaded === '1' || script.dataset.failed === '1';

    // If both SDKs already executed before this module ran, the load event is gone.
    if (window.Bale?.WebApp && window.Telegram?.WebApp) {
      finish();
      return;
    }

    for (const script of scripts) {
      if (checkLoaded(script)) {
        oneDone();
        continue;
      }
      script.addEventListener(
        'load',
        () => {
          script.dataset.loaded = '1';
          oneDone();
        },
        { once: true },
      );
      script.addEventListener(
        'error',
        () => {
          script.dataset.failed = '1';
          oneDone();
        },
        { once: true },
      );
    }
  });
}

function hashParam(name: string): string | undefined {
  if (typeof window === 'undefined') return undefined;
  const hash = window.location.hash.replace(/^#/, '');
  if (!hash) return undefined;
  const value = new URLSearchParams(hash).get(name);
  return value ?? undefined;
}

function getActiveWebApp(kind: PlatformKind): any {
  if (typeof window === 'undefined' || kind === 'web') return undefined;
  return kind === 'bale' ? window.Bale?.WebApp : window.Telegram?.WebApp;
}

function detectPlatform(): PlatformInfo {
  if (typeof window === 'undefined') {
    return { kind: 'web', isMiniApp: false, platformLabel: 'وب‌سایت' };
  }

  const bale = window.Bale?.WebApp;
  const telegram = window.Telegram?.WebApp;
  const baleInit = typeof bale?.initData === 'string' ? bale.initData : '';
  const tgInit = typeof telegram?.initData === 'string' ? telegram.initData : '';
  const href = window.location.href.toLowerCase();
  const platformHint = String(
    telegram?.initDataUnsafe?.platform ?? bale?.initDataUnsafe?.platform ?? '',
  ).toLowerCase();
  const looksLikeBale =
    platformHint === 'bale' || href.includes('tgwebappplatform=bale') || href.includes('platform=bale');

  let kind: PlatformKind = 'web';
  if (bale && (baleInit || looksLikeBale)) kind = 'bale';
  else if (telegram && tgInit) kind = 'telegram';

  const active = getActiveWebApp(kind);
  const rawUser = active?.initDataUnsafe?.user;
  const user: PlatformUser | undefined = rawUser
    ? {
        id: rawUser.id,
        firstName: rawUser.first_name,
        lastName: rawUser.last_name,
        username: rawUser.username,
        photoUrl: rawUser.photo_url,
      }
    : undefined;

  const startParam =
    active?.initDataUnsafe?.start_param ||
    hashParam('tgWebAppStartParam') ||
    new URLSearchParams(window.location.search).get('startapp') ||
    undefined;

  const platformLabel = kind === 'bale' ? 'بله' : kind === 'telegram' ? 'تلگرام' : 'وب‌سایت';
  return {
    kind,
    isMiniApp: kind !== 'web',
    user,
    startParam: startParam || undefined,
    colorScheme: active?.colorScheme === 'dark' ? 'dark' : active?.colorScheme === 'light' ? 'light' : undefined,
    version: active?.version,
    platformLabel,
  };
}

function applyPlatformChrome(info: PlatformInfo): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.add(`platform-${info.kind}`);
  root.classList.toggle('is-miniapp', info.isMiniApp);
  root.dataset.platform = info.kind;
  root.lang = 'fa';
  root.dir = 'rtl';
}

function finalizePlatform(): PlatformInfo {
  if (cachedPlatform) return cachedPlatform;
  cachedPlatform = detectPlatform();
  applyPlatformChrome(cachedPlatform);

  const active = getActiveWebApp(cachedPlatform.kind);
  if (active) {
    try {
      active.ready?.();
      active.expand?.();
      active.setHeaderColor?.('#0d0c0a');
      active.disableVerticalSwipes?.();
    } catch {
      // Older messenger clients may not support every method; the app still works.
    }
  }
  return cachedPlatform;
}

/** Must be called once, as early as possible (see main.tsx). */
export function initPlatform(): Promise<PlatformInfo> {
  if (cachedPlatform) return Promise.resolve(cachedPlatform);
  if (!initPromise) {
    initPromise = waitForMessengerSdks().then(() => finalizePlatform());
  }
  return initPromise;
}

export function getPlatform(): PlatformInfo {
  return cachedPlatform ?? finalizePlatform();
}

export function getInitData(): string {
  const info = getPlatform();
  const active = getActiveWebApp(info.kind);
  return typeof active?.initData === 'string' ? active.initData : '';
}

export function haptic(kind: HapticKind): void {
  const info = getPlatform();
  const active = getActiveWebApp(info.kind);
  if (!active?.HapticFeedback) return;
  try {
    const h = active.HapticFeedback;
    if (kind === 'selection') {
      h.selectionChanged?.();
    } else if (kind === 'success' || kind === 'warning' || kind === 'error') {
      h.notificationOccurred?.(kind);
    } else {
      h.impactOccurred?.(kind);
    }
  } catch {
    // Haptics are a progressive enhancement only.
  }
}

export function openExternal(url: string): void {
  const info = getPlatform();
  const active = getActiveWebApp(info.kind);
  const isHttp = /^https?:\/\//i.test(url);
  if (active?.openLink && isHttp) {
    try {
      active.openLink(url);
      return;
    } catch {
      // fall through to window.open
    }
  }
  if (isHttp) window.open(url, '_blank', 'noopener,noreferrer');
  else window.location.href = url;
}

function backDispatcher(): void {
  currentBackHandler?.();
}

/** Shows the native messenger back button and routes presses to `handler`. */
export function showBackButton(handler: () => void): void {
  const info = getPlatform();
  if (!info.isMiniApp) return;
  const active = getActiveWebApp(info.kind);
  if (!active) return;
  if (currentBackHandler) {
    detachBackDispatcher(active);
  }
  currentBackHandler = handler;
  try {
    if (active.BackButton?.onClick) active.BackButton.onClick(backDispatcher);
    else active.onEvent?.('backButtonPressed', backDispatcher);
    active.BackButton?.show?.();
  } catch {
    // ignore unsupported clients
  }
}

function detachBackDispatcher(active: any): void {
  try {
    if (active.BackButton?.offClick) active.BackButton.offClick(backDispatcher);
    else active.offEvent?.('backButtonPressed', backDispatcher);
  } catch {
    // ignore
  }
}

/**
 * Hides the native back button. Pass the same handler you registered so a
 * closing nested modal cannot remove a handler owned by another modal.
 */
export function hideBackButton(handler?: () => void): void {
  if (handler && currentBackHandler && handler !== currentBackHandler) return;
  const info = getPlatform();
  const active = getActiveWebApp(info.kind);
  currentBackHandler = null;
  if (!info.isMiniApp || !active) return;
  try {
    detachBackDispatcher(active);
    active.BackButton?.hide?.();
    active.offEvent?.('backButtonPressed', backDispatcher);
  } catch {
    // ignore
  }
}

/** Sends a small JSON payload to the bot and closes the mini app (max 4096 bytes). */
export function sendToBot(payload: unknown): boolean {
  const info = getPlatform();
  const active = getActiveWebApp(info.kind);
  if (!active?.sendData) return false;
  try {
    const json = JSON.stringify(payload);
    if (new Blob([json]).size > 4096) return false;
    active.sendData(json);
    return true;
  } catch {
    return false;
  }
}

/**
 * Asks the messenger to share the user's phone number. Returns false when the
 * current client does not support it. Never treat the result as verified —
 * the bot receives the verified contact separately on its webhook.
 */
export function requestPhoneFromBot(callback: (phone: string | null) => void): boolean {
  const info = getPlatform();
  const active = getActiveWebApp(info.kind);
  if (!active?.requestContact) return false;
  try {
    active.requestContact((shared: boolean, phone?: string) => {
      callback(shared && phone ? phone : null);
    });
    return true;
  } catch {
    return false;
  }
}

export function getDisplayName(user?: PlatformUser): string {
  if (!user) return '';
  return [user.firstName, user.lastName].filter(Boolean).join(' ').trim();
}
