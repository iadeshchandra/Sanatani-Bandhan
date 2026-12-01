/**
 * clientErrors.test.ts — pure/local queue contract for Batch 6 A1/A2.
 * The node Jest environment has no Web Storage, so an in-memory stub is
 * installed before the module functions exercise the queue.
 */
import {
  CLIENT_ERROR_MAX_QUEUE,
  buildClientErrorReport,
  clearClientErrorQueue,
  enqueueClientError,
  extractClientErrorMessage,
  extractClientErrorStackTop,
  nextPreloadReloadAction,
  readClientErrorQueue,
  redactTechnicalText,
  sanitizeClientErrorRoute,
  truncateText,
  type BufferedClientError,
} from '../clientErrors';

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

function report(index: number): BufferedClientError {
  return buildClientErrorReport(
    'window-error',
    new Error(`failure ${index}`),
    {
      route: '/treasury?devotee=private#section',
      appVersion: 'v-test',
      lang: 'en',
      capturedAt: index,
    },
  );
}

describe('clientErrors — technical text hygiene', () => {
  it('truncates deterministically', () => {
    expect(truncateText('abcdef', 3)).toBe('abc');
    expect(truncateText('abc', 3)).toBe('abc');
    expect(truncateText('abc', -1)).toBe('');
  });

  it('redacts emails and URL/query secrets while keeping the technical path', () => {
    const text = redactTechnicalText(
      'Failed for person@example.org at https://example.test/path?token=secret&x=1#part ?uid=42',
    );
    expect(text).not.toContain('person@example.org');
    expect(text).not.toContain('secret');
    expect(text).not.toContain('uid=42');
    expect(text).toContain('https://example.test/path');
  });

  it('extracts a capped message and only the first three stack frames', () => {
    const error = new Error('x'.repeat(400));
    error.stack = 'frame one\nframe two\nframe three\nframe four';
    expect(extractClientErrorMessage(error)).toHaveLength(300);
    expect(extractClientErrorStackTop(error)).toBe('frame one\nframe two\nframe three');
  });

  it('builds the pinned local report shape and strips route query/hash', () => {
    const built = report(1);
    expect(Object.keys(built).sort()).toEqual(
      ['appVersion', 'capturedAt', 'kind', 'lang', 'message', 'route', 'stackTop'].sort(),
    );
    expect(built.route).toBe('/treasury');
    expect(built.message).toBe('failure 1');
    expect(sanitizeClientErrorRoute('')).toBe('/');
  });
});

describe('clientErrors — local queue', () => {
  beforeEach(() => {
    storageData.clear();
    clearClientErrorQueue();
  });

  it('caps the queue at 20 and drops the oldest reports', () => {
    for (let i = 0; i < CLIENT_ERROR_MAX_QUEUE + 3; i += 1) enqueueClientError(report(i));
    const queue = readClientErrorQueue();
    expect(queue).toHaveLength(CLIENT_ERROR_MAX_QUEUE);
    expect(queue[0].capturedAt).toBe(3);
    expect(queue[queue.length - 1].capturedAt).toBe(CLIENT_ERROR_MAX_QUEUE + 2);
  });

  it('treats corrupt stored JSON as an empty queue', () => {
    localStorage.setItem('sb-client-errors-v1', '{not json');
    expect(readClientErrorQueue()).toEqual([]);
  });
});

describe('clientErrors — preload reload loop guard decision', () => {
  it('reloads only when this session has not already attempted recovery', () => {
    expect(nextPreloadReloadAction(false)).toBe('reload');
    expect(nextPreloadReloadAction(true)).toBe('suppress');
  });
});
