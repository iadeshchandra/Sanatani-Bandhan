/**
 * clientErrors.ts — small, fail-silent client crash visibility.
 *
 * Design constraints:
 * - Installed once from the boot path, but statically imports no Firebase.
 *   Firestore/Auth are loaded dynamically only when a queued report is
 *   actually ready to flush.
 * - Reports are buffered in localStorage first (max 20, drop-oldest), so an
 *   offline boot or a not-yet-signed-in session does not lose the fact that a
 *   crash happened. Demo/anonymous sessions buffer locally only.
 * - A signed-in, non-anonymous session writes at most 5 reports. If the live
 *   rules deny the new `clientErrors` collection, the queue is dropped and
 *   reporting is disabled for that session: no retry storm, no console noise.
 * - Report fields are deliberately technical and minimal. Query strings,
 *   URL fragments, and email-shaped substrings are stripped from messages and
 *   stack tops; no form values or document content are collected.
 */

declare const __APP_VERSION__: string;

/**
 * Read the build stamp directly rather than importing appVersion.ts: this
 * module must stay dependency-light and Jest-safe on the boot path.
 */
const FALLBACK_APP_VERSION: string =
  typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'v0.0.0-dev';

export const CLIENT_ERROR_QUEUE_KEY = 'sb-client-errors-v1';
export const CLIENT_ERROR_PRELOAD_GUARD_KEY = 'sb-client-preload-reload-v1';
export const CLIENT_ERROR_MAX_QUEUE = 20;
export const CLIENT_ERROR_MAX_WRITES_PER_SESSION = 5;
export const CLIENT_ERROR_MAX_MESSAGE_LENGTH = 300;
export const CLIENT_ERROR_MAX_STACK_LENGTH = 900;

export type ClientErrorKind =
  | 'window-error'
  | 'unhandled-rejection'
  | 'vite-preload-error';

export interface BufferedClientError {
  kind: ClientErrorKind;
  message: string;
  stackTop: string;
  route: string;
  appVersion: string;
  lang: string;
  capturedAt: number;
}

interface ClientErrorContext {
  route?: string;
  appVersion?: string;
  lang?: string;
  capturedAt?: number;
}

let installed = false;
let cleanupInstalled: (() => void) | null = null;
let flushing = false;
let sessionWrites = 0;
let sessionDisabled = false;
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let authFlushSubscriptionStarted = false;

export function truncateText(value: string, maxLength: number): string {
  if (!Number.isFinite(maxLength) || maxLength < 0) return '';
  return value.length > maxLength ? value.slice(0, maxLength) : value;
}

/** Remove the parts of a technical string most likely to carry user data. */
export function redactTechnicalText(value: string): string {
  return value
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]')
    .replace(/(https?:\/\/[^\s?#]+)(?:[?#][^\s]*)?/gi, '$1')
    .replace(/([?&])[^=\s]+=[^&\s]+/g, '$1[redacted]');
}

function valueToMessage(value: unknown): string {
  if (value instanceof Error) return value.message || value.name || 'Error';
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    if (typeof record.message === 'string' && record.message) return record.message;
    if (typeof record.name === 'string' && record.name) return record.name;
  }
  if (value == null) return 'Unknown error';
  try {
    return String(value);
  } catch {
    return 'Unknown error';
  }
}

function stackSource(value: unknown): unknown {
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    if ('error' in record && record.error) return record.error;
    if ('reason' in record) return record.reason;
    if ('payload' in record && record.payload) return record.payload;
  }
  return value;
}

export function extractClientErrorMessage(value: unknown): string {
  let source: unknown = value;
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    if (typeof record.message === 'string' && record.message) {
      return truncateText(redactTechnicalText(record.message), CLIENT_ERROR_MAX_MESSAGE_LENGTH);
    }
    if ('reason' in record) source = record.reason;
    else if ('error' in record) source = record.error;
    else if ('payload' in record) source = record.payload;
  }
  return truncateText(redactTechnicalText(valueToMessage(source)), CLIENT_ERROR_MAX_MESSAGE_LENGTH);
}

export function extractClientErrorStackTop(value: unknown): string {
  const source = stackSource(value);
  let stack = '';
  if (source instanceof Error) stack = source.stack || '';
  else if (source && typeof source === 'object') {
    const record = source as Record<string, unknown>;
    if (typeof record.stack === 'string') stack = record.stack;
  }
  if (!stack && value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    if (typeof record.stack === 'string') stack = record.stack;
  }
  const frames = stack
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 3)
    .join('\n');
  return truncateText(redactTechnicalText(frames), CLIENT_ERROR_MAX_STACK_LENGTH);
}

/** Keep only the path. Query strings and fragments can contain user input. */
export function sanitizeClientErrorRoute(route: string): string {
  try {
    const withoutHash = route.split('#', 1)[0];
    const withoutQuery = withoutHash.split('?', 1)[0];
    return truncateText(withoutQuery || '/', CLIENT_ERROR_MAX_MESSAGE_LENGTH);
  } catch {
    return '/';
  }
}

function currentRoute(): string {
  try {
    if (typeof window !== 'undefined' && window.location) {
      return sanitizeClientErrorRoute(window.location.pathname || '/');
    }
  } catch {
    /* storage/location access can itself fail in hardened browsers */
  }
  return '/';
}

function currentLanguage(): string {
  try {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem('sb-lang') || localStorage.getItem('sanatani_lang');
      if (saved) return truncateText(saved, 32);
    }
  } catch {
    /* ignore */
  }
  try {
    if (typeof navigator !== 'undefined' && navigator.language) {
      return truncateText(navigator.language, 32);
    }
  } catch {
    /* ignore */
  }
  return 'en';
}

export function buildClientErrorReport(
  kind: ClientErrorKind,
  source: unknown,
  context: ClientErrorContext = {},
): BufferedClientError {
  return {
    kind,
    message: extractClientErrorMessage(source) || 'Unknown error',
    stackTop: extractClientErrorStackTop(source),
    route: sanitizeClientErrorRoute(context.route ?? currentRoute()),
    appVersion: truncateText(context.appVersion ?? FALLBACK_APP_VERSION, 80),
    lang: truncateText(context.lang ?? currentLanguage(), 32),
    capturedAt:
      typeof context.capturedAt === 'number' && Number.isFinite(context.capturedAt)
        ? context.capturedAt
        : Date.now(),
  };
}

function storageOrNull(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function isBufferedClientError(value: unknown): value is BufferedClientError {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return (
    (record.kind === 'window-error' ||
      record.kind === 'unhandled-rejection' ||
      record.kind === 'vite-preload-error') &&
    typeof record.message === 'string' &&
    typeof record.stackTop === 'string' &&
    typeof record.route === 'string' &&
    typeof record.appVersion === 'string' &&
    typeof record.lang === 'string' &&
    typeof record.capturedAt === 'number'
  );
}

export function readClientErrorQueue(): BufferedClientError[] {
  try {
    const storage = storageOrNull();
    if (!storage) return [];
    const raw = storage.getItem(CLIENT_ERROR_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isBufferedClientError).slice(-CLIENT_ERROR_MAX_QUEUE);
  } catch {
    return [];
  }
}

function saveClientErrorQueue(queue: BufferedClientError[]): void {
  try {
    const storage = storageOrNull();
    if (!storage) return;
    if (queue.length === 0) storage.removeItem(CLIENT_ERROR_QUEUE_KEY);
    else storage.setItem(CLIENT_ERROR_QUEUE_KEY, JSON.stringify(queue.slice(-CLIENT_ERROR_MAX_QUEUE)));
  } catch {
    /* fail-silent by design */
  }
}

export function enqueueClientError(report: BufferedClientError): BufferedClientError[] {
  try {
    const queue = [...readClientErrorQueue(), report].slice(-CLIENT_ERROR_MAX_QUEUE);
    saveClientErrorQueue(queue);
    return queue;
  } catch {
    return [];
  }
}

export function clearClientErrorQueue(): void {
  saveClientErrorQueue([]);
}

function isPermissionDenied(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const record = error as Record<string, unknown>;
  const code = typeof record.code === 'string' ? record.code : '';
  const message = typeof record.message === 'string' ? record.message : '';
  return (
    code === 'permission-denied' ||
    code.endsWith('/permission-denied') ||
    message.includes('Missing or insufficient permissions')
  );
}

function scheduleFlush(delayMs = 750): void {
  try {
    if (sessionDisabled || readClientErrorQueue().length === 0) return;
    if (flushTimer) clearTimeout(flushTimer);
    flushTimer = setTimeout(() => {
      flushTimer = null;
      void flushClientErrors();
    }, Math.max(0, delayMs));
  } catch {
    /* fail-silent by design */
  }
}

async function startAuthFlushSubscription(): Promise<void> {
  if (authFlushSubscriptionStarted) return;
  authFlushSubscriptionStarted = true;
  try {
    const [{ auth }, authModule] = await Promise.all([
      import('./firebase'),
      import('firebase/auth'),
    ]);
    authModule.onAuthStateChanged(auth, (user) => {
      if (user && !user.isAnonymous) scheduleFlush(250);
    });
  } catch {
    authFlushSubscriptionStarted = false;
  }
}

/**
 * Flush queued reports if, and only if, this is an online, signed-in,
 * non-anonymous session. Returns the number written. All failures are
 * swallowed; permission-denied clears the queue and disables this session.
 */
export async function flushClientErrors(): Promise<number> {
  if (flushing || sessionDisabled) return 0;
  if (sessionWrites >= CLIENT_ERROR_MAX_WRITES_PER_SESSION) return 0;

  let queue = readClientErrorQueue();
  if (queue.length === 0) return 0;

  try {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return 0;
  } catch {
    /* if the browser cannot tell us, let Firestore fail silently below */
  }

  flushing = true;
  let written = 0;
  try {
    const [{ db, auth }, firestore] = await Promise.all([
      import('./firebase'),
      import('firebase/firestore'),
    ]);

    const user = auth.currentUser;
    if (!user || user.isAnonymous) {
      void startAuthFlushSubscription();
      return 0;
    }

    while (
      queue.length > 0 &&
      sessionWrites < CLIENT_ERROR_MAX_WRITES_PER_SESSION &&
      !sessionDisabled
    ) {
      const report = queue[0];
      try {
        await firestore.addDoc(firestore.collection(db, 'clientErrors'), {
          kind: report.kind,
          message: report.message,
          stackTop: report.stackTop,
          route: report.route,
          appVersion: report.appVersion,
          lang: report.lang,
          at: firestore.serverTimestamp(),
          uid: user.uid,
        });
      } catch (error) {
        if (isPermissionDenied(error)) {
          sessionDisabled = true;
          queue = [];
          saveClientErrorQueue(queue);
        } else {
          saveClientErrorQueue(queue);
        }
        break;
      }

      sessionWrites += 1;
      written += 1;
      queue = queue.slice(1);
      saveClientErrorQueue(queue);
    }
    return written;
  } catch {
    return written;
  } finally {
    flushing = false;
  }
}

export function captureClientError(
  kind: ClientErrorKind,
  source: unknown,
): BufferedClientError | null {
  try {
    if (sessionDisabled) return null;
    const report = buildClientErrorReport(kind, source);
    enqueueClientError(report);
    scheduleFlush();
    return report;
  } catch {
    return null;
  }
}

export function nextPreloadReloadAction(alreadyAttempted: boolean): 'reload' | 'suppress' {
  return alreadyAttempted ? 'suppress' : 'reload';
}

function preloadReloadAttempted(): boolean {
  try {
    if (typeof sessionStorage !== 'undefined') {
      return sessionStorage.getItem(CLIENT_ERROR_PRELOAD_GUARD_KEY) === '1';
    }
  } catch {
    /* fall through to the in-memory guard */
  }
  return sessionStorageFallbackAttempted;
}

let sessionStorageFallbackAttempted = false;

function markPreloadReloadAttempted(): void {
  sessionStorageFallbackAttempted = true;
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(CLIENT_ERROR_PRELOAD_GUARD_KEY, '1');
    }
  } catch {
    /* in-memory guard remains set */
  }
}

function handleVitePreloadError(event: Event): void {
  try {
    const action = nextPreloadReloadAction(preloadReloadAttempted());
    captureClientError('vite-preload-error', event);
    if (action === 'suppress') return;

    markPreloadReloadAttempted();
    if (typeof event.preventDefault === 'function') event.preventDefault();
    if (typeof window !== 'undefined' && window.location) window.location.reload();
  } catch {
    /* a failed recovery hook must not create a second failure */
  }
}

/** Install global reporting once. Returns an idempotent cleanup function. */
export function installClientErrorReporting(): () => void {
  try {
    if (typeof window === 'undefined') return () => undefined;
    if (installed && cleanupInstalled) return cleanupInstalled;

    const onError = (event: ErrorEvent) => {
      try {
        if (event.message || event.error) captureClientError('window-error', event);
      } catch {
        /* fail-silent */
      }
    };
    const onUnhandledRejection = (event: PromiseRejectionEvent) => {
      captureClientError('unhandled-rejection', event);
    };
    const onPreloadError = (event: Event) => handleVitePreloadError(event);
    const onOnline = () => scheduleFlush(250);
    const onVisibilityChange = () => {
      try {
        if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
          scheduleFlush(250);
        }
      } catch {
        /* fail-silent */
      }
    };

    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onUnhandledRejection);
    window.addEventListener('vite:preloadError', onPreloadError);
    window.addEventListener('online', onOnline);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange);
    }
    const interval = window.setInterval(() => {
      if (readClientErrorQueue().length > 0) scheduleFlush(250);
    }, 60_000);

    installed = true;
    cleanupInstalled = () => {
      try {
        window.removeEventListener('error', onError);
        window.removeEventListener('unhandledrejection', onUnhandledRejection);
        window.removeEventListener('vite:preloadError', onPreloadError);
        window.removeEventListener('online', onOnline);
        if (typeof document !== 'undefined') {
          document.removeEventListener('visibilitychange', onVisibilityChange);
        }
        window.clearInterval(interval);
        if (flushTimer) clearTimeout(flushTimer);
        flushTimer = null;
      } catch {
        /* fail-silent */
      } finally {
        installed = false;
        cleanupInstalled = null;
      }
    };

    scheduleFlush(1_000);
    return cleanupInstalled;
  } catch {
    return () => undefined;
  }
}
