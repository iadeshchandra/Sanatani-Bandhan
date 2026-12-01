/**
 * clientErrorsDenied.test.ts — the dark-safe path while current live rules
 * do not yet allow the new clientErrors collection.
 */
import { addDoc } from 'firebase/firestore';
import {
  buildClientErrorReport,
  captureClientError,
  clearClientErrorQueue,
  enqueueClientError,
  flushClientErrors,
  readClientErrorQueue,
} from '../clientErrors';

jest.mock('../firebase', () => ({
  db: { mockDb: true },
  auth: {
    currentUser: { uid: 'user-1', isAnonymous: false },
  },
}));

jest.mock('firebase/firestore', () => ({
  collection: jest.fn((_db: unknown, name: string) => ({ name })),
  addDoc: jest.fn(async () => {
    const error = new Error('Missing or insufficient permissions') as Error & {
      code?: string;
    };
    error.code = 'permission-denied';
    throw error;
  }),
  serverTimestamp: jest.fn(() => ({ serverTimestamp: true })),
}));

jest.mock('firebase/auth', () => ({
  onAuthStateChanged: jest.fn(() => () => undefined),
}));

const storageData = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  get length() {
    return storageData.size;
  },
  clear: () => storageData.clear(),
  getItem: (key: string) => storageData.get(key) ?? null,
  key: (index: number) => [...storageData.keys()][index] ?? null,
  removeItem: (key: string) => storageData.delete(key),
  setItem: (key: string, value: string) => storageData.set(key, value),
} as Storage;

describe('clientErrors permission-denied behaviour', () => {
  beforeEach(() => {
    storageData.clear();
    clearClientErrorQueue();
    jest.clearAllMocks();
  });

  it('drops the queue, disables the session, and does not retry-storm', async () => {
    enqueueClientError(
      buildClientErrorReport('window-error', new Error('denied write'), {
        route: '/profile',
        appVersion: 'v-test',
        lang: 'en',
        capturedAt: 1,
      }),
    );

    await expect(flushClientErrors()).resolves.toBe(0);
    expect(addDoc).toHaveBeenCalledTimes(1);
    expect(readClientErrorQueue()).toEqual([]);

    await expect(flushClientErrors()).resolves.toBe(0);
    expect(addDoc).toHaveBeenCalledTimes(1);
    expect(captureClientError('window-error', new Error('later error'))).toBeNull();
    expect(readClientErrorQueue()).toEqual([]);
  });
});
