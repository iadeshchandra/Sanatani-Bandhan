/**
 * Tithi-line contract (2026-12-11).
 * =====================================================================
 * A festival's displayed tithi must be its DEFINING tithi (the one
 * prevailing through aparahna/pradosh on the festival day), identical
 * on every device. tithiLineFor once evaluated device-local noon:
 * Dhaka noon on Diwali 2026-11-08 fell 0.003° of elongation before
 * Amavasya began ("Krishna Chaturdashi" for Diwali), and IST noon on
 * Dussehra read Navami instead of Dashami. The fix evaluates a fixed
 * 12:00 UTC reference instant (17:30 IST / 18:00 BST). These pins run
 * in whatever timezone the runner uses — they must hold in all of
 * them, which is exactly the property that was broken.
 */

import { tithiLineFor } from '../festival';
import { drikTithiAt } from '../drikPanchang';

describe('tithi line — defining tithi, timezone-independent', () => {
  it('Diwali 2026-11-08 is Kartika Amavasya at the computation level', () => {
    const t = drikTithiAt(new Date('2026-11-08T12:00:00Z'));
    expect(t.index).toBe(29);
    expect(t.paksha).toBe('Krishna');
    expect(t.name).toBe('Amavasya');
    expect(tithiLineFor('2026-11-08')).toBe('Krishna Amavasya • Kartika');
  });

  it.each([
    ['Dussehra 2026-10-20', '2026-10-20', 'Shukla Dashami • Ashwin'],
    ['Janmashtami 2026-09-04', '2026-09-04', 'Krishna Ashtami • Bhadrapada'],
    ['Maha Shivaratri 2026-02-15', '2026-02-15', 'Krishna Chaturdashi • Phalguna'],
    ['Maha Shivaratri 2027-03-06', '2027-03-06', 'Krishna Chaturdashi • Phalguna'],
    ['Navratri begins 2026-10-11', '2026-10-11', 'Shukla Pratipada • Ashwin'],
    ['Kojagari Lakshmi Purnima 2026-10-25', '2026-10-25', 'Shukla Purnima • Ashwin'],
  ])('%s carries its defining tithi', (_label, dateISO, expected) => {
    expect(tithiLineFor(dateISO)).toBe(expected);
  });
});
