/**
 * vivahBiodataPdf.test.ts — the shareable biodata respects the SAME
 * masking law as the screen: nothing masked becomes unmasked in an
 * export. Also pins the Bengali biodata order (gotra, rashi, gan,
 * nakshatra among the first facts).
 */

import { buildBiodataContent } from '../vivahBiodataPdf';
import type { VivahProfileLike } from '../vivahUpgrade';

const profile: VivahProfileLike = {
  uid: 'p1', name: 'Aarushi Sharma', gender: 'FEMALE', dob: '1995-04-12',
  gotra: 'Bharadwaj', dosha: 'None', profession: 'Software Engineer',
  education: 'B.Tech', location: 'Bangalore', bio: 'Family of teachers.',
  nakshatra: 'Rohini', rashi: 'Vrishabha',
  fragments: { practice: 'Morning japa.' },
  verifications: [
    { kind: 'gotra', byUid: 's1', byName: 'Ramesh Chandra', institution: 'Demo Samaj', at: 1 },
  ],
  endorsements: [
    { uid: 'e1', name: 'Kamala Devi', note: 'A warm household.', status: 'APPROVED', at: 1 },
    { uid: 'e2', name: 'Pending Person', note: 'Not yet.', status: 'PENDING', at: 1 },
  ],
};

describe('buildBiodataContent', () => {
  it('unrevealed export masks exactly like the screen', () => {
    const content = buildBiodataContent(profile, { revealed: false, hiddenLabel: 'Hidden until connected' });
    const values = content.lines.map((l) => l.value).join(' | ');
    expect(values).toContain('A********');
    expect(values).not.toContain('Aarushi Sharma');
    expect(values).not.toContain('Software Engineer');
    expect(values).not.toContain('Bangalore');
    // Gotra is public discovery data — it stays, as on screen.
    expect(values).toContain('Bharadwaj');
  });

  it('revealed export carries the real fields, badges and approved endorsements only', () => {
    const content = buildBiodataContent(profile, { revealed: true, institutionName: 'Demo Samaj' });
    const values = content.lines.map((l) => l.value).join(' | ');
    expect(values).toContain('Aarushi Sharma');
    expect(values).toContain('Software Engineer');
    expect(content.badges.join(' ')).toContain('Demo Samaj');
    expect(content.badges.join(' ')).toContain('Ramesh Chandra');
    expect(content.endorsements.join(' ')).toContain('Kamala Devi');
    expect(content.endorsements.join(' ')).not.toContain('Pending Person');
  });

  it('follows the Bengali biodata order: gotra, rashi, gan, nakshatra', () => {
    const content = buildBiodataContent(profile, { revealed: true });
    const labels = content.lines.map((l) => l.label);
    const gotraAt = labels.findIndex((l) => l === 'Gotra');
    const rashiAt = labels.findIndex((l) => l.startsWith('Rashi'));
    const ganAt = labels.findIndex((l) => l === 'Gan');
    const nakAt = labels.findIndex((l) => l === 'Nakshatra');
    expect(gotraAt).toBeGreaterThan(-1);
    expect(rashiAt).toBe(gotraAt + 1);
    expect(ganAt).toBe(rashiAt + 1);
    expect(nakAt).toBe(ganAt + 1);
    // Gan derived from the nakshatra: Rohini → Manushya.
    expect(content.lines[ganAt].value).toBe('Manushya');
  });
});
