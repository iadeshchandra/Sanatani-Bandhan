/**
 * PublicEventsPage — EVENTS E7: cross-org public event discovery.
 * =====================================================================
 * Route: /events. Anyone may browse WITHOUT signing in (the
 * read/engage law: looking never asks for an account; RSVP/booking
 * happens on each event's own page, under that page's own rules).
 *
 * Data discipline: the page reads ONLY the three collections the
 * rules investigation proved world-readable — published
 * `festival_events`, `sangamEvents`, and `orgPages` (whose
 * `upcomingEvents` the OrgEventManager publishes). One bounded query
 * per source (lib/eventDiscovery DISCOVERY_FETCH_LIMIT); all shaping
 * (upcoming-only, date grouping, org/kind filters) is the pure,
 * unit-tested lib/eventDiscovery. If Firestore is unreachable the
 * page still renders its shell with the honest empty state — the
 * OrgDirectory behaviour — never a crash.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { ArrowLeft, BadgeCheck, Bookmark, CalendarDays, Loader2, MapPin, Navigation, Pin, Sparkles, Ticket, X } from 'lucide-react';
import {
  createList,
  isSaved,
  loadSavedLists,
  toggleSavedPlace,
  totalSaved,
  type SavedList,
} from '../lib/savedLists';
import { mapsSearchUrl } from '../lib/orgPublic';
import { db } from '../lib/firebase';
import { useLanguage } from '../context/LanguageContext';
import { useAuthWorkspace } from '../context/AuthWorkspaceContext';
import { PublicLanguageButton } from '../components/public/PublicLanguageButton';
import { pickLang } from '../lib/microcopy';
import type { FestivalEventDoc } from '../lib/festival';
import {
  availabilityByDay,
  monthGrid,
  type DayAvailability,
} from '../lib/availabilityCalendar';
import type { SangamEvent } from '../sangam/types';
import {
  DISCOVERY_FETCH_LIMIT,
  buildDiscoveryCards,
  cardsCoveringDate,
  filterCards,
  followedCards,
  groupCards,
  kindOptions,
  observanceStrip,
  orgOptions,
  type DiscoveryCard,
  type DiscoveryKind,
  type DiscoveryOrgPage,
  type ObservanceDay,
} from '../lib/eventDiscovery';
import { localTodayISO } from '../lib/eventRecurrence';
import { EMPTY_FOLLOWS, readFollows, type FollowState } from '../lib/follows';

const KIND_KEY: Record<DiscoveryKind, string> = {
  festival: 'surfaces.events.discoverKindFestival',
  sangam: 'surfaces.events.discoverKindSangam',
  org: 'surfaces.events.discoverKindOrg',
};

function fmtDate(iso: string, locale: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

export const PublicEventsPage: React.FC = () => {
  const navigate = useNavigate();
  const { t, language } = useLanguage();
  const { firebaseUser } = useAuthWorkspace();
  const [cards, setCards] = useState<DiscoveryCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [org, setOrg] = useState('');
  const [kind, setKind] = useState<DiscoveryKind | ''>('');
  // NEXT-LEVEL A1 — the signed-in devotee's follows (their own doc,
  // read through lib/follows — the page itself still reads ONLY the
  // three public collections) and the panchang strip's date filter.
  const [follows, setFollows] = useState<FollowState>(EMPTY_FOLLOWS);
  const [dateFilter, setDateFilter] = useState('');
  // Wave 2 (W2.6): the raw published festival docs, kept alongside
  // the discovery cards — the availability calendar reads their real
  // counters (tierCaps/tierSold, slotBooked) and release moments.
  const [festivalDocs, setFestivalDocs] = useState<FestivalEventDoc[]>([]);
  const [calCursor, setCalCursor] = useState(() => {
    const now = new Date();
    return { y: now.getFullYear(), m: now.getMonth() + 1 };
  });
  // WAVE 3 (W3.11): the bottom-sheet card + the person's own saved
  // lists (device-local snapshots — they read correctly offline).
  const [sheetCard, setSheetCard] = useState<DiscoveryCard | null>(null);
  const [lists, setLists] = useState<SavedList[]>(() => loadSavedLists());
  const [newListName, setNewListName] = useState('');

  const uid = (firebaseUser as { uid?: string } | null)?.uid || '';
  useEffect(() => {
    if (!uid) { setFollows(EMPTY_FOLLOWS); return; }
    let cancelled = false;
    readFollows(uid).then((s) => { if (!cancelled) setFollows(s); });
    return () => { cancelled = true; };
  }, [uid]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // Each source fails soft on its own: an unreachable collection
      // contributes nothing, and the page still renders (sandbox /
      // offline honesty — same posture as the org directory).
      const [festivals, sangamEvents, orgPages] = await Promise.all([
        (async (): Promise<FestivalEventDoc[]> => {
          try {
            const snap = await getDocs(
              query(
                collection(db, 'festival_events'),
                where('published', '==', true),
                limit(DISCOVERY_FETCH_LIMIT)
              )
            );
            return snap.docs.map(
              (d) => ({ id: d.id, ...(d.data() as Omit<FestivalEventDoc, 'id'>) })
            );
          } catch {
            return [];
          }
        })(),
        (async (): Promise<SangamEvent[]> => {
          try {
            const snap = await getDocs(
              query(collection(db, 'sangamEvents'), limit(DISCOVERY_FETCH_LIMIT))
            );
            return snap.docs.map(
              (d) => ({ id: d.id, ...(d.data() as Omit<SangamEvent, 'id'>) })
            );
          } catch {
            return [];
          }
        })(),
        (async (): Promise<DiscoveryOrgPage[]> => {
          try {
            const snap = await getDocs(
              query(collection(db, 'orgPages'), limit(DISCOVERY_FETCH_LIMIT))
            );
            return snap.docs
              .map((d) => ({ orgId: d.id, ...(d.data() as Omit<DiscoveryOrgPage, 'orgId'>) }))
              .filter((p) => (p.upcomingEvents || []).length > 0);
          } catch {
            return [];
          }
        })(),
      ]);
      if (cancelled) return;
      setFestivalDocs(festivals);
      setCards(
        buildDiscoveryCards({ festivals, sangamEvents, orgPages }, localTodayISO(), pickLang(language))
      );
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
    // Language is read once for festival names; the dictionary chrome
    // re-renders live via t(). Refetching on language change would
    // re-run three queries for a label — not worth the reads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const orgs = useMemo(() => orgOptions(cards), [cards]);
  const kinds = useMemo(() => kindOptions(cards), [cards]);
  // WAVE 3 (W3.11): chip counts — each kind chip states how many of
  // the currently org-filtered results it will show (real facets,
  // counted from the loaded cards, never estimated).
  const kindCounts = useMemo(() => {
    const base = org ? filterCards(cards, { orgName: org }) : cards;
    const m = new Map<DiscoveryKind, number>();
    for (const c of base) m.set(c.kind, (m.get(c.kind) ?? 0) + 1);
    return m;
  }, [cards, org]);
  const visible = useMemo(() => {
    const base = filterCards(cards, { orgName: org || undefined, kind: kind || undefined });
    return dateFilter ? cardsCoveringDate(base, dateFilter) : base;
  }, [cards, org, kind, dateFilter]);
  const groups = useMemo(() => groupCards(visible, localTodayISO()), [visible]);
  const locale = language === 'en' ? 'en-IN' : language;

  // NEXT-LEVEL A1 — the "From your temples" rail: followed events
  // FIRST, on the plain (unfiltered) view only. Following nothing —
  // or nothing followed having an event — means NO rail at all:
  // never an empty shelf. The cards still appear in the groups
  // below; the rail is the devotee's shortcut shelf, capped at 6.
  const unfiltered = !org && !kind && !dateFilter;
  const rail = useMemo(
    () => (unfiltered ? followedCards(cards, follows).slice(0, 6) : []),
    [unfiltered, cards, follows]
  );
  // The panchang strip: sacred days of the next 30 days with the
  // count of discovered events covering each. One engine pass over
  // 31 days, memoised on the loaded cards (the panjikaMonth idiom).
  const strip = useMemo(
    () => (loading ? [] : observanceStrip(cards, localTodayISO(), 30)),
    [loading, cards]
  );
  const observanceLabel = (day: ObservanceDay): string => {
    const n = day.names[0];
    if (n) return language === 'bn' ? n.bn : language === 'hi' ? n.hi || n.en : n.en;
    return day.tithiName;
  };

  const renderCard = (card: DiscoveryCard) => {
    const inner = (
      <>
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-black text-stone-900 leading-snug">{card.title}</h3>
          <span className="shrink-0 px-2.5 py-1 rounded-full bg-orange-100 text-orange-800 text-[10px] font-black uppercase tracking-wide">
            {t(KIND_KEY[card.kind])}
          </span>
        </div>
        {card.orgName && (
          <p className="text-xs font-bold text-stone-500 mt-1">{card.orgName}</p>
        )}
        <p className="flex items-center gap-1.5 text-sm text-stone-700 mt-2">
          <CalendarDays size={15} className="text-orange-600 shrink-0" />
          {fmtDate(card.startISO, locale)}
          {card.endISO !== card.startISO && <> – {fmtDate(card.endISO, locale)}</>}
        </p>
        {card.place && (
          <p className="flex items-center gap-1.5 text-sm text-stone-500 mt-1">
            <MapPin size={15} className="shrink-0" /> {card.place}
          </p>
        )}
        {(card.hasPasses || card.hasDebrief || card.official || (card.liveCount || 0) > 0) && (
          <div className="flex flex-wrap gap-2 mt-3">
            {(card.liveCount || 0) > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-orange-600 text-white text-[11px] font-bold">
                <Pin size={12} /> {t('surfaces.events.boardChip').replace('{count}', String(card.liveCount))}
              </span>
            )}
            {card.hasPasses && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 text-[11px] font-bold">
                <Ticket size={12} /> {t('surfaces.events.discoverPasses')}
              </span>
            )}
            {card.hasDebrief && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-900 text-[11px] font-bold">
                <Sparkles size={12} /> {t('surfaces.events.discoverDebrief')}
              </span>
            )}
            {card.official && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-orange-100 text-orange-900 text-[11px] font-bold">
                <BadgeCheck size={12} /> {t('surfaces.events.discoverOfficial')}
              </span>
            )}
          </div>
        )}
      </>
    );
    const cls =
      'block w-full text-left bg-white rounded-2xl border border-orange-100 shadow-sm p-4 min-h-[44px]';
    // WAVE 3 (W3.11): tapping a card opens its bottom-sheet (details,
    // directions, save-to-lists); the sheet carries the page door that
    // the card itself used to be.
    return (
      <button
        key={card.id}
        type="button"
        onClick={() => setSheetCard(card)}
        className={`${cls} hover:shadow transition-shadow cursor-pointer`}
      >
        {inner}
      </button>
    );
  };

  const renderGroup = (title: string, list: DiscoveryCard[]) =>
    list.length === 0 ? null : (
      <section key={title} className="mt-8">
        <h2 className="text-xs font-black uppercase tracking-[0.18em] text-orange-700 mb-3">
          {title}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{list.map(renderCard)}</div>
      </section>
    );

  return (
    <div className="min-h-screen public-backdrop pb-16">
      <div className="bg-gradient-to-br from-amber-700 via-orange-800 to-stone-900 px-4 pt-6 pb-8">
        <div className="max-w-3xl mx-auto">
          <div className="flex items-start justify-between gap-3">
            <button
              onClick={() => navigate(-1)}
              className="text-white/80 hover:text-white flex items-center gap-1.5 text-xs font-bold mb-4 min-h-[44px]"
            >
              <ArrowLeft size={14} /> {t('surfaces.orgDirectory.back')}
            </button>
            <PublicLanguageButton tone="dark" />
          </div>
          <h1 className="text-2xl font-black text-white flex items-center gap-2">
            <CalendarDays size={24} /> {t('surfaces.events.discoverTitle')}
          </h1>
          <p className="text-amber-100/80 text-sm mt-1">{t('surfaces.events.discoverSubtitle')}</p>

          {(orgs.length > 1 || kinds.length > 1) && (
            <div className="mt-4 space-y-3">
              {kinds.length > 1 && (
                <div className="flex gap-2 overflow-x-auto pb-1">
                  <button
                    onClick={() => setKind('')}
                    className={`shrink-0 px-3.5 py-2 rounded-full text-xs font-black transition-all min-h-[44px] ${
                      kind === '' ? 'bg-white text-amber-800 shadow' : 'bg-white/15 text-white hover:bg-white/25'
                    }`}
                  >
                    {t('surfaces.events.discoverAllKinds')}
                  </button>
                  {kinds.map((k) => (
                    <button
                      key={k}
                      onClick={() => setKind(k)}
                      className={`shrink-0 px-3.5 py-2 rounded-full text-xs font-black transition-all min-h-[44px] ${
                        kind === k ? 'bg-white text-amber-800 shadow' : 'bg-white/15 text-white hover:bg-white/25'
                      }`}
                    >
                      {t(KIND_KEY[k])} · {kindCounts.get(k) ?? 0}
                    </button>
                  ))}
                </div>
              )}
              {orgs.length > 1 && (
                <select
                  value={org}
                  onChange={(e) => setOrg(e.target.value)}
                  aria-label={t('surfaces.events.discoverAllOrgs')}
                  className="w-full px-4 py-3 rounded-2xl text-sm font-medium text-stone-900 bg-white shadow-lg outline-none focus:ring-2 focus:ring-amber-400 min-h-[44px]"
                >
                  <option value="">{t('surfaces.events.discoverAllOrgs')}</option>
                  {orgs.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4">
        {/* NEXT-LEVEL A1 — the panchang strip: the sacred days of
            the next 30 days (DB festivals + the engine's tithi
            observances), each with its discovered-event count.
            Tapping one filters the list to that date; tapping it
            again (or "Show all dates") clears the filter. */}
        {!loading && strip.length > 0 && (
          <section className="mt-6">
            <h2 className="text-xs font-black uppercase tracking-[0.18em] text-orange-700 mb-3">
              {t('surfaces.events.observancesTitle')}
            </h2>
            <div className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4">
              {strip.map((day) => {
                const active = dateFilter === day.date;
                return (
                  <button
                    key={day.date}
                    type="button"
                    onClick={() => setDateFilter(active ? '' : day.date)}
                    aria-pressed={active}
                    className={`shrink-0 text-left px-3.5 py-2.5 rounded-2xl border min-h-[44px] transition-all ${
                      active
                        ? 'bg-orange-600 border-orange-600 text-white shadow'
                        : 'bg-white border-orange-100 text-stone-800 hover:shadow'
                    }`}
                  >
                    <span className="block text-xs font-black leading-tight">
                      {observanceLabel(day)}
                    </span>
                    <span className={`block text-[11px] font-bold mt-0.5 ${active ? 'text-orange-100' : 'text-stone-500'}`}>
                      {fmtDate(day.date, locale)} ·{' '}
                      {day.eventCount === 1
                        ? t('surfaces.events.observanceEventOne')
                        : t('surfaces.events.observanceEvents').replace('{count}', String(day.eventCount))}
                    </span>
                  </button>
                );
              })}
            </div>
            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter('')}
                className="mt-2 text-xs font-black text-orange-700 underline underline-offset-2 min-h-[44px]"
              >
                {t('surfaces.events.observancesClear')}
              </button>
            )}
          </section>
        )}
        {/* Wave 2 (W2.6, TTD): the colour-coded availability month.
            Every colour derives from the published counters — a day
            is "filling" only when ≥75% of its metered places are
            booked, "full" only when none remain, and "opens later"
            is the announced release moment, published in advance
            (transparency, never urgency). Tapping a day filters the
            list below to that date. */}
        {!loading && festivalDocs.length > 0 && (
          <section className="mt-6 bg-white border border-orange-100 rounded-3xl p-4 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs font-black uppercase tracking-[0.18em] text-orange-700">
                {t('surfaces.wave2.availabilityTitle')}
              </h2>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label={t('surfaces.wave2.prevMonth')}
                  onClick={() =>
                    setCalCursor((c) => (c.m === 1 ? { y: c.y - 1, m: 12 } : { y: c.y, m: c.m - 1 }))
                  }
                  className="w-9 h-9 rounded-full border border-orange-200 text-orange-700 font-black min-h-[44px] min-w-[44px]"
                >
                  ‹
                </button>
                <span className="text-sm font-black text-stone-800 min-w-[120px] text-center">
                  {new Date(calCursor.y, calCursor.m - 1, 1).toLocaleDateString(locale, {
                    month: 'long',
                    year: 'numeric',
                  })}
                </span>
                <button
                  type="button"
                  aria-label={t('surfaces.wave2.nextMonth')}
                  onClick={() =>
                    setCalCursor((c) => (c.m === 12 ? { y: c.y + 1, m: 1 } : { y: c.y, m: c.m + 1 }))
                  }
                  className="w-9 h-9 rounded-full border border-orange-200 text-orange-700 font-black min-h-[44px] min-w-[44px]"
                >
                  ›
                </button>
              </div>
            </div>
            <div className="grid grid-cols-7 gap-1 text-center">
              {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => (
                <span key={d} className="text-[10px] font-black uppercase text-stone-400 py-1">
                  {d}
                </span>
              ))}
              {monthGrid(calCursor.y, calCursor.m, availabilityByDay(festivalDocs, Date.now()))
                .flat()
                .map((cell, i) => {
                  if (!cell.iso || cell.day === null) return <span key={i} />;
                  const stateCls: Record<DayAvailability, string> = {
                    available: 'bg-emerald-100 text-emerald-900 border-emerald-200',
                    filling: 'bg-amber-200 text-amber-900 border-amber-300',
                    full: 'bg-rose-100 text-rose-800 border-rose-200',
                    'not-released': 'bg-stone-100 text-stone-500 border-dashed border-stone-300',
                    event: 'bg-orange-50 text-orange-900 border-orange-100',
                    none: 'bg-white text-stone-400 border-transparent',
                  };
                  const active = dateFilter === cell.iso;
                  return (
                    <button
                      key={cell.iso}
                      type="button"
                      disabled={cell.state === 'none'}
                      onClick={() => setDateFilter(active ? '' : cell.iso!)}
                      aria-pressed={active}
                      className={`rounded-xl border py-2 text-sm font-bold min-h-[44px] transition-all ${stateCls[cell.state]} ${
                        active ? 'ring-2 ring-orange-500' : ''
                      } ${cell.state === 'none' ? 'cursor-default' : 'cursor-pointer hover:shadow'}`}
                    >
                      {cell.day}
                    </button>
                  );
                })}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5 mt-3 text-[11px] font-bold text-stone-600">
              <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-emerald-200 border border-emerald-300" />{t('surfaces.wave2.availAvailable')}</span>
              <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-amber-300 border border-amber-400" />{t('surfaces.wave2.availFilling')}</span>
              <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-rose-200 border border-rose-300" />{t('surfaces.wave2.availFull')}</span>
              <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-stone-200 border border-dashed border-stone-400" />{t('surfaces.wave2.availNotReleased')}</span>
              <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-orange-100 border border-orange-200" />{t('surfaces.wave2.availEventOnly')}</span>
            </div>
            {(() => {
              const now = Date.now();
              const releases = festivalDocs
                .filter((e) => (e.ticketTiers || []).length > 0 && (e.ticketReleaseAtMs || 0) > now)
                .sort((a, b) => (a.ticketReleaseAtMs || 0) - (b.ticketReleaseAtMs || 0))
                .slice(0, 4);
              if (releases.length === 0) return null;
              return (
                <div className="mt-4 pt-3 border-t border-orange-100">
                  <p className="text-[10px] font-black uppercase tracking-widest text-stone-500 mb-1.5">
                    {t('surfaces.wave2.releaseCalendarTitle')}
                  </p>
                  <ul className="space-y-1">
                    {releases.map((e) => (
                      <li key={e.id} className="text-xs text-stone-700 flex items-baseline justify-between gap-3">
                        <span className="font-bold truncate">{pickLang(language)(e.name)}</span>
                        <span className="text-stone-500 whitespace-nowrap">
                          {t('surfaces.wave2.releaseOpensOn')}{' '}
                          {new Date(e.ticketReleaseAtMs!).toLocaleDateString(locale, {
                            day: 'numeric',
                            month: 'short',
                          })}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })()}
          </section>
        )}
        {loading ? (
          <div className="flex items-center justify-center gap-2 text-stone-500 text-sm py-16">
            <Loader2 size={18} className="animate-spin" />
          </div>
        ) : cards.length === 0 ? (
          <div className="text-center py-16">
            <h2 className="text-lg font-black text-stone-800">
              {t('surfaces.events.discoverEmptyTitle')}
            </h2>
            <p className="text-sm text-stone-500 mt-2 max-w-md mx-auto">
              {t('surfaces.events.discoverEmptyHint')}
            </p>
          </div>
        ) : visible.length === 0 ? (
          <p className="text-center text-sm text-stone-500 py-16">
            {t('surfaces.events.discoverFilteredEmpty')}
          </p>
        ) : (
          <>
            {rail.length > 0 && (
              <section className="mt-8">
                <h2 className="text-xs font-black uppercase tracking-[0.18em] text-orange-700 mb-3">
                  {t('surfaces.events.yourTemplesTitle')}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {rail.map(renderCard)}
                </div>
              </section>
            )}
            {renderGroup(t('surfaces.events.discoverToday'), groups.today)}
            {renderGroup(t('surfaces.events.discoverThisWeek'), groups.thisWeek)}
            {renderGroup(t('surfaces.events.discoverComingUp'), groups.comingUp)}
          </>
        )}

        {/* WAVE 3 (W3.11): the person's own saved lists — snapshots
            kept on this device, readable offline. */}
        {!loading && totalSaved(lists) > 0 && (
          <section className="mt-10">
            <h2 className="text-xs font-black uppercase tracking-[0.18em] text-orange-700 mb-3">
              <Bookmark size={13} className="inline -mt-0.5 mr-1" />
              {t('surfaces.wave3.savedListsTitle')}
            </h2>
            <div className="space-y-4">
              {lists.filter((l) => l.places.length > 0).map((l) => (
                <div key={l.id}>
                  <div className="text-sm font-black text-stone-800 mb-2">{l.name}</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {l.places.map((p) => {
                      const row = (
                        <>
                          <div className="font-black text-stone-900 leading-snug">{p.name}</div>
                          {p.area && (
                            <p className="flex items-center gap-1.5 text-sm text-stone-500 mt-1">
                              <MapPin size={14} className="shrink-0" /> {p.area}
                            </p>
                          )}
                        </>
                      );
                      const cls = 'block w-full text-left bg-white rounded-2xl border border-orange-100 shadow-sm p-4 min-h-[44px]';
                      return p.href ? (
                        <Link key={p.key} to={p.href} className={cls}>{row}</Link>
                      ) : (
                        <div key={p.key} className={cls}>{row}</div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* WAVE 3 (W3.11): the bottom-sheet card (portal law — rendered
          on document.body). Details, directions, the page door, and
          save-to-lists for this place. */}
      {sheetCard &&
        createPortal(
          <div className="fixed inset-0 z-[130] flex items-end justify-center" role="dialog" aria-label={sheetCard.title}>
            <button
              type="button"
              aria-label={t('surfaces.wave3.sheetClose')}
              onClick={() => setSheetCard(null)}
              className="absolute inset-0 bg-stone-950/50 backdrop-blur-[2px] cursor-default"
            />
            <div className="relative w-full sm:max-w-xl bg-[#fffdf8] rounded-t-3xl shadow-2xl p-5 pb-7 max-h-[86dvh] overflow-y-auto">
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-lg font-black text-stone-900 leading-snug">{sheetCard.title}</h3>
                <button
                  type="button"
                  onClick={() => setSheetCard(null)}
                  aria-label={t('surfaces.wave3.sheetClose')}
                  className="shrink-0 w-10 h-10 rounded-full bg-stone-100 hover:bg-stone-200 flex items-center justify-center"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-2">
                <span className="px-2.5 py-1 rounded-full bg-orange-100 text-orange-800 text-[10px] font-black uppercase tracking-wide">
                  {t(KIND_KEY[sheetCard.kind])}
                </span>
                {sheetCard.orgName && (
                  <span className="text-xs font-bold text-stone-500">{sheetCard.orgName}</span>
                )}
              </div>
              <p className="flex items-center gap-1.5 text-sm text-stone-700 mt-3">
                <CalendarDays size={15} className="text-orange-600 shrink-0" />
                {fmtDate(sheetCard.startISO, locale)}
                {sheetCard.endISO !== sheetCard.startISO && <> – {fmtDate(sheetCard.endISO, locale)}</>}
              </p>
              {sheetCard.place && (
                <p className="flex items-center gap-1.5 text-sm text-stone-500 mt-1">
                  <MapPin size={15} className="shrink-0" /> {sheetCard.place}
                </p>
              )}

              <div className="flex flex-wrap gap-2 mt-4">
                {sheetCard.place && (
                  <a
                    href={mapsSearchUrl(sheetCard.place, sheetCard.orgName)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-700 hover:bg-amber-800 text-amber-50 text-sm font-bold px-4 py-2.5 min-h-[44px]"
                  >
                    <Navigation size={15} /> {t('surfaces.wave3.sheetDirections')}
                  </a>
                )}
                {sheetCard.href && (
                  <Link
                    to={sheetCard.href}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-amber-300 text-amber-800 text-sm font-bold px-4 py-2.5 min-h-[44px]"
                  >
                    {t('surfaces.wave3.sheetOpenPage')} ›
                  </Link>
                )}
              </div>

              <div className="mt-5">
                <div className="text-[11px] font-black uppercase tracking-widest text-amber-800 mb-2">
                  <Bookmark size={12} className="inline -mt-0.5 mr-1" />
                  {t('surfaces.wave3.sheetSaveTo')}
                </div>
                <div className="space-y-2">
                  {lists.map((l) => {
                    const saved = isSaved(lists, l.id, sheetCard.id);
                    return (
                      <button
                        key={l.id}
                        type="button"
                        aria-pressed={saved}
                        onClick={() =>
                          setLists((prev) =>
                            toggleSavedPlace(
                              prev,
                              l.id,
                              {
                                key: sheetCard.id,
                                name: sheetCard.title,
                                area: sheetCard.place ?? '',
                                kind: sheetCard.kind,
                                href: sheetCard.href,
                              },
                              Date.now(),
                            ),
                          )
                        }
                        className={`w-full flex items-center gap-2 rounded-xl border px-3.5 py-2.5 min-h-[48px] text-sm font-bold transition-colors ${
                          saved
                            ? 'bg-amber-100 border-amber-400 text-amber-900'
                            : 'bg-white border-stone-200 text-stone-600 hover:border-amber-300'
                        }`}
                      >
                        <span aria-hidden>{saved ? '✓' : '＋'}</span>
                        <span className="flex-1 text-left">{l.name}</span>
                        <span className="text-xs text-stone-400">{l.places.length}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="flex gap-2 mt-2.5">
                  <input
                    value={newListName}
                    onChange={(e) => setNewListName(e.target.value)}
                    placeholder={t('surfaces.wave3.newListPlaceholder')}
                    maxLength={60}
                    className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-500 min-h-[48px]"
                  />
                  <button
                    type="button"
                    disabled={!newListName.trim()}
                    onClick={() => {
                      setLists((prev) => createList(newListName, Date.now()));
                      setNewListName('');
                    }}
                    className="rounded-xl bg-amber-100 hover:bg-amber-200 disabled:opacity-50 text-amber-900 text-sm font-bold px-4 min-h-[48px]"
                  >
                    {t('surfaces.wave3.newListCreate')}
                  </button>
                </div>
                <p className="text-[11px] text-stone-400 mt-2">{t('surfaces.wave3.savedListsNote')}</p>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
};

export default PublicEventsPage;
