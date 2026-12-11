/**
 * Defects batch (2026-12-11) — contract pins.
 * =====================================================================
 * 1. orgPages whitelist: the client's ORG_PUBLIC_FIELDS must equal
 *    the firestore.rules hasOnly list exactly (the drift this batch
 *    closed: pinnedAarti + aartiSchedules were rules-only).
 * 2. CountUp first render is the SETTLED value — the Net Treasury
 *    card must never flash ₹0 / count through wrong figures on
 *    dashboard re-entry.
 * 3. Source pins for the wiring that needs full providers to
 *    exercise: Google-button hung-popup watchdog, resolution
 *    failure surfacing, honest presence, sankalp server total.
 */
import * as React from 'react';
import { renderToString } from 'react-dom/server';
import * as fs from 'fs';
import * as path from 'path';
import { ORG_PUBLIC_FIELDS } from '../orgPublic';
import { CountUp } from '../../components/common/ui/CountUp';

const ROOT = path.join(__dirname, '..', '..', '..');
const SRC = path.join(ROOT, 'src');
const read = (p: string) => fs.readFileSync(path.join(SRC, p), 'utf8');

describe('orgPages whitelist parity (client == rules)', () => {
  it('ORG_PUBLIC_FIELDS equals the rules hasOnly list, in order', () => {
    const rules = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
    const blockStart = rules.indexOf('match /orgPages/{orgId} {');
    expect(blockStart).toBeGreaterThan(-1);
    const block = rules.slice(blockStart, blockStart + 1200);
    const m = block.match(/hasOnly\(\s*\[([^\]]+)\]\)/);
    expect(m).not.toBeNull();
    const ruleFields = (m as RegExpMatchArray)[1]
      .split(',')
      .map((s) => s.trim().replace(/^'|'$/g, ''))
      .filter(Boolean);
    expect([...ORG_PUBLIC_FIELDS]).toEqual(ruleFields);
  });
});

describe('CountUp mount behaviour', () => {
  it('first render shows the settled value, never 0', () => {
    const html = renderToString(React.createElement(CountUp, { value: 103003 }));
    expect(html).toContain('1,03,003');
    expect(html).not.toContain('>0<');
  });
});

describe('defect wiring pins', () => {
  it('Google button recovers from a hung popup promise', () => {
    const src = read('components/auth/GoogleSignInButton.tsx');
    expect(src).toContain("t('auth.errGoogleTimeout')");
    expect(src).toContain('90_000');
    expect(src).toContain("window.addEventListener('focus', onFocus");
  });

  it('resolution failure surfaces and rolls back; desk honours the return', () => {
    const ctx = read('context/DataContext.tsx');
    expect(ctx).toContain('resolution write rejected — rolling back');
    expect(ctx).toContain('could NOT be saved');
    const desk = read('components/domain6/PanchayatPollingDesk.tsx');
    expect(desk).toContain("if (!addResolution(newRes as Omit<TrusteeResolution, 'id'>)) return;");
    expect(desk).not.toContain('Resolution Proposed Successfully');
  });

  it('DM presence is never invented', () => {
    const dm = read('components/common/DirectMessageChat.tsx');
    expect(dm).not.toContain('Math.random');
    expect(dm).toContain('useState<boolean | null>(null)');
    expect(dm).toContain('isRecipientOnline !== null');
  });

  it('Reserved Sankalps reads the server total under windowing', () => {
    const home = read('components/dashboard/RoleHome.tsx');
    const hits = home.match(/collectionWindows\.puja_bookings\.total \?\? poojaBookings\.length/g) || [];
    expect(hits.length).toBe(2);
  });
});
