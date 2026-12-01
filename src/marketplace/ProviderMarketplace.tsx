/**
 * ProviderMarketplace — Fiverr-like gig management for Purohit / Jyotishi.
 * ========================================================================
 * Embed in PurohitWorkspaceShell / JyotishWorkspaceShell as a tab.
 * Subtabs: My Services (gig CRUD) · Orders (accept/complete) · Earnings (payout).
 */
import React, { useState, useEffect, useCallback } from 'react';
import { Plus, Pencil, Power, Star, Wallet, Send, RefreshCw, Package, CreditCard, HandCoins, HeartHandshake } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { ProviderPaymentSettings } from './ProviderPaymentSettings';
import { useLanguage } from '../context/LanguageContext';
import { mkt, contributionNoteRates, type MktLang } from '../lib/marketplaceCopy';
import { confirmDialog } from '../components/common/ui/ConfirmDialog';
import { useTerms } from '../hooks/useTerms';
import {
  listGigs, myGigs, saveGig, setGigActive,
  myOrdersAsProvider, orderTransition, confirmRail1Receipt,
  providerEarningsSummary, requestPayout, listMyPayouts, myProviderHomeEdges,
  type Gig, type MarketplaceOrder, type EarningsByCurrency, type MarketplacePayout,
} from '../lib/marketplace';
import { formatMoney, currencySymbol } from '../lib/money';
import { confirmRail2Receipt, disputeRail2Amount, autoConfirmStaleProofs } from '../lib/rail2';
import { openPlanUpgrade } from '../billing/PlanUpgradeFlow';
import { PRO_REQUIRED_CODE } from '../lib/sevaPro/proGate';
import { ProviderDues } from './ProviderDues';
import { OrderTimeline } from './OrderTimeline';
import { AgamiSevaCard } from '../components/panjika/IntelligenceCards';
// Seva Professional Phase 3+4: atomic completion w/ pre-funded commission,
// earning-wallet coverage banner, provider referral dashboard.
import { SevaCompletionButton } from '../components/sevaPro/SevaCompletionButton';
import { WalletCoverageBanner } from '../components/sevaPro/WalletCoverageBanner';
import { ReferralDashboard } from '../components/sevaPro/ReferralDashboard';
import { friendlyErrorText } from '../lib/friendlyError';

export const GIG_CATEGORIES = ['Puja', 'Havan', 'Katha', 'Samskara', 'Vastu', 'Kundli', 'Horoscope', 'Remedy', 'Consultation', 'Other'];

const inputCls = 'w-full bg-white border border-stone-200 rounded-xl px-3 py-2.5 min-h-[44px] text-sm outline-none focus:ring-2 focus:ring-amber-500';
const btnP = 'px-4 py-2.5 min-h-[44px] rounded-xl text-xs font-black bg-amber-500 text-stone-950 hover:bg-amber-400';
const btnG = 'px-3 py-2 min-h-[44px] rounded-xl text-xs font-bold bg-stone-100 text-stone-600';
const Empty: React.FC<{ text: string }> = ({ text }) => <p className="text-xs text-stone-500 py-8 text-center">{text}</p>;

const statusColor: Record<string, string> = {
  pending_payment: 'bg-yellow-100 text-yellow-800', paid: 'bg-sky-100 text-sky-800',
  accepted: 'bg-indigo-100 text-indigo-800', in_progress: 'bg-violet-100 text-violet-800',
  completed: 'bg-emerald-100 text-emerald-800', cancelled: 'bg-stone-200 text-stone-500',
  disputed: 'bg-red-100 text-red-700', refunded: 'bg-orange-100 text-orange-800',
};


/* ------------------------------ My Services ------------------------------ */

const MyServices: React.FC<{ providerType: 'purohit' | 'jyotishi'; providerName: string }> = ({ providerType, providerName }) => {
  const { showToast } = useToast();
  const terms = useTerms();
  const { currentLang } = useLanguage();
  const L = (currentLang === 'bn' || currentLang === 'hi' ? currentLang : 'en') as MktLang;
  const [gigs, setGigs] = useState<Gig[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Partial<Gig> | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try { setGigs(await myGigs()); } catch (e: any) { console.error(e); showToast(friendlyErrorText(e, currentLang, 'load'), 'error'); }
    setLoading(false);
  }, [showToast]);
  useEffect(() => { load(); }, [load]);

  const save = async () => {
    if (!editing?.title?.trim() || !editing?.priceAmount) { showToast('Title and price are required.', 'error'); return; }
    try {
      await saveGig({ ...editing, providerType, providerName });
      showToast('Service saved.', 'success'); setEditing(null); load();
    } catch (e: any) {
      console.error(e);
      showToast(friendlyErrorText(e, currentLang, 'save'), 'error');
      // QUEUED #23: the free-listing wall is a door, not a dead end —
      // open the Pro purchase flow (PUROHIT_PRO preselected).
      if (String(e?.message || '').includes('Community tier')) openPlanUpgrade('PUROHIT_PRO');
    }
  };
  const toggle = async (g: Gig) => {
    try { await setGigActive(g.id as string, !(g.active !== false)); load(); }
    catch (e: any) { console.error(e); showToast(friendlyErrorText(e, currentLang, 'save'), 'error'); }
  };

  if (loading) return <p className="text-sm text-stone-500 py-10 text-center"><RefreshCw className="w-4 h-4 animate-spin inline" /> Loading…</p>;
  return (
    <div className="space-y-3">
      {gigs.map((g) => (
        <div key={g.id} className={`bg-white rounded-2xl border p-4 ${g.active === false ? 'opacity-60 border-stone-200' : 'border-stone-200'}`}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-black text-stone-900 truncate">{g.title}</p>
              <p className="text-[11px] text-stone-500">{g.category} · {g.durationMinutes} min · ⭐ {Number(g.avgRating || 0).toFixed(1)} ({g.totalOrders || 0} orders)</p>
            </div>
            <p className="text-sm font-black text-amber-700 shrink-0">{formatMoney(Number(g.priceAmount), g.priceCurrency)}</p>
          </div>
          <div className="flex gap-2 mt-2">
            <button type="button" onClick={() => setEditing(g)} className={btnG}><Pencil className="w-3.5 h-3.5 inline mr-1" />Edit</button>
            <button type="button" onClick={() => toggle(g)} className={btnG}><Power className="w-3.5 h-3.5 inline mr-1" />{g.active === false ? 'Activate' : 'Pause'}</button>
          </div>
        </div>
      ))}
      {gigs.length === 0 && <Empty text={L === 'en' ? 'No sevas yet. Offer your first seva below.' : L === 'bn' ? 'এখনও কোনো সেবা নেই। নিচে আপনার প্রথম সেবা দিন।' : 'अभी कोई सेवा नहीं। नीचे अपनी पहली सेवा दें।'} />}
      <button type="button" onClick={() => setEditing({ title: '', description: '', priceAmount: 501, durationMinutes: 60, category: 'Puja', languages: [], active: true })} className={`${btnP} w-full`}>
        <Plus className="w-4 h-4 inline mr-1" /> {L === 'en' ? 'New seva' : L === 'bn' ? 'নতুন সেবা' : 'नई सेवा'}
      </button>

      {editing && (
        <div className="fixed inset-0 z-[60] bg-black/60 flex items-end sm:items-center justify-center" onClick={() => setEditing(null)}>
          <div className="bg-white rounded-t-3xl sm:rounded-3xl p-5 w-full max-w-lg max-h-[92vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-black text-stone-900 mb-3">{editing.id ? (L === 'en' ? 'Edit seva' : L === 'bn' ? 'সেবা সম্পাদনা' : 'सेवा संपादित करें') : (L === 'en' ? 'New seva' : L === 'bn' ? 'নতুন সেবা' : 'नई सेवा')}</h3>
            <div className="space-y-3">
              <label className="text-[11px] font-bold text-stone-500">{L === 'en' ? 'Title*' : L === 'bn' ? 'শিরোনাম*' : 'शीर्षक*'}<input value={editing.title || ''} onChange={(e) => setEditing({ ...editing, title: e.target.value })} className={inputCls} placeholder="e.g. Satyanarayan Katha at home" maxLength={120} /></label>
              <label className="text-[11px] font-bold text-stone-500">{L === 'en' ? 'Description' : L === 'bn' ? 'বিবরণ' : 'विवरण'}<textarea value={editing.description || ''} onChange={(e) => setEditing({ ...editing, description: e.target.value })} className={inputCls} rows={3} maxLength={2000} placeholder="What's included, what to prepare…" /></label>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-[11px] font-bold text-stone-500">{mkt(L, 'suggestedDakshina')}*<input type="number" value={editing.priceAmount || ''} onChange={(e) => setEditing({ ...editing, priceAmount: Number(e.target.value) })} className={inputCls} /></label>
                <label className="text-[11px] font-bold text-stone-500">{L === 'en' ? 'Duration (min)' : L === 'bn' ? 'সময়কাল (মিনিট)' : 'अवधि (मिनट)'}<input type="number" value={editing.durationMinutes || 60} onChange={(e) => setEditing({ ...editing, durationMinutes: Number(e.target.value) })} className={inputCls} /></label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-[11px] font-bold text-stone-500">Category
                  <select value={editing.category || 'Puja'} onChange={(e) => setEditing({ ...editing, category: e.target.value })} className={inputCls}>
                    {GIG_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select></label>
                <label className="text-[11px] font-bold text-stone-500">Languages (comma)<input value={(editing.languages || []).join(', ')} onChange={(e) => setEditing({ ...editing, languages: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })} className={inputCls} placeholder="Hindi, Bengali" /></label>
              </div>
              <p className="text-[10px] text-stone-400">🪔 {contributionNoteRates(L, terms.commission.freeRate, terms.commission.proRail1Rate, terms.commission.proRail2Rate)}</p>
              <div className="flex gap-2">
                <button type="button" onClick={save} className={`${btnP} flex-1`}>Save service</button>
                <button type="button" onClick={() => setEditing(null)} className={`${btnG} flex-1`}>Cancel</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* ------------------------------ Orders ------------------------------ */

const ProviderOrders: React.FC = () => {
  const { showToast } = useToast();
  const { currentLang, t } = useLanguage();
  const L = (currentLang === 'bn' || currentLang === 'hi' ? currentLang : 'en') as MktLang;
  const [orders, setOrders] = useState<MarketplaceOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState<string | null>(null);
  const [disputeNote, setDisputeNote] = useState('');
  const [disputing, setDisputing] = useState<string | null>(null);
  const [payNote, setPayNote] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [os] = await Promise.all([
        myOrdersAsProvider(),
        autoConfirmStaleProofs().then((n) => { if (n > 0) showToast(`${n} payment proof(s) auto-confirmed after 48h.`, 'info'); }).catch(() => {}),
      ]);
      setOrders(os);
    } catch (e: any) { console.error(e); showToast(friendlyErrorText(e, currentLang, 'save'), 'error'); }
    setLoading(false);
  }, [showToast]);
  useEffect(() => { load(); }, [load]);

  const go = async (o: MarketplaceOrder, to: 'accepted' | 'cancelled' | 'in_progress' | 'completed') => {
    // BATCH 5 — gig-accept honesty: accepting commits the provider, so the
    // money facts (dakshina / seva contribution with its rate / what the
    // provider receives — all snapshotted on the order at booking) are
    // confirmed explicitly before the transition commits.
    if (to === 'accepted') {
      const ok = await confirmDialog({
        title: t('marketplace.provider.acceptConfirmTitle'),
        message: (
          <span className="block space-y-1">
            <span className="block font-bold text-stone-800">{o.gigTitle}</span>
            <span className="flex justify-between gap-3"><span>{L === 'en' ? 'Dakshina' : L === 'bn' ? 'দক্ষিণা' : 'दक्षिणा'}</span><b className="text-stone-800">{formatMoney(o.amountGross, o.currency)}</b></span>
            <span className="flex justify-between gap-3"><span>{mkt(L, 'sevaContribution')} ({o.commissionPercent}%)</span><b className="text-amber-700">{formatMoney(o.commissionAmount, o.currency)}</b></span>
            <span className="flex justify-between gap-3"><span>{L === 'en' ? 'You receive' : L === 'bn' ? 'আপনি পান' : 'आपको मिलता है'}</span><b className="text-emerald-700">{formatMoney(o.providerNet, o.currency)}</b></span>
            <span className="block pt-1">{t('marketplace.provider.acceptConfirmCommit')}</span>
          </span>
        ),
        confirmLabel: L === 'en' ? 'Accept seva' : L === 'bn' ? 'সেবা গ্রহণ করুন' : 'सेवा स्वीकार करें',
      });
      if (!ok) return;
    }
    setWorking(o.id as string);
    try { await orderTransition(o.id as string, to); showToast('Order updated.', 'success'); load(); }
    catch (e: any) {
      console.error(e);
      showToast(friendlyErrorText(e, currentLang, 'save'), 'error');
      // QUEUED #23: acceptance-gate refusal carries the warm copy in the
      // toast AND opens the Pro purchase flow — an upsell, never a wall.
      if ((e as any)?.code === PRO_REQUIRED_CODE) openPlanUpgrade('PUROHIT_PRO');
    }
    setWorking(null);
  };

  const confirmReceipt = async (o: MarketplaceOrder) => {
    setWorking(o.id as string);
    try { await confirmRail2Receipt(o.id as string); showToast('Payment confirmed. You can start work.', 'success'); load(); }
    catch (e: any) { console.error(e); showToast(friendlyErrorText(e, currentLang, 'save'), 'error'); }
    setWorking(null);
  };

  const confirmRail1 = async (o: MarketplaceOrder) => {
    setWorking(o.id as string);
    try {
      await confirmRail1Receipt(o.id as string, payNote[o.id as string] || '');
      setPayNote((p) => ({ ...p, [o.id as string]: '' }));
      showToast(mkt(L, 'paymentConfirmedToast'), 'success');
      load();
    }
    catch (e: any) { console.error(e); showToast(friendlyErrorText(e, currentLang, 'save'), 'error'); }
    setWorking(null);
  };

  const disputeProof = async (o: MarketplaceOrder) => {
    if (!disputeNote.trim()) { showToast('Explain the issue with the payment.', 'error'); return; }
    setWorking(o.id as string);
    try { await disputeRail2Amount(o.id as string, disputeNote); showToast('Disputed. The client has been notified to re-submit.', 'success'); setDisputing(null); setDisputeNote(''); load(); }
    catch (e: any) { console.error(e); showToast(friendlyErrorText(e, currentLang, 'save'), 'error'); }
    setWorking(null);
  };

  const nextActions: Record<string, { to: 'accepted' | 'cancelled' | 'in_progress' | 'completed'; label: string }[]> = {
    paid: [{ to: 'accepted', label: 'Accept' }, { to: 'cancelled', label: 'Decline' }],
    accepted: [{ to: 'in_progress', label: 'Start work' }, { to: 'cancelled', label: 'Cancel' }],
    // in_progress → completed intentionally absent: completion goes through
    // SevaCompletionButton (Phase 3 atomic batch: order + wallet debit +
    // platform revenue + counters, commission pre-funded), not the raw
    // orderTransition used above.
  };

  if (loading) return <p className="text-sm text-stone-500 py-10 text-center"><RefreshCw className="w-4 h-4 animate-spin inline" /> Loading…</p>;
  return (
    <div className="space-y-3">
      {/* Seva Pro Phase 3: show earning-wallet coverage up front so the
          provider sees whether the seva contribution is pre-funded before
          attempting to complete an order. Fail-soft: renders nothing when
          the wallet is unavailable. */}
      <WalletCoverageBanner />
      {orders.length === 0 && <Empty text="No orders yet. Share your services to get bookings." />}
      {orders.map((o) => (
        <div key={o.id} className="bg-white rounded-2xl border border-stone-200 p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-black text-stone-900 truncate">{o.gigTitle}</p>
              <p className="text-[11px] text-stone-500">{o.createdAt?.slice(0, 10)} · via {o.paymentMethodId}</p>
              {o.clientNotes && <p className="text-[11px] text-stone-600 mt-1 italic">"{o.clientNotes}"</p>}
            </div>
            <span className={`text-[10px] font-black px-2 py-1 rounded-lg shrink-0 ${statusColor[o.status] || ''}`}>{o.status.replace('_', ' ')}</span>
          </div>
          <div className="flex gap-3 mt-2 text-[11px]">
            <span className="text-stone-500">{L === 'en' ? 'Dakshina' : L === 'bn' ? 'দক্ষিণা' : 'दक्षिणा'} <b className="text-stone-800">{formatMoney(o.amountGross, o.currency)}</b></span>
            <span className="text-stone-500">{mkt(L, 'sevaContribution')} ({o.commissionPercent}%) <b className="text-amber-700">{formatMoney(o.commissionAmount, o.currency)}</b></span>
            <span className="text-stone-500">{L === 'en' ? 'You receive' : L === 'bn' ? 'আপনি পান' : 'आपको मिलता है'} <b className="text-emerald-700">{formatMoney(o.providerNet, o.currency)}</b></span>
          </div>
          {/* AUDIT FIX #4: Rail-1 direct payment — provider confirms receipt.
              Previously these orders sat at pending_payment forever with no
              action available (the "dead card"). */}
          {(o as any).rail === 'rail1' && o.status === 'pending_payment' && !(o as any).payWithWallet && (
            <div className="mt-2 bg-amber-50 border border-amber-200 rounded-xl p-3">
              <p className="text-[11px] font-black text-amber-900">{mkt(L, 'confirmPaymentTitle')}</p>
              <p className="text-[11px] text-amber-800 mt-1">{mkt(L, 'confirmPaymentBody')}</p>
              <input
                value={payNote[o.id as string] || ''}
                onChange={(e) => setPayNote((p) => ({ ...p, [o.id as string]: e.target.value }))}
                className={inputCls} maxLength={300}
                placeholder={mkt(L, 'paymentNotePh')}
              />
              <button type="button" disabled={working === o.id} onClick={() => confirmRail1(o)} className={`${btnP} w-full mt-2`}>
                {working === o.id ? '…' : mkt(L, 'confirmPaymentBtn')}
              </button>
            </div>
          )}
          {/* Rail-2: payment proof awaiting confirmation */}
          {(o as any).rail === 'rail2' && o.status === 'paid' && (o as any).rail2Proof && !(o as any).rail2Proof.confirmedAt && (
            <div className="mt-2 bg-sky-50 border border-sky-200 rounded-xl p-3">
              <p className="text-[11px] font-black text-sky-900">💰 Payment proof submitted</p>
              <p className="text-[11px] text-sky-800 mt-1">
                TrxID: <b className="font-mono">{(o as any).rail2Proof.trxId}</b> · Amount: <b>{formatMoney((o as any).rail2Proof.amount, o.currency)}</b>
                {(o as any).rail2Proof.amountMismatch && <span className="text-amber-700 font-bold"> ⚠️ differs from payable amount</span>}
              </p>
              <div className="flex gap-2 mt-2">
                <button type="button" disabled={working === o.id} onClick={() => confirmReceipt(o)} className={`${btnP} flex-1`}>
                  {working === o.id ? '…' : '✓ Confirm receipt'}
                </button>
                <button type="button" onClick={() => setDisputing(disputing === o.id ? null : (o.id as string))} className={btnG}>
                  Dispute
                </button>
              </div>
              {disputing === o.id && (
                <div className="mt-2 space-y-2">
                  <textarea value={disputeNote} onChange={(e) => setDisputeNote(e.target.value)}
                    className={inputCls} rows={2} maxLength={500} placeholder="What's wrong? (wrong amount, invalid TrxID…)" />
                  <button type="button" disabled={working === o.id} onClick={() => disputeProof(o)} className={`${btnP} w-full`}>
                    Submit dispute
                  </button>
                </div>
              )}
            </div>
          )}
          {(o as any).rail === 'rail2' && (o as any).orderCode && (
            <p className="text-[10px] text-stone-400 mt-1.5">Order ref: <b className="font-mono">{(o as any).orderCode}</b> · payable was {formatMoney((o as any).payableAmount || o.amountGross, o.currency)}</p>
          )}
          {o.status === 'awaiting_commission' && (
            <div className="mt-2 p-3 rounded-xl bg-amber-50 border border-amber-200">
              <p className="text-[11px] font-black text-amber-900">⏳ {L === 'en' ? 'Awaiting seva contribution' : L === 'bn' ? 'সেবা অবদানের অপেক্ষায়' : 'सेवा योगदान की प्रतीक्षा'}</p>
              <p className="text-[10px] text-amber-800 mt-0.5">
                The client pays you directly, then pays the {formatMoney(Number((o as any).commissionAmount || 0), o.currency)} commission to the platform.
                The order completes after owner verification — then your review unlocks.
              </p>
            </div>
          )}
          {(nextActions[o.status] || []).length > 0 && (
            <div className="flex gap-2 mt-2">
              {nextActions[o.status].map((a) => (
                <button key={a.to} type="button" disabled={working === o.id} onClick={() => go(o, a.to)}
                  className={`${a.to === 'cancelled' ? btnG : btnP} flex-1`}>{working === o.id ? '…' : a.label}</button>
              ))}
            </div>
          )}
          {/* Seva Pro Phase 3: atomic completion with pre-funded commission.
              The button checks coverage, confirms, and debits the platform
              wallet in one batch — it replaces the raw "Mark complete". */}
          {o.status === 'in_progress' && (
            <div className="mt-2">
              <SevaCompletionButton order={o} onCompleted={load} />
            </div>
          )}
          {/* QUEUED #26: the seva journey — same timeline the family sees,
              with provider-side words ("a family awaits your acceptance"). */}
          <OrderTimeline order={o as any} perspective="provider" />
        </div>
      ))}
    </div>
  );
};

/* ------------------------------ Earnings ------------------------------ */

const ProviderEarnings: React.FC = () => {
  const { currentLang, t } = useLanguage();
  const L = (currentLang === 'bn' || currentLang === 'hi' ? currentLang : 'en') as MktLang;
  const { showToast } = useToast();
  const [sums, setSums] = useState<EarningsByCurrency[]>([]);
  const [payouts, setPayouts] = useState<MarketplacePayout[]>([]);
  const [loading, setLoading] = useState(true);
  const [reqOpen, setReqOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<'bkash' | 'nagad' | 'bank' | 'wise'>('bkash');
  const [acct, setAcct] = useState('');
  const [payCurrency, setPayCurrency] = useState('INR');
  // G-W2-3: the provider's own provider-role edges (home chooser).
  const [homeEdges, setHomeEdges] = useState<{ workspaceId: string; workspaceName: string }[]>([]);
  const [homeChoice, setHomeChoice] = useState(''); // '' = personal

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, p] = await Promise.all([providerEarningsSummary(), listMyPayouts()]);
      setSums(s); setPayouts(p);
      if (s.length > 0) setPayCurrency((prev) => s.some((x) => x.currency === prev) ? prev : s[0].currency);
    } catch (e: any) { console.error(e); showToast(friendlyErrorText(e, currentLang, 'save'), 'error'); }
    setLoading(false);
  }, [showToast]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    let live = true;
    myProviderHomeEdges().then((edges) => { if (live) setHomeEdges(edges); }).catch(() => undefined);
    return () => { live = false; };
  }, []);

  const activeSum = sums.find((s) => s.currency === payCurrency) || sums[0];

  /** Open the request form with the home pre-filled: the provider's
   *  last choice when still theirs, else their only home, else
   *  personal. Never required, always changeable. */
  const openRequest = () => {
    const last = payouts.find((p) => p.homeWorkspaceId)?.homeWorkspaceId || '';
    if (last && homeEdges.some((e) => e.workspaceId === last)) setHomeChoice(last);
    else if (homeEdges.length === 1) setHomeChoice(homeEdges[0].workspaceId);
    else setHomeChoice('');
    setReqOpen(true);
  };

  const submit = async () => {
    try {
      const home = homeEdges.find((e) => e.workspaceId === homeChoice);
      await requestPayout({
        amount: Number(amount), method, accountDetails: acct, currency: payCurrency,
        ...(home ? { homeWorkspaceId: home.workspaceId, homeWorkspaceName: home.workspaceName } : {}),
      });
      showToast('Payout requested.', 'success'); setReqOpen(false); setAmount(''); setAcct(''); load();
    } catch (e: any) { console.error(e); showToast(friendlyErrorText(e, currentLang, 'save'), 'error'); }
  };

  const statusLabel = (p: MarketplacePayout): string =>
    p.status === 'settlement_failed' ? mkt(L, 'payoutStatusSettlementFailed')
      : p.status === 'released' ? mkt(L, 'payoutStatusReleased')
        : p.status;

  if (loading || sums.length === 0) return <p className="text-sm text-stone-500 py-10 text-center"><RefreshCw className="w-4 h-4 animate-spin inline" /> Loading…</p>;
  return (
    <div className="space-y-3">
      {sums.map((sum) => (
        <div key={sum.currency}>
          {sums.length > 1 && <p className="text-[11px] font-black text-stone-500 uppercase mb-1.5">{sum.currency} earnings</p>}
          <div className="grid grid-cols-2 gap-2">
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3"><p className="text-[10px] text-emerald-700 font-bold">AVAILABLE</p><p className="text-lg font-black text-emerald-800">{formatMoney(sum.available, sum.currency)}</p></div>
            <div className="bg-white border border-stone-200 rounded-2xl p-3"><p className="text-[10px] text-stone-500 font-bold">LIFETIME EARNED</p><p className="text-lg font-black text-stone-900">{formatMoney(sum.earned, sum.currency)}</p></div>
            <div className="bg-white border border-stone-200 rounded-2xl p-3"><p className="text-[10px] text-stone-500 font-bold">IN PROGRESS</p><p className="text-lg font-black text-stone-900">{formatMoney(sum.pending, sum.currency)}</p></div>
            <div className="bg-white border border-stone-200 rounded-2xl p-3"><p className="text-[10px] text-stone-500 font-bold">PAID OUT</p><p className="text-lg font-black text-stone-900">{formatMoney(sum.paidOut, sum.currency)}</p></div>
          </div>
          {/* AUDIT FIX (2026-10-20, Domain 4): AVAILABLE counts only
              platform-held earnings. Money the devotee paid you directly
              (rail-2, pay-after-task, wallet escrow, dakshina) is already in
              your hands — it must not look requestable from the platform. */}
          {sum.direct > 0 && (
            <p className="text-[10px] text-stone-500 bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 mt-2">
              🤝 <b className="text-stone-700">{formatMoney(sum.direct, sum.currency)}</b> was paid directly to you (direct / wallet / dakshina) — already yours, not requestable here.
            </p>
          )}
        </div>
      ))}
      <button type="button" disabled={!activeSum || activeSum.available <= 0} onClick={openRequest} className={`${btnP} w-full disabled:opacity-40`}>
        <Wallet className="w-4 h-4 inline mr-1" /> Request payout
      </button>
      {payouts.length > 0 && (
        <div className="space-y-2">
          <p className="text-[11px] font-black text-stone-500 uppercase">Payout history</p>
          {payouts.map((p) => (
            <div key={p.id} className="bg-white rounded-xl border border-stone-200 px-3 py-2.5">
              <div className="flex justify-between items-center">
                <div><p className="text-xs font-black">{formatMoney(p.amount, p.currency)}</p><p className="text-[10px] text-stone-500">{p.method} · {p.requestedAt?.slice?.(0, 10) || ''}</p></div>
                <span className={`text-[10px] font-black px-2 py-1 rounded-lg ${p.status === 'settlement_failed' ? 'bg-rose-100 text-rose-700' : 'bg-stone-100 text-stone-600'}`}>{statusLabel(p)}</span>
              </div>
              {p.homeWorkspaceName && (
                <p className="text-[10px] text-stone-500 mt-1">🏠 {p.homeWorkspaceName}</p>
              )}
              {/* G-W2-1: the settlement story — every attempt the
                  platform recorded, with the bank's reason in the
                  open. Nothing about a failed payment stays hidden
                  from the person whose money it is. */}
              {Array.isArray(p.settlementAttempts) && p.settlementAttempts.length > 0 && (
                <div className="mt-2 pt-2 border-t border-stone-100">
                  <p className="text-[10px] font-black text-stone-500 uppercase">{mkt(L, 'payoutAttemptsTitle')}</p>
                  {p.settlementAttempts.map((a, i) => (
                    <p key={i} className="text-[10px] text-stone-600 mt-1">
                      {a.outcome === 'paid' ? '✅' : '⚠️'} {a.outcome === 'paid' ? mkt(L, 'payoutAttemptPaid') : mkt(L, 'payoutAttemptFailed')}
                      {' · '}{new Date(a.at).toISOString().slice(0, 10)}
                      {a.outcome === 'failed' && a.reason ? ` — ${a.reason}` : ''}
                      {a.outcome === 'paid' && a.reference ? ` · ${a.reference}` : ''}
                    </p>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {reqOpen && (
        <div className="fixed inset-0 z-[60] bg-black/60 flex items-end sm:items-center justify-center" onClick={() => setReqOpen(false)}>
          <div className="bg-white rounded-t-3xl sm:rounded-3xl p-5 w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-black mb-3">Request payout</h3>
            <div className="space-y-3">
              {sums.length > 1 && (
                <label className="text-[11px] font-bold text-stone-500">Currency
                  <select value={payCurrency} onChange={(e) => setPayCurrency(e.target.value)} className={inputCls}>
                    {sums.map((s) => <option key={s.currency} value={s.currency}>{s.currency} — {formatMoney(s.available, s.currency)} available</option>)}
                  </select></label>
              )}
              <label className="text-[11px] font-bold text-stone-500">Amount ({currencySymbol(payCurrency)}, max {activeSum ? formatMoney(activeSum.available, payCurrency) : '—'})<input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} className={inputCls} /></label>
              <label className="text-[11px] font-bold text-stone-500">Method
                <select value={method} onChange={(e) => setMethod(e.target.value as any)} className={inputCls}>
                  <option value="bkash">bKash</option><option value="nagad">Nagad</option><option value="bank">Bank transfer</option><option value="wise">Wise</option>
                </select></label>
              <label className="text-[11px] font-bold text-stone-500">Account details<input value={acct} onChange={(e) => setAcct(e.target.value)} className={inputCls} placeholder="bKash number / account no" /></label>
              {homeEdges.length > 0 && (
                <label className="text-[11px] font-bold text-stone-500">{mkt(L, 'payoutHomeLabel')}
                  <select value={homeChoice} onChange={(e) => setHomeChoice(e.target.value)} className={inputCls}>
                    <option value="">{mkt(L, 'payoutHomePersonal')}</option>
                    {homeEdges.map((e) => <option key={e.workspaceId} value={e.workspaceId}>{e.workspaceName}</option>)}
                  </select>
                  <span className="block text-[10px] font-normal text-stone-400 mt-1">{mkt(L, 'payoutHomeHint')}</span>
                </label>
              )}
              {/* BATCH 5 — payout timing at the decision moment (the
                  owner's published sentence, Batch 2 shelf). */}
              <p className="text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
                🕒 {t('marketplace.provider.payoutTimingNote')}
              </p>
              <div className="flex gap-2">
                <button type="button" onClick={submit} className={`${btnP} flex-1`}><Send className="w-3.5 h-3.5 inline mr-1" />Submit request</button>
                <button type="button" onClick={() => setReqOpen(false)} className={`${btnG} flex-1`}>Cancel</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* ------------------------------ Pro door ------------------------------ */

/**
 * QUEUED #23: the Pro purchase door on the provider's own surface.
 * Pro was priced and read (getProviderTier) but reachable from nowhere —
 * every openPlanUpgrade() CTA lived in org shells. Community providers
 * see the invitation; Pro providers see a quiet confirmation. Tier read
 * fails soft to hidden (never a wrong "go Pro" nag for a Pro provider
 * whose read hiccuped is worse than a missing card — the gig wall and
 * acceptance gate still open the flow contextually).
 */
const ProUpsellCard: React.FC = () => {
  const { currentLang } = useLanguage();
  const terms = useTerms();
  const L = (currentLang === 'bn' || currentLang === 'hi' ? currentLang : 'en') as MktLang;
  const [tier, setTier] = useState<'pro' | 'community' | null>(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { getAuth } = await import('firebase/auth');
        const uid = getAuth().currentUser?.uid;
        if (!uid) return;
        const { getProviderTier } = await import('../lib/firestoreAdmin');
        const t = await getProviderTier(uid);
        if (alive) setTier(t);
      } catch { /* fail-quiet: no card rather than a wrong card */ }
    })();
    return () => { alive = false; };
  }, []);
  if (tier === null) return null;
  if (tier === 'pro') {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 flex items-center gap-2">
        <span className="text-base" aria-hidden>🌟</span>
        <p className="text-xs font-bold text-emerald-900">
          {L === 'en' ? 'You are a Verified Seva Provider (Pro) — unlimited sevas, verified badge, gentler commission. Dhanyavaad for walking with us.' : L === 'bn' ? 'আপনি একজন যাচাইকৃত সেবা প্রদানকারী (Pro) — অসীম সেবা, যাচাইকৃত ব্যাজ, কম কমিশন।' : 'आप एक सत्यापित सेवा प्रदाता (Pro) हैं — असीमित सेवाएँ, सत्यापित बैज, कम कमीशन।'}
        </p>
      </div>
    );
  }
  return (
    <div className="rounded-2xl border border-amber-300 bg-gradient-to-br from-amber-50 to-orange-50 px-4 py-3">
      <div className="flex items-start gap-3">
        <span className="text-xl" aria-hidden>🪔</span>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-black text-stone-900">
            {L === 'en' ? 'Become a Verified Seva Provider' : L === 'bn' ? 'যাচাইকৃত সেবা প্রদানকারী হোন' : 'सत्यापित सेवा प्रदाता बनें'}
          </p>
          <p className="text-[11px] text-stone-600 mt-0.5">
            {L === 'en'
              ? `Unlimited sevas (free plan: ${terms.commission.freeGigLimit} at a time), your verified badge, higher ranking, dispute protection — and ${terms.commission.proRail1Rate}%/${terms.commission.proRail2Rate}% commission instead of ${terms.commission.freeRate}%.`
              : L === 'bn'
                ? `অসীম সেবা (ফ্রি প্ল্যানে একসাথে ${terms.commission.freeGigLimit}টি), যাচাইকৃত ব্যাজ, উচ্চতর র‍্যাঙ্কিং, বিরোধ সুরক্ষা — এবং ${terms.commission.freeRate}%-এর বদলে ${terms.commission.proRail1Rate}%/${terms.commission.proRail2Rate}% কমিশন।`
                : `असीमित सेवाएँ (मुफ़्त योजना: एक बार में ${terms.commission.freeGigLimit}), सत्यापित बैज, उच्च रैंकिंग, विवाद सुरक्षा — और ${terms.commission.freeRate}% के बजाय ${terms.commission.proRail1Rate}%/${terms.commission.proRail2Rate}% कमीशन।`}
          </p>
          <button type="button" onClick={() => openPlanUpgrade('PUROHIT_PRO')}
            className="mt-2 px-4 py-2.5 min-h-[44px] rounded-xl text-xs font-black bg-amber-500 text-stone-950 hover:bg-amber-400">
            {L === 'en' ? '🌟 Go Pro' : L === 'bn' ? '🌟 Pro নিন' : '🌟 Pro लें'}
          </button>
        </div>
      </div>
    </div>
  );
};

/* ------------------------------ Main ------------------------------ */

export const ProviderMarketplace: React.FC<{ providerType: 'purohit' | 'jyotishi'; providerName?: string }> = ({ providerType, providerName }) => {
  const { currentLang } = useLanguage();
  const L = (currentLang === 'bn' || currentLang === 'hi' ? currentLang : 'en') as MktLang;
  const [tab, setTab] = useState<'services' | 'orders' | 'earnings' | 'dues' | 'payments' | 'guidance'>('services');
  return (
    <div className="space-y-3">
      <AgamiSevaCard role={providerType === 'purohit' ? 'purohit' : 'jyotishi'} />
      <ProUpsellCard />
      <div className="flex gap-1.5 overflow-x-auto">
        {([
          ['services', mkt(L, 'mySevas'), Package],
          ['orders', mkt(L, 'sevaBookings'), Star],
          ['earnings', mkt(L, 'dakshinaReceived'), Wallet],
          ['dues', L === 'en' ? 'Dues' : L === 'bn' ? 'বকেয়া' : 'बकाया', HandCoins],
          ['payments', L === 'en' ? 'Payments' : L === 'bn' ? 'পেমেন্ট' : 'भुगतान', CreditCard],
          ['guidance', L === 'en' ? 'Guidance' : L === 'bn' ? 'নির্দেশনা' : 'मार्गदर्शन', HeartHandshake],
        ] as const).map(([id, label, Icon]) => (
          <button key={id} type="button" onClick={() => setTab(id)}
            className={`flex-1 px-3 py-2.5 min-h-[44px] rounded-xl text-xs font-black flex items-center justify-center gap-1.5 whitespace-nowrap ${tab === id ? 'bg-amber-500 text-stone-950' : 'bg-white border border-stone-200 text-stone-600'}`}>
            <Icon className="w-3.5 h-3.5" />{label}
          </button>
        ))}
      </div>
      {tab === 'services' && <MyServices providerType={providerType} providerName={providerName || ''} />}
      {tab === 'orders' && <ProviderOrders />}
      {tab === 'earnings' && <ProviderEarnings />}
      {tab === 'dues' && <ProviderDues providerType={providerType} />}
      {tab === 'payments' && <ProviderPaymentSettings providerType={providerType} providerName={providerName} />}
      {tab === 'guidance' && <ReferralDashboard />}
    </div>
  );
};
