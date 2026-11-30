import React from 'react';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Ground the card renders on (default dark — the original kit).
   *  Light cards are the sanctum surface: white ground, warm amber
   *  hairline, evening shadow; `hoverable` adds the lamplight inner
   *  glow (Design Elevation E2 — taste rule 8). */
  tone?: 'dark' | 'light';
  /** ONE SYSTEM DS-1 — the card's system variant. `standard` is the
   *  one card (20px DS radius, the DS shadow token, warm hairline);
   *  `sanctum` is the sanctioned dark variant (pass/vault moments);
   *  `hero` is the sanctioned cream-gradient variant (header/hero
   *  moments). When omitted, the variant derives from `tone`
   *  (dark → sanctum, light → standard), so every existing call
   *  site keeps its ground and simply converges onto the tokens. */
  variant?: 'standard' | 'sanctum' | 'hero';
  hoverable?: boolean;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const PADDING: Record<NonNullable<CardProps['padding']>, string> = {
  none: 'p-0',
  /* The one padding rhythm: 16 / 20 / 24 (taste rule 8). */
  sm: 'p-4',
  md: 'p-5',
  lg: 'p-6',
};

const VARIANT_CLASSES: Record<NonNullable<CardProps['variant']>, string> = {
  /* The one card: DS radius + DS shadow + warm ivory-side hairline. */
  standard: 'bg-white border border-amber-100 rounded-card shadow-card',
  /* Sanctioned dark variant: deep temple ground, hairline, DS dark shadow. */
  sanctum: 'bg-temple-900/90 border border-temple-800 rounded-card shadow-card-sanctum',
  /* Sanctioned hero variant: cream sanctum gradient, lamplight shadow. */
  hero: 'bg-gradient-to-br from-sanctum-ivory via-white to-sanctum-sandal border border-amber-200 rounded-card shadow-card-hero',
};

/**
 * Standard temple surface card. Default building block for desk sections.
 * ONE SYSTEM DS-1: radius, shadow and padding all resolve to the DS
 * tokens in index.css — no desk defines its own card recipe.
 */
export const Card: React.FC<CardProps> = ({ tone = 'dark', variant, hoverable = false, padding = 'md', className = '', children, ...rest }) => {
  const resolved: NonNullable<CardProps['variant']> =
    variant ?? (tone === 'dark' ? 'sanctum' : 'standard');
  return (
    <div
      className={[
        VARIANT_CLASSES[resolved],
        hoverable && resolved === 'sanctum' ? 'transition-all hover:border-saffron-500/40 hover:shadow-xl' : '',
        hoverable && resolved !== 'sanctum' ? 'transition-all lamplight hover:border-amber-200' : '',
        PADDING[padding],
        className,
      ].join(' ')}
      {...rest}
    >
      {children}
    </div>
  );
};

interface CardHeaderProps {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: 'dark' | 'light';
}

export const CardHeader: React.FC<CardHeaderProps> = ({ title, subtitle, action, icon, tone = 'dark' }) => (
  <div className="flex items-start justify-between gap-3 mb-4">
    <div className="flex items-start gap-2.5 min-w-0">
      {icon && <span className={`mt-0.5 shrink-0 ${tone === 'dark' ? 'text-saffron-400' : 'text-saffron-700'}`} aria-hidden="true">{icon}</span>}
      <div className="min-w-0">
        <h3 className={`font-extrabold text-sm sm:text-base truncate ${tone === 'dark' ? 'text-temple-100' : 'text-temple-900'}`}>{title}</h3>
        {subtitle && <p className={`text-xs mt-0.5 ${tone === 'dark' ? 'text-temple-400' : 'text-stone-500'}`}>{subtitle}</p>}
      </div>
    </div>
    {action && <div className="shrink-0">{action}</div>}
  </div>
);
