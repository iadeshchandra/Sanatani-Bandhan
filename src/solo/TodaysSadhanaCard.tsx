import React from 'react';
import { Flame, ChevronRight } from 'lucide-react';
import { useSoloStore, todayISO } from './soloStore';
import { useLanguage } from '../context/LanguageContext';

/* TodaysSadhanaCard — the daily hero (Wave 1, Calm pattern). ONE card,
   the SAME slot every day — directly under the home's usual row,
   before everything else in the Personal pillar — so the devotee's
   day always opens at the same place. It carries a single time-aware
   suggestion computed on-device from the local hour, today's japa so
   far, and the active sankalpa if one exists.
 *
 * No streaks, no scores, no guilt: a quiet day reads as a quiet day —
 * the suggestion invites, it never scolds. */

export type DayPart = 'morning' | 'midday' | 'evening' | 'night';

export function dayPartForHour(hour: number): DayPart {
  if (hour >= 4 && hour < 11) return 'morning';
  if (hour >= 11 && hour < 16) return 'midday';
  if (hour >= 16 && hour < 20) return 'evening';
  return 'night';
}

const SUGGESTION_KEY: Record<DayPart, string> = {
  morning: 'surfaces.soloToday.suggestionMorning',
  midday: 'surfaces.soloToday.suggestionMidday',
  evening: 'surfaces.soloToday.suggestionEvening',
  night: 'surfaces.soloToday.suggestionNight',
};

export const TodaysSadhanaCard: React.FC<{ goTab: (t: 'sadhana') => void }> = ({ goTab }) => {
  const { state } = useSoloStore();
  const { t } = useLanguage();
  const today = todayISO();
  const japaToday = state.japa
    .filter((j) => j.date === today)
    .reduce((s, j) => s + j.count, 0);
  const activeSankalpa = state.sankalpa.find((s) => s.active);
  const suggestion = t(SUGGESTION_KEY[dayPartForHour(new Date().getHours())]);

  return (
    <div className="rounded-card bg-white border border-amber-100 shadow-card p-4">
      <div className="flex items-center gap-2.5">
        <span className="w-9 h-9 rounded-xl bg-saffron-500/15 text-saffron-600 flex items-center justify-center shrink-0">
          <Flame className="w-4.5 h-4.5" />
        </span>
        <h3 className="text-sm font-black text-temple-900">{t('surfaces.soloToday.heroTitle')}</h3>
      </div>
      <p className="text-sm text-temple-700 mt-2.5 leading-relaxed">{suggestion}</p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-xs text-temple-600">
        <span className="tnum font-semibold">
          {t('surfaces.soloToday.japaToday').replace('{count}', japaToday.toLocaleString('en-IN'))}
        </span>
        {activeSankalpa && (
          <span className="truncate">
            {t('surfaces.soloToday.sankalpaLine').replace('{text}', activeSankalpa.text)}
          </span>
        )}
      </div>
      <button
        type="button"
        onClick={() => goTab('sadhana')}
        className="mt-3 inline-flex items-center gap-1 text-xs font-black text-saffron-700 hover:text-saffron-800 min-h-[36px] cursor-pointer"
      >
        {t('surfaces.soloToday.openSadhana')}
        <ChevronRight className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
