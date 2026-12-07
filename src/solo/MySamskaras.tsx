/**
 * MySamskaras.tsx — personal samskara dates for the tithi-anniversary engine.
 * =====================================================================
 * Save your vivah / annaprason / upanayan tithi; each year, 7 days before
 * the tithi recurs, Ajker Suchana brings a blessing. Stored device-local
 * in the Solo store (exported with backup).
 */
import React, { useMemo, useState } from 'react';
import { Card, T, Btn, Field, inputCls, useLocaleText } from './ui';
import { useSoloStore, uid } from './soloStore';
import { useToast } from '../context/ToastContext';
import { useLanguage } from '../context/LanguageContext';
import { drikTithiAt } from '../lib/drikPanchang';
import { nextTithiAnniversary, type UserSamskara } from '../lib/panjikaIntelligence';

const KINDS: Array<{ id: UserSamskara['kind']; en: string; bn: string; hi: string }> = [
  // WAVE 3 (W3.9): janma — the birth tithi, one's own or a family member's.
  { id: 'janma', en: 'Janma (birth tithi)', bn: 'জন্মতিথি', hi: 'जन्मतिथि' },
  { id: 'vivah', en: 'Vivah (wedding)', bn: 'বিবাহ', hi: 'विवाह' },
  { id: 'annaprason', en: 'Annaprason', bn: 'অন্নপ্রাশন', hi: 'अन्नप्राशन' },
  { id: 'upanayan', en: 'Upanayan', bn: 'উপনয়ন', hi: 'उपनयन' },
  { id: 'namkaran', en: 'Namkaran', bn: 'নামকরণ', hi: 'नामकरण' },
  { id: 'other', en: 'Other samskara', bn: 'অন্য সংস্কার', hi: 'अन्य संस्कार' },
];

const TITHI_NAMES = [
  'Amavasya', 'Pratipada', 'Dwitiya', 'Tritiya', 'Chaturthi', 'Panchami',
  'Shashthi', 'Saptami', 'Ashtami', 'Navami', 'Dashami',
  'Ekadashi', 'Dwadashi', 'Trayodashi', 'Chaturdashi', 'Purnima',
];

/** Drik tithi index 0..29 → display name. */
function tithiName(idx: number): string {
  if (idx === 0) return 'Amavasya';
  if (idx <= 14) return `Shukla ${TITHI_NAMES[idx]}`;
  if (idx === 29) return 'Amavasya';
  return `Krishna ${TITHI_NAMES[idx - 15]}`;
}

function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function tomorrowISO(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const MySamskaras: React.FC = () => {
  const { state, add, remove } = useSoloStore();
  const { showToast } = useToast();
  const { tr } = useLocaleText();
  const { t } = useLanguage();
  const [kind, setKind] = useState<UserSamskara['kind']>('vivah');
  const [label, setLabel] = useState('');
  const [person, setPerson] = useState('');
  const [dateISO, setDateISO] = useState('');

  const list = useMemo(() => {
    const today = todayISO();
    return (state.samskaras || []).map((s) => ({
      s,
      next: nextTithiAnniversary(s, today),
    }));
  }, [state.samskaras]);

  const save = () => {
    if (!dateISO) {
      showToast(tr('solo.samskara.needDate', 'Please pick the samskara date', 'সংস্কারের তারিখ দিন', 'संस्कार की तिथि चुनें'), 'error');
      return;
    }
    let tithiIndex = 1;
    let paksha: 'Shukla' | 'Krishna' = 'Shukla';
    try {
      const t = drikTithiAt(new Date(dateISO + 'T12:00:00'));
      tithiIndex = t.index;
      paksha = t.paksha;
    } catch { /* default kept */ }
    const kindLabel = KINDS.find((k) => k.id === kind);
    add('samskaras', {
      id: uid('samskara'),
      kind,
      tithiIndex,
      paksha,
      label: label.trim() || `${kindLabel?.en || kind}`,
      dateISO,
      ...(person.trim() ? { person: person.trim().slice(0, 60) } : {}),
    } as UserSamskara);
    setLabel('');
    setPerson('');
    setDateISO('');
    showToast(tr('solo.samskara.saved', 'Samskara saved — blessings will find you each year 🌸', 'সংস্কার সংরক্ষিত 🌸', 'संस्कार सहेजा गया 🌸'), 'success');
  };

  return (
    <Card>
      <h3 className="font-extrabold text-stone-900 mb-1">
        🌸 <T k="solo.labels.mySamskaras" />
      </h3>
      <p className="text-xs text-stone-500 mb-3">
        <T k="solo.labels.saveSacredDatesEachYear" />
      </p>

      {list.length > 0 && (
        <ul className="space-y-2 mb-4">
          {list.map(({ s, next }) => (
            <li key={s.id} className="flex items-center justify-between gap-2 rounded-xl border border-amber-100 bg-amber-50/60 px-3 py-2.5">
              <div>
                <div className="text-sm font-bold text-stone-800">
                  {s.label}
                  {s.person && <span className="text-stone-500 font-semibold"> · {s.person}</span>}
                  {/* WAVE 3 (W3.9): the evening-before marker — when the
                      anniversary is tomorrow, the row says so today. */}
                  {next === tomorrowISO() && (
                    <span className="ml-2 inline-block rounded-full bg-amber-600 text-white text-[10px] font-black px-2 py-0.5 align-middle">
                      🌇 {t('surfaces.wave3.tithiTomorrow')}
                    </span>
                  )}
                </div>
                <div className="text-xs text-stone-500">
                  {s.paksha} {tithiName(s.tithiIndex)}
                  {next && <span className="text-amber-700 font-semibold"> · {next}</span>}
                </div>
              </div>
              <button
                type="button"
                onClick={() => remove('samskaras', s.id)}
                className="text-xs font-bold text-rose-600 hover:text-rose-800 min-h-[44px] px-3"
                aria-label="Remove"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
        <Field label={<T k="solo.labels.samskara" />}>
          <select value={kind} onChange={(e) => setKind(e.target.value as UserSamskara['kind'])} className={inputCls}>
            {KINDS.map((k) => (
              <option key={k.id} value={k.id}>{k.en}</option>
            ))}
          </select>
        </Field>
        {/* WAVE 3 (W3.9): whose observance — family tithis belong to a person. */}
        <Field label={t('surfaces.wave3.tithiPersonLabel')}>
          <input value={person} onChange={(e) => setPerson(e.target.value)} placeholder={t('surfaces.wave3.tithiPersonPlaceholder')} className={inputCls} />
        </Field>
        <Field label={<T k="solo.labels.label" />}>
          <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Our wedding" className={inputCls} />
        </Field>
        <Field label={<T k="solo.labels.date" />}>
          <input type="date" value={dateISO} onChange={(e) => setDateISO(e.target.value)} className={inputCls} />
        </Field>
      </div>
      <div className="mt-3">
        <Btn onClick={save}>
          <T k="solo.labels.saveSamskara" />
        </Btn>
      </div>
    </Card>
  );
};
