import React, { useMemo, useState } from 'react';
import { Modal } from './ui';
import { useSoloStore, todayISO, uid as newId } from './soloStore';
import { useLanguage } from '../context/LanguageContext';
import {
  computeBalances,
  settlementExpense,
  simplifyDebts,
  type FamilyExpense,
} from '../lib/familyBook';

/**
 * solo/FamilyBook.tsx — WAVE 3 (W3.8): the family expense book.
 * =====================================================================
 * Balances first: the book opens on the netted truth — who owes whom
 * and the fewest settle-ups that clear it (lib/familyBook). Expenses
 * are recorded below; settlements suggested by the simplification can
 * be recorded with one tap. The book lives in the device-local solo
 * store: it is the family's own notebook on this phone — never synced,
 * never shared, and there is no lending, interest or credit anywhere
 * in it. Family money only.
 */

const fmtPaise = (paise: number): string => {
  const neg = paise < 0;
  const abs = Math.abs(paise);
  const rupees = abs / 100;
  const text = rupees.toLocaleString('en-IN', {
    minimumFractionDigits: abs % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `${neg ? '−' : ''}₹${text}`;
};

const parseRupeesToPaise = (raw: string): number => {
  const n = Number(raw.replace(/[^0-9.]/g, ''));
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.round(n * 100);
};

export const FamilyBook: React.FC<{ isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose }) => {
  const { t } = useLanguage();
  const { state, add, remove } = useSoloStore();
  const members = state.familyMembers;
  const expenses = state.familyExpenses;

  const [memberName, setMemberName] = useState('');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [paidBy, setPaidBy] = useState('');
  const [split, setSplit] = useState<string[]>([]);
  const [dateISO, setDateISO] = useState(todayISO());
  const [error, setError] = useState('');

  const balances = useMemo(() => computeBalances(members, expenses), [members, expenses]);
  const settlements = useMemo(() => simplifyDebts(members, balances), [members, balances]);
  const nameOf = (id: string) => members.find((m) => m.id === id)?.name ?? '—';
  const allSettled = members.length > 0 && settlements.length === 0;

  if (!isOpen) return null;

  const addMember = () => {
    const name = memberName.trim();
    if (!name) return;
    const id = newId('fam');
    add('familyMembers', { id, name });
    setMemberName('');
    setPaidBy((prev) => prev || id);
    setSplit((prev) => [...prev, id]);
  };

  const removeMember = (id: string) => {
    const used = expenses.some((e) => e.paidBy === id || e.splitAmong.includes(id));
    if (used) {
      setError(t('surfaces.wave3.familyMemberInUse'));
      return;
    }
    setError('');
    remove('familyMembers', id);
    setSplit((prev) => prev.filter((x) => x !== id));
    if (paidBy === id) setPaidBy('');
  };

  const addExpense = () => {
    const amountPaise = parseRupeesToPaise(amount);
    const splitAmong = split.length > 0 ? split : members.map((m) => m.id);
    if (!title.trim() || amountPaise <= 0 || !paidBy || splitAmong.length === 0) {
      setError(t('surfaces.wave3.familyExpenseInvalid'));
      return;
    }
    setError('');
    const rec: FamilyExpense = {
      id: newId('fxp'),
      title: title.trim().slice(0, 80),
      amountPaise,
      paidBy,
      splitAmong,
      dateISO: dateISO || todayISO(),
      kind: 'expense',
      createdAt: Date.now(),
    };
    add('familyExpenses', rec);
    setTitle('');
    setAmount('');
  };

  const recordSettlement = (idx: number) => {
    const s = settlements[idx];
    if (!s) return;
    add('familyExpenses', settlementExpense(s, todayISO(), Date.now(), newId('fxp')));
  };

  const toggleSplit = (id: string) =>
    setSplit((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  return (
    <Modal title={`👨‍👩‍👧 ${t('surfaces.wave3.familyTitle')}`} onClose={onClose}>
      <div className="space-y-5">
        <p className="text-sm text-stone-500 leading-relaxed">{t('surfaces.wave3.familySub')}</p>

        {/* Members */}
        <section>
          <h4 className="text-sm font-extrabold text-stone-800 mb-2">{t('surfaces.wave3.familyMembers')}</h4>
          <div className="flex gap-2">
            <input
              value={memberName}
              onChange={(e) => setMemberName(e.target.value)}
              placeholder={t('surfaces.wave3.familyMemberPlaceholder')}
              maxLength={40}
              className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-[15px] text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-500 min-h-[48px]"
            />
            <button
              type="button"
              onClick={addMember}
              disabled={!memberName.trim()}
              className="rounded-xl bg-amber-700 hover:bg-amber-800 disabled:opacity-50 text-amber-50 font-bold px-4 min-h-[48px]"
            >
              {t('surfaces.wave3.familyAddMember')}
            </button>
          </div>
          {members.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-2.5">
              {members.map((m) => (
                <span key={m.id} className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 text-amber-900 text-sm font-bold pl-3 pr-1.5 py-1">
                  {m.name}
                  <button
                    type="button"
                    onClick={() => removeMember(m.id)}
                    aria-label={`Remove ${m.name}`}
                    className="w-7 h-7 rounded-full hover:bg-amber-200 flex items-center justify-center"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
        </section>

        {/* Balances first — the netted truth */}
        {members.length >= 2 && (
          <section>
            <h4 className="text-sm font-extrabold text-stone-800 mb-2">{t('surfaces.wave3.familyBalances')}</h4>
            <div className="rounded-2xl border border-stone-200 divide-y divide-stone-100 overflow-hidden">
              {members.map((m) => {
                const bal = balances.get(m.id) ?? 0;
                return (
                  <div key={m.id} className="flex items-center gap-3 px-3.5 py-2.5 bg-white">
                    <span className="flex-1 min-w-0 font-bold text-stone-800 text-sm truncate">{m.name}</span>
                    {bal > 0 && <span className="text-sm font-extrabold text-emerald-700">{t('surfaces.wave3.familyGetsBack')} {fmtPaise(bal)}</span>}
                    {bal < 0 && <span className="text-sm font-extrabold text-rose-700">{t('surfaces.wave3.familyOwes')} {fmtPaise(-bal)}</span>}
                    {bal === 0 && <span className="text-sm font-bold text-stone-400">{t('surfaces.wave3.familySettled')}</span>}
                  </div>
                );
              })}
            </div>

            {allSettled ? (
              <p className="text-sm text-emerald-700 font-bold mt-2.5">✓ {t('surfaces.wave3.familyAllSettled')}</p>
            ) : (
              <div className="mt-2.5 space-y-2">
                <div className="text-[11px] font-black uppercase tracking-widest text-amber-800">
                  {t('surfaces.wave3.familySettleUp')}
                </div>
                {settlements.map((s, i) => (
                  <div key={i} className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5">
                    <span className="flex-1 min-w-0 text-sm text-stone-700">
                      <b>{nameOf(s.fromId)}</b> → <b>{nameOf(s.toId)}</b> · <b>{fmtPaise(s.amountPaise)}</b>
                    </span>
                    <button
                      type="button"
                      onClick={() => recordSettlement(i)}
                      className="shrink-0 rounded-lg bg-amber-700 hover:bg-amber-800 text-amber-50 text-xs font-bold px-3 py-2 min-h-[40px]"
                    >
                      {t('surfaces.wave3.familyRecord')}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Add an expense */}
        {members.length >= 2 && (
          <section>
            <h4 className="text-sm font-extrabold text-stone-800 mb-2">{t('surfaces.wave3.familyAddExpense')}</h4>
            <div className="space-y-2.5">
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t('surfaces.wave3.familyExpenseTitlePlaceholder')}
                maxLength={80}
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-[15px] text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-500 min-h-[48px]"
              />
              <div className="flex gap-2">
                <input
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="₹"
                  inputMode="decimal"
                  className="w-32 px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-[15px] text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-500 min-h-[48px]"
                />
                <select
                  value={paidBy}
                  onChange={(e) => setPaidBy(e.target.value)}
                  aria-label={t('surfaces.wave3.familyPaidBy')}
                  className="flex-1 min-w-0 px-3 py-2.5 rounded-xl border border-stone-300 bg-white text-[15px] text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-500 min-h-[48px]"
                >
                  <option value="">{t('surfaces.wave3.familyPaidBy')}…</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </select>
                <input
                  type="date"
                  value={dateISO}
                  onChange={(e) => setDateISO(e.target.value)}
                  aria-label={t('surfaces.wave3.familyDate')}
                  className="px-3 py-2.5 rounded-xl border border-stone-300 bg-white text-[15px] text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-500 min-h-[48px]"
                />
              </div>
              <div>
                <div className="text-xs font-bold text-stone-500 mb-1.5">{t('surfaces.wave3.familySplitAmong')}</div>
                <div className="flex flex-wrap gap-2">
                  {members.map((m) => {
                    const on = split.length === 0 ? true : split.includes(m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => toggleSplit(m.id)}
                        aria-pressed={on}
                        className={`rounded-full px-3.5 py-2 text-sm font-bold min-h-[40px] border transition-colors ${
                          on ? 'bg-amber-700 text-amber-50 border-amber-700' : 'bg-white text-stone-500 border-stone-300'
                        }`}
                      >
                        {m.name}
                      </button>
                    );
                  })}
                </div>
                {split.length === 0 && (
                  <p className="text-[11px] text-stone-400 mt-1">{t('surfaces.wave3.familySplitAll')}</p>
                )}
              </div>
              {error && <p className="text-sm text-red-600 font-semibold">{error}</p>}
              <button
                type="button"
                onClick={addExpense}
                className="w-full rounded-xl bg-amber-700 hover:bg-amber-800 text-amber-50 font-bold py-3 min-h-[52px]"
              >
                {t('surfaces.wave3.familyAddExpense')}
              </button>
            </div>
          </section>
        )}

        {/* The book itself */}
        {expenses.length > 0 && (
          <section>
            <h4 className="text-sm font-extrabold text-stone-800 mb-2">{t('surfaces.wave3.familyHistory')}</h4>
            <div className="space-y-2">
              {expenses.map((e) => (
                <div key={e.id} className="flex items-center gap-3 rounded-2xl border border-stone-200 bg-white px-3.5 py-2.5">
                  <span className="text-lg shrink-0" aria-hidden>{e.kind === 'settlement' ? '🤝' : '🧾'}</span>
                  <span className="flex-1 min-w-0">
                    <span className="block font-bold text-stone-800 text-sm truncate">
                      {e.kind === 'settlement' ? t('surfaces.wave3.familySettlementTitle') : e.title}
                    </span>
                    <span className="block text-[11px] text-stone-500 truncate">
                      {nameOf(e.paidBy)} · {e.dateISO}
                      {e.kind === 'expense' && ` · ${e.splitAmong.map(nameOf).join(', ')}`}
                      {e.kind === 'settlement' && ` → ${nameOf(e.splitAmong[0])}`}
                    </span>
                  </span>
                  <span className="font-extrabold text-stone-800 text-sm shrink-0">{fmtPaise(e.amountPaise)}</span>
                  <button
                    type="button"
                    onClick={() => remove('familyExpenses', e.id)}
                    aria-label={t('surfaces.wave3.familyDelete')}
                    className="shrink-0 w-9 h-9 rounded-lg text-stone-300 hover:text-rose-600 font-bold"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {members.length < 2 && (
          <p className="text-sm text-stone-500 leading-relaxed">{t('surfaces.wave3.familyNeedTwo')}</p>
        )}
      </div>
    </Modal>
  );
};
