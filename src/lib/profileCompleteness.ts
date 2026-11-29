/**
 * profileCompleteness.ts — Account Integrity Phase 1 (profile completeness).
 * =====================================================================
 * A pure checklist over the ESSENTIAL fields of the personal profile —
 * the few details that genuinely serve the member pass, an SOS, and org
 * membership. Nothing else is scored: no streaks, no points, no guilt —
 * the card this feeds simply retires itself when the list is complete.
 *
 * The audit behind the field set (builder record, account-integrity
 * NOTES.md): the personal profile is `sanataniProfiles/{uid}`
 * (SanataniProfile, src/solo/types.ts) with gotra in its owner-only
 * private subdoc, merged back on read; the personal SOS family circle
 * lives at `emergencyContacts/{uid}` (src/crisis/sosService.ts). Two
 * fields the org devotee record carries — kuladevata and bloodGroup —
 * have NO field and NO editor on the personal profile today, so they
 * are honestly absent here rather than scored against a store the
 * devotee cannot reach from their Profile.
 *
 * Pure and framework-free: callers pass plain data (the SanataniProfile
 * shape is structurally compatible) and get counts + the missing keys
 * in canonical field order.
 */

/** The essential fields, in the order the card presents them. */
export const PROFILE_COMPLETENESS_FIELDS = [
  'displayName',
  'phone',
  'gotra',
  'emergencyContact',
] as const;

export type ProfileCompletenessFieldKey = (typeof PROFILE_COMPLETENESS_FIELDS)[number];

/** One saved family-circle contact (structural — EmergencyContact fits). */
export interface ProfileCompletenessContact {
  name?: string | null;
  phone?: string | null;
}

/**
 * The plain-data view the checklist reads. `SanataniProfile` satisfies
 * the first three fields structurally; the family circle is passed in
 * separately because it lives in its own store.
 */
export interface ProfileCompletenessInput {
  displayName?: string | null;
  phone?: string | null;
  gotra?: string | null;
  emergencyContacts?: readonly ProfileCompletenessContact[] | null;
}

export interface ProfileCompleteness {
  /** Essential fields present. */
  done: number;
  /** Essential fields in total — always PROFILE_COMPLETENESS_FIELDS.length. */
  total: number;
  /** Missing field keys, in canonical (PROFILE_COMPLETENESS_FIELDS) order. */
  missing: ProfileCompletenessFieldKey[];
  /** True when nothing is missing — the card hides itself. */
  complete: boolean;
}

const hasText = (v: string | null | undefined): boolean =>
  typeof v === 'string' && v.trim().length > 0;

/**
 * A phone counts when it is dialable: at least 7 digits once formatting
 * is stripped. Signup and the Profile form store the number as raw free
 * text (no E.164 normalisation on those paths), so a stricter bar would
 * mark honest numbers missing; fewer than 7 digits is not a reachable
 * number in any region the app serves.
 */
const hasDialablePhone = (v: string | null | undefined): boolean =>
  typeof v === 'string' && v.replace(/\D/g, '').length >= 7;

const FIELD_CHECKS: Record<ProfileCompletenessFieldKey, (input: ProfileCompletenessInput) => boolean> = {
  displayName: (i) => hasText(i.displayName),
  phone: (i) => hasDialablePhone(i.phone),
  gotra: (i) => hasText(i.gotra),
  // The phone is what an SOS actually dials — one reachable number in
  // the family circle completes this field.
  emergencyContact: (i) =>
    Array.isArray(i.emergencyContacts) && i.emergencyContacts.some((c) => !!c && hasDialablePhone(c.phone)),
};

/** Compute the completeness checklist for a personal profile. */
export function computeProfileCompleteness(
  input: ProfileCompletenessInput | null | undefined,
): ProfileCompleteness {
  const safe: ProfileCompletenessInput = input ?? {};
  const missing = PROFILE_COMPLETENESS_FIELDS.filter((key) => !FIELD_CHECKS[key](safe));
  const total = PROFILE_COMPLETENESS_FIELDS.length;
  return {
    done: total - missing.length,
    total,
    missing,
    complete: missing.length === 0,
  };
}
