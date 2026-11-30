import React, { useState, useMemo } from 'react';
import { useInr, useWorkspaceCurrency } from '../../hooks/useWorkspaceInr';
import {
  Users, Heart, BookOpen, Sparkles, ShieldCheck, AlertTriangle,
  Calendar, CheckCircle2, ChevronRight, Phone, Mail, MapPin,
  Lock, Unlock, Eye, Star, UserPlus, FileText, Compass,
  Check, X, Award, Flame, RefreshCw, ArrowRight, Share2,
  Clock, Plus, Landmark, GitCommit, HeartHandshake, Bell
} from 'lucide-react';
import { useData } from '../../context/DataContext';
import { useAuthWorkspace } from '../../context/AuthWorkspaceContext';
import { useToast } from '../../context/ToastContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  computeAshtakoot,
  nakshatraIndexFromName,
  rashiIndexFromName,
} from '../../utils/astrology/ashtakoot';

// ============================================================================
// TYPESCRIPT INTERFACES
// ============================================================================

export type MainTab = 'VANSHAVALI' | 'PITRU_TARPANA' | 'VIVAH';

export interface VanshavaliMember {
  id: string;
  fullName: string;
  gender: 'Male' | 'Female' | 'Other';
  relationship: string;
  generation: 1 | 2 | 3; // 1: Elders, 2: Karta & Generation, 3: Next Gen / Children
  gotra: string;
  pravara: string;
  kuladevata: string;
  bloodGroup?: string;
  dateOfBirth?: string;
  isDeceased: boolean;
  deathDate?: string;
  lunarTithiOfDeath?: string;
  mandirVerified: boolean;
  avatarUrl?: string;
  notes?: string;
}

export interface PitruRecordExtended {
  id: string;
  ancestorName: string;
  relationship: string;
  gender: 'Male' | 'Female';
  deathGregorianDate: string;
  lunarMasa: string;
  lunarPaksha: 'Shukla' | 'Krishna';
  lunarTithi: string;
  preferredTirtha: 'Gaya Kshetra' | 'Kashi Manikarnika' | 'Haridwar Brahma Kund' | 'Prayagraj Sangam' | 'Local Mandir';
  gotra: string;
  pravara?: string;
  lastShradhPerformed?: string;
  annualShradhAlert: boolean;
  pindaDaanBooked: boolean;
  purohitAssigned?: string;
  notes?: string;
}

export interface VivahProfileExtended {
  id: string;
  candidateName: string;
  gender: 'Male' | 'Female';
  age: number;
  profession: string;
  education: string;
  city: string;
  gotra: string;
  pravara: string;
  kuladevata: string;
  nakshatra: string;
  rashi: string;
  manglikStatus: 'Non-Manglik' | 'Manglik' | 'Anshik Manglik';
  mandirVerified: boolean;
  verificationBadge: string;
  height: string;
  annualIncome?: string;
  aboutFamily: string;
  contactPerson: string;
  contactPhone: string;
  contactEmail: string;
  photoUrl: string;
  isPhotoUnlocked: boolean;
  proposalStatus: 'None' | 'Sent' | 'Received' | 'Accepted' | 'Declined';
}

export interface KootaScore {
  name: string;
  maxScore: number;
  obtainedScore: number;
  meaning: string;
  verdict: 'Uttama' | 'Madhyama' | 'Dosha';
}

export interface GunaMilanResult {
  totalScore: number;
  maxScore: 36;
  verdictGrade: 'Divya' | 'Uttama' | 'Madhyama' | 'Asiddha';
  verdictTitle: string;
  description: string;
  /** JY-FIX-B (JY-12): true when a nakshatra/rashi name could not be
   *  resolved — the desk shows an honest "not enough detail" note
   *  instead of any score. Never a fabricated number. */
  insufficientData?: boolean;
  isSagotraBlocked: boolean;
  sagotraDetails?: string;
  manglikMatch: {
    status: 'Harmonious' | 'Neutral' | 'Dosha Detected';
    description: string;
    remedy?: string;
  };
  kootas: {
    varna: KootaScore;
    vashya: KootaScore;
    tara: KootaScore;
    yoni: KootaScore;
    grahaMaitri: KootaScore;
    gana: KootaScore;
    bhakoot: KootaScore;
    nadi: KootaScore;
  };
}

// ============================================================================
// DEFAULT SEED DATA
// ============================================================================

const INITIAL_VANSHAVALI: VanshavaliMember[] = [
  // Generation 1: Elders
  {
    id: 'van-1',
    fullName: 'Pandit Ramakant Sharma',
    gender: 'Male',
    relationship: 'Dada Ji (Paternal Grandfather)',
    generation: 1,
    gotra: 'Bharadwaja',
    pravara: 'Angirasa, Barhaspatya, Bharadwaja (Tri-Rishi)',
    kuladevata: 'Sri Kashi Vishwanath Mahadev',
    bloodGroup: 'B+',
    dateOfBirth: '1942-04-12',
    isDeceased: true,
    deathDate: '2018-09-24',
    lunarTithiOfDeath: 'Bhadrapada Krishna Ashtami',
    mandirVerified: true,
    notes: 'Vedic scholar, initiated Agnihotra ritual in the family lineage.',
  },
  {
    id: 'van-2',
    fullName: 'Smt. Saraswati Devi Sharma',
    gender: 'Female',
    relationship: 'Dadi Ji (Paternal Grandmother)',
    generation: 1,
    gotra: 'Kashyapa (Maternal: Vashistha)',
    pravara: 'Kashyapa, Avatsara, Naidhruva',
    kuladevata: 'Mata Vindhyavasini',
    bloodGroup: 'O+',
    dateOfBirth: '1946-08-19',
    isDeceased: false,
    mandirVerified: true,
    notes: 'Eldest matriarch, keeper of hereditary vratas and sacred recipes.',
  },

  // Generation 2: Karta & Spouse
  {
    id: 'van-3',
    fullName: 'Dr. Devendra Sharma (Karta)',
    gender: 'Male',
    relationship: 'Karta (Head of Household)',
    generation: 2,
    gotra: 'Bharadwaja',
    pravara: 'Angirasa, Barhaspatya, Bharadwaja (Tri-Rishi)',
    kuladevata: 'Sri Kashi Vishwanath Mahadev',
    bloodGroup: 'B+',
    dateOfBirth: '1974-11-05',
    isDeceased: false,
    mandirVerified: true,
    notes: 'Practicing Ayurveda Acharya & Mandir Trustee.',
  },
  {
    id: 'van-4',
    fullName: 'Smt. Anuradha Sharma',
    gender: 'Female',
    relationship: 'Dharma Patni (Spouse)',
    generation: 2,
    gotra: 'Gargya (Birth: Shandilya)',
    pravara: 'Garga, Shinidharma, Sankriti',
    kuladevata: 'Mata Annapurna Devi',
    bloodGroup: 'A+',
    dateOfBirth: '1978-02-14',
    isDeceased: false,
    mandirVerified: true,
    notes: 'Sanskrit teacher and Annakshetra volunteer coordinator.',
  },

  // Generation 3: Children
  {
    id: 'van-5',
    fullName: 'Aditya Sharma',
    gender: 'Male',
    relationship: 'Jyeshtha Putra (Elder Son)',
    generation: 3,
    gotra: 'Bharadwaja',
    pravara: 'Angirasa, Barhaspatya, Bharadwaja (Tri-Rishi)',
    kuladevata: 'Sri Kashi Vishwanath Mahadev',
    bloodGroup: 'B+',
    dateOfBirth: '2001-07-22',
    isDeceased: false,
    mandirVerified: true,
    notes: 'Software Engineer, Yajurveda Sandhyavandanam initiated.',
  },
  {
    id: 'van-6',
    fullName: 'Ananya Sharma',
    gender: 'Female',
    relationship: 'Putri (Daughter)',
    generation: 3,
    gotra: 'Bharadwaja',
    pravara: 'Angirasa, Barhaspatya, Bharadwaja (Tri-Rishi)',
    kuladevata: 'Sri Kashi Vishwanath Mahadev',
    bloodGroup: 'A+',
    dateOfBirth: '2005-10-18',
    isDeceased: false,
    mandirVerified: true,
    notes: 'Undergraduate student of Classical Indian Music & Vyakaran.',
  },
];

const INITIAL_PITRU_RECORDS: PitruRecordExtended[] = [
  {
    id: 'pit-1',
    ancestorName: 'Pandit Ramakant Sharma',
    relationship: 'Paternal Grandfather (Dada Ji)',
    gender: 'Male',
    deathGregorianDate: '2018-09-24',
    lunarMasa: 'Bhadrapada',
    lunarPaksha: 'Krishna',
    lunarTithi: 'Ashtami',
    preferredTirtha: 'Gaya Kshetra',
    gotra: 'Bharadwaja',
    pravara: 'Angirasa, Barhaspatya, Bharadwaja',
    lastShradhPerformed: '2025-09-15',
    annualShradhAlert: true,
    pindaDaanBooked: false,
    notes: 'Annual Pitru Paksha Tarpana performed at Phalgu river ghats.',
  },
  {
    id: 'pit-2',
    ancestorName: 'Sri Vishwanath Prasad Sharma',
    relationship: 'Great Grandfather (Par-Dada Ji)',
    gender: 'Male',
    deathGregorianDate: '1982-10-06',
    lunarMasa: 'Ashwin',
    lunarPaksha: 'Krishna',
    lunarTithi: 'Navami',
    preferredTirtha: 'Kashi Manikarnika',
    gotra: 'Bharadwaja',
    pravara: 'Angirasa, Barhaspatya, Bharadwaja',
    lastShradhPerformed: '2025-09-16',
    annualShradhAlert: true,
    pindaDaanBooked: true,
    purohitAssigned: 'Pt. Vidyadhar Shastri (Kashi Kshetra)',
    notes: 'Lifelong resident of Varanasi; Brahmin bhojanam pledged every year.',
  },
  {
    id: 'pit-3',
    ancestorName: 'Smt. Rajeshwari Devi',
    relationship: 'Great Grandmother (Par-Dadi Ji)',
    gender: 'Female',
    deathGregorianDate: '1995-03-12',
    lunarMasa: 'Phalguna',
    lunarPaksha: 'Shukla',
    lunarTithi: 'Ekadashi',
    preferredTirtha: 'Haridwar Brahma Kund',
    gotra: 'Bharadwaja',
    pravara: 'Angirasa, Barhaspatya, Bharadwaja',
    lastShradhPerformed: '2025-03-01',
    annualShradhAlert: true,
    pindaDaanBooked: false,
    notes: 'Matru Tarpana & Gau Seva fodder sponsorship dedicated on this tithi.',
  },
];

const INITIAL_VIVAH_PROFILES: VivahProfileExtended[] = [
  {
    id: 'viv-1',
    candidateName: 'Dr. Vaidehi Mishra',
    gender: 'Female',
    age: 25,
    profession: 'Ayurvedic Physician (BAMS, MD)',
    education: 'Banaras Hindu University (BHU)',
    city: 'Prayagraj / Varanasi',
    gotra: 'Kashyapa',
    pravara: 'Kashyapa, Avatsara, Naidhruva (Tri-Rishi)',
    kuladevata: 'Sri Bindu Madhav',
    nakshatra: 'Rohini',
    rashi: 'Vrishabha (Taurus)',
    manglikStatus: 'Non-Manglik',
    mandirVerified: true,
    verificationBadge: 'Kashi Vishwanath Parishad Endorsed',
    height: "5' 5\"",
    annualIncome: '₹14,00,000 / annum',
    aboutFamily: 'Traditional scholarly family from Prayagraj; father is retired Sanskrit Professor, mother runs dharmic satsang mandali.',
    contactPerson: 'Sri Alok Mishra (Father)',
    contactPhone: '+91 94150 12890',
    contactEmail: 'mishra.prayag@sanatani.org',
    photoUrl: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=400&q=80',
    isPhotoUnlocked: false,
    proposalStatus: 'None',
  },
  {
    id: 'viv-2',
    candidateName: 'Priyanka Upadhyay',
    gender: 'Female',
    age: 24,
    profession: 'Senior Software Engineer',
    education: 'B.Tech (Computer Science), NIT Warangal',
    city: 'Bengaluru / Lucknow',
    gotra: 'Vashistha',
    pravara: 'Vashistha, Indrapramada, Abharadvasu',
    kuladevata: 'Mata Gayatri Devi',
    nakshatra: 'Pushya',
    rashi: 'Karka (Cancer)',
    manglikStatus: 'Non-Manglik',
    mandirVerified: true,
    verificationBadge: 'Ayodhya Teerth Kshetra Trust Verified',
    height: "5' 4\"",
    annualIncome: '₹22,00,000 / annum',
    aboutFamily: 'Rooted Sanatani family; parents reside in Ayodhya; active patrons of Annadanam and Goshala seva.',
    contactPerson: 'Sri Radheshyam Upadhyay (Father)',
    contactPhone: '+91 98390 45678',
    contactEmail: 'radhe.upadhyay@sanatani.org',
    photoUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80',
    isPhotoUnlocked: true,
    proposalStatus: 'Accepted',
  },
  {
    id: 'viv-3',
    candidateName: 'Meenakshi Bharadwaj',
    gender: 'Female',
    age: 26,
    profession: 'Chartered Accountant (FCA)',
    education: 'ICAI & Sri Venkateswara College, DU',
    city: 'New Delhi',
    gotra: 'Bharadwaja', // Sagotra with our Karta family!
    pravara: 'Angirasa, Barhaspatya, Bharadwaja',
    kuladevata: 'Sri Tirupati Balaji',
    nakshatra: 'Hasta',
    rashi: 'Kanya (Virgo)',
    manglikStatus: 'Anshik Manglik',
    mandirVerified: true,
    verificationBadge: 'Delhi Sanatan Parishad Verified',
    height: "5' 6\"",
    annualIncome: '₹18,50,000 / annum',
    aboutFamily: 'Reputed audit firm partner family in Delhi; strong devotion to Tirumala Balaji and regular chanting of Vishnu Sahasranama.',
    contactPerson: 'Sri Suresh Bharadwaj (Father)',
    contactPhone: '+91 98110 33445',
    contactEmail: 'suresh.bharadwaj@auditcorp.in',
    photoUrl: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=400&q=80',
    isPhotoUnlocked: false,
    proposalStatus: 'None',
  },
  {
    id: 'viv-4',
    candidateName: 'Chinmay Joshi',
    gender: 'Male',
    age: 27,
    profession: 'Vedic Astrologer & Data Scientist',
    education: 'M.Sc (Statistics), IIT Bombay & Jyotish Acharya',
    city: 'Pune / Mumbai',
    gotra: 'Shandilya',
    pravara: 'Kashyapa, Daivala, Asita',
    kuladevata: 'Sri Trimbakeshwar Mahadev',
    nakshatra: 'Shravana',
    rashi: 'Makara (Capricorn)',
    manglikStatus: 'Non-Manglik',
    mandirVerified: true,
    verificationBadge: 'Trimbakeshwar Purohit Parishad Gold Seal',
    height: "5' 11\"",
    annualIncome: '₹28,00,000 / annum',
    aboutFamily: 'Generations of Vedic astronomers combined with modern tech careers; vegetarian satvik lifestyle observed strictly.',
    contactPerson: 'Pt. Madhav Joshi (Father)',
    contactPhone: '+91 98220 77889',
    contactEmail: 'madhav.joshi@jyotishsanatan.org',
    photoUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=80',
    isPhotoUnlocked: false,
    proposalStatus: 'Sent',
  },
];

// ============================================================================
// ASHTAKOOT GUNA MILAN ENGINE (36 POINTS)
// ============================================================================

export function calculateAshtakootGunaMilan(
  userGotra: string,
  userNakshatra: string,
  userRashi: string,
  userManglik: string,
  candidate: VivahProfileExtended
): GunaMilanResult {
  const normUserGotra = userGotra.trim().toLowerCase();
  const normCandidateGotra = candidate.gotra.trim().toLowerCase();

  // 1. SAGOTRA HARD BLOCK CHECK
  if (normUserGotra === normCandidateGotra) {
    return {
      totalScore: 0,
      maxScore: 36,
      verdictGrade: 'Asiddha',
      verdictTitle: 'SAGOTRA PROHIBITION (Match Strictly Prohibited)',
      description: `Both individuals belong to the identical Gotra lineage (${candidate.gotra}). Under Manu Smriti and Vedic Shastric jurisprudence, Sagotra marriage is strictly prohibited to preserve genetic sanctity and spiritual kuladharma.`,
      isSagotraBlocked: true,
      sagotraDetails: `Same Gotra detected: "${candidate.gotra}". Marriage within the same Gotra or common Pravara Rishis is considered Pratiloma/inadmissible in Sanatan Dharma.`,
      manglikMatch: {
        status: 'Dosha Detected',
        description: 'Sagotra block overrides all horoscope compatibility.',
      },
      kootas: {
        varna: { name: 'Varna (Spiritual Ego)', maxScore: 1, obtainedScore: 0, meaning: 'Spiritual alignment', verdict: 'Dosha' },
        vashya: { name: 'Vashya (Mutual Harmony)', maxScore: 2, obtainedScore: 0, meaning: 'Mutual dominance & attraction', verdict: 'Dosha' },
        tara: { name: 'Tara / Dina (Destiny & Health)', maxScore: 3, obtainedScore: 0, meaning: 'Destiny & well-being', verdict: 'Dosha' },
        yoni: { name: 'Yoni (Intimacy & Affinity)', maxScore: 4, obtainedScore: 0, meaning: 'Biological compatibility', verdict: 'Dosha' },
        grahaMaitri: { name: 'Graha Maitri (Psychological Rapport)', maxScore: 5, obtainedScore: 0, meaning: 'Mental harmony', verdict: 'Dosha' },
        gana: { name: 'Gana (Temperament)', maxScore: 6, obtainedScore: 0, meaning: 'Nature compatibility (Deva/Manushya/Rakshasa)', verdict: 'Dosha' },
        bhakoot: { name: 'Bhakoot (Emotional Welfare)', maxScore: 7, obtainedScore: 0, meaning: 'Family happiness & progeny', verdict: 'Dosha' },
        nadi: { name: 'Nadi (Genetic Sanctity)', maxScore: 8, obtainedScore: 0, meaning: 'Physiological & nervous vitality', verdict: 'Dosha' },
      },
    };
  }

  // 2. REAL ASHTAKOOT GUNA COMPUTATION (JY-FIX-B / JY-12)
  // ------------------------------------------------------------------
  // This block used to be a fixed-score simulation: constants summing
  // to 33 for nearly every pair, three candidate nakshatras hardcoded
  // (Rohini → a fabricated perfect 36), the USER's own nakshatra and
  // rashi ignored entirely. It now calls the real engine
  // (utils/astrology/ashtakoot.ts): both partners' nakshatra + rashi
  // scored through the classical tables — Varna, Vashya, Tara, Yoni,
  // Graha Maitri, Gana, Bhakoot, Nadi — deterministically.
  const userNak = nakshatraIndexFromName(userNakshatra);
  const userRashiIdx = rashiIndexFromName(userRashi);
  const candNak = nakshatraIndexFromName(candidate.nakshatra);
  const candRashiIdx = rashiIndexFromName(candidate.rashi);

  if (userNak === null || userRashiIdx === null || candNak === null || candRashiIdx === null) {
    // Honest degradation: a name we cannot resolve earns NO score —
    // never another fabrication dressed as a calculation.
    const zeroKootas = {
      varna: { name: 'Varna (Spiritual Ego)', maxScore: 1, obtainedScore: 0, meaning: 'Spiritual alignment', verdict: 'Madhyama' as const },
      vashya: { name: 'Vashya (Mutual Harmony)', maxScore: 2, obtainedScore: 0, meaning: 'Mutual dominance & attraction', verdict: 'Madhyama' as const },
      tara: { name: 'Tara / Dina (Destiny & Health)', maxScore: 3, obtainedScore: 0, meaning: 'Destiny & well-being', verdict: 'Madhyama' as const },
      yoni: { name: 'Yoni (Intimacy & Affinity)', maxScore: 4, obtainedScore: 0, meaning: 'Biological compatibility', verdict: 'Madhyama' as const },
      grahaMaitri: { name: 'Graha Maitri (Psychological Rapport)', maxScore: 5, obtainedScore: 0, meaning: 'Mental harmony', verdict: 'Madhyama' as const },
      gana: { name: 'Gana (Temperament)', maxScore: 6, obtainedScore: 0, meaning: 'Nature compatibility (Deva/Manushya/Rakshasa)', verdict: 'Madhyama' as const },
      bhakoot: { name: 'Bhakoot (Emotional Welfare)', maxScore: 7, obtainedScore: 0, meaning: 'Family happiness & progeny', verdict: 'Madhyama' as const },
      nadi: { name: 'Nadi (Genetic Sanctity)', maxScore: 8, obtainedScore: 0, meaning: 'Physiological & nervous vitality', verdict: 'Madhyama' as const },
    };
    return {
      totalScore: 0,
      maxScore: 36,
      verdictGrade: 'Madhyama',
      verdictTitle: 'Not enough birth-star detail',
      description:
        'A guna milan needs both birth nakshatras and Moon rashis. One of the profiles is missing a recognisable nakshatra or rashi, so no score is shown — please complete the birth details, or ask a jyotishi to cast both charts.',
      insufficientData: true,
      isSagotraBlocked: false,
      manglikMatch: {
        status: 'Neutral',
        description: 'Manglik comparison needs complete profiles too.',
      },
      kootas: zeroKootas,
    };
  }

  const milan = computeAshtakoot(
    { nakshatraIndex: userNak, rashiIndex: userRashiIdx },
    { nakshatraIndex: candNak, rashiIndex: candRashiIdx }
  );
  const varnaScore = milan.varna;
  const vashyaScore = milan.vashya;
  const taraScore = milan.tara;
  const yoniScore = milan.yoni;
  const grahaMaitriScore = milan.grahaMaitri;
  const ganaScore = milan.gana;
  const bhakootScore = milan.bhakoot;
  const nadiScore = milan.nadi;

  // The headline total keeps the desk's long-standing rounding of the
  // exact per-koota sum (koota scores themselves are shown unrounded).
  const totalScore = Math.min(36, Math.max(0, Math.round(milan.total)));

  // Manglik Reconciliation
  let manglikStatus: 'Harmonious' | 'Neutral' | 'Dosha Detected' = 'Harmonious';
  let manglikDesc = 'Both horoscopes share harmonious Mars alignments.';
  let remedy: string | undefined = undefined;

  if (userManglik === 'Manglik' && candidate.manglikStatus === 'Non-Manglik') {
    manglikStatus = 'Dosha Detected';
    manglikDesc = 'Manglik imbalance: One native is Manglik while the other is Non-Manglik.';
    remedy = 'Perform Kumbha Vivaha or Sri Mangal Shanti Homa at Ujjain Mangalnath before solemnizing marriage.';
  } else if (userManglik === 'Manglik' && candidate.manglikStatus === 'Manglik') {
    manglikStatus = 'Harmonious';
    manglikDesc = 'Bilateral Manglik alignment: Mars doshas neutralize each other (Dosha Samana).';
  } else if (candidate.manglikStatus === 'Anshik Manglik') {
    manglikStatus = 'Neutral';
    manglikDesc = 'Mild Anshik Manglik influence; easily mitigated by Vishnu Sahasranama & Tuesday Angaraka puja.';
  }

  // Final Verdict Classification
  let verdictGrade: GunaMilanResult['verdictGrade'] = 'Madhyama';
  let verdictTitle = 'Madhyama Match (Acceptable with Shanti Pujas)';
  let description = 'Moderate astrological compatibility. Performing Navagraha and Kuladevata archana is advised.';

  if (totalScore >= 33) {
    verdictGrade = 'Divya';
    verdictTitle = 'Divya Celestial Match (Perfect Harmony)';
    description = 'Exceptionally rare alignment reflecting profound karmic and physiological harmony across all 8 Kootas.';
  } else if (totalScore >= 25) {
    verdictGrade = 'Uttama';
    verdictTitle = 'Uttama Match (Highly Auspicious)';
    description = 'Highly recommended by Sanatan Jyotish parameters for longevity, mutual happiness, and progeny growth.';
  } else if (totalScore < 18) {
    // JY-FIX-B (JY-12): sevak voice — a low guna score is a counsel to
    // look deeper with a learned jyotishi, never a fear verdict. The
    // old copy declared marriages contraindicated by the stars off a
    // fabricated score; that language is gone for good.
    verdictGrade = 'Asiddha';
    verdictTitle = 'A Weaker Traditional Match (Counsel Advised)';
    description = 'By the classical tables this pairing falls below the usual working minimum of 18 Gunas. Tradition reads this as a weak match — not a prohibition. Guna milan is only one part of kundli matching; a learned jyotishi should review both full charts and may suggest shanti remedies before the family decides.';
  }

  return {
    totalScore,
    maxScore: 36,
    verdictGrade,
    verdictTitle,
    description,
    isSagotraBlocked: false,
    manglikMatch: {
      status: manglikStatus,
      description: manglikDesc,
      remedy,
    },
    kootas: {
      varna: { name: 'Varna (Spiritual Ego)', maxScore: 1, obtainedScore: varnaScore, meaning: 'Spiritual inclination & ego balance', verdict: varnaScore >= 1 ? 'Uttama' : 'Madhyama' },
      vashya: { name: 'Vashya (Mutual Harmony)', maxScore: 2, obtainedScore: vashyaScore, meaning: 'Mutual attraction and magnetic control', verdict: vashyaScore >= 1.5 ? 'Uttama' : 'Madhyama' },
      tara: { name: 'Tara / Dina (Destiny & Health)', maxScore: 3, obtainedScore: taraScore, meaning: 'Lifespan, destiny & cosmic health', verdict: taraScore >= 2 ? 'Uttama' : 'Madhyama' },
      yoni: { name: 'Yoni (Intimacy & Affinity)', maxScore: 4, obtainedScore: yoniScore, meaning: 'Biological compatibility & affection', verdict: yoniScore >= 3 ? 'Uttama' : 'Madhyama' },
      grahaMaitri: { name: 'Graha Maitri (Psychological Rapport)', maxScore: 5, obtainedScore: grahaMaitriScore, meaning: 'Intellectual and mental rapport', verdict: grahaMaitriScore >= 4 ? 'Uttama' : 'Dosha' },
      gana: { name: 'Gana (Temperament)', maxScore: 6, obtainedScore: ganaScore, meaning: 'Nature match (Deva/Manushya/Rakshasa)', verdict: ganaScore >= 5 ? 'Uttama' : 'Madhyama' },
      bhakoot: { name: 'Bhakoot (Emotional Welfare)', maxScore: 7, obtainedScore: bhakootScore, meaning: 'Family happiness, finance & progeny', verdict: bhakootScore >= 6 ? 'Uttama' : 'Dosha' },
      nadi: { name: 'Nadi (Genetic Sanctity)', maxScore: 8, obtainedScore: nadiScore, meaning: 'Physiological vitality & genetic wellness', verdict: nadiScore >= 7 ? 'Uttama' : 'Dosha' },
    },
  };
}

// ============================================================================
// MAIN COMPONENT
// ============================================================================

export const FamilyRootsMatrimonyDesk: React.FC = () => {
  const inr = useInr();
  const wsCurrency = useWorkspaceCurrency();
  const { activeWorkspace, currentUser } = useAuthWorkspace();
  const { showToast } = useToast();
  const { t } = useLanguage();

  // Active Main Tab
  const [activeTab, setActiveTab] = useState<MainTab>('VANSHAVALI');

  // Persistence Keys
  const vanshavaliStorageKey = `sb_vanshavali_${activeWorkspace?.id || 'default'}`;
  const pitruStorageKey = `sb_pitru_${activeWorkspace?.id || 'default'}`;
  const vivahStorageKey = `sb_vivah_${activeWorkspace?.id || 'default'}`;

  // 1. Vanshavali State
  const [familyMembers, setFamilyMembers] = useState<VanshavaliMember[]>(() => {
    try {
      const saved = localStorage.getItem(vanshavaliStorageKey);
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return INITIAL_VANSHAVALI;
  });

  // 2. Pitru Registry State
  const [pitruRecords, setPitruRecords] = useState<PitruRecordExtended[]>(() => {
    try {
      const saved = localStorage.getItem(pitruStorageKey);
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return INITIAL_PITRU_RECORDS;
  });

  // 3. Vivah Profiles State
  const [vivahProfiles, setVivahProfiles] = useState<VivahProfileExtended[]>(() => {
    try {
      const saved = localStorage.getItem(vivahStorageKey);
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return INITIAL_VIVAH_PROFILES;
  });

  // Current User Karta Profile for Milan Engine
  const currentUserKarta = useMemo(() => {
    return {
      fullName: currentUser?.name || 'Aditya Sharma',
      gender: 'Male' as const,
      age: 26,
      gotra: 'Bharadwaja',
      pravara: 'Angirasa, Barhaspatya, Bharadwaja',
      nakshatra: 'Krittika',
      rashi: 'Mesha (Aries)',
      manglikStatus: 'Non-Manglik' as const,
    };
  }, [currentUser]);

  // Modals & Drawers
  const [isAddMemberModalOpen, setIsAddMemberModalOpen] = useState(false);
  const [isAddPitruModalOpen, setIsAddPitruModalOpen] = useState(false);
  const [isKundaliModalOpen, setIsKundaliModalOpen] = useState(false);
  const [isVanshavaliViewModalOpen, setIsVanshavaliViewModalOpen] = useState(false);
  const [isPurohitBookingModalOpen, setIsPurohitBookingModalOpen] = useState(false);
  const [isPlanVivahModalOpen, setIsPlanVivahModalOpen] = useState(false);

  // Selected Items for Modals
  const [selectedCandidateForMilan, setSelectedCandidateForMilan] = useState<VivahProfileExtended | null>(null);
  const [selectedCandidateForVanshavali, setSelectedCandidateForVanshavali] = useState<VivahProfileExtended | null>(null);
  const [selectedPitruForBooking, setSelectedPitruForBooking] = useState<PitruRecordExtended | null>(null);
  const [selectedCandidateForVivahPlan, setSelectedCandidateForVivahPlan] = useState<VivahProfileExtended | null>(null);

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGenderFilter, setSelectedGenderFilter] = useState<'All' | 'Male' | 'Female'>('All');
  const [selectedManglikFilter, setSelectedManglikFilter] = useState<'All' | 'Non-Manglik' | 'Manglik'>('All');

  // New Family Member Form
  const [newMemberForm, setNewMemberForm] = useState({
    fullName: '',
    gender: 'Male' as 'Male' | 'Female',
    relationship: 'Putra (Son)',
    generation: 3 as 1 | 2 | 3,
    gotra: 'Bharadwaja',
    pravara: 'Angirasa, Barhaspatya, Bharadwaja',
    kuladevata: 'Sri Kashi Vishwanath Mahadev',
    bloodGroup: 'B+',
    dateOfBirth: '2004-05-15',
    isDeceased: false,
    deathDate: '',
    lunarTithiOfDeath: '',
    notes: '',
  });

  // New Pitru Record Form
  const [newPitruForm, setNewPitruForm] = useState({
    ancestorName: '',
    relationship: 'Paternal Grandfather (Dada Ji)',
    gender: 'Male' as 'Male' | 'Female',
    deathGregorianDate: '2019-10-12',
    lunarMasa: 'Bhadrapada',
    lunarPaksha: 'Krishna' as 'Shukla' | 'Krishna',
    lunarTithi: 'Ashtami',
    preferredTirtha: 'Gaya Kshetra' as PitruRecordExtended['preferredTirtha'],
    gotra: 'Bharadwaja',
    pravara: 'Angirasa, Barhaspatya, Bharadwaja',
    notes: '',
  });

  // Purohit Booking Form
  const [purohitBookingForm, setPurohitBookingForm] = useState({
    purohitType: 'Vedic Acharya (Tirth Purohit)',
    dakshinaAmount: 3100,
    bookingDate: new Date(Date.now() + 86400000 * 7).toISOString().split('T')[0],
    preferredGhat: 'Manikarnika Ghat & Dasaswamedh Sanctum',
    specialSankalp: 'Pitru Moksha, 3 Generations Tarpanam & Brahmin Bhojanam',
  });

  // Save State Helpers
  const persistFamilyMembers = (updated: VanshavaliMember[]) => {
    setFamilyMembers(updated);
    try {
      localStorage.setItem(vanshavaliStorageKey, JSON.stringify(updated));
    } catch (e) {}
  };

  const persistPitruRecords = (updated: PitruRecordExtended[]) => {
    setPitruRecords(updated);
    try {
      localStorage.setItem(pitruStorageKey, JSON.stringify(updated));
    } catch (e) {}
  };

  const persistVivahProfiles = (updated: VivahProfileExtended[]) => {
    setVivahProfiles(updated);
    try {
      localStorage.setItem(vivahStorageKey, JSON.stringify(updated));
    } catch (e) {}
  };

  // =========================================================================
  // ACTIONS: VANSHAVALI (TAB 1)
  // =========================================================================

  const handleAddFamilyMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemberForm.fullName.trim()) {
      showToast(t('surfaces.familyRoots.pleaseEnterMemberFullName'), 'error');
      return;
    }

    const newMember: VanshavaliMember = {
      id: `van-${Date.now()}`,
      fullName: newMemberForm.fullName.trim(),
      gender: newMemberForm.gender,
      relationship: newMemberForm.relationship,
      generation: newMemberForm.generation,
      gotra: newMemberForm.gotra.trim() || 'Bharadwaja',
      pravara: newMemberForm.pravara.trim() || 'Tri-Rishi Pravara',
      kuladevata: newMemberForm.kuladevata.trim() || 'Kuladevata',
      bloodGroup: newMemberForm.bloodGroup,
      dateOfBirth: newMemberForm.dateOfBirth,
      isDeceased: newMemberForm.isDeceased,
      deathDate: newMemberForm.isDeceased ? newMemberForm.deathDate : undefined,
      lunarTithiOfDeath: newMemberForm.isDeceased ? newMemberForm.lunarTithiOfDeath : undefined,
      mandirVerified: true,
      notes: newMemberForm.notes.trim(),
    };

    const updated = [...familyMembers, newMember];
    persistFamilyMembers(updated);
    setIsAddMemberModalOpen(false);
    showToast(t('surfaces.familyRoots.toastMemberAddedTree').replace('{name}', newMember.fullName), 'success', t('surfaces.familyRoots.toastHeadFamilyLineage'));

    // Reset Form
    setNewMemberForm({
      fullName: '',
      gender: 'Male',
      relationship: 'Putra (Son)',
      generation: 3,
      gotra: 'Bharadwaja',
      pravara: 'Angirasa, Barhaspatya, Bharadwaja',
      kuladevata: 'Sri Kashi Vishwanath Mahadev',
      bloodGroup: 'B+',
      dateOfBirth: '2004-05-15',
      isDeceased: false,
      deathDate: '',
      lunarTithiOfDeath: '',
      notes: '',
    });
  };

  const handleBridgeToPitruRegistry = (member: VanshavaliMember) => {
    // Check if already in Pitru registry
    const existing = pitruRecords.find(p => p.ancestorName.toLowerCase() === member.fullName.toLowerCase());
    if (existing) {
      setActiveTab('PITRU_TARPANA');
      showToast(t('surfaces.familyRoots.toastAlreadyRegistered').replace('{name}', member.fullName), 'info');
      return;
    }

    const newPitru: PitruRecordExtended = {
      id: `pit-${Date.now()}`,
      ancestorName: member.fullName,
      relationship: member.relationship,
      gender: member.gender === 'Female' ? 'Female' : 'Male',
      deathGregorianDate: member.deathDate || new Date().toISOString().split('T')[0],
      lunarMasa: 'Bhadrapada',
      lunarPaksha: 'Krishna',
      lunarTithi: member.lunarTithiOfDeath || 'Ashtami',
      preferredTirtha: 'Gaya Kshetra',
      gotra: member.gotra,
      pravara: member.pravara,
      annualShradhAlert: true,
      pindaDaanBooked: false,
      notes: `Bridged directly from Vanshavali Generation ${member.generation} record.`,
    };

    persistPitruRecords([newPitru, ...pitruRecords]);
    setActiveTab('PITRU_TARPANA');
    showToast(
      `Bridged ${member.fullName} to Pitru Tarpana Registry. Annual Shradh alert active. 🕊️`,
      'success',
      'Ancestral Memorial'
    );
  };

  // =========================================================================
  // ACTIONS: PITRU TARPANA (TAB 2)
  // =========================================================================

  const handleAddPitruRecord = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPitruForm.ancestorName.trim()) {
      showToast(t('surfaces.familyRoots.pleaseProvideAncestorName'), 'error');
      return;
    }

    const newRecord: PitruRecordExtended = {
      id: `pit-${Date.now()}`,
      ancestorName: newPitruForm.ancestorName.trim(),
      relationship: newPitruForm.relationship,
      gender: newPitruForm.gender,
      deathGregorianDate: newPitruForm.deathGregorianDate,
      lunarMasa: newPitruForm.lunarMasa,
      lunarPaksha: newPitruForm.lunarPaksha,
      lunarTithi: newPitruForm.lunarTithi,
      preferredTirtha: newPitruForm.preferredTirtha,
      gotra: newPitruForm.gotra.trim() || 'Bharadwaja',
      pravara: newPitruForm.pravara.trim(),
      annualShradhAlert: true,
      pindaDaanBooked: false,
      notes: newPitruForm.notes.trim(),
    };

    persistPitruRecords([newRecord, ...pitruRecords]);
    setIsAddPitruModalOpen(false);
    showToast(t('surfaces.familyRoots.toastAncestorAdded').replace('{name}', newRecord.ancestorName), 'success');
  };

  const handleOpenPurohitBooking = (record: PitruRecordExtended) => {
    setSelectedPitruForBooking(record);
    setIsPurohitBookingModalOpen(true);
  };

  const handleConfirmPurohitBooking = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPitruForBooking) return;

    const updated = pitruRecords.map(p =>
      p.id === selectedPitruForBooking.id
        ? {
            ...p,
            pindaDaanBooked: true,
            purohitAssigned: 'Pt. Vidyadhar Shastri (Ghanapathi, Kashi)',
            lastShradhPerformed: new Date().toISOString().split('T')[0],
          }
        : p
    );
    persistPitruRecords(updated);
    setIsPurohitBookingModalOpen(false);

    showToast(
      `Pinda Daan & Shradh ritual successfully booked for ${selectedPitruForBooking.ancestorName}! Acharya Vidyadhar Shastri allocated. Dakshina: ${inr(purohitBookingForm.dakshinaAmount)} held safely as dakshina. 🪔`,
      'success',
      'Purohit Market Dispatched'
    );
  };

  // =========================================================================
  // ACTIONS: VIVAH & ASTROLOGICAL MILAN (TAB 3)
  // =========================================================================

  const handleSendPrastav = (candidate: VivahProfileExtended) => {
    const updated = vivahProfiles.map(p =>
      p.id === candidate.id ? { ...p, proposalStatus: 'Sent' as const } : p
    );
    persistVivahProfiles(updated);
    showToast(
      `Formal Vivah Prastav dispatched to ${candidate.contactPerson} (${candidate.candidateName}'s family). Waiting for acceptance. 📜`,
      'success',
      'Dharmic Prastav'
    );
  };

  const handleSimulateAcceptProposal = (candidate: VivahProfileExtended) => {
    const updated = vivahProfiles.map(p =>
      p.id === candidate.id
        ? {
            ...p,
            proposalStatus: 'Accepted' as const,
            isPhotoUnlocked: true,
          }
        : p
    );
    persistVivahProfiles(updated);
    showToast(
      `Prastav Accepted by ${candidate.candidateName}'s family! Shastric privacy lock lifted & contact revealed. 💍`,
      'success',
      'Vivah Prastav Accepted'
    );
  };

  const handleOpenKundaliMilan = (candidate: VivahProfileExtended) => {
    setSelectedCandidateForMilan(candidate);
    setIsKundaliModalOpen(true);
  };

  const handleOpenVanshavaliViewer = (candidate: VivahProfileExtended) => {
    setSelectedCandidateForVanshavali(candidate);
    setIsVanshavaliViewModalOpen(true);
  };

  const handleOpenPlanVivah = (candidate: VivahProfileExtended) => {
    setSelectedCandidateForVivahPlan(candidate);
    setIsPlanVivahModalOpen(true);
  };

  // Computed Milan Result for Selected Candidate
  const activeMilanResult = useMemo(() => {
    if (!selectedCandidateForMilan) return null;
    return calculateAshtakootGunaMilan(
      currentUserKarta.gotra,
      currentUserKarta.nakshatra,
      currentUserKarta.rashi,
      currentUserKarta.manglikStatus,
      selectedCandidateForMilan
    );
  }, [selectedCandidateForMilan, currentUserKarta]);

  // Filtered Vivah Profiles
  const filteredVivahProfiles = useMemo(() => {
    return vivahProfiles.filter(p => {
      const matchSearch =
        p.candidateName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.gotra.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.profession.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.city.toLowerCase().includes(searchQuery.toLowerCase());
      const matchGender = selectedGenderFilter === 'All' || p.gender === selectedGenderFilter;
      const matchManglik =
        selectedManglikFilter === 'All' ||
        (selectedManglikFilter === 'Manglik' && p.manglikStatus === 'Manglik') ||
        (selectedManglikFilter === 'Non-Manglik' && p.manglikStatus === 'Non-Manglik');
      return matchSearch && matchGender && matchManglik;
    });
  }, [vivahProfiles, searchQuery, selectedGenderFilter, selectedManglikFilter]);

  // =========================================================================
  // RENDER INTERFACE
  // =========================================================================

  return (
    <div className="min-h-screen bg-temple-100 text-temple-900 flex flex-col font-sans selection:bg-amber-500 selection:text-stone-950 p-4 sm:p-6 lg:p-8 space-y-6">
      
      {/* =====================================================================
          TOP INSTITUTIONAL HEADER & ECOSYSTEM BANNER
      ===================================================================== */}
      <section className="bg-gradient-to-r from-sanctum-ivory via-white to-sanctum-sandal border border-amber-500/30 rounded-3xl p-6 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20"></div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
          <div>
            <div className="flex items-center gap-2 mb-2 flex-wrap">
              <span className="px-3 py-1 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-700 text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm">
                <Sparkles className="w-3.5 h-3.5 text-amber-700" />
                Domain 6 • Dharmic Roots, Memorial & Sacred Union
              </span>
              <span className="text-xs text-temple-500 font-mono">
                {activeWorkspace?.name || 'Sanatan Mandir Trust'} • Karta: {currentUserKarta.fullName} ({currentUserKarta.gotra} Gotra)
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-black text-temple-900 tracking-tight flex items-center gap-3">
              <span>{t('surfaces.familyRoots.familyRootsAncestralMemorialSacredVivah')}</span>
            </h1>

            <p className="text-sm text-temple-600 mt-1 max-w-3xl leading-relaxed">
              Integrated generational Vanshavali tree mapping, automated Pitru Tarpana & Shradh tithi countdowns, and privacy-first Shastric Vivah matchmaking with rigorous Sagotra blocks & 36-Guna Ashtakoot Milan.
            </p>
          </div>

          {/* Quick Metrics Badge */}
          <div className="flex items-center gap-3 bg-temple-50 p-3 rounded-2xl border border-temple-200 backdrop-blur-md shrink-0">
            <div className="text-center px-3 border-r border-temple-200">
              <span className="text-[10px] text-temple-500 uppercase font-black block">Generations</span>
              <span className="text-lg font-black text-amber-700">{t('surfaces.familyRoots.3Generations')}</span>
            </div>
            <div className="text-center px-3 border-r border-temple-200">
              <span className="text-[10px] text-temple-500 uppercase font-black block">{t('surfaces.familyRoots.pitruRecords')}</span>
              <span className="text-lg font-black text-sky-700">{pitruRecords.length} Souls</span>
            </div>
            <div className="text-center px-3">
              <span className="text-[10px] text-temple-500 uppercase font-black block">{t('surfaces.familyRoots.vivahMatches')}</span>
              <span className="text-lg font-black text-rose-600">{vivahProfiles.length} Endorsed</span>
            </div>
          </div>
        </div>

        {/* 3-Tab Navigation Bar */}
        <div className="mt-6 pt-4 border-t border-amber-500/20 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('VANSHAVALI')}
            className={`flex items-center gap-2.5 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-black transition-all cursor-pointer ${
              activeTab === 'VANSHAVALI'
                ? 'bg-gradient-to-r from-amber-500 to-amber-600 text-stone-950 shadow-lg shadow-amber-500/30'
                : 'bg-white text-temple-600 hover:text-temple-900 hover:bg-temple-100 border border-temple-200'
            }`}
          >
            <GitCommit className="w-4 h-4" />
            <span>{t('surfaces.familyRoots.1VanshavaliGenealogyGraph')}</span>
            <span className={`text-[10px] px-2 py-0.5 rounded-full font-black ${
              activeTab === 'VANSHAVALI' ? 'bg-cta text-white' : 'bg-white text-temple-600 border border-temple-200'
            }`}>
              {familyMembers.length} Members
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('PITRU_TARPANA')}
            className={`flex items-center gap-2.5 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-black transition-all cursor-pointer ${
              activeTab === 'PITRU_TARPANA'
                ? 'bg-gradient-to-r from-amber-500 to-amber-600 text-stone-950 shadow-lg shadow-amber-500/30'
                : 'bg-white text-temple-600 hover:text-temple-900 hover:bg-temple-100 border border-temple-200'
            }`}
          >
            <HeartHandshake className="w-4 h-4" />
            <span>{t('surfaces.familyRoots.2PitruTarpanaAncestralShradh')}</span>
            <span className={`text-[10px] px-2 py-0.5 rounded-full font-black ${
              activeTab === 'PITRU_TARPANA' ? 'bg-cta text-white' : 'bg-white text-temple-600 border border-temple-200'
            }`}>
              {pitruRecords.filter(p => !p.pindaDaanBooked).length} Pending
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('VIVAH')}
            className={`flex items-center gap-2.5 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-black transition-all cursor-pointer ${
              activeTab === 'VIVAH'
                ? 'bg-cta text-white shadow-lg shadow-saffron-700/20'
                : 'bg-white text-temple-600 hover:text-temple-900 hover:bg-temple-100 border border-temple-200'
            }`}
          >
            <Heart className="w-4 h-4 fill-current" />
            <span>{t('surfaces.familyRoots.3VivahSanataniMatrimonyMilan')}</span>
            <span className={`text-[10px] px-2 py-0.5 rounded-full font-black ${
              activeTab === 'VIVAH' ? 'bg-cta text-white' : 'bg-white text-temple-600 border border-temple-200'
            }`}>
              36 Guna Engine
            </span>
          </button>
        </div>
      </section>

      {/* =====================================================================
          TAB 1: VANSHAVALI (GENEALOGY GRAPH)
      ===================================================================== */}
      {activeTab === 'VANSHAVALI' && (
        <section className="space-y-6 animate-fadeIn">
          {/* Action Header */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-4 rounded-3xl border border-temple-200">
            <div>
              <h2 className="text-lg font-black text-temple-900 flex items-center gap-2">
                <span>{t('surfaces.familyRoots.pavitraVanshavaliVriksha3TierSacred')}</span>
              </h2>
              <p className="text-xs text-temple-500 mt-0.5">
                Kula Gotra: <span className="font-bold text-amber-700">Bharadwaja</span>{' '}{t('surfaces.familyRoots.pravara')}{' '}<span className="text-temple-600">{t('surfaces.familyRoots.angirasaBarhaspatyaBharadwaja')}</span>{' '}{t('surfaces.familyRoots.kuladevata')}{' '}<span className="text-temple-600">{t('surfaces.familyRoots.sriKashiVishwanath')}</span>
              </p>
            </div>

            <button
              type="button"
              onClick={() => setIsAddMemberModalOpen(true)}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-stone-950 font-black text-xs shadow-md flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>{t('surfaces.familyRoots.addFamilyMember')}</span>
            </button>
          </div>

          {/* Hierarchical Generation Tiers */}
          <div className="space-y-8">
            {[
              { genNumber: 1, title: 'Generation 1: Elders & Grandparents (Pitamaha / Pitamahi)', color: 'border-amber-500/40 bg-amber-50' },
              { genNumber: 2, title: 'Generation 2: Karta, Dharma Patni & Siblings', color: 'border-emerald-500/40 bg-emerald-950/20' },
              { genNumber: 3, title: 'Generation 3: Sons, Daughters & Next Generation (Putra / Putri)', color: 'border-sky-500/40 bg-sky-950/20' },
            ].map(tier => {
              const tierMembers = familyMembers.filter(m => m.generation === tier.genNumber);
              return (
                <div key={tier.genNumber} className="space-y-3">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-amber-400"></span>
                    <h3 className="text-sm font-black text-amber-800 uppercase tracking-wider">{tier.title}</h3>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {tierMembers.map(member => (
                      <div
                        key={member.id}
                        className={`bg-white rounded-3xl border p-5 shadow-xl transition-all relative flex flex-col justify-between ${
                          member.isDeceased ? 'border-temple-200 bg-white/60' : 'border-amber-500/30'
                        }`}
                      >
                        <div>
                          {/* Card Top */}
                          <div className="flex items-start justify-between gap-3 mb-3">
                            <div className="flex items-center gap-3">
                              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center text-lg font-black shadow-md ${
                                member.isDeceased
                                  ? 'bg-temple-100 text-temple-500'
                                  : 'bg-gradient-to-br from-amber-500 to-amber-700 text-stone-950'
                              }`}>
                                {member.gender === 'Female' ? '👩' : '👨'}
                              </div>

                              <div>
                                <h4 className="text-base font-black text-temple-900">{member.fullName}</h4>
                                <span className="text-xs text-amber-700 font-bold block">{member.relationship}</span>
                              </div>
                            </div>

                            {/* Mandir Verified Seal */}
                            {member.mandirVerified && (
                              <div className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-700 text-[10px] font-black shrink-0" title={t('surfaces.familyRoots.vanshavaliVerifiedByKashiMandirTrust')}>
                                <Award className="w-3 h-3 text-amber-700 fill-amber-400" />
                                <span>Verified</span>
                              </div>
                            )}
                          </div>

                          {/* Shastric Metadata Badges */}
                          <div className="space-y-1.5 text-xs bg-temple-50 p-3 rounded-2xl border border-temple-200 mb-3">
                            <div className="flex justify-between">
                              <span className="text-temple-500">Gotra:</span>
                              <span className="font-bold text-amber-800">{member.gotra}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-temple-500">Pravara:</span>
                              <span className="text-temple-600 text-[11px] truncate max-w-[180px] text-right" title={member.pravara}>
                                {member.pravara}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-temple-500">Kuladevata:</span>
                              <span className="text-temple-700 font-medium">{member.kuladevata}</span>
                            </div>
                            {member.bloodGroup && (
                              <div className="flex justify-between">
                                <span className="text-temple-500">{t('org.people.devoteeGrid.bloodGroup')}</span>
                                <span className="font-mono text-emerald-600 font-bold">{member.bloodGroup}</span>
                              </div>
                            )}
                          </div>

                          {member.notes && (
                            <p className="text-[11px] text-temple-500 italic mb-3">"{member.notes}"</p>
                          )}
                        </div>

                        {/* Card Bottom / Action */}
                        <div className="pt-3 border-t border-temple-200 flex items-center justify-between gap-2">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            member.isDeceased
                              ? 'bg-temple-100 text-temple-500 border border-temple-200'
                              : 'bg-emerald-500/10 text-emerald-700 border border-emerald-500/30'
                          }`}>
                            {member.isDeceased ? 'Divangata (Departed)' : 'Ayushmat (Living)'}
                          </span>

                          {member.isDeceased ? (
                            <button
                              type="button"
                              onClick={() => handleBridgeToPitruRegistry(member)}
                              className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-700 border border-amber-500/40 text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
                            >
                              <span>{t('surfaces.familyRoots.bridgeToPitruRegistry')}</span>
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          ) : (
                            <span className="text-[10px] text-stone-500 font-mono">Gen {member.generation} Lineage</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* =====================================================================
          TAB 2: PITRU TARPANA (ANCESTRAL SHRADH REGISTRY)
      ===================================================================== */}
      {activeTab === 'PITRU_TARPANA' && (
        <section className="space-y-6 animate-fadeIn">
          {/* Header Controls */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-4 rounded-3xl border border-temple-200">
            <div>
              <h2 className="text-lg font-black text-temple-900 flex items-center gap-2">
                <span>{t('surfaces.familyRoots.ancestralPitruTarpanaAnnualShradhRegister')}</span>
              </h2>
              <p className="text-xs text-temple-500 mt-0.5">
                Calculate lunar shradh tithis, track Gaya/Kashi pinda daan memorials, and dispatch automated rituals to verified Vedic Acharyas.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setIsAddPitruModalOpen(true)}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-stone-950 font-black text-xs shadow-md flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{t('surfaces.familyRoots.addDepartedAncestor')}</span>
            </button>
          </div>

          {/* Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {pitruRecords.map(record => {
              // Simulated Shradh Countdown (e.g. 14 Days)
              const daysRemaining = record.lunarTithi === 'Ashtami' ? 14 : record.lunarTithi === 'Navami' ? 15 : 22;
              return (
                <div
                  key={record.id}
                  className="bg-white rounded-3xl border border-temple-200 p-5 shadow-xl flex flex-col justify-between space-y-4 hover:border-amber-500/40 transition-colors"
                >
                  <div>
                    {/* Card Top */}
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-2xl bg-temple-100 border border-temple-200 flex items-center justify-center text-xl shadow-md">
                          🕊️
                        </div>
                        <div>
                          <h3 className="text-base font-black text-temple-900">{record.ancestorName}</h3>
                          <span className="text-xs text-amber-700 font-bold">{record.relationship}</span>
                        </div>
                      </div>

                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-temple-100 text-temple-600 border border-temple-200">
                        {record.preferredTirtha}
                      </span>
                    </div>

                    {/* Active Countdown Badge */}
                    <div className="my-3 p-3 rounded-2xl bg-amber-50 border border-amber-500/30 flex items-center justify-between">
                      <div>
                        <span className="text-[10px] text-amber-700 uppercase font-black block">{t('surfaces.familyRoots.annualShradhTithi')}</span>
                        <span className="text-xs font-bold text-amber-800">
                          {record.lunarMasa} {record.lunarPaksha} {record.lunarTithi}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-xs font-black text-emerald-600 bg-emerald-950/60 px-2 py-1 rounded-lg border border-emerald-500/30 block">
                          In {daysRemaining} Days
                        </span>
                      </div>
                    </div>

                    {/* Metadata Grid */}
                    <div className="space-y-1.5 text-xs bg-temple-100 p-3 rounded-2xl border border-temple-200">
                      <div className="flex justify-between">
                        <span className="text-temple-500">{t('surfaces.familyRoots.dateOfDemise')}</span>
                        <span className="font-mono text-temple-700">{record.deathGregorianDate}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-temple-500">{t('surfaces.familyRoots.gotraPravara')}</span>
                        <span className="text-temple-600">{record.gotra}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-temple-500">{t('surfaces.familyRoots.lastTarpanam')}</span>
                        <span className="text-emerald-600 font-medium">{record.lastShradhPerformed || 'Last Pitru Paksha'}</span>
                      </div>
                    </div>

                    {record.notes && (
                      <p className="text-[11px] text-temple-500 italic mt-2">"{record.notes}"</p>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="pt-3 border-t border-temple-200 flex items-center justify-between gap-2">
                    {record.pindaDaanBooked ? (
                      <div className="w-full py-2 px-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between">
                        <span className="text-xs text-emerald-700 font-bold flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          <span>{t('surfaces.familyRoots.purohitAllocated')}</span>
                        </span>
                        <span className="text-[10px] text-temple-500 font-mono">{t('surfaces.familyRoots.dakshinaLocked')}</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleOpenPurohitBooking(record)}
                        className="w-full py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-stone-950 font-black text-xs shadow-md flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                      >
                        <Flame className="w-3.5 h-3.5 fill-stone-950" />
                        <span>{t('surfaces.familyRoots.bookPindaDaanShradhRitual')}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* =====================================================================
          TAB 3: VIVAH (SANATANI MATRIMONY & GUNA MILAN ENGINE)
      ===================================================================== */}
      {activeTab === 'VIVAH' && (
        <section className="space-y-6 animate-fadeIn">
          {/* Header & Controls */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 bg-white p-4 rounded-3xl border border-temple-200">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative flex-1 min-w-[220px]">
                <input
                  type="text"
                  placeholder={t('surfaces.familyRoots.searchCandidateNameProfessionGotraCity')}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-temple-100 border border-temple-200 rounded-xl pl-4 pr-4 py-2 text-xs text-temple-800 placeholder-stone-400 focus:outline-none focus:border-amber-500 transition-colors"
                />
              </div>

              {/* Gender Filter */}
              <select
                value={selectedGenderFilter}
                onChange={(e) => setSelectedGenderFilter(e.target.value as any)}
                className="bg-temple-100 border border-temple-200 rounded-xl px-3 py-2 text-xs text-temple-600 focus:outline-none focus:border-amber-500"
              >
                <option value="All">{t('surfaces.familyRoots.allGenders')}</option>
                <option value="Female">{t('surfaces.familyRoots.bridesVadhu')}</option>
                <option value="Male">{t('surfaces.familyRoots.groomsVara')}</option>
              </select>

              {/* Manglik Filter */}
              <select
                value={selectedManglikFilter}
                onChange={(e) => setSelectedManglikFilter(e.target.value as any)}
                className="bg-temple-100 border border-temple-200 rounded-xl px-3 py-2 text-xs text-temple-600 focus:outline-none focus:border-amber-500"
              >
                <option value="All">{t('surfaces.familyRoots.allManglikStatus')}</option>
                <option value="Non-Manglik">Non-Manglik</option>
                <option value="Manglik">Manglik</option>
              </select>
            </div>

            {/* Current Karta Profile Indicator */}
            <div className="bg-temple-100 px-3.5 py-2 rounded-2xl border border-temple-200 text-xs shrink-0 flex items-center gap-2">
              <span className="text-temple-500">{t('surfaces.familyRoots.activeEvaluator')}</span>
              <span className="font-black text-amber-700">{currentUserKarta.fullName}</span>
              <span className="text-[10px] text-stone-500 font-mono">({currentUserKarta.gotra} Gotra)</span>
            </div>
          </div>

          {/* Profiles Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredVivahProfiles.map(candidate => {
              const isSagotra = candidate.gotra.toLowerCase() === currentUserKarta.gotra.toLowerCase();
              return (
                <div
                  key={candidate.id}
                  className={`bg-white rounded-3xl border p-5 shadow-2xl flex flex-col justify-between space-y-4 transition-all relative ${
                    isSagotra
                      ? 'border-rose-600/50 bg-gradient-to-b from-amber-50 to-white'
                      : 'border-temple-200 hover:border-amber-500/40'
                  }`}
                >
                  <div>
                    {/* Card Top: Photo with Shastric Privacy Mask */}
                    <div className="relative w-full h-48 rounded-2xl overflow-hidden bg-temple-100 mb-4 border border-temple-200">
                      <img
                        src={candidate.photoUrl}
                        alt={candidate.candidateName}
                        className={`w-full h-full object-cover transition-all duration-300 ${
                          candidate.isPhotoUnlocked ? 'filter-none' : 'filter blur-xl scale-110 opacity-60'
                        }`}
                      />

                      {/* Privacy Shield Overlay if Locked */}
                      {!candidate.isPhotoUnlocked && (
                        <div className="absolute inset-0 bg-stone-950/70 backdrop-blur-md flex flex-col items-center justify-center p-4 text-center">
                          <Lock className="w-6 h-6 text-amber-700 mb-1.5" />
                          <span className="text-xs font-black text-temple-900">{t('surfaces.familyRoots.shastricPrivacyShield')}</span>
                          <p className="text-[10px] text-temple-600 mt-1 max-w-[220px]">
                            Photo blurred for modesty & protection. Send Prastav to request family access.
                          </p>
                        </div>
                      )}

                      {/* Mandir Verified Seal Tag */}
                      {candidate.mandirVerified && (
                        <div className="absolute top-3 left-3 bg-temple-50 backdrop-blur-md border border-amber-500/40 text-amber-700 px-2.5 py-1 rounded-full text-[10px] font-black flex items-center gap-1 shadow-lg">
                          <Award className="w-3 h-3 text-amber-700 fill-amber-400" />
                          <span>{t('surfaces.familyRoots.mandirEndorsed')}</span>
                        </div>
                      )}

                      {/* Sagotra Warning Pill if Same Gotra */}
                      {isSagotra && (
                        <div className="absolute top-3 right-3 bg-rose-600 text-white px-2 py-0.5 rounded-full text-[10px] font-black flex items-center gap-1 shadow-lg animate-pulse">
                          <AlertTriangle className="w-3 h-3" />
                          <span>{t('surfaces.familyRoots.sagotraAlert')}</span>
                        </div>
                      )}
                    </div>

                    {/* Candidate Details */}
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-lg font-black text-temple-900">{candidate.candidateName}</h3>
                          <span className="text-xs text-amber-700 font-bold">
                            {candidate.age} yrs • {candidate.profession}
                          </span>
                        </div>
                        <span className="text-xs font-mono text-temple-500">{candidate.city}</span>
                      </div>

                      {/* Astrological Metrics Grid */}
                      <div className="mt-3 grid grid-cols-2 gap-2 text-xs bg-temple-100 p-3 rounded-2xl border border-temple-200">
                        <div>
                          <span className="text-[10px] text-stone-500 uppercase font-bold block">Gotra</span>
                          <span className={`font-black ${isSagotra ? 'text-rose-600' : 'text-amber-800'}`}>
                            {candidate.gotra}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-stone-500 uppercase font-bold block">Nakshatra</span>
                          <span className="font-bold text-temple-700">{candidate.nakshatra}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-stone-500 uppercase font-bold block">Rashi</span>
                          <span className="font-bold text-temple-700">{candidate.rashi}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-stone-500 uppercase font-bold block">Manglik</span>
                          <span className={`font-bold ${
                            candidate.manglikStatus === 'Non-Manglik' ? 'text-emerald-600' : 'text-amber-700'
                          }`}>
                            {candidate.manglikStatus}
                          </span>
                        </div>
                      </div>

                      {/* Contact Preview / Reveal */}
                      {candidate.isPhotoUnlocked && (
                        <div className="mt-2 p-2.5 rounded-xl bg-emerald-950/30 border border-emerald-500/30 text-[11px] text-emerald-200 space-y-0.5">
                          <div className="font-bold text-emerald-700">{t('surfaces.familyRoots.guardianContactRevealed')}</div>
                          <div>{candidate.contactPerson} • {candidate.contactPhone}</div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="pt-3 border-t border-temple-200 space-y-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenKundaliMilan(candidate)}
                        className="flex-1 py-2 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 border border-amber-500/30 font-black text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Compass className="w-3.5 h-3.5 text-amber-700" />
                        <span>{t('surfaces.familyRoots.checkCompatibility')}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenVanshavaliViewer(candidate)}
                        className="px-3 py-2 rounded-xl bg-white hover:bg-temple-50 text-temple-700 text-xs font-bold transition-colors cursor-pointer"
                        title={t('surfaces.familyRoots.viewCandidateFamilyVanshavali')}
                      >
                        <GitCommit className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Prastav State Button */}
                    {candidate.proposalStatus === 'Accepted' ? (
                      <button
                        type="button"
                        onClick={() => handleOpenPlanVivah(candidate)}
                        className="w-full py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-stone-950 font-black text-xs shadow-md flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                      >
                        <Heart className="w-3.5 h-3.5 fill-current" />
                        <span>{t('surfaces.familyRoots.planSacredVivahMuhuratMandir')}</span>
                      </button>
                    ) : candidate.proposalStatus === 'Sent' ? (
                      <div className="flex items-center gap-2">
                        <div className="flex-1 py-1.5 rounded-xl bg-temple-100 text-temple-500 text-xs font-bold text-center">
                          Prastav Dispatched ✓
                        </div>
                        <button
                          type="button"
                          onClick={() => handleSimulateAcceptProposal(candidate)}
                          className="px-2.5 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-700 border border-amber-500/40 text-[10px] font-bold cursor-pointer"
                          title={t('surfaces.familyRoots.simulateCandidateFamilyAcceptingProposal')}
                        >
                          Simulate Accept
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleSendPrastav(candidate)}
                        disabled={isSagotra}
                        className={`w-full py-2 rounded-xl text-xs font-black shadow-md flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                          isSagotra
                            ? 'bg-temple-100 text-temple-500 cursor-not-allowed border border-temple-200'
                            : 'bg-cta hover:bg-cta-hover text-white'
                        }`}
                      >
                        <Heart className="w-3.5 h-3.5" />
                        <span>{isSagotra ? 'Blocked (Sagotra Prohibited)' : 'Send Formal Prastav'}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* =====================================================================
          MODAL 1: ADD FAMILY MEMBER TO VANSHAVALI
      ===================================================================== */}
      {isAddMemberModalOpen && (
        <div className="fixed inset-0 z-50 bg-stone-950/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-white border border-amber-500/40 rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl relative max-h-[90vh] overflow-y-auto custom-scrollbar">
            <button
              type="button"
              onClick={() => setIsAddMemberModalOpen(false)}
              className="absolute top-5 right-5 text-temple-500 hover:text-temple-900"
            >
              <X className="w-5 h-5" />
            </button>

            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-amber-700 bg-amber-500/10 px-2 py-0.5 rounded-full">
                Vanshavali Expansion
              </span>
              <h3 className="text-lg font-black text-temple-900 mt-1">{t('surfaces.familyRoots.addFamilyMemberToTree')}</h3>
            </div>

            <form onSubmit={handleAddFamilyMember} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-temple-600 font-bold block mb-1">{t('surfaces.familyRoots.fullName')}</label>
                  <input
                    type="text"
                    required
                    placeholder={t('surfaces.familyRoots.eGSomeshSharma')}
                    value={newMemberForm.fullName}
                    onChange={(e) => setNewMemberForm({ ...newMemberForm, fullName: e.target.value })}
                    className="w-full bg-temple-100 border border-temple-200 rounded-xl px-3.5 py-2 text-temple-800 focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="text-temple-600 font-bold block mb-1">Gender</label>
                  <select
                    value={newMemberForm.gender}
                    onChange={(e) => setNewMemberForm({ ...newMemberForm, gender: e.target.value as any })}
                    className="w-full bg-temple-100 border border-temple-200 rounded-xl px-3 py-2 text-temple-800 focus:outline-none focus:border-amber-500"
                  >
                    <option value="Male">{t('surfaces.familyRoots.malePurusha')}</option>
                    <option value="Female">{t('surfaces.familyRoots.femaleStree')}</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-temple-600 font-bold block mb-1">{t('ritual.shradh.relationship')}</label>
                  <input
                    type="text"
                    required
                    placeholder={t('surfaces.familyRoots.eGPutraSonDadiJi')}
                    value={newMemberForm.relationship}
                    onChange={(e) => setNewMemberForm({ ...newMemberForm, relationship: e.target.value })}
                    className="w-full bg-temple-100 border border-temple-200 rounded-xl px-3.5 py-2 text-temple-800 focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="text-temple-600 font-bold block mb-1">{t('surfaces.familyRoots.generationTier')}</label>
                  <select
                    value={newMemberForm.generation}
                    onChange={(e) => setNewMemberForm({ ...newMemberForm, generation: Number(e.target.value) as any })}
                    className="w-full bg-temple-100 border border-temple-200 rounded-xl px-3 py-2 text-temple-800 focus:outline-none focus:border-amber-500"
                  >
                    <option value={1}>{t('surfaces.familyRoots.generation1EldersGrandparents')}</option>
                    <option value={2}>{t('surfaces.familyRoots.generation2KartaDharmaPatni')}</option>
                    <option value={3}>{t('surfaces.familyRoots.generation3ChildrenSonsDaughters')}</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-temple-600 font-bold block mb-1">Gotra</label>
                  <input
                    type="text"
                    required
                    value={newMemberForm.gotra}
                    onChange={(e) => setNewMemberForm({ ...newMemberForm, gotra: e.target.value })}
                    className="w-full bg-temple-100 border border-temple-200 rounded-xl px-3.5 py-2 text-temple-800 focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="text-temple-600 font-bold block mb-1">{t('org.people.devoteeGrid.pravaraRishis')}</label>
                  <input
                    type="text"
                    placeholder={t('surfaces.familyRoots.eGAngirasaBarhaspatyaBharadwaja')}
                    value={newMemberForm.pravara}
                    onChange={(e) => setNewMemberForm({ ...newMemberForm, pravara: e.target.value })}
                    className="w-full bg-temple-100 border border-temple-200 rounded-xl px-3.5 py-2 text-temple-800 focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-temple-600 font-bold block mb-1">Kuladevata</label>
                  <input
                    type="text"
                    value={newMemberForm.kuladevata}
                    onChange={(e) => setNewMemberForm({ ...newMemberForm, kuladevata: e.target.value })}
                    className="w-full bg-temple-100 border border-temple-200 rounded-xl px-3.5 py-2 text-temple-800 focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="text-temple-600 font-bold block mb-1">{t('org.people.devoteeGrid.bloodGroup2')}</label>
                  <input
                    type="text"
                    placeholder={t('surfaces.familyRoots.eGBOA')}
                    value={newMemberForm.bloodGroup}
                    onChange={(e) => setNewMemberForm({ ...newMemberForm, bloodGroup: e.target.value })}
                    className="w-full bg-temple-100 border border-temple-200 rounded-xl px-3.5 py-2 text-temple-800 focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              {/* Deceased Toggle */}
              <div className="p-3 rounded-2xl bg-temple-100 border border-temple-200 space-y-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newMemberForm.isDeceased}
                    onChange={(e) => setNewMemberForm({ ...newMemberForm, isDeceased: e.target.checked })}
                    className="rounded border-temple-200 text-amber-500 focus:ring-amber-500"
                  />
                  <span className="font-bold text-temple-700">{t('surfaces.familyRoots.markAsDepartedDivangata')}</span>
                </label>

                {newMemberForm.isDeceased && (
                  <div className="grid grid-cols-2 gap-3 pt-2">
                    <div>
                      <label className="text-temple-500 block mb-1 text-[11px]">{t('surfaces.familyRoots.gregorianDateOfDemise')}</label>
                      <input
                        type="date"
                        value={newMemberForm.deathDate}
                        onChange={(e) => setNewMemberForm({ ...newMemberForm, deathDate: e.target.value })}
                        className="w-full bg-white border border-temple-200 rounded-xl px-2.5 py-1.5 text-temple-900"
                      />
                    </div>
                    <div>
                      <label className="text-temple-500 block mb-1 text-[11px]">{t('surfaces.familyRoots.lunarTithiOfDemise')}</label>
                      <input
                        type="text"
                        placeholder={t('surfaces.familyRoots.eGBhadrapadaKrishnaAshtami')}
                        value={newMemberForm.lunarTithiOfDeath}
                        onChange={(e) => setNewMemberForm({ ...newMemberForm, lunarTithiOfDeath: e.target.value })}
                        className="w-full bg-white border border-temple-200 rounded-xl px-2.5 py-1.5 text-temple-900"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddMemberModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-white hover:bg-temple-50 text-temple-600 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-stone-950 font-black shadow-lg cursor-pointer"
                >
                  Save Member to Tree
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 2: ADD PITRU RECORD
      ===================================================================== */}
      {isAddPitruModalOpen && (
        <div className="fixed inset-0 z-50 bg-stone-950/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-white border border-amber-500/40 rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl relative max-h-[90vh] overflow-y-auto custom-scrollbar">
            <button
              type="button"
              onClick={() => setIsAddPitruModalOpen(false)}
              className="absolute top-5 right-5 text-temple-500 hover:text-temple-900"
            >
              <X className="w-5 h-5" />
            </button>

            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-amber-700 bg-amber-500/10 px-2 py-0.5 rounded-full">
                Pitru Memorial Registry
              </span>
              <h3 className="text-lg font-black text-temple-900 mt-1">{t('surfaces.familyRoots.registerDepartedAncestor')}</h3>
            </div>

            <form onSubmit={handleAddPitruRecord} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-temple-600 font-bold block mb-1">{t('ritual.shradh.ancestorName')}</label>
                  <input
                    type="text"
                    required
                    placeholder={t('surfaces.familyRoots.eGPtRamakantSharma')}
                    value={newPitruForm.ancestorName}
                    onChange={(e) => setNewPitruForm({ ...newPitruForm, ancestorName: e.target.value })}
                    className="w-full bg-temple-100 border border-temple-200 rounded-xl px-3.5 py-2 text-temple-800 focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="text-temple-600 font-bold block mb-1">{t('ritual.shradh.relationship')}</label>
                  <input
                    type="text"
                    required
                    placeholder={t('surfaces.familyRoots.eGDadaJiPaternalGrandfather')}
                    value={newPitruForm.relationship}
                    onChange={(e) => setNewPitruForm({ ...newPitruForm, relationship: e.target.value })}
                    className="w-full bg-temple-100 border border-temple-200 rounded-xl px-3.5 py-2 text-temple-800 focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-temple-600 font-bold block mb-1">{t('surfaces.familyRoots.lunarMasa')}</label>
                  <select
                    value={newPitruForm.lunarMasa}
                    onChange={(e) => setNewPitruForm({ ...newPitruForm, lunarMasa: e.target.value })}
                    className="w-full bg-temple-100 border border-temple-200 rounded-xl px-2 py-2 text-temple-900"
                  >
                    {['Chaitra', 'Vaishakha', 'Jyeshtha', 'Ashadha', 'Shravana', 'Bhadrapada', 'Ashwin', 'Kartika', 'Margashirsha', 'Pausha', 'Magha', 'Phalguna'].map(m => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-temple-600 font-bold block mb-1">Paksha</label>
                  <select
                    value={newPitruForm.lunarPaksha}
                    onChange={(e) => setNewPitruForm({ ...newPitruForm, lunarPaksha: e.target.value as any })}
                    className="w-full bg-temple-100 border border-temple-200 rounded-xl px-2 py-2 text-temple-900"
                  >
                    <option value="Krishna">{t('surfaces.familyRoots.krishnaWaning')}</option>
                    <option value="Shukla">{t('surfaces.familyRoots.shuklaWaxing')}</option>
                  </select>
                </div>
                <div>
                  <label className="text-temple-600 font-bold block mb-1">Tithi</label>
                  <select
                    value={newPitruForm.lunarTithi}
                    onChange={(e) => setNewPitruForm({ ...newPitruForm, lunarTithi: e.target.value })}
                    className="w-full bg-temple-100 border border-temple-200 rounded-xl px-2 py-2 text-temple-900"
                  >
                    {['Pratipada', 'Dwitiya', 'Tritiya', 'Chaturthi', 'Panchami', 'Shashti', 'Saptami', 'Ashtami', 'Navami', 'Dashami', 'Ekadashi', 'Dwadashi', 'Trayodashi', 'Chaturdashi', 'Amavasya'].map(t => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-temple-600 font-bold block mb-1">{t('surfaces.familyRoots.dateOfDemise2')}</label>
                  <input
                    type="date"
                    required
                    value={newPitruForm.deathGregorianDate}
                    onChange={(e) => setNewPitruForm({ ...newPitruForm, deathGregorianDate: e.target.value })}
                    className="w-full bg-temple-100 border border-temple-200 rounded-xl px-3.5 py-2 text-temple-900"
                  />
                </div>
                <div>
                  <label className="text-temple-600 font-bold block mb-1">{t('surfaces.familyRoots.preferredTirthaKshetra')}</label>
                  <select
                    value={newPitruForm.preferredTirtha}
                    onChange={(e) => setNewPitruForm({ ...newPitruForm, preferredTirtha: e.target.value as any })}
                    className="w-full bg-temple-100 border border-temple-200 rounded-xl px-3 py-2 text-temple-900"
                  >
                    <option value="Gaya Kshetra">{t('surfaces.familyRoots.gayaKshetraPhalguRiver')}</option>
                    <option value="Kashi Manikarnika">{t('surfaces.familyRoots.kashiManikarnikaGanga')}</option>
                    <option value="Haridwar Brahma Kund">{t('surfaces.familyRoots.haridwarBrahmaKund')}</option>
                    <option value="Prayagraj Sangam">{t('surfaces.familyRoots.prayagrajTriveniSangam')}</option>
                    <option value="Local Mandir">{t('surfaces.familyRoots.localMandirSanctum')}</option>
                  </select>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddPitruModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-white hover:bg-temple-50 text-temple-600 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-stone-950 font-black shadow-lg cursor-pointer"
                >
                  Register in Memorial
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 3: ASHTAKOOT GUNA MILAN & COMPATIBILITY ENGINE (TAB 3)
      ===================================================================== */}
      {isKundaliModalOpen && selectedCandidateForMilan && activeMilanResult && (
        <div className="fixed inset-0 z-50 bg-stone-950/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-white border border-amber-500/50 rounded-3xl max-w-2xl w-full p-6 space-y-5 shadow-2xl relative max-h-[92vh] overflow-y-auto custom-scrollbar">
            <button
              type="button"
              onClick={() => setIsKundaliModalOpen(false)}
              className="absolute top-5 right-5 text-temple-500 hover:text-temple-900"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Header */}
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-amber-700 bg-amber-500/10 px-2.5 py-0.5 rounded-full border border-amber-500/30">
                Vedic Shastric Astrological Engine
              </span>
              <h3 className="text-xl font-black text-temple-900 mt-1">
                Ashtakoot Guna Milan (36 Points)
              </h3>
              <p className="text-xs text-temple-600">
                Comparing <span className="text-amber-700 font-bold">{currentUserKarta.fullName}</span> ({currentUserKarta.nakshatra}, {currentUserKarta.rashi}) with <span className="text-rose-600 font-bold">{selectedCandidateForMilan.candidateName}</span> ({selectedCandidateForMilan.nakshatra}, {selectedCandidateForMilan.rashi})
              </p>
              {/* H-3: honest disclaimer — simplified illustration, not a jyotishi's analysis */}
              <p className="text-[11px] text-amber-700/90 mt-2 leading-relaxed border-t border-temple-200/60 pt-2">
                <strong>{t('devotee.vivah.disclaimerTitle')}</strong> this score is a simplified estimate for browsing and is
                not a substitute for a qualified jyotishi's kundali analysis. Please consult your
                family purohit before any marriage decision.
              </p>
            </div>

            {/* CRITICAL SAGOTRA HARD BLOCK ALERT */}
            {activeMilanResult.insufficientData ? (
              /* JY-FIX-B (JY-12): honest no-score state — a profile is
                 missing a recognisable nakshatra/rashi, so the desk
                 says so instead of inventing a number. */
              <div className="p-5 rounded-2xl bg-amber-50 border border-amber-500/40 text-amber-800 space-y-2">
                <div className="flex items-center gap-2 font-black text-sm uppercase tracking-wider">
                  <AlertTriangle className="w-5 h-5" />
                  <span>{activeMilanResult.verdictTitle}</span>
                </div>
                <p className="text-xs leading-relaxed">{activeMilanResult.description}</p>
              </div>
            ) : activeMilanResult.isSagotraBlocked ? (
              <div className="p-5 rounded-2xl bg-rose-950/70 border-2 border-rose-600 text-rose-200 space-y-2 animate-shake">
                <div className="flex items-center gap-2 text-rose-600 font-black text-sm uppercase tracking-wider">
                  <AlertTriangle className="w-5 h-5 text-rose-500" />
                  <span>{t('surfaces.familyRoots.sagotraHardBlockMarriageProhibited')}</span>
                </div>
                <p className="text-xs leading-relaxed">
                  {activeMilanResult.sagotraDetails}
                </p>
                <div className="text-[11px] text-rose-600/90 pt-2 border-t border-rose-800">
                  Shastric Mandate: Apastamba Grihya Sutra prohibits union between persons who trace ancestry to the same Rishi pravara. This safeguard protects the genetic vigor and purity of the Dharmic kulam.
                </div>
              </div>
            ) : (
              /* Guna Milan Score Banner */
              <div className={`p-5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                activeMilanResult.totalScore >= 33
                  ? 'bg-purple-950/40 border-purple-500/40 text-purple-200'
                  : activeMilanResult.totalScore >= 25
                  ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
                  : activeMilanResult.totalScore >= 18
                  ? 'bg-amber-50 border-amber-500/40 text-amber-800'
                  : 'bg-rose-950/40 border-rose-500/40 text-rose-200'
              }`}>
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider block opacity-80">
                    Total Compatibility Score
                  </span>
                  <div className="text-3xl font-black mt-0.5 flex items-baseline gap-1">
                    <span>{activeMilanResult.totalScore}</span>
                    <span className="text-base text-temple-500">/ 36 Gunas</span>
                  </div>
                  <span className="text-xs font-bold block mt-1">
                    Verdict: {activeMilanResult.verdictTitle}
                  </span>
                </div>

                <div className="text-right sm:max-w-xs text-xs opacity-90">
                  {activeMilanResult.description}
                </div>
              </div>
            )}

            {/* Manglik Reconciliation Panel */}
            <div className="bg-temple-100 p-4 rounded-2xl border border-temple-200 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-temple-600">{t('surfaces.familyRoots.manglikDoshaStatus')}</span>
                <span className={`font-black px-2 py-0.5 rounded-full text-[10px] uppercase ${
                  activeMilanResult.manglikMatch.status === 'Harmonious'
                    ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/30'
                    : 'bg-amber-500/10 text-amber-700 border border-amber-500/30'
                }`}>
                  {activeMilanResult.manglikMatch.status}
                </span>
              </div>
              <p className="text-temple-500 text-[11px]">{activeMilanResult.manglikMatch.description}</p>
              {activeMilanResult.manglikMatch.remedy && (
                <div className="mt-2 p-2 rounded-xl bg-amber-50 border border-amber-500/30 text-amber-700 text-[11px]">
                  <span className="font-bold">{t('surfaces.familyRoots.remedialShanti')}{' '}</span>
                  {activeMilanResult.manglikMatch.remedy}
                </div>
              )}
            </div>

            {/* 8 Kootas Detailed Breakdown */}
            {!activeMilanResult.isSagotraBlocked && !activeMilanResult.insufficientData && (
              <div className="space-y-2.5">
                <span className="text-xs font-black text-amber-700 uppercase tracking-wider block">
                  Eightfold Koota Breakdown (36 Gunas)
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {Object.values(activeMilanResult.kootas).map((koota) => {
                    const pct = (koota.obtainedScore / koota.maxScore) * 100;
                    return (
                      <div key={koota.name} className="bg-temple-50 p-3 rounded-2xl border border-temple-200 text-xs space-y-1.5">
                        <div className="flex justify-between items-center">
                          <span className="font-black text-temple-700">{koota.name}</span>
                          <span className="font-bold text-amber-700">
                            {koota.obtainedScore} / {koota.maxScore}
                          </span>
                        </div>
                        <div className="w-full h-1.5 bg-temple-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              pct >= 80 ? 'bg-emerald-500' : pct >= 50 ? 'bg-amber-500' : 'bg-rose-500'
                            }`}
                            style={{ width: `${pct}%` }}
                          ></div>
                        </div>
                        <span className="text-[10px] text-temple-500 block">{koota.meaning}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Actions */}
            <div className="pt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsKundaliModalOpen(false)}
                className="px-5 py-2 rounded-xl bg-white hover:bg-temple-50 text-temple-700 text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 4: CANDIDATE FAMILY VANSHAVALI VIEWER
      ===================================================================== */}
      {isVanshavaliViewModalOpen && selectedCandidateForVanshavali && (
        <div className="fixed inset-0 z-50 bg-stone-950/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-white border border-amber-500/40 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl relative text-xs">
            <button
              type="button"
              onClick={() => setIsVanshavaliViewModalOpen(false)}
              className="absolute top-5 right-5 text-temple-500 hover:text-temple-900"
            >
              <X className="w-5 h-5" />
            </button>

            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-amber-700 bg-amber-500/10 px-2 py-0.5 rounded-full">
                Sanatani Lineage Verification
              </span>
              <h3 className="text-lg font-black text-temple-900 mt-1">
                {selectedCandidateForVanshavali.candidateName}'s Family Roots
              </h3>
            </div>

            <div className="bg-temple-100 p-4 rounded-2xl border border-temple-200 space-y-2">
              <div className="flex justify-between">
                <span className="text-temple-500">{t('surfaces.familyRoots.paternalGotra')}</span>
                <span className="font-black text-amber-800">{selectedCandidateForVanshavali.gotra}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-temple-500">{t('surfaces.familyRoots.pravaraRishis')}</span>
                <span className="text-temple-700">{selectedCandidateForVanshavali.pravara}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-temple-500">Kuladevata:</span>
                <span className="text-temple-700">{selectedCandidateForVanshavali.kuladevata}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-temple-500">{t('surfaces.familyRoots.mandirVerification')}</span>
                <span className="text-emerald-600 font-bold">{selectedCandidateForVanshavali.verificationBadge}</span>
              </div>
            </div>

            <div>
              <span className="font-bold text-temple-600 block mb-1">{t('surfaces.familyRoots.aboutFamilyTraditions')}</span>
              <p className="text-temple-600 bg-temple-50 p-3 rounded-xl border border-temple-200 leading-relaxed">
                {selectedCandidateForVanshavali.aboutFamily}
              </p>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setIsVanshavaliViewModalOpen(false)}
                className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-black cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 5: BOOK PINDA DAAN & SHRADH PUROHIT
      ===================================================================== */}
      {isPurohitBookingModalOpen && selectedPitruForBooking && (
        <div className="fixed inset-0 z-50 bg-stone-950/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-white border border-amber-500/40 rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl relative text-xs">
            <button
              type="button"
              onClick={() => setIsPurohitBookingModalOpen(false)}
              className="absolute top-5 right-5 text-temple-500 hover:text-temple-900"
            >
              <X className="w-5 h-5" />
            </button>

            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-amber-700 bg-amber-500/10 px-2 py-0.5 rounded-full">
                Purohit Marketplace Bridge
              </span>
              <h3 className="text-lg font-black text-temple-900 mt-1">
                Book Pinda Daan for {selectedPitruForBooking.ancestorName}
              </h3>
              <p className="text-temple-500">
                Tirtha: {selectedPitruForBooking.preferredTirtha} • Gotra: {selectedPitruForBooking.gotra}
              </p>
            </div>

            <form onSubmit={handleConfirmPurohitBooking} className="space-y-3">
              <div>
                <label className="text-temple-600 font-bold block mb-1">{t('surfaces.familyRoots.ritualService')}</label>
                <input
                  type="text"
                  disabled
                  value={`Complete Pinda Daan, Tila Tarpanam & Shradh Path (${selectedPitruForBooking.lunarMasa} ${selectedPitruForBooking.lunarTithi})`}
                  className="w-full bg-temple-100 border border-temple-200 rounded-xl px-3 py-2 text-temple-600 font-medium"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-temple-600 font-bold block mb-1">Dakshina, held safely ({wsCurrency.symbol})</label>
                  <input
                    type="number"
                    value={purohitBookingForm.dakshinaAmount}
                    onChange={(e) => setPurohitBookingForm({ ...purohitBookingForm, dakshinaAmount: Number(e.target.value) })}
                    className="w-full bg-temple-100 border border-temple-200 rounded-xl px-3 py-2 text-amber-700 font-black"
                  />
                </div>
                <div>
                  <label className="text-temple-600 font-bold block mb-1">{t('surfaces.familyRoots.executionDate')}</label>
                  <input
                    type="date"
                    value={purohitBookingForm.bookingDate}
                    onChange={(e) => setPurohitBookingForm({ ...purohitBookingForm, bookingDate: e.target.value })}
                    className="w-full bg-temple-100 border border-temple-200 rounded-xl px-3 py-2 text-temple-900"
                  />
                </div>
              </div>

              <div>
                <label className="text-temple-600 font-bold block mb-1">{t('surfaces.familyRoots.sacredSankalpaNotes')}</label>
                <textarea
                  rows={2}
                  value={purohitBookingForm.specialSankalp}
                  onChange={(e) => setPurohitBookingForm({ ...purohitBookingForm, specialSankalp: e.target.value })}
                  className="w-full bg-temple-100 border border-temple-200 rounded-xl p-3 text-temple-900"
                />
              </div>

              <div className="p-3 bg-temple-100 rounded-2xl border border-temple-200 text-[11px] text-temple-500">
                Dakshina is held safely in the Platform Vault. Released to the Acharya only after live ritual darshan confirmation or receipt validation.
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsPurohitBookingModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-white border border-temple-200 text-temple-600 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-stone-950 font-black shadow-lg cursor-pointer"
                >
                  Confirm & Hold Dakshina
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 6: PLAN SACRED VIVAH BRIDGE
      ===================================================================== */}
      {isPlanVivahModalOpen && selectedCandidateForVivahPlan && (
        <div className="fixed inset-0 z-50 bg-stone-950/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-white border border-rose-500/50 rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl relative text-xs">
            <button
              type="button"
              onClick={() => setIsPlanVivahModalOpen(false)}
              className="absolute top-5 right-5 text-temple-500 hover:text-temple-900"
            >
              <X className="w-5 h-5" />
            </button>

            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-rose-600 bg-rose-500/10 px-2 py-0.5 rounded-full">
                Sanatani Vivah Bandhan Bridge
              </span>
              <h3 className="text-xl font-black text-temple-900 mt-1">
                Plan Sacred Union
              </h3>
              <p className="text-temple-600">
                Match confirmed between <span className="text-amber-700 font-bold">{currentUserKarta.fullName}</span> and <span className="text-rose-600 font-bold">{selectedCandidateForVivahPlan.candidateName}</span>
              </p>
            </div>

            <div className="space-y-3">
              <div className="p-3 bg-temple-100 rounded-2xl border border-temple-200 space-y-2">
                <span className="text-[10px] uppercase font-bold text-amber-700">{t('surfaces.familyRoots.step1ShubhVivahMuhurat')}</span>
                <p className="text-temple-600">
                  Calculate auspicious lagna and dates through the Vedic Panchang engine.
                </p>
                <div className="text-[11px] text-emerald-600 font-bold">
                  Recommended: Margashirsha Shukla Panchami (Vivah Panchami)
                </div>
              </div>

              <div className="p-3 bg-temple-100 rounded-2xl border border-temple-200 space-y-2">
                <span className="text-[10px] uppercase font-bold text-amber-700">{t('surfaces.familyRoots.step2TempleKalyanaMandapam')}</span>
                <p className="text-temple-600">
                  Book sanctum hall at Kashi Mandir or Tirumala Kalyana Mandapam with Satvik Prasadam catering.
                </p>
              </div>

              <div className="p-3 bg-temple-100 rounded-2xl border border-temple-200 space-y-2">
                <span className="text-[10px] uppercase font-bold text-amber-700">{t('surfaces.familyRoots.step3MukhyaPurohitAssignment')}</span>
                <p className="text-temple-600">
                  Book Vedic Acharya for Saptapadi, Kanyadaan, and Laja Homa ceremonies.
                </p>
              </div>
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsPlanVivahModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-white border border-temple-200 text-temple-600 font-bold cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPlanVivahModalOpen(false);
                  showToast(t('surfaces.familyRoots.bridgedWeddingDetailsToPanchangMuhurat'), 'success');
                }}
                className="px-5 py-2 rounded-xl bg-cta hover:bg-cta-hover text-white font-black shadow-lg cursor-pointer"
              >
                Bridge to Vivah Desk
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default FamilyRootsMatrimonyDesk;
