/**
 * ProfileCompletenessCard — Account Integrity Phase 1.
 * =====================================================================
 * The calm "Complete your profile — n of N" card on the Profile tab.
 * It scores ONLY the essential fields (lib/profileCompleteness): the
 * name on the member pass, a dialable phone, gotra for sankalp, and
 * one reachable family-circle number for SOS. Each missing field is a
 * single chip that takes the devotee straight to the EXISTING editor
 * for that field — the Personal details form on this same tab, or the
 * Family Circle sheet in the Safety section below. No duplicate
 * editors, no streaks, no score-keeping: at N of N the card simply
 * retires itself.
 *
 * Visibility law: a REAL (non-anonymous) session only. Demo sessions
 * run on anonymous Firebase users with a device-local sample profile
 * (F3) — nagging a sample identity to "complete itself" would be a
 * lie, so the card never renders for them (the useDemoStarter gate:
 * firebaseUser present AND !firebaseUser.isAnonymous), nor while the
 * profile is still the provisional placeholder.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { Card } from './ui';
import { useSolo } from './SoloContext';
import { useAuthWorkspace } from '../context/AuthWorkspaceContext';
import { useLanguage } from '../context/LanguageContext';
import { loadEmergencyContacts } from '../crisis/sosService';
import type { EmergencyContact } from '../crisis/types';
import {
  computeProfileCompleteness,
  type ProfileCompletenessFieldKey,
} from '../lib/profileCompleteness';
import { isProvisionalProfile } from './soloSession';

/** The Family Circle sheet (SafetySection, same tab) listens for this. */
export const OPEN_FAMILY_CIRCLE_EVENT = 'sb:open-family-circle';
/** SafetySection dispatches this when its sheets close (circle may have changed). */
export const EMERGENCY_CONTACTS_CHANGED_EVENT = 'sb:emergency-contacts-changed';

/** Element ids of the existing Personal-details inputs the chips target. */
export const profileFieldElementId = (key: ProfileCompletenessFieldKey) =>
  `profile-field-${key}`;

export const ProfileCompletenessCard: React.FC = () => {
  const { profile, loading } = useSolo();
  const { firebaseUser } = useAuthWorkspace();
  const { t } = useLanguage();
  const [contacts, setContacts] = useState<EmergencyContact[] | null>(null);

  const uid = firebaseUser?.uid || '';
  const isRealSession = !!firebaseUser && !firebaseUser.isAnonymous;

  const refreshContacts = useCallback(() => {
    if (!isRealSession || !uid) return;
    loadEmergencyContacts(uid)
      .then((list) => setContacts(list))
      .catch(() => setContacts((prev) => prev ?? []));
  }, [isRealSession, uid]);

  useEffect(() => {
    refreshContacts();
  }, [refreshContacts]);

  // The circle is edited in the Safety section's sheet, on this same
  // tab — when that sheet closes it announces the change, so the card
  // recounts instead of going stale.
  useEffect(() => {
    const onChanged = () => refreshContacts();
    window.addEventListener(EMERGENCY_CONTACTS_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(EMERGENCY_CONTACTS_CHANGED_EVENT, onChanged);
  }, [refreshContacts]);

  // Never for anonymous/demo sessions, never for the provisional
  // placeholder, never while the real data is still arriving.
  if (!isRealSession || loading || !profile || isProvisionalProfile(profile) || contacts === null) {
    return null;
  }

  const result = computeProfileCompleteness({
    displayName: profile.displayName,
    phone: profile.phone,
    gotra: profile.gotra,
    emergencyContacts: contacts,
  });

  // N of N — the card retires itself, quietly and for good.
  if (result.complete) return null;

  const goToField = (key: ProfileCompletenessFieldKey) => {
    if (key === 'emergencyContact') {
      // The editor is the Family Circle sheet in the Safety section
      // below; it opens on this event. Scroll there as well, so the
      // devotee lands at the Safety card even if the sheet is slow.
      window.dispatchEvent(new CustomEvent(OPEN_FAMILY_CIRCLE_EVENT));
      document
        .getElementById('profile-safety-section')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    const el = document.getElementById(profileFieldElementId(key));
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      window.setTimeout(() => {
        if (el instanceof HTMLElement) el.focus({ preventScroll: true });
      }, 350);
    }
  };

  const pct = Math.round((result.done / result.total) * 100);

  return (
    <Card className="!border-amber-200 bg-gradient-to-br from-amber-50/80 to-white">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-extrabold text-stone-900">
          🪔 {t('surfaces.profileComplete.title')}
        </h3>
        <span className="shrink-0 rounded-full bg-amber-600 px-3 py-1 text-xs font-black text-white">
          {t('surfaces.profileComplete.progress')
            .replace('{done}', String(result.done))
            .replace('{total}', String(result.total))}
        </span>
      </div>
      <div
        className="mt-3 h-2 overflow-hidden rounded-full bg-amber-100"
        role="progressbar"
        aria-valuenow={result.done}
        aria-valuemin={0}
        aria-valuemax={result.total}
      >
        <div
          className="h-full rounded-full bg-amber-500 transition-all duration-500"
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="mt-3 text-sm leading-relaxed text-stone-600">
        {t('surfaces.profileComplete.intro')}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {result.missing.map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => goToField(key)}
            className="flex min-h-[44px] items-center gap-1.5 rounded-full border border-amber-300 bg-white px-4 py-2 text-sm font-bold text-amber-800 shadow-sm transition-colors hover:bg-amber-100"
          >
            {t(`surfaces.profileComplete.field_${key}`)}
            <span className="text-amber-600">{t('surfaces.profileComplete.add')}</span>
            <ChevronRight className="h-4 w-4 text-amber-500" aria-hidden />
          </button>
        ))}
      </div>
    </Card>
  );
};
