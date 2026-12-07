/**
 * Wave 1 — the now-&-next panchang engine.
 * Pins: boundary searches land on real engine index flips; the
 * choghadiya weekday-start tables and segment math match the classical
 * published tables; countdown parts never go negative.
 */
import {
  tithiNowNext,
  nakshatraNowNext,
  choghadiyaNowNext,
  choghadiyaQuality,
  countdownParts,
  CHOGHADIYA_DAY_START,
  CHOGHADIYA_NIGHT_START,
  CHOGHADIYA_CYCLE,
} from '../panchangNowNext';
import { drikTithiAt, drikNakshatraAt } from '../drikPanchang';

// 2026-12-07 09:30 IST = 04:00 UTC. 7 Dec 2026 is a Monday.
const NOW = new Date('2026-12-07T04:00:00Z');
const VARANASI = { lat: 25.3176, lon: 82.9739, tz: 5.5 };

describe('tithi / nakshatra boundaries', () => {
  it('tithi endsAt is the real flip instant of the Drik engine', () => {
    const r = tithiNowNext(NOW);
    expect(r).not.toBeNull();
    const curIdx = drikTithiAt(NOW).index;
    expect(drikTithiAt(new Date(r!.endsAt.getTime() - 60000)).index).toBe(curIdx);
    expect(drikTithiAt(new Date(r!.endsAt.getTime() + 60000)).index).not.toBe(curIdx);
    expect(r!.endsAt.getTime()).toBeGreaterThan(NOW.getTime());
    expect(r!.name).toContain(drikTithiAt(NOW).name);
    expect(r!.nextName).toContain(drikTithiAt(new Date(r!.endsAt.getTime() + 60000)).name);
  });

  it('nakshatra endsAt is the real flip instant, next name follows the cycle', () => {
    const r = nakshatraNowNext(NOW);
    expect(r).not.toBeNull();
    const curIdx = drikNakshatraAt(NOW).index;
    expect(drikNakshatraAt(new Date(r!.endsAt.getTime() - 60000)).index).toBe(curIdx);
    expect(drikNakshatraAt(new Date(r!.endsAt.getTime() + 60000)).index).toBe((curIdx + 1) % 27);
    expect(r!.name).toBe(drikNakshatraAt(NOW).name);
  });
});

describe('choghadiya tables', () => {
  it('weekday starts match the published tables', () => {
    const dayNames = CHOGHADIYA_DAY_START.map((i) => CHOGHADIYA_CYCLE[i]);
    expect(dayNames).toEqual(['Udveg', 'Amrit', 'Rog', 'Labh', 'Shubh', 'Chal', 'Kaal']);
    const nightNames = CHOGHADIYA_NIGHT_START.map((i) => CHOGHADIYA_CYCLE[i]);
    expect(nightNames).toEqual(['Shubh', 'Chal', 'Labh', 'Udveg', 'Amrit', 'Rog', 'Kaal']);
  });

  it('quality bands are the classical ones', () => {
    expect(choghadiyaQuality('Amrit')).toBe('auspicious');
    expect(choghadiyaQuality('Shubh')).toBe('auspicious');
    expect(choghadiyaQuality('Labh')).toBe('auspicious');
    expect(choghadiyaQuality('Chal')).toBe('neutral');
    expect(choghadiyaQuality('Rog')).toBe('inauspicious');
    expect(choghadiyaQuality('Kaal')).toBe('inauspicious');
    expect(choghadiyaQuality('Udveg')).toBe('inauspicious');
  });

  it('Monday daytime in Varanasi runs a day segment; the sequence rotates by one', () => {
    const r = choghadiyaNowNext(NOW, VARANASI.lat, VARANASI.lon, VARANASI.tz);
    expect(r).not.toBeNull();
    expect(r!.current.isNight).toBe(false);
    expect(r!.current.start.getTime()).toBeLessThanOrEqual(NOW.getTime());
    expect(r!.current.end.getTime()).toBeGreaterThan(NOW.getTime());
    // Next segment is the following name in the cycle, starting exactly
    // when the current one ends.
    const ci = CHOGHADIYA_CYCLE.indexOf(r!.current.name);
    expect(r!.next.name).toBe(CHOGHADIYA_CYCLE[(ci + 1) % 7]);
    expect(r!.next.start.getTime()).toBe(r!.current.end.getTime());
  });

  it('before sunrise the previous night segments still run', () => {
    // 2026-12-07 02:00 IST = 2026-12-06 20:30 UTC — deep night.
    const night = new Date('2026-12-06T20:30:00Z');
    const r = choghadiyaNowNext(night, VARANASI.lat, VARANASI.lon, VARANASI.tz);
    expect(r).not.toBeNull();
    expect(r!.current.isNight).toBe(true);
    expect(r!.current.start.getTime()).toBeLessThanOrEqual(night.getTime());
    expect(r!.current.end.getTime()).toBeGreaterThan(night.getTime());
  });
});

describe('countdownParts', () => {
  it('splits hours and minutes and clamps at zero', () => {
    expect(countdownParts(0, 5 * 3600000 + 23 * 60000 + 59999)).toEqual({ hours: 5, minutes: 23 });
    expect(countdownParts(1000, 500)).toEqual({ hours: 0, minutes: 0 });
    expect(countdownParts(0, 42 * 60000)).toEqual({ hours: 0, minutes: 42 });
  });
});
