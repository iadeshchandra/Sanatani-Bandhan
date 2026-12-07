import React from 'react';
import { ChevronRight } from 'lucide-react';

/* StickySummaryBar — the totals strip that stays pinned while a long
   list scrolls (Wave 1, Khatabook/Sheets pattern). A desk renders it
   directly above its list: the figures describe the CURRENT filter
   (the entries on screen), never a different scope, so the strip can
   never disagree with the rows beneath it.

   An item with `onClick` drills down (Tally pattern): the total taps
   through to its entries — the item renders as a button with a
   chevron. Plain items are read-only figures.

   Sticky offset: the bar pins to the top of the desk's scroll area
   (`top-0`); desks whose chrome already pins a header pass `topClass`
   to sit beneath it. */

export interface StickySummaryItem {
  label: string;
  value: string;
  tone?: 'default' | 'positive' | 'negative';
  onClick?: () => void;
}

interface StickySummaryBarProps {
  items: StickySummaryItem[];
  topClass?: string;
  className?: string;
  /** Anchor id — a drill-down elsewhere on the desk can scroll to the list. */
  id?: string;
}

const VALUE_TONE: Record<NonNullable<StickySummaryItem['tone']>, string> = {
  default: 'text-temple-900',
  positive: 'text-emerald-700',
  negative: 'text-rose-700',
};

export const StickySummaryBar: React.FC<StickySummaryBarProps> = ({
  items,
  topClass = 'top-0',
  className = '',
  id,
}) => {
  if (items.length === 0) return null;
  return (
    <div
      id={id}
      className={`sticky ${topClass} z-20 flex items-stretch gap-1 overflow-x-auto rounded-card border border-amber-100 bg-white/95 px-2 py-1.5 shadow-card backdrop-blur-sm ${className}`}
      role="region"
      aria-label="List totals"
    >
      {items.map((item, i) => {
        const body = (
          <>
            <span className="block text-[9px] font-bold uppercase tracking-widest text-temple-500 truncate">
              {item.label}
            </span>
            <span
              className={`flex items-center gap-0.5 text-sm font-black tnum truncate ${VALUE_TONE[item.tone ?? 'default']}`}
            >
              {item.value}
              {item.onClick && <ChevronRight className="w-3.5 h-3.5 text-temple-400 shrink-0" aria-hidden="true" />}
            </span>
          </>
        );
        const cellCls = 'flex-1 min-w-[92px] rounded-lg px-2 py-1 text-left';
        return item.onClick ? (
          <button
            key={`${item.label}-${i}`}
            type="button"
            onClick={item.onClick}
            className={`${cellCls} cursor-pointer transition-colors hover:bg-amber-50`}
          >
            {body}
          </button>
        ) : (
          <div key={`${item.label}-${i}`} className={cellCls}>
            {body}
          </div>
        );
      })}
    </div>
  );
};
