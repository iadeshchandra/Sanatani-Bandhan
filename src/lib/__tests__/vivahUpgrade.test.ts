/**
 * vivahUpgrade.test.ts — the Vivah upgrade's law tests.
 *
 * The Guna Milan expectations are HAND-COMPUTED from the classical
 * Ashtakoota tables (the working is written out in the upgrade
 * NOTES.md) and cross-checked against the app's canonical engine
 * (src/utils/astrology/ashtakoot.ts, whose own suite pins the same
 * pairs). The card adds NO astrology math of its own — these tests
 * prove the card faithfully carries the engine's numbers, degrades
 * honestly, and that the privacy/shield/screening laws hold.
 */

import {
  ageFromDob,
  approvedEndorsements,
  buildGunaMilanCard,
  canInitiateContact,
  hasFragments,
  isClaimableBy,
  isDormant,
  isGuardianManaged,
  isProfileLive,
  maskProfileFor,
  operatorRelation,
  passesMustHaves,
  pendingEndorsements,
  profileFragments,
  reviewStatusOf,
  visibleInBrowse,
  withAttestation,
  withEndorsement,
  withEndorsementStatus,
  type VivahProfileLike,
} from '../vivahUpgrade';

// Birth moments verified against the app's own canonical engine
// (drikPanchang/birthNakshatra, IST): each derives to exactly the
// nakshatra/rashi of the hand-computed pair — so these tests exercise
// the FULL derivation path (birth moment → stars → kootas), not just
// the name tables.
const groomKrittika: VivahProfileLike = {
  uid: 'g1', name: 'Groom One', gender: 'MALE', gotra: 'Bharadwaj',
  dob: '1990-01-07', birthTime: '10:00', dosha: 'None', // → Mesha, Krittika
};
const brideRohini: VivahProfileLike = {
  uid: 'b1', name: 'Bride One', gender: 'FEMALE', gotra: 'Kashyap',
  dob: '1990-01-08', birthTime: '10:00', dosha: 'None', // → Vrishabha, Rohini
};
const bridePushya: VivahProfileLike = {
  uid: 'b2', name: 'Bride Two', gender: 'FEMALE', gotra: 'Vashishtha',
  dob: '1990-01-12', birthTime: '10:00', dosha: 'None', // → Karka, Pushya
};
const brideHasta: VivahProfileLike = {
  uid: 'b3', name: 'Bride Three', gender: 'FEMALE', gotra: 'Atri',
  dob: '1990-01-17', birthTime: '10:00', dosha: 'None', // → Kanya, Hasta
};

describe('Guna Milan card — hand-computed pairs', () => {
  it('Krittika/Mesha groom × Rohini bride = 12/36, itemised', () => {
    const card = buildGunaMilanCard(groomKrittika, brideRohini);
    expect(card.level).toBe('full');
    expect(card.total).toBe(12);
    expect(card.maxTotal).toBe(36);
    const byKey = Object.fromEntries(card.rows.map((r) => [r.key, r.score]));
    // Hand-checked per koota (working in NOTES.md): Varna Kshatriya>
    // Vaishya 1 · Vashya Chatushpada×Chatushpada 2 · Tara both ways
    // clear 3 · Yoni Sheep–Serpent neutral 2 · GrahaMaitri Mars–Venus
    // neutral–neutral 3 · Gana Rakshasa–Manushya 1 · Bhakoot 2/12 → 0
    // · Nadi both Antya → 0.
    expect(byKey).toEqual({
      varna: 1, vashya: 2, tara: 3, yoni: 2,
      grahaMaitri: 3, gana: 1, bhakoot: 0, nadi: 0,
    });
    // Nadi dosha present (both Antya). Bhakoot: Mesha–Vrishabha are
    // 2/12 positions, so the dosha IS present (hence the 0 score) —
    // but Mars–Venus are neutral, not friends, so no cancellation.
    const nadi = card.doshaChecks.find((c) => c.key === 'nadi')!;
    const bhakoot = card.doshaChecks.find((c) => c.key === 'bhakoot')!;
    expect(nadi.present).toBe(true);
    expect(bhakoot.present).toBe(true);
    expect(bhakoot.cancelled).toBe(false);
  });

  it('Krittika groom × Pushya bride = 24.5/36', () => {
    const card = buildGunaMilanCard(groomKrittika, bridePushya);
    expect(card.level).toBe('full');
    expect(card.total).toBe(24.5);
    const byKey = Object.fromEntries(card.rows.map((r) => [r.key, r.score]));
    // Hand-checked: Varna Kshatriya<Brahmin 0 · Vashya Chatushpada–
    // Jalachara 0 · Tara one direction Pratyak 1.5 · Yoni Sheep–Goat
    // (same family) 4 · GrahaMaitri Mars–Moon friend/neutral 4 ·
    // Gana Rakshasa–Deva 0 · Bhakoot 4/10 → 7 · Nadi Antya–Madhya 8.
    expect(byKey).toEqual({
      varna: 0, vashya: 0, tara: 1.5, yoni: 4,
      grahaMaitri: 4, gana: 0, bhakoot: 7, nadi: 8,
    });
  });

  it('Krittika groom × Hasta bride = 16/36', () => {
    const card = buildGunaMilanCard(groomKrittika, brideHasta);
    expect(card.level).toBe('full');
    expect(card.total).toBe(16);
    const byKey = Object.fromEntries(card.rows.map((r) => [r.key, r.score]));
    // Hand-checked: Varna 1 · Vashya Chatushpada–Manava 0 · Tara 3 ·
    // Yoni Sheep–Buffalo friendly 3 · GrahaMaitri Mars–Mercury
    // enemy/neutral 1 · Gana Rakshasa–Deva 0 · Bhakoot 6/8 → 0 ·
    // Nadi Antya–Aadi 8.
    expect(byKey).toEqual({
      varna: 1, vashya: 0, tara: 3, yoni: 3,
      grahaMaitri: 1, gana: 0, bhakoot: 0, nadi: 8,
    });
  });

  it('degrades to the four star kootas (6/21) when only birth stars are known', () => {
    // Hand-computed: Krittika × Rohini → Tara 3, Yoni 2 (Sheep–Serpent
    // neutral), Gana 1 (Rakshasa–Manushya), Nadi 0 (both Antya).
    const card = buildGunaMilanCard(
      { uid: 'g', gender: 'MALE', nakshatra: 'Krittika' },
      { uid: 'b', gender: 'FEMALE', nakshatra: 'Rohini' }
    );
    expect(card.level).toBe('stars');
    expect(card.total).toBe(6);
    expect(card.maxTotal).toBe(21);
    expect(card.rows.map((r) => r.key)).toEqual(['tara', 'yoni', 'gana', 'nadi']);
    const byKey = Object.fromEntries(card.rows.map((r) => [r.key, r.score]));
    expect(byKey).toEqual({ tara: 3, yoni: 2, gana: 1, nadi: 0 });
  });

  it('shows no number at all when a birth star is unknown', () => {
    const card = buildGunaMilanCard(
      { uid: 'g', gender: 'MALE', nakshatra: 'Krittika' },
      { uid: 'b', gender: 'FEMALE' }
    );
    expect(card.level).toBe('none');
    expect(card.total).toBeNull();
    expect(card.rows).toHaveLength(0);
  });

  it('notes the Bhakoot cancellation beside the score, never inside it', () => {
    // Simha (Sun) × Dhanu (Jupiter): 5/9 positions → Bhakoot dosha,
    // but Sun and Jupiter are friends — the classical cancellation.
    const card = buildGunaMilanCard(
      { uid: 'g', gender: 'MALE', nakshatra: 'Purva Phalguni', rashi: 'Simha', dosha: 'None' },
      { uid: 'b', gender: 'FEMALE', nakshatra: 'Purva Ashadha', rashi: 'Dhanu', dosha: 'None' }
    );
    expect(card.level).toBe('full');
    const bhakootRow = card.rows.find((r) => r.key === 'bhakoot')!;
    expect(bhakootRow.score).toBe(0);
    const bhakoot = card.doshaChecks.find((c) => c.key === 'bhakoot')!;
    expect(bhakoot.present).toBe(true);
    expect(bhakoot.cancelled).toBe(true);
  });

  it('Manglik: both sides declared Manglik cancels; one side does not', () => {
    const both = buildGunaMilanCard(
      { uid: 'g', gender: 'MALE', nakshatra: 'Krittika', rashi: 'Mesha', dosha: 'Manglik' },
      { uid: 'b', gender: 'FEMALE', nakshatra: 'Rohini', rashi: 'Vrishabha', dosha: 'Manglik' }
    );
    const bothCheck = both.doshaChecks.find((c) => c.key === 'manglik')!;
    expect(bothCheck.present).toBe(false);
    expect(bothCheck.cancelled).toBe(true);

    const one = buildGunaMilanCard(
      { uid: 'g', gender: 'MALE', nakshatra: 'Krittika', rashi: 'Mesha', dosha: 'Manglik' },
      { uid: 'b', gender: 'FEMALE', nakshatra: 'Rohini', rashi: 'Vrishabha', dosha: 'None' }
    );
    const oneCheck = one.doshaChecks.find((c) => c.key === 'manglik')!;
    expect(oneCheck.present).toBe(true);
    expect(oneCheck.cancelled).toBe(false);
  });
});

describe('Preferences-as-shield + sagotra silence', () => {
  const now = new Date('2026-01-01T00:00:00Z');
  const viewer: VivahProfileLike = {
    uid: 'v', gotra: 'Bharadwaj', dob: '1996-01-01', dosha: 'None',
    preferences: { mustHave: { minAge: 24, maxAge: 30, locations: ['Pune'], manglikOk: false, educationKeywords: ['MBBS'] } },
  };

  it('sagotra can never initiate, in either direction', () => {
    const same: VivahProfileLike = { uid: 's', gotra: 'bharadwaj', dob: '1998-01-01' };
    expect(canInitiateContact(viewer, same, now)).toBe(false);
    expect(canInitiateContact(same, viewer, now)).toBe(false);
  });

  it('a candidate outside the target must-haves cannot initiate', () => {
    const tooYoung: VivahProfileLike = { uid: 'y', gotra: 'Kashyap', dob: '2004-01-01' };
    expect(passesMustHaves(viewer.preferences, tooYoung, now)).toBe(false);
    expect(canInitiateContact(tooYoung, viewer, now)).toBe(false);
  });

  it('manglik blocked when the family said no; open when they said yes', () => {
    const manglik: VivahProfileLike = { uid: 'm', gotra: 'Kashyap', dob: '1998-06-01', dosha: 'Manglik', location: 'Pune', education: 'MBBS' };
    expect(canInitiateContact(manglik, viewer, now)).toBe(false);
    const open: VivahProfileLike = { ...viewer, preferences: { mustHave: { manglikOk: true } } };
    expect(canInitiateContact({ ...manglik, education: '' }, open, now)).toBe(true);
  });

  it('education keyword and location must-haves are honoured', () => {
    const ok: VivahProfileLike = { uid: 'ok', gotra: 'Kashyap', dob: '1998-06-01', dosha: 'None', location: 'Pune Camp', education: 'MBBS, MD' };
    expect(passesMustHaves(viewer.preferences, ok, now)).toBe(true);
    const wrongCity: VivahProfileLike = { ...ok, uid: 'wc', location: 'Jaipur' };
    expect(passesMustHaves(viewer.preferences, wrongCity, now)).toBe(false);
  });

  it('browse silently excludes sagotra, under-review and closed profiles', () => {
    const sagotra: VivahProfileLike = { uid: 'sg', gotra: 'Bharadwaj', dob: '1998-01-01', reviewStatus: 'APPROVED' };
    const pending: VivahProfileLike = { uid: 'pd', gotra: 'Kashyap', reviewStatus: 'PENDING' };
    const closed: VivahProfileLike = { uid: 'cl', gotra: 'Kashyap', reviewStatus: 'APPROVED', closedAt: 1 };
    const fine: VivahProfileLike = { uid: 'fn', gotra: 'Kashyap', dob: '1998-06-01', dosha: 'None', location: 'Pune', education: 'MBBS', reviewStatus: 'APPROVED' };
    expect(visibleInBrowse(viewer, sagotra, now)).toBe(false);
    expect(visibleInBrowse(viewer, pending, now)).toBe(false);
    expect(visibleInBrowse(viewer, closed, now)).toBe(false);
    expect(visibleInBrowse(viewer, fine, now)).toBe(true);
  });
});

describe('Masking law', () => {
  const p: VivahProfileLike = {
    uid: 'x', name: 'Aarushi Sharma', profession: 'Doctor', location: 'Delhi',
    education: 'MBBS', photoUrl: 'https://example.invalid/p.jpg',
  };
  it('unrevealed masks name, work, place, education and blurs the photo', () => {
    const m = maskProfileFor(p, false, 'Hidden until connected');
    expect(m.name).toBe('A********');
    expect(m.profession).toBe('Hidden until connected');
    expect(m.location).toBe('Hidden until connected');
    expect(m.education).toBe('Hidden until connected');
    expect(m.photoMasked).toBe(true);
  });
  it('revealed (accepted connection) shows the real fields', () => {
    const m = maskProfileFor(p, true, 'Hidden until connected');
    expect(m.name).toBe('Aarushi Sharma');
    expect(m.profession).toBe('Doctor');
    expect(m.photoMasked).toBe(false);
  });
});

describe('Screening, endorsements, attestations', () => {
  it('legacy profiles without reviewStatus are grandfathered live', () => {
    expect(reviewStatusOf({ uid: 'old' })).toBe('APPROVED');
    expect(isProfileLive({ uid: 'old' })).toBe(true);
    expect(isProfileLive({ uid: 'n', reviewStatus: 'PENDING' })).toBe(false);
    expect(isProfileLive({ uid: 'n', reviewStatus: 'APPROVED', closedAt: 5 })).toBe(false);
  });

  it('endorsements are invisible until the desk approves them', () => {
    // withEndorsement/withEndorsementStatus return the new ARRAY —
    // the caller writes it back onto the profile document.
    let p: VivahProfileLike = { uid: 'e1' };
    p = { ...p, endorsements: withEndorsement(p, { uid: 'u1', name: 'Kamala Devi', note: 'Known for years.', status: 'PENDING', at: 1 }) };
    expect(approvedEndorsements(p)).toHaveLength(0);
    expect(pendingEndorsements(p)).toHaveLength(1);
    p = { ...p, endorsements: withEndorsementStatus(p, 'u1', 'APPROVED') };
    expect(approvedEndorsements(p)).toHaveLength(1);
  });

  it('one endorsement per member — re-endorsing updates the note', () => {
    let p: VivahProfileLike = { uid: 'e2' };
    p = { ...p, endorsements: withEndorsement(p, { uid: 'u1', name: 'A', note: 'n1', status: 'APPROVED', at: 1 }) };
    p = { ...p, endorsements: withEndorsement(p, { uid: 'u1', name: 'A', note: 'n2', status: 'APPROVED', at: 2 }) };
    expect(p.endorsements).toHaveLength(1);
    expect(p.endorsements![0].note).toBe('n2');
  });

  it('attestation of the same kind is replaced, not stacked', () => {
    let p: VivahProfileLike = { uid: 'a1' };
    p = { ...p, verifications: withAttestation(p, { kind: 'gotra', byUid: 's1', byName: 'Sevak A', institution: 'Samaj', at: 1 }) };
    p = { ...p, verifications: withAttestation(p, { kind: 'gotra', byUid: 's2', byName: 'Sevak B', institution: 'Samaj', at: 2 }) };
    expect(p.verifications).toHaveLength(1);
    expect(p.verifications![0].byName).toBe('Sevak B');
  });
});

describe('Guardian model', () => {
  const managed: VivahProfileLike = {
    uid: 'guardian-uid', createdFor: 'DAUGHTER',
    managedByUid: 'guardian-uid', managedByName: 'Father Name', candidateUid: 'daughter-uid',
  };
  it('guardian-authored profile reads as guardian-operated', () => {
    expect(isGuardianManaged(managed)).toBe(true);
    expect(operatorRelation(managed, 'guardian-uid')).toBe('guardian');
    expect(operatorRelation(managed, 'daughter-uid')).toBe('candidate');
    expect(operatorRelation(managed, 'someone-else')).toBeNull();
  });
  it('claimable only by the named candidate', () => {
    expect(isClaimableBy(managed, 'daughter-uid')).toBe(true);
    expect(isClaimableBy(managed, 'guardian-uid')).toBe(false);
    expect(isClaimableBy({ uid: 'self' }, 'self')).toBe(false);
  });
});

describe('Fragments + dormancy + age', () => {
  it('fragments list in the family-register order, skipping blanks', () => {
    const p: VivahProfileLike = { uid: 'f', fragments: { values: 'Simple home.', practice: 'Daily japa.' } };
    expect(hasFragments(p)).toBe(true);
    expect(profileFragments(p).map((f) => f.key)).toEqual(['practice', 'values']);
    expect(hasFragments({ uid: 'f2' })).toBe(false);
  });
  it('dormancy is 90 quiet days', () => {
    const now = Date.parse('2026-04-01T00:00:00Z');
    expect(isDormant({ uid: 'd', updatedAt: now - 100 * 86400000 }, now)).toBe(true);
    expect(isDormant({ uid: 'd', updatedAt: now - 10 * 86400000 }, now)).toBe(false);
  });
  it('age derives from dob', () => {
    expect(ageFromDob('2000-06-15', new Date('2026-06-14T00:00:00Z'))).toBe(25);
    expect(ageFromDob('2000-06-15', new Date('2026-06-15T00:00:00Z'))).toBe(26);
    expect(ageFromDob(undefined)).toBeNull();
  });
});
