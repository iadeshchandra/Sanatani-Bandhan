import React, { useEffect, useMemo, useState } from 'react';
import { Timer } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { Chip } from '../components/common/ui';
import {
  tithiNowNext,
  nakshatraNowNext,
  choghadiyaNowNext,
  countdownParts,
  type ChoghadiyaQuality,
} from '../lib/panchangNowNext';
import { formatTimeInTz } from '../utils/panchang';
import { getCachedRegion } from '../lib/geoDetect';
import { getPanjikaCity } from './PanjikaTab';

/* NowNextPanchangCard — "now & next" (Wave 1, Hindu Calendar pattern).
 * The daily panjika below names today's tithi and nakshatra; this card
 * answers the living question: what is running RIGHT NOW, when does it
 * change, and what comes next — with a live countdown, recomputed
 * on-device from the same Drik engine, for the same city the Panjika
 * tab is set to (sb_panjika_city). Ticks every 30 seconds; the
 * countdown is to the engine's own boundary instant, never a table of
 * approximations. */

const QUALITY_TONE: Record<ChoghadiyaQuality, 'emerald' | 'stone' | 'rose'> = {
  auspicious: 'emerald',
  neutral: 'stone',
  inauspicious: 'rose',
};
const QUALITY_KEY: Record<ChoghadiyaQuality, string> = {
  auspicious: 'surfaces.panchangNowNext.qAuspicious',
  neutral: 'surfaces.panchangNowNext.qNeutral',
  inauspicious: 'surfaces.panchangNowNext.qInauspicious',
};

function resolveCity() {
  try {
    const stored = window.localStorage.getItem('sb_panjika_city');
    if (stored) return getPanjikaCity(stored);
  } catch {
    /* storage unavailable — fall through to the region default */
  }
  return getPanjikaCity((getCachedRegion() || 'INTL') === 'BD' ? 'dhaka' : 'kolkata');
}

export const NowNextPanchangCard: React.FC = () => {
  const { t } = useLanguage();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(id);
  }, []);
  const city = useMemo(resolveCity, []);
  const data = useMemo(
    () => ({
      tithi: tithiNowNext(now),
      nakshatra: nakshatraNowNext(now),
      choghadiya: choghadiyaNowNext(now, city.lat, city.lon, city.tz),
    }),
    [now, city]
  );

  const countdown = (endsAt: Date) => {
    const { hours, minutes } = countdownParts(now.getTime(), endsAt.getTime());
    return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
  };

  const rows: Array<{ label: string; body: React.ReactNode }> = [];
  if (data.tithi) {
    rows.push({
      label: t('surfaces.panchangNowNext.tithi'),
      body: (
        <>
          <span className="font-bold text-temple-900">{data.tithi.name}</span>
          <span className="text-temple-500">
            {' '}· {t('surfaces.panchangNowNext.endsIn')} {countdown(data.tithi.endsAt)} ·{' '}
            {t('surfaces.panchangNowNext.next')}: {data.tithi.nextName}
          </span>
        </>
      ),
    });
  }
  if (data.nakshatra) {
    rows.push({
      label: t('surfaces.panchangNowNext.nakshatra'),
      body: (
        <>
          <span className="font-bold text-temple-900">{data.nakshatra.name}</span>
          <span className="text-temple-500">
            {' '}· {t('surfaces.panchangNowNext.endsIn')} {countdown(data.nakshatra.endsAt)} ·{' '}
            {t('surfaces.panchangNowNext.next')}: {data.nakshatra.nextName}
          </span>
        </>
      ),
    });
  }
  if (data.choghadiya) {
    const { current, next } = data.choghadiya;
    rows.push({
      label: t('surfaces.panchangNowNext.choghadiya'),
      body: (
        <>
          <span className="font-bold text-temple-900">{current.name}</span>{' '}
          <Chip tone={QUALITY_TONE[current.quality]}>{t(QUALITY_KEY[current.quality])}</Chip>
          <span className="text-temple-500">
            {' '}· {t('surfaces.panchangNowNext.till')} {formatTimeInTz(current.end, city.tz)} ·{' '}
            {t('surfaces.panchangNowNext.next')}: {next.name}
          </span>
        </>
      ),
    });
  }

  if (rows.length === 0) return null;

  return (
    <div className="rounded-card bg-white border border-amber-100 shadow-card p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-saffron-500/15 text-saffron-600 flex items-center justify-center shrink-0">
            <Timer className="w-4.5 h-4.5" />
          </span>
          <h3 className="text-sm font-black text-temple-900">{t('surfaces.panchangNowNext.title')}</h3>
        </div>
        <span className="text-[11px] font-semibold text-temple-500 truncate">{city.name}</span>
      </div>
      <dl className="mt-3 space-y-2.5">
        {rows.map((row) => (
          <div key={row.label} className="flex items-baseline gap-3 text-sm">
            <dt className="w-24 shrink-0 text-[10px] font-black uppercase tracking-widest text-temple-400">
              {row.label}
            </dt>
            <dd className="min-w-0">{row.body}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
};
