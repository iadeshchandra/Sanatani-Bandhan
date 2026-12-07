/**
 * vivahCeremonyBridge.ts — the Vivaha hand-off (matrimony report #15).
 * =====================================================================
 * When a Vivah connection is marked "families agreed", the journey
 * should not break: the same workspace's Samskara One suite already
 * hosts the Vivaha ceremony (native for Sangha/Samaj since the
 * owner's 2026-11-22 ceremony-enablement decision). This bridge opens
 * the planning record there.
 *
 * The Samskara store is device-local by its own law ("sacred family
 * data NEVER leaves the device") — localStorage `sb_samskara_<scope>`
 * where scope = workspace id in the org console. The bridge therefore
 * appends to that same device-local state: a family record for the
 * couple, the two partners as members, and a Vivaha CeremonyPlan
 * carrying the suite's traditional checklist. Nothing is sent
 * anywhere; the record waits in Samskara One on this device, and the
 * desk offers navigation to it.
 *
 * The pure builder is unit-tested; the storage wrapper is thin.
 */

import {
  SAMSARA_DEFAULT_CHECKLIST,
  type SamskaraState,
  type Family,
  type FamilyMember,
  type CeremonyPlan,
} from '../samskara/types';

const EMPTY: SamskaraState = { families: [], members: [], records: [], ancestors: [], plans: [] };

/** Same id shape as samskaraStore's uid(). */
const uid = (p: string) =>
  `${p}_${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;

export interface VivahaBridgePartner {
  name: string;
  gotra?: string;
  gender?: string;
}

export interface VivahaBridgeResult {
  state: SamskaraState;
  familyId: string;
  planId: string;
  /** True when an open vivaha plan for this couple already existed —
   *  the bridge never duplicates a family's planning record. */
  alreadyExisted: boolean;
}

/**
 * Append the couple's family + members + vivaha plan to a Samskara
 * state. Idempotent per couple: if a vivaha plan already exists whose
 * notes carry both names (the bridge's own marker), it is returned
 * unchanged instead of duplicated.
 */
export function buildVivahaBridge(
  state: SamskaraState,
  partnerA: VivahaBridgePartner,
  partnerB: VivahaBridgePartner,
  institutionName?: string,
  now: number = Date.now()
): VivahaBridgeResult {
  const marker = `${partnerA.name} + ${partnerB.name}`;
  const existing = state.plans.find(
    (p) => p.samskaraId === 'vivaha' && (p.notes || '').includes(marker)
  );
  if (existing) {
    return { state, familyId: '', planId: existing.id, alreadyExisted: true };
  }

  const family: Family = {
    id: uid('fam'),
    name: `${partnerA.name} – ${partnerB.name} Parivar`,
    gotra: partnerA.gotra || partnerB.gotra || undefined,
    notes: `Formed through a Sanatani Vivah match${institutionName ? ` at ${institutionName}` : ''}. Families have agreed; Vivaha planning opened from the Vivah desk.`,
    createdAt: now,
  };

  const memberA: FamilyMember = {
    id: uid('mem'),
    familyId: family.id,
    name: partnerA.name,
    relation: 'self',
    gender: (partnerA.gender || '').toUpperCase() === 'FEMALE' ? 'female' : 'male',
    isLiving: true,
    gotra: partnerA.gotra || undefined,
    createdAt: now,
  };
  const memberB: FamilyMember = {
    id: uid('mem'),
    familyId: family.id,
    name: partnerB.name,
    relation: 'spouse',
    gender: (partnerB.gender || '').toUpperCase() === 'FEMALE' ? 'female' : (partnerB.gender || '').toUpperCase() === 'MALE' ? 'male' : memberA.gender === 'male' ? 'female' : 'male',
    isLiving: true,
    gotra: partnerB.gotra || undefined,
    createdAt: now,
  };

  const plan: CeremonyPlan = {
    id: uid('plan'),
    memberId: memberA.id,
    samskaraId: 'vivaha',
    checklist: (SAMSARA_DEFAULT_CHECKLIST.vivaha || []).map((text) => ({
      id: uid('ci'),
      text,
      done: false,
    })),
    notes: `Vivaha planning for ${marker}${institutionName ? ` — matched at ${institutionName}` : ''}. Opened from Sanatani Vivah when the families agreed. Confirm the muhurat with the family purohit / jyotishi.`,
    createdAt: now,
  };

  return {
    state: {
      ...state,
      families: [...state.families, family],
      members: [...state.members, memberA, memberB],
      plans: [...state.plans, plan],
    },
    familyId: family.id,
    planId: plan.id,
    alreadyExisted: false,
  };
}

export function samskaraStorageKey(scopeId: string): string {
  return `sb_samskara_${scopeId}`;
}

export function parseSamskaraState(raw: string | null): SamskaraState {
  if (!raw) return { ...EMPTY };
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return { ...EMPTY };
    return { ...EMPTY, ...parsed };
  } catch {
    return { ...EMPTY };
  }
}

/**
 * Open (or find) the Vivaha planning record for a couple in the
 * workspace's Samskara scope on this device. Returns the plan id, or
 * null if device storage is unavailable.
 */
export function openVivahaPlanning(
  workspaceId: string,
  partnerA: VivahaBridgePartner,
  partnerB: VivahaBridgePartner,
  institutionName?: string
): { planId: string; alreadyExisted: boolean } | null {
  try {
    const key = samskaraStorageKey(workspaceId);
    const state = parseSamskaraState(localStorage.getItem(key));
    const result = buildVivahaBridge(state, partnerA, partnerB, institutionName);
    if (!result.alreadyExisted) {
      localStorage.setItem(key, JSON.stringify(result.state));
    }
    return { planId: result.planId, alreadyExisted: result.alreadyExisted };
  } catch {
    return null;
  }
}
