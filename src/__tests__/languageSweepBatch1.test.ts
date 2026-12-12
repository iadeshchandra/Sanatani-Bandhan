/**
 * languageSweepBatch1.test.ts — LANGUAGE COMPLETION SWEEP Batch 1 pins.
 *
 *  1. REGISTRY UNIFICATION: LanguageSwitcher.tsx must render the canonical
 *     SUPPORTED_LANGUAGES registry from src/i18n/schema.ts — no local
 *     hand-copied language list may return (it had drifted: Sanskrit sat
 *     4th instead of last, fields diverged from the registry shape).
 *
 *  2. SURFACES DICT COMPLETENESS: every surfaces.* key wired in Batch 1
 *     exists with a real authored string in en AND hi AND bn core
 *     fragments (the other seven languages ride the documented fallback
 *     chain — they are never padded with fake translations). The vibe.*
 *     greeting keys likewise live in the runtime fragments now (they
 *     previously existed only in the unimported lang/<code>.ts monoliths).
 *
 *  3. WIRING PRESENCE: every (file, key) pair wired by Batch 1 still
 *     calls t('<key>') / safeTranslate('<key>') in its component — a
 *     hard-coded string must not silently come back.
 *
 *  4. COPILOT LANGUAGE SYNC: the legacy DharmicQueryAssistant follows the
 *     app-wide LanguageContext language (clamped to its en/hi/bn/sa
 *     capability) instead of keeping a private English default.
 */
import * as fs from 'fs';
import * as path from 'path';
import { SUPPORTED_LANGUAGES } from '../i18n/schema';
import { core as enCore } from '../i18n/lang/en/core';
import { core as hiCore } from '../i18n/lang/hi/core';
import { core as bnCore } from '../i18n/lang/bn/core';

const SRC = path.resolve(__dirname, '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');

describe('registry unification', () => {
  it('registry carries the 10 languages with Sanskrit last', () => {
    expect(SUPPORTED_LANGUAGES.map((l) => l.code)).toEqual([
      'en', 'hi', 'bn', 'ta', 'te', 'mr', 'gu', 'kn', 'ml', 'sa',
    ]);
  });
  it('LanguageSwitcher renders the canonical registry, no local list', () => {
    const src = read('components/LanguageSwitcher.tsx');
    expect(src).toContain("from '../i18n/schema'");
    expect(src).toContain('SUPPORTED_LANGUAGES');
    expect(src).not.toMatch(/const\s+LANGUAGES\s*[:=]/);
    expect(src).not.toContain("code: 'sa', label");
  });
});

describe('surfaces + vibe dict completeness (en/hi/bn authored)', () => {
  const surfacesOf = (core: any) => core.surfaces as Record<string, Record<string, string>>;
  it('all three fragments carry identical surfaces key sets, all non-empty', () => {
    const en = surfacesOf(enCore); const hi = surfacesOf(hiCore); const bn = surfacesOf(bnCore);
    const keysOf = (s: typeof en) => Object.keys(s).flatMap((b) => Object.keys(s[b]).map((leaf) => `${b}.${leaf}`)).sort();
    expect(keysOf(hi)).toEqual(keysOf(en));
    expect(keysOf(bn)).toEqual(keysOf(en));
    // 416 through Vibe B3; World-Readiness B4 adds surfaces.notFound (4) +
    // surfaces.orgDirectory (7); Events+Polls P1 adds surfaces.events (47);
    // Clean Dashboard D1 adds 4 surfaces.roleHome keys (expensesToday,
    // yesterdayAmount, awaitingYourDecision, standbyBookingsCount);
    // Clean Dashboard D2 adds 1 surfaces.roleHome key
    // Clean Dashboard D3 adds 1 surfaces.treasury key (thisWeekNet)
    // (collectionsLast7Days — the Week Shape caption)
    // Clean Dashboard D6 adds 17 surfaces.roleHome keys (the Priest +
    // Sevadar Day Bands: nextPuja, standby, devoteesToday,
    // completedCount, allDoneForToday, awaitingConfirmation,
    // expectedToday, myShifts, onTeamRoster, teamToday,
    // sevadarsOnRoster, present, checkedInSoFar, myStatus, notYet,
    // sevaRecorded, checkInBelow)
    // Design Elevation W1 adds 2 surfaces.chrome keys (languageStrip,
    // languageStripChange — the hero-first language strip, audit #3)
    // — parity assertions above unchanged.
    // EVENTS E1 adds 12 surfaces.events keys (the tithi recurrence
    // editor: repeatTithi, tithiDaysLabel, tithiPresetEkadashi,
    // tithiPresetPurnima, tithiPresetAmavasya, tithiPresetPradosh,
    // tithiPresetSankashti, tithiCustomLabel, tithiPakshaShukla,
    // tithiPakshaKrishna, tithiAdd, tithiHint) in all 10 languages.
    // EVENTS E3 adds 40 surfaces.events keys (the SB-EVENT pass card
    // and the festival gate mode: passTitle…passRefreshNote,
    // gateMode…gateNoFestivals) in all 10 languages.
    // EVENTS E2 adds 65 surfaces.events keys (seva passes: booking
    // with the itemised quote, refunds, transfers — ticket… and
    // transfer… key families) in all 10 languages.
    // EVENTS E4 adds 64 surfaces.events keys (the festival debrief
    // pack: debriefTitle…debriefPublishConfirm — funnel, day-wise
    // turnout, pass money kept apart from donations, operations,
    // lessons, print/CSV/public-summary labels) in all 10 languages.
    // EVENTS E5 adds 47 surfaces.events keys (attendee feedback:
    // feedbackPromptTitle…feedbackPublicNote — the checked-in
    // devotee's word-scale prompt, the debrief's feedback panel,
    // moderation + response labels, the threshold-gated public
    // averages) in all 10 languages.
    // EVENTS E6 adds 67 surfaces.events keys (sponsors & stalls
    // register + seva departments: regTitle…deptSummary — the War
    // Room register chrome, the consent-shaped public gratitude
    // line, the department board and its debrief coverage summary)
    // in all 10 languages.
    // EVENTS E7 adds 19 surfaces.events keys (cross-org public event
    // discovery: discoverTitle…discoverLandingCta — the /events page
    // chrome, date-group + filter labels, honest empty states, the
    // passes/debrief markers and the landing-page door) in all 10
    // languages.
    // EVENTS E8 adds 21 surfaces.events keys (outreach packs:
    // sharePanelTitle…shareMsgInvite — the War Room share panel,
    // the wa.me message templates with their reminder when-phrases,
    // the festival page's invite block — and the pass release
    // calendar: releaseOpensOn/releaseNotice/releaseNotYet) in all
    // 10 languages.
    // REAL-WORLD PACK adds 26 surfaces.events keys (the printable
    // gate register: gateRegTitle…gateRegExpected; the Change
    // outreach pack: shareToneChange…shareChangeNoteLabel; sponsor
    // receipts: sponsorReceiptBtn…sponsorReceiptRefNote) in all
    // 10 languages.
    // NEXT-LEVEL A1 adds 7 surfaces.events keys (the subscribable
    // temple calendar: followFestival, followingBtn,
    // yourTemplesTitle, observancesTitle, observanceEvents,
    // observanceEventOne, observancesClear) in all 10 languages.
    // NEXT-LEVEL A2 adds 6 surfaces.events keys (pass persistence:
    // passCalGoogle, passCalIcs, passSaveImage, passImageNote,
    // passImageSaved, passImageFailed) in all 10 languages.
    // NEXT-LEVEL A3 adds 19 surfaces.events keys (forecast v2 —
    // "From your past festivals": forecastTitle…forecastLoading —
    // the War Room forecast card: expected turnout range, basis
    // line, prasad suggestion with its reasoning line, gate
    // staffing hint, the explicit plan-from-forecast tap and its
    // disclosure note, and the honest teaching states for no
    // history / no gate marks / thin history / no bookings yet)
    // in all 10 languages.
    // NEXT-LEVEL A4 adds 20 surfaces.events keys (the live notice
    // board: boardTitle…boardChip — the War Room Live Board panel
    // chrome, the four kind labels, the composer's no-phone-numbers
    // hint, resolve/remove actions, the public "Live at the
    // festival" section with its Reunited badge, and the /events
    // card chip) in all 10 languages.
    // TWO-MODE M1 adds 27 surfaces.twoMode keys (the two-mode
    // switch + Quick Look: personal…tapToOpen — the segmented
    // Personal | Organisation control, the Grow invitation and its
    // four JoinUpgrade doors, the My Organisations strip and the
    // peek sheet with its honest figures note) in all 10 languages.
    // NEXT-LEVEL B1a adds 19 surfaces.events keys (fairness
    // transparency: quotaLeft…fairPublishedOn — the live remaining
    // quota line and its open-count note, the public "How booking
    // went" results block with its no-surge line, and the War Room
    // publish/withdraw chrome) in all 10 languages.
    // NEXT-LEVEL B1b adds 62 surfaces.events keys (the e-dip:
    // dipPanelTitle…dipClaimClosed + fairDipLine — the War Room
    // dip panel: window lines, freeze/run/promote chrome and the
    // checkable-draw honesty note; the devotee dip panel: entry,
    // standing, claim and waiting-list states in plain words;
    // the tier picker's draw line and published aggregates; the
    // fairness summary's dip line) in all 10 languages.
    // POLLS NEXT-LEVEL P1 adds 26 surfaces.events keys (the
    // Decision-grade core: classLabel…concludeOutcomeNote — the
    // poll class + binding labels shown before voting, the ballot
    // secrecy choice, the quorum/pass marks with the frozen-
    // electorate note, the card badges, the recorded verdict
    // lines, and the result certificate) in all 10 languages.
    // POLLS P1 added 26 keys (1046); AUCTION A1 adds 99 surfaces.nilam keys
    // (deskTitle…resultPrint — the Nilam auction & allotment desk) in all
    // 10 languages, taking the pin to 1145.
    // POLLS NEXT-LEVEL P2a adds 27 surfaces.events keys (the member
    // Polls home + the secrecy-safe reminder: memberPollsTitle…
    // pollReminderCloses — the Personal-home entry band and Polls
    // sheet, the member vote card, the WhatsApp reminder pack and
    // its standing lines, and the in-app reminder broadcast copy)
    // in all 10 languages, taking the pin to 1172.
    // SOS + PILLARS (2026-11-24) adds 4 surfaces.pillars keys
    // (personal, social, locations, management — the section headers
    // inside Personal) in all 10 languages, taking the pin to 1176.
    // NOTIFICATION WAVE 3 (2026-11-24) adds 176 surfaces.notify keys
    // (aartiReminderStartingSoonBody…walletTopupRejectedTitle — the
    // Suchana centre's copy migrated from the trilingual warmCopy
    // store: 88 entries x title/body) in all 10 languages, taking
    // the pin to 1352. en/hi/bn authored verbatim from warmCopy;
    // ta/te/mr/gu/kn/ml/sa are labelled drafts (proofread follow-up).
    // NOTIFICATION WAVE 4 (2026-11-24) adds 2 surfaces.notify keys
    // (suchanaPlatformNoticeBody + suchanaPlatformNoticeTitle — the
    // GodMode platform-notice frame) in all 10 languages, taking
    // the pin to 1354. en/hi/bn authored; ta/te/mr/gu/kn/ml/sa are
    // labelled drafts (proofread follow-up).
    // POLLS NEXT-LEVEL P2b (2026-11-24) adds 30 surfaces.events keys
    // (drafts, scheduling, templates + recurrence, the abstain
    // field: tabDrafts…memberPollsAbstained) in all 10 languages,
    // taking the pin to 1384. en/hi/bn authored; ta/te/mr/gu/kn/ml/sa
    // are careful drafts (proofread follow-up).
    // POLLS NEXT-LEVEL P3 adds 39 surfaces.events keys (ranked
    // choice, the 100-points budget poll, time polls with the
    // one-step event, and the read-only "Where we agree" view:
    // pollKindRanked…agreementNone) in all 10 languages, taking
    // the pin to 1423. en/hi/bn authored; ta/te/mr/gu/kn/ml/sa
    // are careful drafts (proofread follow-up).
    // AUCTION A2 (2026-11-24) adds 35 surfaces.nilam keys (the
    // sealed mode: modeTitle...myBidsWithdrawn — the desk's mode
    // choice + opening section and the bidder's own card) in all
    // 10 languages, taking the pin to 1458. (The batch's one
    // org.audit.history key, auctionBidsOpened, rides the org
    // dictionary, not surfaces.) en/hi/bn authored;
    // ta/te/mr/gu/kn/ml/sa are careful drafts (proofread
    // follow-up).
    // AUCTION A3 (2026-11-26) adds 53 surfaces.nilam keys (the
    // live mode: mode_live...regBidderUidHintLive — the desk's
    // live arena + hall entry + EMD chips + the defaulter bar,
    // the stall bridge lines, the live error lines, and the
    // bidder's own live card) in all 10 languages, taking the
    // pin to 1511. en/hi/bn authored; ta/te/mr/gu/kn/ml/sa are
    // careful drafts (proofread follow-up).
    // PILGRIMAGE + MY PASSES (2026-11-26) adds 13 surfaces.passes
    // keys (title…festivalFallback — the Personal home's "My
    // passes" shelf and its Smart Pass sheet) in all 10 languages,
    // taking the pin to 1524. (The batch's 14 surfaces.devoteePortal
    // footprint keys ride the devotee fragment, not this pin.)
    // en/hi/bn authored; ta/te/mr/gu/kn/ml/sa are careful drafts
    // (proofread follow-up).
    // WAVE 2 DATA-GAPS (2026-11-27) adds 4 surfaces.notify keys
    // (walletPayoutReleasedBody/Title +
    // walletPayoutSettlementFailedBody/Title — the G-W2-1 payout
    // settlement alerts) in all 10 languages, taking the pin to
    // 1528. en/hi/bn authored; ta/te/mr/gu/kn/ml/sa are careful
    // drafts (proofread follow-up).
    // ACCOUNT INTEGRITY P1 (2026-11-29) adds 8
    // surfaces.profileComplete keys (title…add — the Profile tab's
    // completeness card over the essential fields), taking the pin
    // to 1536. en/hi/bn authored; the other seven languages ride
    // the house fallback chain (never padded with invented copy).
    // AUDIT BATCH 3 (2026-12-01) raises the slice pin to 2447:
    // +911 core-surfaces leaves (panchangDesk 165 + panchangSolo 7,
    // vivahDesk 82, yatraDesk 93 + yatraCommand 56, tacticalRadar 86,
    // landing +339, institutions +64, godmode 19). This pin now guards
    // ONLY the core-fragment surfaces slice, as it always did; the
    // FULL dictionary (all namespaces, all 10 languages, exact total
    // 7,905 + parity) is guarded by languageCensusBatch3.test.ts.
    // AUDIT BATCH 7 (2026-12-01) raises the slice pin to 2449: +2
    // leaves — surfaces.yatraCommand.ccSampleBanner and
    // surfaces.tacticalRadar.simBanner (the permanent SAMPLE /
    // SIMULATION banners on the two live-mounted simulation
    // surfaces), in all 10 languages. en/hi/bn authored;
    // gu/kn/ml/mr/sa/ta/te are careful drafts (proofread follow-up).
    // ACCOUNT INTEGRITY PHASE 2 (2026-12-02) raises the slice pin
    // to 2462: +13 leaves — the surfaces.phoneRegistry bucket (the
    // profile-save conflict message + the GodMode Phone Registry
    // release tool), in all 10 languages. en/hi/bn authored;
    // gu/kn/ml/mr/sa/ta/te are careful drafts (proofread follow-up).
    // ACCOUNT INTEGRITY PHASE 3 (2026-12-05) raises the slice pin
    // to 2480: +18 leaves — the surfaces.accountLinking bucket (the
    // email-collision linking sheet + the Profile tab's "Ways you
    // sign in" row), in all 10 languages. en/hi/bn authored;
    // gu/kn/ml/mr/sa/ta/te are careful drafts (proofread follow-up).
    // BEST-SYSTEMS WAVE 1 (2026-12-07) raises the slice pin to
    // 2514: +34 leaves — the new surfaces.needsAttention (2),
    // surfaces.common (4), surfaces.soloToday (13),
    // surfaces.panchangNowNext (10) and surfaces.sangam (2) buckets,
    // plus 3 leaves in surfaces.treasury (the sticky totals strip +
    // drill-down), in all 10 languages. en/hi/bn authored;
    // gu/kn/ml/mr/sa/ta/te are careful drafts (proofread follow-up).
    // VIVAH UPGRADE (2026-12-07) raises the slice pin to 2646: +132
    // leaves — the surfaces.vivahUpgrade bucket (the Vivah desk's
    // trust layer: verification badges, endorsements, screening
    // queue, explained Guna Milan card, fragments, guardian role,
    // preferences shield, biodata + ceremony bridge), in all 10
    // languages. en/hi/bn authored; gu/kn/ml/mr/sa/ta/te are careful
    // drafts (proofread follow-up).
    // BEST-SYSTEMS WAVE 2 (2026-12-07) raises the slice pin to
    // 2712: +66 leaves — the surfaces.wave2 bucket (money & booking:
    // cancel-with-reason, the devotee statement, approval stages,
    // the day-ahead card, the slot grid, the availability calendar,
    // pass review + reporting lines, booking steppers, the passes
    // shelf and the top-up review), in all 10 languages. en/hi/bn
    // authored; gu/kn/ml/mr/sa/ta/te are careful drafts (proofread
    // follow-up).
    // BEST-SYSTEMS WAVE 3 (2026-12-07) raises the slice pin to
    // 2786: +74 leaves — the surfaces.wave3 bucket (social structure
    // & family: communities umbrella, group join gate + charter,
    // chat kit, Margdarshan board structure, day-first social home,
    // family book, My Tithi evening-before, discovery saved lists),
    // in all 10 languages. en/hi/bn authored; gu/kn/ml/mr/sa/ta/te
    // are careful drafts (proofread follow-up).
    // RULES-PROGRAMME FEATURES (2026-12-10) raises the slice pin to
    // 2859: +73 leaves — the surfaces.rulesFeatures bucket (Ask
    // Purohitji sessions, sadhana mentor shares, Vivah allied pool),
    // in all 10 languages. en/hi/bn authored; gu/kn/ml/mr/sa/ta/te
    // are careful drafts (proofread follow-up).
    // ACCOUNT INTEGRITY PHASE 4 (2026-12-12) raises the slice pin to
    // 2922: +63 leaves — the surfaces.accountIntegrity bucket
    // (self-service state, unlink, DPDP erasure confirm), in all 10
    // languages. en/hi/bn authored; gu/kn/ml/mr/sa/ta/te are careful
    // drafts (proofread follow-up).
    expect(keysOf(en).length).toBe(2922);
    for (const bucket of Object.keys(en)) {
      for (const leaf of Object.keys(en[bucket])) {
        for (const dict of [en, hi, bn]) {
          expect(typeof dict[bucket][leaf]).toBe('string');
          expect(dict[bucket][leaf].length).toBeGreaterThan(0);
        }
      }
    }
  });
  it('vibe greeting keys live in the runtime fragments', () => {
    for (const core of [enCore, hiCore, bnCore]) {
      const vibe = (core as any).vibe as Record<string, string>;
      // B1's five greeting keys + VIBE B2's ten (Your-usual headings,
      // offline sevak vocabulary, month-Panjika chrome) + VIBE B3's 53
      // (receipt card, mala thread, sevak microcopy, Sandhya chrome) —
      // the pin stays an EXACT set equality, extended to the newly
      // authored truth.
      expect(Object.keys(vibe).sort()).toEqual([
        'allSent', 'beginHere', 'greetAfternoon', 'greetEvening', 'greetMorning',
        'malaBreakHere', 'malaBroken', 'malaChecked', 'malaIntact',
        'malaMoreBeads', 'malaThreadNote', 'nextMonth', 'noFestival',
        'offlineWorking', 'panjikaMonthTitle',
        'prevMonth', 'receiptBlessing', 'receiptClose', 'receiptCopied',
        'receiptDate', 'receiptMode', 'receiptNo', 'receiptOfferedBy',
        'receiptPurpose', 'receiptShare', 'receiptShareLine', 'receiptTithi',
        'receiptTitle', 'receiptView', 'sandhyaAuto', 'sandhyaAutoNote',
        'sandhyaDesc', 'sandhyaOff', 'sandhyaOn', 'sandhyaTitle',
        'savedOnPhone', 'sevakAddStockItem', 'sevakAnnadanamEmptyDesc',
        'sevakAnnadanamEmptyTitle', 'sevakBookingsEmptyDesc',
        'sevakBookingsEmptyTitle', 'sevakFundInflowsDesc',
        'sevakGoshalaEmptyDesc', 'sevakGoshalaEmptyTitle',
        'sevakGoshalaNoMatchDesc', 'sevakGoshalaNoMatchTitle',
        'sevakInventoryEmptyDesc', 'sevakInventoryEmptyTitle',
        'sevakInventoryNoMatchDesc', 'sevakInventoryNoMatchTitle',
        'sevakNewBooking', 'sevakNoMatchDesc', 'sevakNoMatchTitle',
        'sevakPostFirstVoucher', 'sevakSponsorFeast', 'sevakToastAmountFirst',
        'sevakToastPdfFail', 'sevakToastPostFail', 'sevakToastPrintFail',
        'sevakToastSlipPdfFail', 'sevakToastThermalSent', 'sevakTrailEmpty',
        'sevakTrailEmptyTitle', 'sevakTreasuryFirstDesc', 'shubh',
        'shubhMuhurat', 'today',
        'yourUsual',
      ]);
      for (const v of Object.values(vibe)) {
        expect(typeof v).toBe('string');
        expect(v.length).toBeGreaterThan(0);
      }
    }
  });
});

const WIRED: Array<[string, string]> = [
  ["components/account/PersonalAccountDesk.tsx", "devotee.shell.institutionErp"],
  ["components/account/PersonalAccountDesk.tsx", "org.people.devoteeGrid.bloodGroup2"],
  ["components/dashboard/GurukulHome.tsx", "surfaces.gurukulHome.curriculumByVarga"],
  ["components/dashboard/GurukulHome.tsx", "surfaces.gurukulHome.dailyRoutine"],
  ["components/dashboard/GurukulHome.tsx", "surfaces.gurukulHome.eachShishyaSJourney"],
  ["components/dashboard/GurukulHome.tsx", "surfaces.gurukulHome.guruShishyaLineage"],
  ["components/dashboard/GurukulHome.tsx", "surfaces.gurukulHome.memorizationAnd"],
  ["components/dashboard/GurukulHome.tsx", "surfaces.gurukulHome.noShishyaEnrolledYetTheFirst"],
  ["components/dashboard/GurukulHome.tsx", "surfaces.gurukulHome.noUpcomingParvasInTheAlmanac"],
  ["components/dashboard/GurukulHome.tsx", "surfaces.gurukulHome.shishyaDistributionAcrossTheFourVarga"],
  ["components/dashboard/GurukulHome.tsx", "surfaces.gurukulHome.shlokaRecitationTheHeartOfOral"],
  ["components/dashboard/GurukulHome.tsx", "surfaces.gurukulHome.theResidentialSeatOfVedicLearning"],
  ["components/dashboard/GurukulHome.tsx", "surfaces.gurukulHome.theShishyaSDayAsOrdained"],
  ["components/dashboard/GurukulHome.tsx", "surfaces.gurukulHome.upcomingObservances"],
  ["components/dashboard/RoleHome.tsx", "devotee.feed.toastAudioUnsupported"],
  ["components/dashboard/RoleHome.tsx", "org.people.devoteeGrid.quickChanda"],
  ["components/dashboard/RoleHome.tsx", "suites.seva.catalog.taxReceipts.name"],
  ["components/dashboard/RoleHome.tsx", "suites.seva.catalog.treasury.name"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.80gReceiptsPending"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.brahmacharis"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.collectionsThisWeek"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.collectionsToday"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.crisisCommand"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.darshanGateCheckIn"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.dharmicActionHub"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.dharmicAiAssistantOnDeviceAi"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.discoverWorkspaceFeatures"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.donorCare"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.doubleEntryAuditVerified"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.doubleEntryBooks"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.everythingIsSettledNoPendingApprovals"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.fastWorkflowsAmpPassGeneration"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.festivalCalendar"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.fullScheduleAttendance"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.gauSevaUnits"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.ledgerTallyXml"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.logADonationIn2Taps"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.logChandaDakshina"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.markYourAttendanceInTheRoster"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.mySevaToday"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.needsYourAttention"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.netTreasuryFund"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.newSankalpsAppearHereTheMoment"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.nextBooking"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.nextShloka"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.noPujasBookedForToday"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.noShiftsAssignedForToday"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.paymentsPending"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.recentTreasury"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.recitingSacredSanskritShloka"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.recommendedForYourInstitutionEveryDesk"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.reserveSacredSankalp"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.reservedSankalps"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.restWellSevaSchedulesAppearHere"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.sevadarRoster"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.shishyaStudents"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.sosIncidentDesk"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.standbyBookings"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.tallyPrimeExport"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.todaySBooks"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.todaySGateDesk"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.todaySPujas"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.utsavsMuhuratsGatePasses"],
  ["components/dashboard/RoleHome.tsx", "surfaces.roleHome.whatsappSandeshEngine"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.authenticationInternal"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.birthDate"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.bloodGroup"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.bloodGroup2"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.bulkPrintComplete"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.bulkPrintLimitedTo20PassesAtATimeForPerf"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.changeSystemRole"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.couldNotReachTheTempleDatabaseCheckYourC"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.culturalDistinction"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.deleteRecord"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.devoteeStandard"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.directoryCsvExportedSuccessfully"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.donationHistory"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.downloadPass"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.downloadSmartPassPdf"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.editRecord"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.egDiabeticHeartPatientAllergies"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.egKashyapaAvatsara"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.egO"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.egRadheshyamDas"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.emailAddress"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.emergencyPhone"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.emgmedical"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.errorGeneratingPdfPreview"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.failedToCompressAvatarPhoto"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.failedToRegisterDevoteeInDatabase"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.fullNameAndPhoneNumberAreRequired"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.gatePassQr"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.generatingPreview"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.gotraKul"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.gridView"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.idCardValidThru"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.lineageGotra"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.listView"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.loginCredentialsRevoked"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.medicalAlertNotes"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.messageOnWhatsapp"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.newPinGeneratedSuccessfully"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.noActivityRecordedYet"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.noDevoteesToPrint"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.onetimeLoginPairing"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.pairingQr"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.passwordReset"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.pleaseEnterAValidEmailAddress"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.pleaseSignInAsTempleStaffToIssueLoginCod"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.pravaraRishis"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.profilePhotoCompressed300px"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.purohitPriest"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.qrCode"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.receiptNo"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.regenerateCredentials"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.residenceAddress"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.rolesGrantDistinctAppletPermissions"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.selfservicePin"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.sevaTier"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.showTheDevoteeTheOnetimePairingQrFromThe"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.spiritualDikshaName"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.spiritualName"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.standardPasswordResetFlowTriggeredRemote"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.thisEmailAddressIsAlreadyRegisteredInThe"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.totalChanda"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.varnaKul"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.volunteerSevadar"],
  ["components/domain1/DevoteeGrid.tsx", "org.people.devoteeGrid.youCannotDeleteYourOwnAccount"],
  ["components/domain1/DevoteeGrid.tsx", "surfaces.devoteeGrid.alreadyExistsPleaseVerify"],
  ["components/domain1/DevoteeGrid.tsx", "surfaces.devoteeGrid.devoteeCouldNotBeRegisteredThe"],
  ["components/domain1/DevoteeGrid.tsx", "surfaces.devoteeGrid.dynamicGatePass"],
  ["components/domain1/DevoteeGrid.tsx", "surfaces.devoteeGrid.fullLegalName"],
  ["components/domain1/DevoteeGrid.tsx", "surfaces.devoteeGrid.gotra"],
  ["components/domain1/DevoteeGrid.tsx", "surfaces.devoteeGrid.headsUpADevoteeNamed"],
  ["components/domain1/DevoteeGrid.tsx", "surfaces.devoteeGrid.issueAFreshGatePassToken"],
  ["components/domain1/DevoteeGrid.tsx", "surfaces.devoteeGrid.primaryPhone"],
  ["components/domain1/DevoteeGrid.tsx", "surfaces.devoteeGrid.sevaHours"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "org.finance.hundiAudit.authenticateKeyholder1"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "org.finance.hundiAudit.authenticateKeyholder2"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "org.finance.hundiAudit.bothCustodianKeysMustBeAuthenticatedToBr"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "org.finance.hundiAudit.boxIdentifier"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "org.finance.hundiAudit.bullionOrnamentsLodged"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "org.finance.hundiAudit.bullionOrnamentsSwarnaRajat"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "org.finance.hundiAudit.bypassPinUsingKeyholder1FaceidFingerprin"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "org.finance.hundiAudit.bypassPinUsingKeyholder2FaceidFingerprin"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "org.finance.hundiAudit.coinsValue"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "org.finance.hundiAudit.cosignedPostedToGeneralTreasury"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "org.finance.hundiAudit.countPieces"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "org.finance.hundiAudit.denomination"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "org.finance.hundiAudit.denominationTally"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "org.finance.hundiAudit.dualCustodyRequiresTwoDistinctCustodians"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "org.finance.hundiAudit.enter4digitPin"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "org.finance.hundiAudit.enterAnyAuditObservationsSoilNotesNotedO"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "org.finance.hundiAudit.failedToPostHundiTransactionPleaseTryAga"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "org.finance.hundiAudit.foreignCurrenciesInrEquiv"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "org.finance.hundiAudit.foreignCurrenciesUsdgbpeur"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "org.finance.hundiAudit.foreignCurrencyVideshiMudra"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "org.finance.hundiAudit.foreignValue"],
  // AUDIT BATCH 7: the pair for org.finance.hundiAudit.generateRandomSealNo
  // is REMOVED from this pin list — deliberately, not by drift. The leaf
  // titled the dice button that randomly generated a lead-seal serial;
  // Batch 7 removed that button (a custody attestation must carry the
  // serial stamped on the physical seal, typed in — never a generated
  // number), so the desk no longer calls the leaf. The leaf itself stays
  // in the dictionary (Batch 2's key-presence pin still covers it); only
  // the wiring expectation goes, with the feature it wired.
  ["components/domain2/HundiCountingAuditDesk.tsx", "org.finance.hundiAudit.intactUntampered"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "org.finance.hundiAudit.itemizedDenominationBreakdown"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "org.finance.hundiAudit.leadSealSerial"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "org.finance.hundiAudit.leadSealSerialNumber"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "org.finance.hundiAudit.liveCountingSession"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "org.finance.hundiAudit.openShastricStatutoryQuickGuideSopForHun"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "org.finance.hundiAudit.piecesQty"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "org.finance.hundiAudit.pleaseEnterAValid4digitSecurityPinForCus"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "org.finance.hundiAudit.pleaseEnterAValid4digitSecurityPinForCus2"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "org.finance.hundiAudit.pouchSealNoNote"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "org.finance.hundiAudit.proceedToReviewCosign"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "org.finance.hundiAudit.proceedToVerification"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "org.finance.hundiAudit.quickGuideSop"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "org.finance.hundiAudit.reprintAuditVoucher"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "org.finance.hundiAudit.reviewCosign"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "org.finance.hundiAudit.tamperedBroken"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "org.finance.hundiAudit.totalCountIs0PleaseEnterCountedDenominat"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "org.finance.hundiAudit.unlockWithFaceidTouchid"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "org.finance.hundiAudit.valueInr"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "org.finance.hundiAudit.verifiedAgainstBoxDispatchLedger"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "org.finance.hundiAudit.weightGrams"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "surfaces.hundi.cancelCountingAndRelockVaultCounted"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "surfaces.hundi.enterWitnessCustodianSFullName"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "surfaces.hundi.hasBeenPostedAsAVerified"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "surfaces.hundi.leadSealWasReportedCompromisedDocument"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "surfaces.hundi.postingBlockedTransactionQuotaReachedFor"],
  ["components/domain2/HundiCountingAuditDesk.tsx", "surfaces.hundi.signedResolutionEGJointRecount"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.bhoomi.paymentMode"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.annadanamSponsorship"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.attachedPaymentMemoVoucherPhoto"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.auditedDoubleentryCsvDownloaded"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.bankTransferNeftrtgs"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.chandaGeneralDonation"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.demandDraft"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.donormandateSegmentation"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.egUtr123456Chq00123"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.entityDonorPayee"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.errorGeneratingLedgerPdf"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.failedToCompressReceiptImage"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.failedToGeneratePdf"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.failedToSaveVoucherToLedger"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.flowerGarlandSanctumDecor"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.gauSevaNidhi"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.gaushalaFodderPurchases"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.generatingOfficialTreasuryLedgerStatemen"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.groceriesGheeSamagri"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.headsUpAnIdenticalVoucherWasPostedInTheL"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.hundiGolakCollection"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.incomeByTrustFund"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.ledgerHeadFund"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.legalTrustAuditProfessionalFees"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.mandirConstructionCivilWork"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.mandirNirmanFund"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.miscellaneousTempleExpense"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.netCorpus"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.noFundInflowsYet"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.noTreasuryRecordsYet"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.paymentMemo"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.pleaseSelectAValidVoucherDate"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.pleaseSpecifyAValidTransactionAmount"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.poojaDakshina"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.prasadamAnnadanamKitchenExpenses"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.print80mmCounterVoucher"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.printError"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.searchByVoucherIdCategoryDonorVendorCust"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.specificPurposeForCaAuditTrailAndTallyNa"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.staffPriestPurohitHonorarium"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.startDateIsAfterTheEndDateTheDateFilterI"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.tallyPrimeColumnarCsvExportedForChartere"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.thermalVoucherSlipDispatched"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.totalInflow"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.treasuryFlowAnalytics"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.treasuryStatementPdfDownloadedSuccessful"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.utilitiesElectricityTempleWater"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.viewAttachedPaymentMemo"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.voucherDateCannotBeInTheFuture"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.voucherNotRecordedTransactionQuotaReache"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.voucherReceiptMemoCompressedAndAttached"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "org.finance.treasury.voucherRefId"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "surfaces.treasury.allLedgerHeads"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "surfaces.treasury.bahiKhataSeva"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "surfaces.treasury.onlyTrusteesCanAdoptNewDesks"],
  ["components/domain2/TreasuryLedgerDesk.tsx", "surfaces.treasury.startDateIsAfterEndDate"],
  ["components/domain2/VahanFleetDesk.tsx", "org.finance.bhoomi.paymentMode"],
  ["components/domain3/PurohitPortalUnified.tsx", "org.people.guestManager.ashramKutirStay"],
  ["components/domain3/PurohitPortalUnified.tsx", "purohit.verification.specializations"],
  ["components/domain3/PurohitPortalUnified.tsx", "ritual.pooja.dateSlot"],
  ["components/domain4/AshramGoshalaGurukulDesk.tsx", "org.people.guestManager.cityState"],
  ["components/domain4/AshramGoshalaGurukulDesk.tsx", "ritual.common.nameRequired"],
  ["components/domain4/SmartBhandarProcurementDesk.tsx", "org.people.federation.printVoucher"],
  ["components/domain5/DevoteeAccountPortal.tsx", "org.finance.bhoomi.paymentMode"],
  ["components/domain5/DevoteeAccountPortal.tsx", "org.people.devoteeGrid.bloodGroup2"],
  ["components/domain5/DevoteeAccountPortal.tsx", "org.people.devoteeGrid.emergencyPhone"],
  ["components/domain5/DevoteeAccountPortal.tsx", "org.people.devoteeGrid.spiritualDikshaName"],
  ["components/domain5/DevoteeAccountPortal.tsx", "ritual.pooja.sankalpSlip"],
  ["components/domain6/FamilyRootsMatrimonyDesk.tsx", "devotee.vivah.disclaimerTitle"],
  ["components/domain6/FamilyRootsMatrimonyDesk.tsx", "org.people.devoteeGrid.bloodGroup"],
  ["components/domain6/FamilyRootsMatrimonyDesk.tsx", "org.people.devoteeGrid.bloodGroup2"],
  ["components/domain6/FamilyRootsMatrimonyDesk.tsx", "org.people.devoteeGrid.pravaraRishis"],
  ["components/domain6/FamilyRootsMatrimonyDesk.tsx", "ritual.shradh.ancestorName"],
  ["components/domain6/FamilyRootsMatrimonyDesk.tsx", "ritual.shradh.relationship"],
  ["components/public/AuthDoors.tsx", "surfaces.chrome.chooseHowToEnter"],
  ["components/public/DemoBanner.tsx", "suites.goshala.report.resetb"],
  ["components/public/DemoBanner.tsx", "surfaces.demo.autoDeletesIn24h"],
  ["components/public/DemoBanner.tsx", "surfaces.demo.createFreeAccount"],
  ["components/public/DemoBanner.tsx", "surfaces.demo.demoSandboxStatus"],
  ["components/public/DemoBanner.tsx", "surfaces.demo.exitDemo"],
  ["components/public/DemoBanner.tsx", "surfaces.demo.exitTheDemoSandboxAndReturn"],
  // F3 (Test #3 finding #8): the pair for
  // "surfaces.demo.exitTheDemoSandboxYouWill" is removed — that key
  // was the Exit button's window.confirm() prompt, and the confirm
  // gate itself was removed (native confirms are suppressed in
  // embedded browsers, which is what made Exit dead). The dictionary
  // leaf remains; nothing calls it now.
  ["components/public/DemoBanner.tsx", "surfaces.demo.exploringDemo"],
  ["components/public/DemoBanner.tsx", "surfaces.demo.joinFree"],
  ["components/public/DemoBanner.tsx", "surfaces.demo.resetTheDemoWorkspaceYourCreated"],
  ["components/public/DemoBanner.tsx", "surfaces.demo.youReSignedInExploringDemo"],
  ["components/public/DemoTour.tsx", "guide.skip"],
  ["components/public/DemoTour.tsx", "surfaces.demo.demoTour"],
  ["components/public/DemoUpsellModal.tsx", "surfaces.demo.everythingYouCreatedComesWithYou"],
  ["components/public/HelpSupport.tsx", "surfaces.help.1HourResponseTime247"],
  ["components/public/HelpSupport.tsx", "surfaces.help.24HourResponseTime"],
  ["components/public/HelpSupport.tsx", "surfaces.help.4HourResponseTimeDuringBusiness"],
  ["components/public/HelpSupport.tsx", "surfaces.help.aDeepDiveIntoTheDouble"],
  ["components/public/HelpSupport.tsx", "surfaces.help.accessToPoojaBookingsSankalpDetails"],
  ["components/public/HelpSupport.tsx", "surfaces.help.aes256Encryption"],
  ["components/public/HelpSupport.tsx", "surfaces.help.allSensitiveFieldsPanContactInfo"],
  ["components/public/HelpSupport.tsx", "surfaces.help.andSelectDonationChanda"],
  ["components/public/HelpSupport.tsx", "surfaces.help.assignTheseRolesInThe"],
  ["components/public/HelpSupport.tsx", "surfaces.help.auditLogs"],
  ["components/public/HelpSupport.tsx", "surfaces.help.bulkImport"],
  ["components/public/HelpSupport.tsx", "surfaces.help.callingHundredsOfDevoteesIsExhausting"],
  ["components/public/HelpSupport.tsx", "surfaces.help.canGenerate80gReceiptsAndView"],
  ["components/public/HelpSupport.tsx", "surfaces.help.clickOnThe"],
  ["components/public/HelpSupport.tsx", "surfaces.help.clickSendMessagesAreDispatchedIndividually"],
  ["components/public/HelpSupport.tsx", "surfaces.help.criticalIssuesP0"],
  ["components/public/HelpSupport.tsx", "surfaces.help.dataIsolation"],
  ["components/public/HelpSupport.tsx", "surfaces.help.describeYourIssueInDetailAnd"],
  ["components/public/HelpSupport.tsx", "surfaces.help.deskFromYourDashboard"],
  ["components/public/HelpSupport.tsx", "surfaces.help.downloadTheStandardCsvTemplate"],
  ["components/public/HelpSupport.tsx", "surfaces.help.encounteredAnIssueOurEngineeringTeam"],
  ["components/public/HelpSupport.tsx", "surfaces.help.ensureYouAreLoggedInWith"],
  ["components/public/HelpSupport.tsx", "surfaces.help.enterTheAmountAndClickSave"],
  ["components/public/HelpSupport.tsx", "surfaces.help.everyActionTakenByAnyAdmin"],
  ["components/public/HelpSupport.tsx", "surfaces.help.fillInTheDetailsNamePhone"],
  ["components/public/HelpSupport.tsx", "surfaces.help.fullAccessToTreasuryMasterSettings"],
  ["components/public/HelpSupport.tsx", "surfaces.help.generalInquiriesP2"],
  ["components/public/HelpSupport.tsx", "surfaces.help.goToThe"],
  ["components/public/HelpSupport.tsx", "surfaces.help.highPriorityP1"],
  ["components/public/HelpSupport.tsx", "surfaces.help.howCanWeHelpYouToday"],
  ["components/public/HelpSupport.tsx", "surfaces.help.howItWorks"],
  ["components/public/HelpSupport.tsx", "surfaces.help.iconInTheBottomRightCorner"],
  ["components/public/HelpSupport.tsx", "surfaces.help.isUpdatedInTheirCrmProfile"],
  ["components/public/HelpSupport.tsx", "surfaces.help.issuing80gCompliantTaxReceiptsIs"],
  ["components/public/HelpSupport.tsx", "surfaces.help.learnHowToConfigureYourPuja"],
  ["components/public/HelpSupport.tsx", "surfaces.help.limitedToScanningQrPassesAnd"],
  ["components/public/HelpSupport.tsx", "surfaces.help.masterSettingsGtSupportTickets"],
  ["components/public/HelpSupport.tsx", "surfaces.help.migratingFromPaperKhatasOrLegacy"],
  ["components/public/HelpSupport.tsx", "surfaces.help.navigateTo"],
  ["components/public/HelpSupport.tsx", "surfaces.help.navigateToThe"],
  ["components/public/HelpSupport.tsx", "surfaces.help.newEntry"],
  ["components/public/HelpSupport.tsx", "surfaces.help.onceYourDeviceDetectsAnActive"],
  ["components/public/HelpSupport.tsx", "surfaces.help.openNewTicket"],
  ["components/public/HelpSupport.tsx", "surfaces.help.openThe"],
  ["components/public/HelpSupport.tsx", "surfaces.help.ourEngineeringAndSupportTeamIs"],
  ["components/public/HelpSupport.tsx", "surfaces.help.ourPlatformAutomaticallyAdaptsItsTerminology"],
  ["components/public/HelpSupport.tsx", "surfaces.help.panNumber"],
  ["components/public/HelpSupport.tsx", "surfaces.help.proTipIfYouHaveThe"],
  ["components/public/HelpSupport.tsx", "surfaces.help.searchForArticlesGuidesOrFeatures"],
  ["components/public/HelpSupport.tsx", "surfaces.help.selectTheDevoteeEnsureTheir"],
  ["components/public/HelpSupport.tsx", "surfaces.help.selectYourAudienceEGAll"],
  ["components/public/HelpSupport.tsx", "surfaces.help.stillNeedHelp"],
  ["components/public/HelpSupport.tsx", "surfaces.help.templeFestivalsGetCrowdedAndInternet"],
  ["components/public/HelpSupport.tsx", "surfaces.help.toViewAListOfAll"],
  ["components/public/HelpSupport.tsx", "surfaces.help.treasuryLedger"],
  ["components/public/HelpSupport.tsx", "surfaces.help.typeYourMessageOrSelectA"],
  ["components/public/HelpSupport.tsx", "surfaces.help.uploadTheFileOurSystemAutomatically"],
  ["components/public/HelpSupport.tsx", "surfaces.help.userRoles"],
  ["components/public/HelpSupport.tsx", "surfaces.help.videoPlayerPlaceholder"],
  ["components/public/HelpSupport.tsx", "surfaces.help.watchThisComprehensive5MinuteVideo"],
  ["components/public/HelpSupport.tsx", "surfaces.help.whatsappBroadcaster"],
  ["components/public/HelpSupport.tsx", "surfaces.help.workspaceSelector"],
  ["components/public/HelpSupport.tsx", "surfaces.help.youCanTrackTheProgressOf"],
  ["components/public/HelpSupport.tsx", "surfaces.help.yourDevoteeDataIsYourMost"],
  ["components/public/HelpSupport.tsx", "surfaces.help.yourWorkspaceDataIsCryptographicallyIsolated"],
  ["components/public/PrivacyPolicy.tsx", "surfaces.privacy.1IntroductionAndCorePhilosophy"],
  ["components/public/PrivacyPolicy.tsx", "surfaces.privacy.2InformationWeCollect"],
  ["components/public/PrivacyPolicy.tsx", "surfaces.privacy.3DataIsolationAndStorage"],
  ["components/public/PrivacyPolicy.tsx", "surfaces.privacy.4ThirdPartySharing"],
  ["components/public/PrivacyPolicy.tsx", "surfaces.privacy.5YourRightsAndControl"],
  ["components/public/PrivacyPolicy.tsx", "surfaces.privacy.6ContactOurPrivacyTeam"],
  ["components/public/PrivacyPolicy.tsx", "surfaces.privacy.anonymousAggregatedSystemPerformanceMetricsT"],
  ["components/public/PrivacyPolicy.tsx", "surfaces.privacy.devoteeRecordsTreasuryLogsAssetInventories"],
  ["components/public/PrivacyPolicy.tsx", "surfaces.privacy.institutionalAccountData"],
  ["components/public/PrivacyPolicy.tsx", "surfaces.privacy.lastUpdatedAugust2026"],
  ["components/public/PrivacyPolicy.tsx", "surfaces.privacy.nameOfTheOrganizationAdministratorNames"],
  ["components/public/PrivacyPolicy.tsx", "surfaces.privacy.operationalDataEncrypted"],
  ["components/public/PrivacyPolicy.tsx", "surfaces.privacy.telemetryData"],
  ["components/public/PrivacyPolicy.tsx", "surfaces.privacy.weCollectInformationInTheFollowing"],
  ["components/public/PrivacyPolicy.tsx", "surfaces.privacy.weDoNotSellRentOr"],
  ["components/public/SecurityWhitepaper.tsx", "surfaces.security.allDataTransmittedBetweenYourDevices"],
  ["components/public/SecurityWhitepaper.tsx", "surfaces.security.architectureOverview"],
  ["components/public/SecurityWhitepaper.tsx", "surfaces.security.atRest"],
  ["components/public/SecurityWhitepaper.tsx", "surfaces.security.auditLogging"],
  ["components/public/SecurityWhitepaper.tsx", "surfaces.security.dataEncryption"],
  ["components/public/SecurityWhitepaper.tsx", "surfaces.security.enterpriseGradeProtectionForDharmicData"],
  ["components/public/SecurityWhitepaper.tsx", "surfaces.security.identityAccessManagementIam"],
  ["components/public/SecurityWhitepaper.tsx", "surfaces.security.inTransit"],
  ["components/public/SecurityWhitepaper.tsx", "surfaces.security.infrastructureCompliance"],
  ["components/public/SecurityWhitepaper.tsx", "surfaces.security.offlineFirstLocalPersistence"],
  ["components/public/SecurityWhitepaper.tsx", "surfaces.security.securityArchitecture"],
  ["components/public/TermsOfService.tsx", "surfaces.terms.1AcceptanceOfTerms"],
  ["components/public/TermsOfService.tsx", "surfaces.terms.2DescriptionOfService"],
  ["components/public/TermsOfService.tsx", "surfaces.terms.3UserAccountsAndSecurity"],
  ["components/public/TermsOfService.tsx", "surfaces.terms.4AcceptableUsePolicy"],
  ["components/public/TermsOfService.tsx", "surfaces.terms.5IntellectualProperty"],
  ["components/public/TermsOfService.tsx", "surfaces.terms.6LimitationOfLiability"],
  ["components/public/TermsOfService.tsx", "surfaces.terms.7GoverningLaw"],
  ["components/public/TermsOfService.tsx", "surfaces.terms.attemptToReverseEngineerDecompileOr"],
  ["components/public/TermsOfService.tsx", "surfaces.terms.effectiveDateAugust2026"],
  ["components/public/TermsOfService.tsx", "surfaces.terms.termsOfService"],
  ["components/public/TermsOfService.tsx", "surfaces.terms.uploadMaliciousCodeVirusesOrDestructive"],
  ["components/public/TermsOfService.tsx", "surfaces.terms.useThePlatformToDistributeUnsolicited"],
  ["pages/AskAiPage.tsx", "surfaces.askAi.aboutUs"],
  ["pages/AskAiPage.tsx", "surfaces.askAi.createFreeAccount"],
  ["pages/AskAiPage.tsx", "surfaces.askAi.preferToReadTheFactsYourself"],
  ["pages/ContactPage.tsx", "surfaces.contact.askAnyAiAboutUs"],
  ["pages/ContactPage.tsx", "surfaces.contact.createFreeAccount"],
  ["pages/ContactPage.tsx", "surfaces.contact.eGKashiVishwanathTrust"],
  ["pages/ContactPage.tsx", "surfaces.contact.eGRameshSharma"],
  ["pages/ContactPage.tsx", "surfaces.contact.email"],
  ["pages/ContactPage.tsx", "surfaces.contact.emailUs"],
  ["pages/ContactPage.tsx", "surfaces.contact.howCanWeHelpOnboardingMigration"],
  ["pages/ContactPage.tsx", "surfaces.contact.institutionName"],
  ["pages/ContactPage.tsx", "surfaces.contact.institutionType"],
  ["pages/ContactPage.tsx", "surfaces.contact.message"],
  ["pages/ContactPage.tsx", "surfaces.contact.preferToExploreYourself"],
  ["pages/ContactPage.tsx", "surfaces.contact.responseTime"],
  ["pages/ContactPage.tsx", "surfaces.contact.sendAMessage"],
  ["pages/ContactPage.tsx", "surfaces.contact.whatsappChannel"],
  ["pages/ContactPage.tsx", "surfaces.contact.yourName"],
  ["pages/ForInstitutionsPage.tsx", "surfaces.institutions.280024PerMonth19"],
  ["pages/ForInstitutionsPage.tsx", "surfaces.institutions.7006PerMonth4999"],
  ["pages/ForInstitutionsPage.tsx", "surfaces.institutions.anInstitutionRunsOnTheTrust"],
  ["pages/ForInstitutionsPage.tsx", "surfaces.institutions.annualPlansIncludeTwoMonthsFree"],
  ["pages/ForInstitutionsPage.tsx", "surfaces.institutions.builtSoTrustDoesNotDepend"],
  ["pages/ForInstitutionsPage.tsx", "surfaces.institutions.createFreeAccount"],
  ["pages/ForInstitutionsPage.tsx", "surfaces.institutions.fullAccountsAndAuditTrailFees"],
  ["pages/ForInstitutionsPage.tsx", "surfaces.institutions.honestPricingInYourCurrency"],
  ["pages/ForInstitutionsPage.tsx", "surfaces.institutions.ifThisSoundsFamiliarThisPage"],
  ["pages/ForInstitutionsPage.tsx", "surfaces.institutions.premiumMultiBranch"],
  ["pages/ForInstitutionsPage.tsx", "surfaces.institutions.questionsInstitutionsAskUs"],
  ["pages/ForInstitutionsPage.tsx", "surfaces.institutions.sevaFree"],
  ["pages/ForInstitutionsPage.tsx", "surfaces.institutions.standardForMostInstitutions"],
  ["pages/ForInstitutionsPage.tsx", "surfaces.institutions.startFreeDonationsReceiptsAndMember"],
  ["pages/ForInstitutionsPage.tsx", "surfaces.institutions.tellUsAboutYourInstitution"],
  ["pages/ForInstitutionsPage.tsx", "surfaces.institutions.theMonthEndProblemEveryInstitution"],
  ["pages/ForInstitutionsPage.tsx", "surfaces.institutions.unlimitedScaleAcrossBranchesWithThe"],
  ["pages/ForInstitutionsPage.tsx", "surfaces.institutions.whatItReplaces"],
  ["pages/ForInstitutionsPage.tsx", "surfaces.institutions.whatYourInstitutionGets"],
  ["pages/LandingPage.tsx", "surfaces.landing.2MonthsFree"],
  ["pages/LandingPage.tsx", "surfaces.landing.35000Year"],
  ["pages/LandingPage.tsx", "surfaces.landing.allDesks"],
  ["pages/LandingPage.tsx", "surfaces.landing.billingPeriod"],
  ["pages/LandingPage.tsx", "surfaces.landing.branchesNotLogins"],
  ["pages/LandingPage.tsx", "surfaces.landing.chooseYourInstitutionType"],
  ["pages/LandingPage.tsx", "surfaces.landing.chooseYourPath"],
  ["pages/LandingPage.tsx", "surfaces.landing.contactSupport"],
  ["pages/LandingPage.tsx", "surfaces.landing.contactUs"],
  ["pages/LandingPage.tsx", "surfaces.landing.dharmaProtectsThoseWhoProtectIt"],
  ["pages/LandingPage.tsx", "surfaces.landing.everyOrganisationItsOwnWorld"],
  ["pages/LandingPage.tsx", "surfaces.landing.featureCategories"],
  ["pages/LandingPage.tsx", "surfaces.landing.freeInIndiaBangladeshWorldwide"],
  ["pages/LandingPage.tsx", "surfaces.landing.goshalaAmpBhandar"],
  ["pages/LandingPage.tsx", "surfaces.landing.illustrativeBranchSwitcher"],
  ["pages/LandingPage.tsx", "surfaces.landing.notListed"],
  ["pages/LandingPage.tsx", "surfaces.landing.oneAccountSeparateDataPlans"],
  ["pages/LandingPage.tsx", "surfaces.landing.pageSections"],
  ["pages/LandingPage.tsx", "surfaces.landing.privacyPolicy"],
  ["pages/LandingPage.tsx", "surfaces.landing.sameTrustOneSubscription"],
  ["pages/LandingPage.tsx", "surfaces.landing.termsOfService"],
  ["pages/LandingPage.tsx", "surfaces.landing.treasuryAmp80g"],
  ["pages/LandingPage.tsx", "surfaces.landing.weChoseADifferentPath"],
  ["pages/LandingPage.tsx", "surfaces.landing.whyDharma"],
  ["pages/LandingPage.tsx", "surfaces.landing.yourRecordsAreEncryptedAuditedAnd"]
];

describe('batch-1 wiring presence', () => {
  it('every wired (file, key) pair still calls the translator', () => {
    const cache = new Map<string, string>();
    const missing: string[] = [];
    for (const [file, key] of WIRED) {
      if (!cache.has(file)) cache.set(file, read(file));
      const src = cache.get(file)!;
      if (!src.includes(`('${key}'`) && !src.includes(`("${key}"`)) missing.push(`${file} :: ${key}`);
    }
    expect(missing).toEqual([]);
  });
});

describe('copilot language sync', () => {
  it('DharmicQueryAssistant follows LanguageContext via clampAssistantLang', () => {
    const src = read('components/common/DharmicQueryAssistant.tsx');
    expect(src).toContain('useLanguage');
    expect(src).toContain('clampAssistantLang');
    expect(src).toContain('[currentLang]');
  });
});
