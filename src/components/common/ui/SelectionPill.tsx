import React from 'react';

interface SelectionPillProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Whether this pill is the current selection. */
  selected?: boolean;
  /** Ground the pill sits on (default light). */
  tone?: 'light' | 'dark';
  /** md = 44px target (default); sm = 36px dense class — desk-internal
   *  filter rows only (taste rule 14 / DE-16). */
  size?: 'md' | 'sm';
}

/**
 * SelectionPill — ONE SYSTEM DS-2: THE selected state, as a single
 * selectable pill. Selected is always the --cta saffron fill with
 * white text, on BOTH grounds — a user learns one "current" and it
 * never changes costume. Unselected pills are quiet neutrals of the
 * ground they sit on. Semantic colours are for data, never for
 * selection: do not restyle this per desk.
 */
export const SelectionPill: React.FC<SelectionPillProps> = ({
  selected = false,
  tone = 'light',
  size = 'md',
  className = '',
  children,
  type = 'button',
  ...rest
}) => (
  <button
    type={type}
    aria-pressed={selected}
    className={[
      'inline-flex items-center justify-center gap-1.5 rounded-full border font-bold whitespace-nowrap transition-all cursor-pointer select-none',
      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-saffron-500 focus-visible:ring-offset-2',
      tone === 'dark' ? 'focus-visible:ring-offset-temple-950' : 'focus-visible:ring-offset-white',
      size === 'md' ? 'min-h-[44px] px-4 text-sm' : 'min-h-[36px] px-3 text-xs',
      selected
        ? 'bg-cta hover:bg-cta-hover text-white border-transparent shadow-md shadow-saffron-700/20'
        : tone === 'dark'
          ? 'bg-temple-900/60 text-temple-300 border-temple-700 hover:border-amber-500/50 hover:text-white'
          : 'bg-white text-stone-600 border-stone-200 hover:border-saffron-400 hover:text-temple-900',
      className,
    ].join(' ')}
    {...rest}
  >
    {children}
  </button>
);
