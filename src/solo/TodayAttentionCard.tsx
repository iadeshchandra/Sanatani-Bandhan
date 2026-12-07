import React from 'react';
import { Bell, Flame, Sparkles } from 'lucide-react';
import { useSoloStore, todayISO } from './soloStore';
import { useLanguage } from '../context/LanguageContext';

/* TodayAttentionCard — the one-question home (Wave 1, Notion ×
 * Headspace pattern). The Personal home already held every fact; this
 * card is the composition that answers "what needs my attention
 * today?" in one glance: a reminder due today (or the next one
 * coming), and today's sadhana state. Everything is computed on-device
 * from the solo store — the same data the sections below render in
 * full. When nothing is due, the card says so calmly and steps aside:
 * no manufactured urgency, no streaks, no scores. */

export const TodayAttentionCard: React.FC = () => {
  const { state } = useSoloStore();
  const { t } = useLanguage();
  const today = todayISO();

  const dueToday = state.reminders
    .filter((r) => r.date === today)
    .sort((a, b) => a.title.localeCompare(b.title));
  const nextReminder = [...state.reminders]
    .filter((r) => r.date > today)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  const japaToday = state.japa
    .filter((j) => j.date === today)
    .reduce((s, j) => s + j.count, 0);
  const hasSankalpa = state.sankalpa.some((s) => s.active);

  const allClear = dueToday.length === 0 && !nextReminder && japaToday === 0 && !hasSankalpa;

  return (
    <div className="rounded-card bg-white border border-amber-100 shadow-card p-4">
      <div className="flex items-center gap-2.5">
        <span className="w-9 h-9 rounded-xl bg-peacock-500/10 text-peacock-700 flex items-center justify-center shrink-0">
          <Bell className="w-4.5 h-4.5" />
        </span>
        <h3 className="text-sm font-black text-temple-900">{t('surfaces.soloToday.attentionTitle')}</h3>
      </div>

      {allClear ? (
        <p className="flex items-start gap-2 text-sm text-temple-700 mt-2.5 leading-relaxed">
          <Sparkles className="w-4 h-4 text-saffron-500 shrink-0 mt-0.5" />
          {t('surfaces.soloToday.attentionAllClear')}
        </p>
      ) : (
        <ul className="mt-2.5 space-y-2 text-sm text-temple-700">
          {dueToday.map((r) => (
            <li key={r.id} className="flex items-start gap-2">
              <Bell className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                <span className="font-bold text-temple-900">{t('surfaces.soloToday.dueToday')}:</span>{' '}
                {r.title}
              </span>
            </li>
          ))}
          {dueToday.length === 0 && nextReminder && (
            <li className="flex items-start gap-2">
              <Bell className="w-4 h-4 text-temple-400 shrink-0 mt-0.5" />
              <span>
                <span className="font-bold text-temple-900">{t('surfaces.soloToday.nextReminder')}:</span>{' '}
                {nextReminder.title} · {nextReminder.date}
              </span>
            </li>
          )}
          <li className="flex items-start gap-2">
            <Flame className="w-4 h-4 text-saffron-500 shrink-0 mt-0.5" />
            <span>
              {t('surfaces.soloToday.japaToday').replace('{count}', japaToday.toLocaleString('en-IN'))}
              {hasSankalpa ? ` · ${t('surfaces.soloToday.sankalpaActive')}` : ''}
            </span>
          </li>
        </ul>
      )}
    </div>
  );
};
