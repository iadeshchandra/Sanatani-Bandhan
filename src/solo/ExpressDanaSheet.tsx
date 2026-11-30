import React, { useEffect, useMemo, useState } from 'react';
import { formatMoney } from '../lib/money';
import { useSoloStore, uid, todayISO } from './soloStore';
import { T, Btn, Field, inputCls, useLocaleText } from './ui';
import { useToast } from '../context/ToastContext';
import { useLanguage } from '../context/LanguageContext';
import { useAuthWorkspace } from '../context/AuthWorkspaceContext';
import { GUIDES, useGuide, TourPill, CoachMark } from '../components/guide';

/* ExpressDanaSheet — the fifteen-second dana.
 * =====================================================================
 * Two screens and done: (1) amount + temple + purpose + shradhā,
 * (2) how the offering travels. We COORDINATE, never hold custody —
 * money moves only through the devotee's own UPI app or the temple's
 * own QR. "Offer at the temple / record only" keeps the dana journal
 * honest when no payment rail is involved. Every completed offering
 * lands in the same device-local `add('giving', …)` ledger GivingTab
 * has always kept. No account, no extra fields.
 */

const PRESETS = [51, 101, 501, 1100];
const SHRADHA_STEPS = [0, 5, 10, 25];

type Screen = 'form' | 'pay' | 'done';
type DanaMethod = 'upi' | 'qr' | 'temple';

/** Temple UPI IDs the devotee has used before — remembered on THIS device only. */
const UPI_STORE_KEY = 'sb_dana_upi_v1';
const loadUpiMap = (): Record<string, string> => {
  try {
    return JSON.parse(localStorage.getItem(UPI_STORE_KEY) || '{}') as Record<string, string>;
  } catch {
    return {};
  }
};
const saveUpiForOrg = (org: string, vpa: string) => {
  try {
    const map = loadUpiMap();
    map[org.trim().toLowerCase()] = vpa.trim();
    localStorage.setItem(UPI_STORE_KEY, JSON.stringify(map));
  } catch {
    /* private mode — the ID simply won't be remembered */
  }
};

interface LastDana {
  org: string;
  amount: number;
  purpose: string;
  method: DanaMethod;
}

/** Prefill for callers that open the sheet with intent — e.g. tangible seva
 * cards ("₹101 = one day's bhog") deep-linking into the express flow. */
export interface DanaPrefill {
  amount?: number;
  orgName?: string;
  purpose?: string;
}

export const ExpressDanaSheet: React.FC<{ open: boolean; onClose: () => void; prefill?: DanaPrefill }> = ({
  open,
  onClose,
  prefill,
}) => {
  const { state, add } = useSoloStore();
  const { tr } = useLocaleText();
  const { rt } = useLanguage();
  // Regional temple word for standalone slots (label, placeholder) —
  // title-cased to match the label's look; native scripts are caseless.
  const templeWordRaw = rt('temple');
  const templeTitle = templeWordRaw.charAt(0).toUpperCase() + templeWordRaw.slice(1);
  const { showToast } = useToast();
  const { firebaseUser } = useAuthWorkspace();
  const guideUid = ((firebaseUser as { uid?: string } | null)?.uid || 'anon') as string;
  const danaGuide = useGuide('dana', guideUid);

  const [screen, setScreen] = useState<Screen>('form');
  const [preset, setPreset] = useState<number>(101);
  const [customAmt, setCustomAmt] = useState('');
  const [orgName, setOrgName] = useState('');
  const [upiId, setUpiId] = useState('');
  const [purpose, setPurpose] = useState('');
  const [shradhaIdx, setShradhaIdx] = useState(1);
  const [upiLaunched, setUpiLaunched] = useState(false);
  const [giveAgainConfirm, setGiveAgainConfirm] = useState(false);
  const [lastDana, setLastDana] = useState<LastDana | null>(null);

  // Fresh sheet every time it opens; the devotee's last choices stay warm.
  // A prefill (e.g. from a tangible seva card) lands amount/org/purpose.
  useEffect(() => {
    if (open) {
      setScreen('form');
      setUpiLaunched(false);
      setGiveAgainConfirm(false);
      setLastDana(null);
      if (prefill?.amount && prefill.amount > 0) {
        if (PRESETS.includes(prefill.amount)) {
          setPreset(prefill.amount);
          setCustomAmt('');
        } else {
          setCustomAmt(String(prefill.amount));
        }
      }
      if (prefill?.orgName?.trim()) pickOrg(prefill.orgName.trim());
      if (prefill?.purpose?.trim()) setPurpose(prefill.purpose.trim());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open ]);

  const recentOrgs = useMemo(() => {
    const seen = new Map<string, string>();
    [...state.giving]
      .sort((a, b) => b.createdAt - a.createdAt)
      .forEach((g) => {
        const key = g.orgName.trim().toLowerCase();
        if (key && !seen.has(key)) seen.set(key, g.orgName.trim());
      });
    return [...seen.values()].slice(0, 5);
  }, [state.giving]);

  const base = customAmt.trim() ? parseFloat(customAmt) : preset;
  const baseValid = base > 0 && Number.isFinite(base);
  const shradhaPct = SHRADHA_STEPS[shradhaIdx] ?? 0;
  const extra = baseValid ? Math.round(base * (shradhaPct / 100)) : 0;
  const total = baseValid ? base + extra : 0;
  const orgValid = orgName.trim().length > 0;

  const pickOrg = (name: string) => {
    setOrgName(name);
    const remembered = loadUpiMap()[name.trim().toLowerCase()];
    setUpiId(remembered || '');
  };

  const methodLabel = (m: DanaMethod) =>
    m === 'upi'
      ? tr('solo.dana.methodUpi', 'via your UPI app', 'আপনার ইউপিআই অ্যাপে', 'आपके यूपीआई ऐप से')
      : m === 'qr'
        ? tr('solo.dana.methodQr', 'via the temple QR', 'মন্দিরের কিউআরে', 'मंदिर के क्यूआर से')
        : tr('solo.dana.methodTemple', 'at the temple', 'মন্দিরে', 'मंदिर में');

  const recordDana = (method: DanaMethod) => {
    const purposeBits = [purpose.trim(), extra > 0 ? `+${formatMoney(extra)} shradhā 🪔` : '']
      .filter(Boolean)
      .join(' · ');
    const rec = {
      id: uid('g'),
      date: todayISO(),
      orgName: orgName.trim(),
      amount: total,
      purpose: purposeBits || undefined,
      createdAt: Date.now(),
    };
    add('giving', rec);
    setLastDana({ org: rec.orgName, amount: rec.amount, purpose: purposeBits, method });
    setScreen('done');
    setUpiLaunched(false);
    setGiveAgainConfirm(false);
    showToast(tr('solo.giving.added', 'Dana recorded — dhanyavaad', 'দান সংরক্ষিত — ধন্যবাদ', 'दान दर्ज — धन्यवाद'), 'success');
  };

  const launchUpi = () => {
    const vpa = upiId.trim();
    if (!vpa || !baseValid) return;
    saveUpiForOrg(orgName, vpa);
    const url =
      `upi://pay?pa=${encodeURIComponent(vpa)}` +
      `&pn=${encodeURIComponent(orgName.trim())}` +
      `&am=${total.toFixed(2)}&cu=INR` +
      `&tn=${encodeURIComponent(purpose.trim() || 'Dana')}`;
    window.location.href = url;
    setUpiLaunched(true);
  };

  const confirmGiveAgain = () => {
    if (!lastDana) return;
    add('giving', {
      id: uid('g'),
      date: todayISO(),
      orgName: lastDana.org,
      amount: lastDana.amount,
      purpose: lastDana.purpose || undefined,
      createdAt: Date.now(),
    });
    setGiveAgainConfirm(false);
    showToast(tr('solo.giving.added', 'Dana recorded — dhanyavaad', 'দান সংরক্ষিত — ধন্যবাদ', 'दान दर्ज — धन्यवाद'), 'success');
  };

  const goPay = () => {
    if (!orgValid || !baseValid) {
      showToast(
        tr('solo.giving.need', 'Enter organisation and amount', 'সংগঠন ও পরিমাণ দিন', 'संगठन और राशि दें'),
        'warning'
      );
      return;
    }
    setScreen('pay');
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[130]" role="dialog" aria-modal="true" aria-label="Offer dana">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={onClose} />
      <div className="absolute inset-x-0 bottom-0 sm:mx-auto sm:max-w-lg max-h-[92dvh] overflow-y-auto bg-white rounded-t-3xl shadow-2xl animate-[danaSheetIn_0.28s_ease-out]">
        <div className="sticky top-0 bg-white/95 backdrop-blur rounded-t-3xl border-b border-amber-100 px-5 pt-4 pb-3 flex items-start justify-between z-10">
          <div>
            <h2 className="text-lg font-extrabold text-stone-900">
              {screen === 'form' && <T k="solo.labels.offerDanaLamp" />}
              {screen === 'pay' && <T k="solo.labels.howWillYouOffer" />}
              {screen === 'done' && <T k="solo.labels.dhanyavaad" />}
            </h2>
            {screen !== 'done' && (
              <p className="text-xs text-stone-500 mt-0.5">
                <T k="solo.labels.fifteenSecondsNoAccountNeeded" />
              </p>
            )}
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="p-2 text-temple-500 hover:text-stone-700 rounded-full min-h-[44px] min-w-[44px]"
          >
            ✕
          </button>
        </div>

        <div className="px-5 py-4">
          {screen === 'form' && (
            <div className="space-y-5">
              <div data-guide-anchor="dana-amount">
                <Field label={<T k="solo.labels.amount" />}>
                  <div className="grid grid-cols-4 gap-2 mb-2">
                    {PRESETS.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => {
                          setPreset(p);
                          setCustomAmt('');
                        }}
                        aria-pressed={!customAmt.trim() && preset === p}
                        className={`min-h-[48px] rounded-xl border-2 text-base font-extrabold transition-colors ${
                          !customAmt.trim() && preset === p
                            ? 'border-amber-600 bg-amber-50 text-amber-900'
                            : 'border-stone-200 bg-white text-stone-600'
                        }`}
                      >
                        {formatMoney(p)}
                      </button>
                    ))}
                  </div>
                  <input
                    type="number"
                    min={1}
                    inputMode="numeric"
                    className={inputCls}
                    value={customAmt}
                    onChange={(e) => setCustomAmt(e.target.value)}
                    placeholder={tr('solo.dana.customAmt', 'Or your own amount…', 'অথবা নিজের পরিমাণ…', 'या अपनी राशि…')}
                  />
                </Field>
              </div>

              <Field label={<T k="solo.labels.templeOrganisation" fill={{ name: templeTitle }} />}>
                {recentOrgs.length > 0 && (
                  <div className="flex flex-wrap gap-2 mb-2">
                    {recentOrgs.map((o) => (
                      <button
                        key={o}
                        type="button"
                        onClick={() => pickOrg(o)}
                        className={`min-h-[44px] px-3.5 rounded-full border text-sm font-bold transition-colors ${
                          orgName.trim() === o
                            ? 'border-amber-600 bg-amber-50 text-amber-900'
                            : 'border-stone-200 bg-stone-50 text-stone-600'
                        }`}
                      >
                        🛕 {o}
                      </button>
                    ))}
                  </div>
                )}
                <input
                  className={inputCls}
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  onBlur={() => {
                    if (!upiId) {
                      const remembered = loadUpiMap()[orgName.trim().toLowerCase()];
                      if (remembered) setUpiId(remembered);
                    }
                  }}
                  placeholder={`Kashi Vishwanath ${templeTitle}`}
                />
              </Field>

              <Field label={<T k="solo.labels.purposeOptional" />}>
                <input
                  className={inputCls}
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  placeholder={tr('solo.dana.purposePh', 'Annadanam, deepdaan, bhog…', 'অন্নদান, দীপদান, ভোগ…', 'अन्नदान, दीपदान, भोग…')}
                />
              </Field>

              <Field label={<T k="solo.labels.templeSUpiIdOptional" />}>
                <input
                  className={inputCls}
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="mandir@upi"
                  autoComplete="off"
                />
                <p className="text-xs text-stone-500 mt-1.5">
                  <T k="solo.labels.fromTheTempleSBoard" />
                </p>
              </Field>

              <div data-guide-anchor="dana-shradha" className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
                <div className="flex items-baseline justify-between mb-1">
                  <span className="text-sm font-extrabold text-amber-900">
                    <T k="solo.labels.addALittleExtraAs" />
                  </span>
                  <span className="text-sm font-black text-amber-700">+{shradhaPct}%</span>
                </div>
                <p className="text-xs text-stone-600 mb-3">
                  <T k="solo.labels.aLittleExtraLoveFor" />
                </p>
                <input
                  type="range"
                  min={0}
                  max={3}
                  step={1}
                  value={shradhaIdx}
                  onChange={(e) => setShradhaIdx(Number(e.target.value))}
                  className="w-full h-11 accent-amber-700 cursor-pointer"
                  aria-label={tr('solo.dana.shradha', 'Shradhā — extra offering percent', 'শ্রদ্ধা — বাড়তি শতাংশ', 'श्रद्धा — अतिरिक्त प्रतिशत')}
                />
                <div className="flex justify-between text-xs font-bold text-stone-500 -mt-1">
                  {SHRADHA_STEPS.map((s, i) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setShradhaIdx(i)}
                      className={`min-h-[44px] px-2 rounded-lg ${i === shradhaIdx ? 'text-amber-800' : ''}`}
                      aria-pressed={i === shradhaIdx}
                    >
                      {s}%
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl bg-white border border-amber-200 shadow-sm text-temple-900 p-4 flex items-center justify-between">
                <span className="text-sm font-bold opacity-80">
                  <T k="solo.labels.yourOffering" />
                </span>
                <span className="text-2xl font-black">
                  {formatMoney(total)}
                  {extra > 0 && <span className="block text-[11px] font-bold opacity-70 text-right">{formatMoney(base)} + {formatMoney(extra)} shradhā</span>}
                </span>
              </div>

              <Btn onClick={goPay} className="w-full !py-3.5 !text-base">
                <T k="solo.labels.continueArrow" />
              </Btn>
            </div>
          )}

          {screen === 'pay' && (
            <div className="space-y-3">
              <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-center">
                <div className="text-3xl font-black text-amber-900">{formatMoney(total)}</div>
                <div className="text-sm font-bold text-stone-600 mt-1">
                  {orgName.trim()}
                  {purpose.trim() && <span className="text-temple-500"> · {purpose.trim()}</span>}
                </div>
              </div>

              <p className="text-xs text-stone-500 text-center px-2">
                <T k="solo.labels.weOnlyCoordinateYourMoney" />
              </p>

              {/* (a) UPI intent — only when the temple's UPI ID is known */}
              <button
                type="button"
                disabled={!upiId.trim() || upiLaunched}
                onClick={launchUpi}
                className={`w-full min-h-[68px] rounded-2xl border-2 p-4 text-left transition-colors ${
                  upiId.trim()
                    ? 'border-emerald-300 bg-emerald-50 hover:bg-emerald-100'
                    : 'border-stone-200 bg-stone-50 opacity-70'
                }`}
              >
                <div className="font-extrabold text-stone-900">📱 <T k="solo.labels.payInYourUpiApp" /></div>
                <div className="text-xs text-stone-600 mt-1">
                  {upiId.trim() ? (
                    <T k="solo.labels.opensWithTheTempleS" />
                  ) : (
                    <T k="solo.labels.addTheTempleSUpi" />
                  )}
                </div>
              </button>

              {upiLaunched && (
                <div className="rounded-2xl border-2 border-emerald-300 bg-emerald-50 p-4">
                  <p className="text-sm font-bold text-emerald-900 mb-3">
                    <T k="solo.labels.didYourOfferingGoThrough" />
                  </p>
                  <div className="flex gap-2">
                    <Btn onClick={() => recordDana('upi')} className="flex-1">
                      <T k="solo.labels.yesRecordMyDana" />
                    </Btn>
                    <Btn variant="ghost" onClick={() => setUpiLaunched(false)}>
                      <T k="solo.labels.notYet" />
                    </Btn>
                  </div>
                </div>
              )}

              {/* (b) Temple's own QR — BD rails and beyond */}
              <button
                type="button"
                onClick={() => recordDana('qr')}
                className="w-full min-h-[68px] rounded-2xl border-2 border-sky-200 bg-sky-50 hover:bg-sky-100 p-4 text-left transition-colors"
              >
                <div className="font-extrabold text-stone-900">🔳 <T k="solo.labels.scanTheTempleSOwn" /></div>
                <div className="text-xs text-stone-600 mt-1">
                  <T k="solo.labels.onTheHundiOrNotice" />
                </div>
              </button>

              {/* (c) Record only — the honest path */}
              <button
                type="button"
                onClick={() => recordDana('temple')}
                className="w-full min-h-[68px] rounded-2xl border-2 border-amber-200 bg-white hover:bg-amber-50 p-4 text-left transition-colors"
              >
                <div className="font-extrabold text-stone-900">🪔 <T k="solo.labels.offeredAtTheTempleRecord" /></div>
                <div className="text-xs text-stone-600 mt-1">
                  <T k="solo.labels.alreadyGaveInPersonKeep" />
                </div>
              </button>

              <button
                type="button"
                onClick={() => setScreen('form')}
                className="w-full min-h-[44px] text-sm font-bold text-stone-500 hover:text-stone-700"
              >
                ← <T k="solo.labels.back" />
              </button>
            </div>
          )}

          {screen === 'done' && lastDana && (
            <div className="space-y-4 text-center py-2">
              <div className="text-5xl">🙏</div>
              <p className="text-sm text-stone-600 max-w-xs mx-auto">
                <T k="solo.labels.mayYourGenerosityReturnTo" />
              </p>
              <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4">
                <div className="text-3xl font-black text-amber-900">{formatMoney(lastDana.amount)}</div>
                <div className="text-sm font-bold text-stone-700 mt-1">
                  {lastDana.org} <span className="text-temple-500 font-normal">{methodLabel(lastDana.method)}</span>
                </div>
                {lastDana.purpose && <div className="text-xs text-stone-500 mt-1">{lastDana.purpose}</div>}
              </div>

              {!giveAgainConfirm ? (
                <Btn onClick={() => setGiveAgainConfirm(true)} className="w-full !py-3.5 !text-base">
                  🙏 <T k="solo.labels.giveAgain" />
                </Btn>
              ) : (
                <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 text-left">
                  <p className="text-sm font-bold text-stone-800 mb-3">
                    {tr(
                      'solo.dana.giveAgainLine',
                      `Offer ${formatMoney(lastDana.amount)} to ${lastDana.org} again?`,
                      `আবার ${lastDana.org}-কে ${formatMoney(lastDana.amount)} দেবেন?`,
                      `फिर से ${lastDana.org} को ${formatMoney(lastDana.amount)} देंगे?`
                    )}
                  </p>
                  <div className="flex gap-2">
                    <Btn onClick={confirmGiveAgain} className="flex-1">
                      <T k="solo.labels.yesOfferAgain" />
                    </Btn>
                    <Btn variant="ghost" onClick={() => setGiveAgainConfirm(false)}>
                      <T k="solo.labels.notNow" />
                    </Btn>
                  </div>
                </div>
              )}

              <Btn variant="ghost" onClick={onClose} className="w-full">
                <T k="solo.labels.done" />
              </Btn>
            </div>
          )}
        </div>
      </div>

      {danaGuide.pillVisible && (
        <TourPill guide={GUIDES.dana} uid={guideUid} onStart={danaGuide.start} onDismiss={danaGuide.dismissPill} />
      )}
      {danaGuide.tourActive && <CoachMark guide={GUIDES.dana} onFinish={danaGuide.finish} />}

      <style>{`@keyframes danaSheetIn { from { opacity: 0; transform: translateY(32px); } to { opacity: 1; transform: translateY(0); } }`}</style>
    </div>
  );
};
