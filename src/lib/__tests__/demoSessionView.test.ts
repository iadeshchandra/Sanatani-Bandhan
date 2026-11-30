/**
 * demoSessionView.test.ts — Audit Batch 1 pins.
 * =====================================================================
 * Symptom: a trustee demo left in the Institution console rebooted
 * into Personal on reload — viewMode was never persisted, and the
 * anonymous branch restored the demo ROLE but not the view. The view
 * now rides in sessionStorage beside the role grant (same lifetime,
 * same clearing points) and resolves through resolveDemoSessionView.
 *
 * The safety shape mirrors D-01/C-2: the stash is only ever read
 * alongside an explicit demo grant, an unreadable stash picks no
 * shell, and the helpers never throw without web storage.
 */

import { readFileSync } from 'fs';
import { resolve as pathResolve } from 'path';
import {
  clearDemoSessionView,
  readDemoSessionView,
  resolveDemoSessionView,
  stashDemoSessionView,
} from '../demoSession';

describe('resolveDemoSessionView — the shell the demo reboots into', () => {
  it('an explicit stashed view wins', () => {
    expect(resolveDemoSessionView('MANAGER', 'Devotee')).toBe('MANAGER');
    expect(resolveDemoSessionView('MEMBER', 'Trustee')).toBe('MEMBER');
  });

  it('with no stash, staff personas boot to the console, Devotee to Personal', () => {
    expect(resolveDemoSessionView(null, 'Trustee')).toBe('MANAGER');
    expect(resolveDemoSessionView(null, 'Priest')).toBe('MANAGER');
    expect(resolveDemoSessionView(null, 'Accountant')).toBe('MANAGER');
    expect(resolveDemoSessionView(null, 'SuperAdmin')).toBe('MANAGER');
    expect(resolveDemoSessionView(null, 'Devotee')).toBe('MEMBER');
  });

  it('an unreadable stash falls back to the persona rule', () => {
    expect(resolveDemoSessionView('garbage', 'Trustee')).toBe('MANAGER');
    expect(resolveDemoSessionView('manager', 'Devotee')).toBe('MEMBER');
    expect(resolveDemoSessionView('', null)).toBe('MANAGER');
  });

  it('the stash helpers never throw without web storage (node)', () => {
    expect(() => stashDemoSessionView('MANAGER')).not.toThrow();
    expect(() => clearDemoSessionView()).not.toThrow();
    expect(readDemoSessionView()).toBeNull();
  });
});

describe('wiring contracts (source guards)', () => {
  const root = pathResolve(__dirname, '..', '..', '..');
  const authCtx = readFileSync(
    pathResolve(root, 'src', 'context', 'AuthWorkspaceContext.tsx'),
    'utf8'
  );

  it('the anonymous branch restores the view beside the role', () => {
    expect(authCtx).toContain('resolveDemoSessionView(');
    expect(authCtx).toContain('readDemoSessionView()');
  });

  it('view switches are stashed; exit and real sign-in clear the stash', () => {
    expect(authCtx).toContain('stashDemoSessionView(');
    expect(authCtx).toContain('clearDemoSessionView()');
  });
});
