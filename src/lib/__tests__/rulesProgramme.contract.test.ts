/**
 * Rules Programme (2026-12-07) — the permission-layer contract.
 * =====================================================================
 * What is pinned here, and why:
 *
 * The programme adds the security boundary for six designed features
 * (F1 Ask Purohitji, F2 sadhana mentor shares, F3 group-chat
 * reactions/pins, F4 circle join gates, F5 the orgPages crowdNote,
 * and the Vivah cross-institution pool). The feature UIs are built
 * later ON TOP of these rules, so the rules text is the contract:
 * field lists, who may read/write, and the no-anonymous-writes law
 * are compared against firestore.rules PARSED AS TEXT — the same
 * contract style as the suggestions and events/polls P0 tests — so
 * the permission layer can never silently drift from the designs.
 *
 * The emulator specs (tests/*.spec.ts, CI rules_emulator job) prove
 * behaviour against a live rules engine; this suite pins the text.
 */

import * as fs from 'fs';
import * as path from 'path';
import { ORG_PUBLIC_FIELDS } from '../orgPublic';

const ROOT = path.join(__dirname, '..', '..', '..');
const rules = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf-8');

/** Slice the text of one match block (brace-matched from its marker). */
function block(marker: string): string {
  const start = rules.indexOf(marker);
  if (start < 0) throw new Error(`rules block not found: ${marker}`);
  // scan from AFTER the marker: match markers end in a {param} brace
  const open = rules.indexOf('{', start + marker.length);
  let depth = 0;
  for (let i = open; i < rules.length; i++) {
    if (rules[i] === '{') depth++;
    else if (rules[i] === '}') {
      depth--;
      if (depth === 0) return rules.slice(start, i + 1);
    }
  }
  throw new Error(`unbalanced block: ${marker}`);
}

/** Parse a rules string-list literal: ['a', 'b', ...] near `from`. */
function listAfter(from: number): string[] {
  const open = rules.indexOf('[', from);
  const close = rules.indexOf(']', open);
  return [...rules.slice(open, close).matchAll(/'([^']+)'/g)].map((m) => m[1]);
}

/** The list returned by a rules helper: function NAME() { return [...]; } */
function rulesList(fnName: string): string[] {
  const start = rules.indexOf(`function ${fnName}()`);
  if (start < 0) throw new Error(`rules function ${fnName} not found`);
  return listAfter(rules.indexOf('return', start));
}

/** The field list of the first hasOnly([...]) inside a block of text. */
function hasOnlyIn(text: string): string[] {
  const at = text.indexOf('hasOnly(');
  if (at < 0) throw new Error('hasOnly not found in block');
  const open = text.indexOf('[', at);
  const close = text.indexOf(']', open);
  return [...text.slice(open, close).matchAll(/'([^']+)'/g)].map((m) => m[1]);
}

describe('F1 — purohitSessions mirror the suggestions-board discipline', () => {
  const sess = block('match /purohitSessions/{sessionId}');

  it('the session states are the designed lifecycle', () => {
    expect(rulesList('SESS_STATES')).toEqual([
      'announced',
      'collecting',
      'answered',
      'closed',
    ]);
  });

  it('create is the purohit themselves, a real account, born announced', () => {
    expect(sess).toMatch(/allow create: if isLoggedIn\(\) && !isAnonymous\(\)/);
    expect(sess).toMatch(/loggedUidIs\(tkNewGet\('purohitUid', ''\)\)/);
    expect(sess).toMatch(/tkNewGet\('state', ''\) == 'announced'/);
    expect(hasOnlyIn(sess)).toEqual(
      expect.arrayContaining([
        'purohitUid',
        'purohitName',
        'purohitTier',
        'topic',
        'startsAt',
        'state',
        'createdAt',
        'updatedAt',
      ]),
    );
    expect(hasOnlyIn(sess)).toHaveLength(8);
  });

  it('only the purohit advances the session, through the state list', () => {
    expect(sess).toMatch(/tkDiff\(\['state', 'topic', 'startsAt', 'updatedAt'\]\)/);
    expect(sess).toMatch(/tkNewGet\('state', ''\) in SESS_STATES\(\)/);
  });

  it('questions are public ONLY when answered and not hidden', () => {
    const q = block('match /questions/{questionId}');
    expect(q).toMatch(/tkOldGet\('hidden', false\) == false/);
    expect(q).toMatch(/tkOldGet\('answerText', ''\) != ''/);
    // the asker and the session's purohit always see the question
    expect(q).toMatch(/loggedUidIs\(tkOldGet\('askerUid', ''\)\)/);
    expect(q).toMatch(/loggedUidIs\(sessPurohitUid\(sessionId\)\)/);
  });

  it('asking takes a real account and a question is born unanswered', () => {
    const q = block('match /questions/{questionId}');
    expect(q).toMatch(/allow create: if isLoggedIn\(\) && !isAnonymous\(\)/);
    expect(q).toMatch(/tkNewGet\('answerText', null\) == null/);
    expect(q).toMatch(/tkNewGet\('hidden', true\) == false/);
    expect(hasOnlyIn(q)).toHaveLength(8);
  });

  it('only the session purohit answers, diff-limited to the answer fields', () => {
    const q = block('match /questions/{questionId}');
    expect(q).toMatch(
      /tkDiff\(\['answerText', 'answeredAt', 'hidden', 'updatedAt'\]\)/,
    );
  });
});

describe('F2 — sadhanaShares: devotee-owned, mentor reads while live, mentor writes only blessings', () => {
  const sh = block('match /sadhanaShares/{shareId}');

  it('create is the devotee, a real account, naming a different mentor', () => {
    expect(sh).toMatch(/allow create: if isLoggedIn\(\) && !isAnonymous\(\)/);
    expect(sh).toMatch(/loggedUidIs\(tkNewGet\('devoteeUid', ''\)\)/);
    expect(sh).toMatch(/tkNewGet\('mentorUid', ''\) != tkNewGet\('devoteeUid', ''\)/);
    expect(sh).toMatch(/tkNewGet\('revoked', true\) == false/);
    expect(sh).toMatch(/tkNewGet\('ashirvadNotes', \[\]\)\.size\(\) == 0/);
    expect(hasOnlyIn(sh)).toEqual([
      'devoteeUid',
      'mentorUid',
      'categories',
      'revoked',
      'ashirvadNotes',
      'createdAt',
      'updatedAt',
    ]);
  });

  it('categories are exactly the three sadhana kinds, booleans only', () => {
    const fn = block('function shareCategoriesOk()');
    for (const kind of ['japa', 'vrata', 'sankalpa']) {
      expect(fn).toMatch(new RegExp(`c\\.get\\('${kind}', false\\) is bool`));
    }
  });

  it('the mentor reads only while the share is not revoked', () => {
    expect(sh).toMatch(
      /loggedUidIs\(tkOldGet\('mentorUid', ''\)\)\s*&& tkOldGet\('revoked', false\) == false/,
    );
  });

  it("the mentor's only write appends exactly one note, authored by the mentor", () => {
    const fn = block('function shareNoteAppendOk()');
    expect(fn).toMatch(/tkDiff\(\['ashirvadNotes'\]\)/);
    expect(fn).toMatch(/n\.size\(\) == o\.size\(\) \+ 1/);
    expect(fn).toMatch(/\.get\('byUid', ''\) == authUid\(\)/);
    // and the devotee's own update branch can never touch the notes
    expect(sh).toMatch(/tkDiff\(\['categories', 'revoked', 'updatedAt'\]\)/);
  });
});

describe('F3 — group chats: members may pin/react, messages stay immutable', () => {
  const grp = block('match /chatGroups/{groupId}');

  it('the member update path gains exactly the two kit fields', () => {
    expect(grp).toMatch(/tkDiff\(\['pinnedMessages', 'reactions'\]\)/);
    expect(grp).toMatch(/tkNewGet\('pinnedMessages', \[\]\)\.size\(\) <= 3/);
    expect(grp).toMatch(/tkNewGet\('reactions', \{\}\) is map/);
  });

  it('group messages remain frozen after send', () => {
    const msgs = grp.slice(grp.indexOf('match /messages/{messageId}'));
    expect(msgs).toMatch(/allow update: if false;/);
  });
});

describe('F4 — circle charter/questions + join answers on the member doc', () => {
  const cir = block('match /sangamCircles/{circleId}');

  it('charter and joinQuestions are storable at create and editable by the creator', () => {
    expect(hasOnlyIn(cir)).toEqual(
      expect.arrayContaining(['charter', 'joinQuestions']),
    );
    expect(cir).toMatch(
      /tkDiff\(\['name', 'topic', 'description', 'updatedAt', 'charter', 'joinQuestions'\]\)/,
    );
  });

  it('a joiner creates their own member doc, fields pinned, answers allowed', () => {
    const mem = block('match /sangamCircles/{circleId}/members/{uid}');
    expect(mem).toMatch(/allow create: if isSelf\(uid\)/);
    expect(hasOnlyIn(mem)).toEqual(['uid', 'at', 'joinAnswers']);
    expect(mem).toMatch(/allow update: if false;/);
  });
});

describe('F5 — crowdNote joins the orgPages sync pair', () => {
  it('the rules whitelist carries crowdNote, write permission unchanged', () => {
    const org = block('match /orgPages/{orgId}');
    expect(hasOnlyIn(org)).toContain('crowdNote');
    expect(org).toMatch(/allow create, update: if isSuperAdmin\(\) \|\| \(\s*isOrgTrustee\(orgId\)/);
  });

  it('ORG_PUBLIC_FIELDS carries crowdNote and stays inside the rules list', () => {
    expect(ORG_PUBLIC_FIELDS).toContain('crowdNote');
    const org = block('match /orgPages/{orgId}');
    const rulesFields = hasOnlyIn(org);
    for (const f of ORG_PUBLIC_FIELDS) {
      expect(rulesFields).toContain(f);
    }
  });
});

describe('Vivah pool — display-safe discovery, owner-published, opt-in only', () => {
  const pool = block('match /vivahPool/{profileId}');
  const fields = rulesList('VIVAH_POOL_FIELDS');

  it('the pinned field list can never carry a contact field', () => {
    for (const banned of [
      'phone',
      'email',
      'contact',
      'whatsapp',
      'mobile',
      'address',
      'phoneNumber',
      'emailAddress',
    ]) {
      expect(fields).not.toContain(banned);
    }
    expect(fields).toEqual([
      'uid',
      'profileId',
      'displayName',
      'ageBand',
      'gotra',
      'rashi',
      'nakshatra',
      'locationText',
      'photoUrl',
      'verifiedByOrgId',
      'verifiedByOrgName',
      'sourceWorkspaceId',
      'openToAlliedInstitutions',
      'createdAt',
      'updatedAt',
    ]);
  });

  it('create is the owner, a real account, with the opt-in flag on', () => {
    expect(pool).toMatch(/allow create: if isLoggedIn\(\) && !isAnonymous\(\)/);
    expect(pool).toMatch(/loggedUidIs\(tkNewGet\('uid', ''\)\)/);
    expect(pool).toMatch(/tkNewGet\('profileId', ''\) == profileId/);
    expect(pool).toMatch(/tkNewGet\('openToAlliedInstitutions', false\) == true/);
    expect(pool).toMatch(/reqKeys\(\)\.hasOnly\(VIVAH_POOL_FIELDS\(\)\)/);
  });

  it('discovery reads take a real account and a live opt-in; the owner always reads', () => {
    expect(pool).toMatch(
      /isLoggedIn\(\) && !isAnonymous\(\)\s*&& tkOldGet\('openToAlliedInstitutions', false\) == true/,
    );
    expect(pool).toMatch(/loggedUidIs\(tkOldGet\('uid', ''\)\)/);
  });

  it('update pins the owner identity and the profile anchor', () => {
    expect(pool).toMatch(/tkNewGet\('uid', ''\) == tkOldGet\('uid', ''\)/);
    expect(pool).toMatch(/tkNewGet\('profileId', ''\) == profileId/);
  });
});

describe('programme-wide law — no new block grants anonymous writes', () => {
  it('every new collection create carries the !isAnonymous() guard', () => {
    for (const marker of [
      'match /purohitSessions/{sessionId}',
      'match /sadhanaShares/{shareId}',
      'match /vivahPool/{profileId}',
    ]) {
      expect(block(marker)).toMatch(
        /allow create: if isLoggedIn\(\) && !isAnonymous\(\)/,
      );
    }
  });
});
