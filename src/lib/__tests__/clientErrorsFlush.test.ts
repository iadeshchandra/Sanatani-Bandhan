/**
 * clientErrorsFlush.test.ts — signed-in flush behaviour with Firebase mocked.
 * Dynamic imports in clientErrors.ts resolve to these mocks under ts-jest.
 */
import { addDoc } from 'firebase/firestore';
import { auth } from '../firebase';
import {
  CLIENT_ERROR_MAX_WRITES_PER_SESSION,
  buildClientErrorReport,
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
  addDoc: jest.fn(async () => ({ id: 'mock-doc' })),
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

function seed(count: number): void {
  for (let i = 0; i < count; i += 1) {
    enqueueClientError(
      buildClientErrorReport('unhandled-rejection', new Error(`queued ${i}`), {
        route: '/treasury',
        appVersion: 'v-test',
        lang: 'bn',
        capturedAt: i,
      }),
    );
  }
}

describe('clientErrors flush', () => {
  beforeEach(() => {
    storageData.clear();
    clearClientErrorQueue();
    jest.clearAllMocks();
    (addDoc as jest.Mock).mockResolvedValue({ id: 'mock-doc' });
    (auth as unknown as { currentUser: unknown }).currentUser = {
      uid: 'user-1',
      isAnonymous: false,
    };
  });

  it('does not write for an anonymous session and leaves the local queue intact', async () => {
    (auth as unknown as { currentUser: unknown }).currentUser = {
      uid: 'anon-1',
      isAnonymous: true,
    };
    seed(2);

    await expect(flushClientErrors()).resolves.toBe(0);
    expect(addDoc).not.toHaveBeenCalled();
    expect(readClientErrorQueue()).toHaveLength(2);
  });

  it('writes the exact pinned Firestore shape and stops at the session cap', async () => {
    seed(CLIENT_ERROR_MAX_WRITES_PER_SESSION + 2);

    await expect(flushClientErrors()).resolves.toBe(CLIENT_ERROR_MAX_WRITES_PER_SESSION);
    expect(addDoc).toHaveBeenCalledTimes(CLIENT_ERROR_MAX_WRITES_PER_SESSION);
    expect(readClientErrorQueue()).toHaveLength(2);

    const firstPayload = (addDoc as jest.Mock).mock.calls[0][1] as Record<string, unknown>;
    expect(Object.keys(firstPayload).sort()).toEqual(
      ['appVersion', 'at', 'kind', 'lang', 'message', 'route', 'stackTop', 'uid'].sort(),
    );
    expect(firstPayload).toMatchObject({
      kind: 'unhandled-rejection',
      route: '/treasury',
      appVersion: 'v-test',
      lang: 'bn',
      uid: 'user-1',
    });
  });
});
