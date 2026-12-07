/**
 * panchangNowNext — "now & next" for the panchang home (Wave 1, Hindu
 * Calendar pattern): the RUNNING tithi and nakshatra with the instant
 * each one changes, plus the running choghadiya — all computed on-device
 * from the same Drik engine every other panchang surface uses, so the
 * countdown can never disagree with the daily panjika.
 *
 * Tithi/nakshatra end instants are found by walking the engine forward
 * from `now` until its index flips, then binary-searching the boundary
 * to the minute — no precomputed tables, no network, no fake precision
 * beyond the engine's own.
 *
 * Choghadiya: the classical day/night division — sunrise→sunset split
 * into 8 equal parts (day) and sunset→next sunrise into 8 (night), the
 * sequence rotating through a fixed 7-name cycle from a weekday-specific
 * start (the standard published tables, e.g. Drik Panchang):
 *   day starts   — Sun Udveg, Mon Amrit, Tue Rog, Wed Labh, Thu Shubh,
 *                  Fri Chal, Sat Kaal
 *   night starts — Sun Shubh, Mon Chal, Tue Labh, Wed Udveg, Thu Amrit,
 *                  Fri Rog, Sat Kaal
 *   cycle order  — Amrit → Kaal → Shubh → Rog → Udveg → Chal → Labh → …
 * The weekday is read at the sunrise instant in the chosen city's
 * timezone offset, matching how the daily panjika anchors its day.
 */
import { drikTithiAt, drikNakshatraAt, NAKSHATRA_NAMES } from './drikPanchang';
import { calculateSunriseSunset } from '../utils/panchang';

export interface RunningPeriod {
  /** Display name now (tithi names carry their paksha, e.g. "Shukla Ekadashi"). */
  name: string;
  /** Instant the current period ends and the next begins. */
  endsAt: Date;
  /** Display name of the period that follows. */
  nextName: string;
}

function findNextBoundary(
  from: Date,
  indexAt: (d: Date) => number,
  horizonHours = 60
): Date | null {
  const startIdx = indexAt(from);
  const startMs = from.getTime();
  const stepMs = 15 * 60000;
  let prevMs = startMs;
  for (let t = startMs + stepMs; t <= startMs + horizonHours * 3600000; t += stepMs) {
    if (indexAt(new Date(t)) !== startIdx) {
      let lo = prevMs;
      let hi = t;
      while (hi - lo > 60000) {
        const mid = Math.floor((lo + hi) / 2);
        if (indexAt(new Date(mid)) === startIdx) lo = mid;
        else hi = mid;
      }
      return new Date(hi);
    }
    prevMs = t;
  }
  return null;
}

/** The tithi running at `now`, when it ends, and what follows. */
export function tithiNowNext(now: Date): RunningPeriod | null {
  const cur = drikTithiAt(now);
  const endsAt = findNextBoundary(now, (d) => drikTithiAt(d).index);
  if (!endsAt) return null;
  const next = drikTithiAt(new Date(endsAt.getTime() + 60000));
  return {
    name: `${cur.paksha} ${cur.name}`,
    endsAt,
    nextName: `${next.paksha} ${next.name}`,
  };
}

/** The nakshatra running at `now`, when it ends, and what follows. */
export function nakshatraNowNext(now: Date): RunningPeriod | null {
  const cur = drikNakshatraAt(now);
  const endsAt = findNextBoundary(now, (d) => drikNakshatraAt(d).index);
  if (!endsAt) return null;
  return {
    name: cur.name,
    endsAt,
    nextName: NAKSHATRA_NAMES[(cur.index + 1) % 27],
  };
}

/* ------------------------------------------------------------------ */
/* Choghadiya                                                          */
/* ------------------------------------------------------------------ */

export const CHOGHADIYA_CYCLE = [
  'Amrit',
  'Kaal',
  'Shubh',
  'Rog',
  'Udveg',
  'Chal',
  'Labh',
] as const;
export type ChoghadiyaName = (typeof CHOGHADIYA_CYCLE)[number];
export type ChoghadiyaQuality = 'auspicious' | 'neutral' | 'inauspicious';

/** Index into CHOGHADIYA_CYCLE of the first DAY segment, by weekday (0 = Sunday). */
export const CHOGHADIYA_DAY_START: readonly number[] = [4, 0, 3, 6, 2, 5, 1];
/** Index into CHOGHADIYA_CYCLE of the first NIGHT segment, by weekday (0 = Sunday). */
export const CHOGHADIYA_NIGHT_START: readonly number[] = [2, 5, 6, 4, 0, 3, 1];

export function choghadiyaQuality(name: ChoghadiyaName): ChoghadiyaQuality {
  if (name === 'Amrit' || name === 'Shubh' || name === 'Labh') return 'auspicious';
  if (name === 'Chal') return 'neutral';
  return 'inauspicious';
}

export interface ChoghadiyaSegment {
  name: ChoghadiyaName;
  quality: ChoghadiyaQuality;
  start: Date;
  end: Date;
  isNight: boolean;
}

function buildSegments(
  startMs: number,
  endMs: number,
  startCycleIdx: number,
  isNight: boolean
): ChoghadiyaSegment[] {
  const each = (endMs - startMs) / 8;
  const out: ChoghadiyaSegment[] = [];
  for (let i = 0; i < 8; i++) {
    const name = CHOGHADIYA_CYCLE[(startCycleIdx + i) % 7];
    out.push({
      name,
      quality: choghadiyaQuality(name),
      start: new Date(startMs + i * each),
      end: new Date(startMs + (i + 1) * each),
      isNight,
    });
  }
  return out;
}

/** Weekday (0 = Sunday) of an instant as seen in a fixed UTC offset. */
function weekdayInOffset(ms: number, tzOffsetHours: number): number {
  return new Date(ms + tzOffsetHours * 3600000).getUTCDay();
}

/**
 * The choghadiya segment running at `now` for a place, and the one that
 * follows it. Day segments anchor to that date's sunrise in the city's
 * offset; before sunrise the previous night's segments still run.
 */
export function choghadiyaNowNext(
  now: Date,
  lat: number,
  lon: number,
  tzOffsetHours: number
): { current: ChoghadiyaSegment; next: ChoghadiyaSegment } | null {
  try {
    const nowMs = now.getTime();
    // Candidate days: yesterday, today, tomorrow (device-local dating is
    // only a search window — segment instants are absolute).
    for (const dayShift of [-1, 0, 1]) {
      const probe = new Date(nowMs + dayShift * 86400000);
      const { sunriseDate, sunsetDate } = calculateSunriseSunset(probe, lat, lon, tzOffsetHours);
      const sunriseMs = sunriseDate.getTime();
      const sunsetMs = sunsetDate.getTime();
      const nextSunriseMs = calculateSunriseSunset(
        new Date(sunriseMs + 86400000),
        lat,
        lon,
        tzOffsetHours
      ).sunriseDate.getTime();
      const weekday = weekdayInOffset(sunriseMs, tzOffsetHours);
      const segments = [
        ...buildSegments(sunriseMs, sunsetMs, CHOGHADIYA_DAY_START[weekday], false),
        ...buildSegments(sunsetMs, nextSunriseMs, CHOGHADIYA_NIGHT_START[weekday], true),
      ];
      const idx = segments.findIndex((s) => nowMs >= s.start.getTime() && nowMs < s.end.getTime());
      if (idx >= 0) {
        const current = segments[idx];
        let next = segments[idx + 1];
        if (!next) {
          // First segment of the following day.
          const following = buildSegments(
            nextSunriseMs,
            calculateSunriseSunset(new Date(nextSunriseMs), lat, lon, tzOffsetHours).sunsetDate.getTime(),
            CHOGHADIYA_DAY_START[weekdayInOffset(nextSunriseMs, tzOffsetHours)],
            false
          );
          next = following[0];
        }
        return { current, next };
      }
    }
    return null;
  } catch {
    return null;
  }
}

/** Countdown split for display: whole hours + remaining whole minutes. */
export function countdownParts(fromMs: number, toMs: number): { hours: number; minutes: number } {
  const totalMinutes = Math.max(0, Math.floor((toMs - fromMs) / 60000));
  return { hours: Math.floor(totalMinutes / 60), minutes: totalMinutes % 60 };
}
