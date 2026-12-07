/**
 * vivahCeremonyBridge.test.ts — the families-agreed → Samskara One
 * hand-off: a couple's family record, both partners as members, and
 * a Vivaha plan carrying the suite's own checklist. Idempotent: a
 * family never gets two planning records for the same match.
 */

import {
  buildVivahaBridge,
  parseSamskaraState,
  samskaraStorageKey,
} from '../vivahCeremonyBridge';
import { SAMSARA_DEFAULT_CHECKLIST, type SamskaraState } from '../../samskara/types';

const EMPTY: SamskaraState = { families: [], members: [], records: [], ancestors: [], plans: [] };
const A = { name: 'Aarushi Sharma', gotra: 'Bharadwaj', gender: 'FEMALE' };
const B = { name: 'Vikram Singh', gotra: 'Kashyap', gender: 'MALE' };

describe('buildVivahaBridge', () => {
  it('opens a family, two members and a vivaha plan with the traditional checklist', () => {
    const result = buildVivahaBridge(EMPTY, A, B, 'Demo Samaj', 1700000000000);
    expect(result.alreadyExisted).toBe(false);
    expect(result.state.families).toHaveLength(1);
    expect(result.state.families[0].name).toContain('Aarushi Sharma');
    expect(result.state.families[0].name).toContain('Vikram Singh');
    expect(result.state.members).toHaveLength(2);
    expect(result.state.members.map((m) => m.name).sort()).toEqual(['Aarushi Sharma', 'Vikram Singh']);
    const plan = result.state.plans.find((p) => p.id === result.planId)!;
    expect(plan.samskaraId).toBe('vivaha');
    expect(plan.checklist).toHaveLength((SAMSARA_DEFAULT_CHECKLIST.vivaha || []).length);
    expect(plan.checklist.length).toBeGreaterThan(0);
    expect(plan.checklist.every((c) => c.done === false)).toBe(true);
    expect(plan.notes).toContain('Aarushi Sharma + Vikram Singh');
  });

  it('never duplicates a couple’s planning record', () => {
    const first = buildVivahaBridge(EMPTY, A, B, 'Demo Samaj', 1700000000000);
    const second = buildVivahaBridge(first.state, A, B, 'Demo Samaj', 1700000001000);
    expect(second.alreadyExisted).toBe(true);
    expect(second.planId).toBe(first.planId);
    expect(second.state.plans).toHaveLength(1);
    expect(second.state.families).toHaveLength(1);
  });

  it('preserves existing Samskara data untouched', () => {
    const seeded: SamskaraState = {
      ...EMPTY,
      families: [{ id: 'fam_x', name: 'Existing Parivar', createdAt: 1 }],
    };
    const result = buildVivahaBridge(seeded, A, B, undefined, 1700000000000);
    expect(result.state.families).toHaveLength(2);
    expect(result.state.families[0].id).toBe('fam_x');
  });
});

describe('parseSamskaraState / storage key', () => {
  it('tolerates missing and corrupt state', () => {
    expect(parseSamskaraState(null).plans).toHaveLength(0);
    expect(parseSamskaraState('{not json').families).toHaveLength(0);
    expect(parseSamskaraState('{"plans":[{"id":"p1"}]}').plans).toHaveLength(1);
  });
  it('uses the Samskara suite’s own storage key shape', () => {
    expect(samskaraStorageKey('ws-123')).toBe('sb_samskara_ws-123');
  });
});
