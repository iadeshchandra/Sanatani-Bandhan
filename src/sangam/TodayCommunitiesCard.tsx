import React, { useMemo } from 'react';
import { useSangam } from './sangamStore';
import { Card } from './ui';
import { useLanguage } from '../context/LanguageContext';
import { localTodayISO, nextOccurrence } from '../lib/eventRecurrence';
import { panchangTodayLine } from '../utils/panchang';

/**
 * sangam/TodayCommunitiesCard.tsx — WAVE 3 (W3.6): day-first social home.
 * =====================================================================
 * The Social pillar used to open on the Stories rail — other people's
 * moments before the day itself. This card now leads the feed: today's
 * tithi (from the same panchang engine the header uses) and today's
 * gatherings in the person's communities (recurrence-aware, computed
 * from the events already on the device — it reads correctly offline).
 * A quiet day says so calmly; there is no filler and nothing ranked.
 * The feed below keeps the owner's chosen ranked default, untouched.
 */
export const TodayCommunitiesCard: React.FC<{
  /** Door to the full Events tab (wired by SangamView). */
  onOpenEvents?: () => void;
}> = ({ onOpenEvents }) => {
  const { t } = useLanguage();
  const { events } = useSangam();

  const todayEvents = useMemo(() => {
    const todayISO = localTodayISO();
    const rows: { id: string; title: string; startsAt: number; place: string }[] = [];
    for (const e of events) {
      const startDate = new Date(e.startsAt);
      const startISO = `${startDate.getFullYear()}-${String(startDate.getMonth() + 1).padStart(2, '0')}-${String(startDate.getDate()).padStart(2, '0')}`;
      const startTime = `${String(startDate.getHours()).padStart(2, '0')}:${String(startDate.getMinutes()).padStart(2, '0')}`;
      const occ = nextOccurrence(startISO, e.recurrence ?? null, todayISO, startTime);
      if (occ && occ.date === todayISO) {
        rows.push({
          id: e.id,
          title: e.title,
          startsAt: occ.startsAt,
          place: e.venue || e.orgName || '',
        });
      }
    }
    return rows.sort((a, b) => a.startsAt - b.startsAt).slice(0, 3);
  }, [events]);

  const tithiLine = useMemo(() => {
    try {
      return panchangTodayLine();
    } catch {
      return '';
    }
  }, []);

  return (
    <Card>
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-extrabold text-stone-800">🌅 {t('surfaces.wave3.todayTitle')}</h3>
        <span className="text-[11px] font-bold text-stone-400">
          {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}
        </span>
      </div>
      {tithiLine && <p className="text-sm text-amber-900 font-semibold mt-1">{tithiLine}</p>}

      {todayEvents.length === 0 ? (
        <p className="text-sm text-stone-500 mt-2 leading-relaxed">
          {t('surfaces.wave3.todayQuiet')}
        </p>
      ) : (
        <div className="mt-2.5 space-y-2">
          {todayEvents.map((e) => (
            <div key={e.id} className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-2xl bg-amber-100 flex items-center justify-center text-lg shrink-0" aria-hidden>
                🪔
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold text-stone-800 text-sm truncate">{e.title}</span>
                <span className="block text-[11px] text-stone-500 truncate">
                  {new Date(e.startsAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}
                  {e.place ? ` · ${e.place}` : ''}
                </span>
              </span>
            </div>
          ))}
        </div>
      )}

      {onOpenEvents && (
        <button
          type="button"
          onClick={onOpenEvents}
          className="mt-3 text-sm font-bold text-amber-800 hover:text-amber-900 min-h-[44px] px-2 -ml-2 rounded-lg hover:bg-amber-50"
        >
          📅 {t('surfaces.wave3.todayAllEvents')} ›
        </button>
      )}
    </Card>
  );
};
