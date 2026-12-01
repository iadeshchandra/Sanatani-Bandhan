import React from 'react';

/**
 * Skeleton — reusable shimmer loading placeholders (Pillar 5).
 * =====================================================================
 * Replaces blank screens and raw spinners on the most common loading
 * paths: the Sangam/Suchana feed, the org-space shell, and the profile.
 * Each skeleton mirrors its real layout's footprint so nothing jumps
 * when content arrives (zero layout shift).
 *
 * Uses the shared `.anim-skeleton` shimmer from src/styles/motion.css —
 * transform-based, GPU-only, and killed under prefers-reduced-motion.
 * (Desk-level KPI/table/grid/chart skeletons already live in
 * DeskSkeletons.tsx; these cover the shell-level paths it doesn't.)
 */

interface SkeletonProps {
  className?: string;
  /** Accessible label for the loading region. */
  label?: string;
  /** Ground the block shimmers on (default dark = the original temple
   *  tint). 'light' is the sandal shimmer for ivory surfaces — the
   *  block takes the sanctum sandal tone so the sweep reads as
   *  lamplight, not grey (Design Elevation E2, taste rule 12). */
  tone?: 'dark' | 'light';
}

/** The primitive: a shimmering block in the content's own shape. */
export const Skeleton: React.FC<SkeletonProps> = ({ className = '', label, tone = 'dark' }) => (
  <div
    className={`anim-skeleton rounded-xl ${tone === 'dark' ? 'bg-temple-800/60' : 'bg-sanctum-sandal-deep/60'} ${className}`}
    aria-hidden={label ? undefined : true}
    aria-label={label}
    role={label ? 'status' : undefined}
  />
);

/** Feed skeleton — Sangam / Suchana post list while it loads. */
export const FeedSkeleton: React.FC<{ posts?: number }> = ({ posts = 3 }) => (
  <div className="space-y-4 max-w-xl mx-auto w-full" aria-hidden="true">
    {Array.from({ length: posts }).map((_, i) => (
      <div
        key={i}
        className="bg-white rounded-xl border border-temple-200/90 shadow-xs overflow-hidden p-4 space-y-3"
      >
        <div className="flex items-center gap-3">
          <Skeleton className="w-10 h-10 !rounded-full shrink-0" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-32" />
            <Skeleton className="h-2.5 w-20 opacity-70" />
          </div>
        </div>
        <Skeleton className="h-3.5 w-full opacity-80" />
        <Skeleton className="h-3.5 w-4/5 opacity-80" />
        <Skeleton className="h-40 w-full !rounded-lg opacity-60" />
        <div className="flex gap-4 pt-1">
          <Skeleton className="h-8 w-20 !rounded-full" />
          <Skeleton className="h-8 w-20 !rounded-full" />
          <Skeleton className="h-8 w-20 !rounded-full" />
        </div>
      </div>
    ))}
  </div>
);

/** Org-space skeleton — while the org shell resolves workspace + role. */
export const OrgSpaceSkeleton: React.FC = () => (
  <div className="h-screen w-full flex flex-col bg-slate-50" aria-hidden="true">
    <div className="shrink-0 bg-temple-950 px-4 py-3 flex items-center gap-3">
      <Skeleton className="w-11 h-11 !rounded-xl shrink-0" />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-2.5 w-64 opacity-60" />
      </div>
      <Skeleton className="h-8 w-24 !rounded-full" />
    </div>
    <div className="flex-1 p-4 sm:p-6 max-w-6xl mx-auto w-full space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-7 w-24" />
          </div>
        ))}
      </div>
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-4 w-full opacity-70" />
        <Skeleton className="h-4 w-5/6 opacity-70" />
        <Skeleton className="h-4 w-4/6 opacity-70" />
      </div>
    </div>
  </div>
);

/**
 * Public warm skeleton — the Suspense fallback for lazy PUBLIC routes
 * (RT-FIX, RT-07). Several public routes used `fallback={null}`: a
 * true blank until the chunk arrived, which on a slow first load
 * reads as a broken page. This mirrors the public surfaces' own
 * footprint (warm ivory ground #FFF8F0, sticky header strip, a title
 * block and reading cards) so the page that arrives replaces a shape
 * like itself — warm, never blank.
 */
export const PublicWarmSkeleton: React.FC = () => (
  <div className="flex min-h-screen flex-col bg-[#FFF8F0]" role="status" aria-label="Loading">
    <div className="sticky top-0 z-40 border-b border-orange-100 bg-[#FFF8F0]/95 px-4 py-3">
      <div className="mx-auto flex max-w-6xl items-center gap-3">
        <Skeleton className="h-9 w-9 !rounded-full shrink-0" />
        <Skeleton className="h-4 w-44" />
        <Skeleton className="ml-auto h-8 w-24 !rounded-full" />
      </div>
    </div>
    <div className="mx-auto w-full max-w-6xl flex-1 space-y-5 px-4 py-8 sm:px-6">
      <div className="space-y-3">
        <Skeleton className="h-3 w-32 opacity-70" />
        <Skeleton className="h-9 w-72 max-w-full" />
        <Skeleton className="h-4 w-full max-w-xl opacity-80" />
        <Skeleton className="h-4 w-2/3 max-w-md opacity-80" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="space-y-3 rounded-2xl border border-orange-100 bg-white/70 p-5">
            <Skeleton className="h-5 w-36" />
            <Skeleton className="h-3.5 w-full opacity-80" />
            <Skeleton className="h-3.5 w-4/5 opacity-80" />
            <Skeleton className="h-9 w-28 !rounded-full" />
          </div>
        ))}
      </div>
    </div>
  </div>
);

/**
 * Margdarshan skeleton — the centre home (greeting, search, the four
 * wings, most-needed rows) while the lazy MargdarshanCentre chunk loads.
 * BATCH 5 (DS-7): both App.tsx mount points previously fell back to a
 * bare spinner (org shell) or nothing at all (Personal branch) — this
 * light composition mirrors the centre's own footprint so the page that
 * arrives replaces a shape like itself.
 */
export const MargdarshanSkeleton: React.FC = () => (
  <div className="w-full max-w-5xl mx-auto px-4 py-6 sm:px-6 space-y-6" role="status" aria-label="Loading">
    <div className="space-y-3">
      <Skeleton tone="light" className="h-8 w-64 max-w-full" />
      <Skeleton tone="light" className="h-4 w-full max-w-md opacity-80" />
    </div>
    <Skeleton tone="light" className="h-12 w-full !rounded-full" />
    <div className="grid gap-4 sm:grid-cols-2">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="space-y-3 rounded-2xl border border-orange-100 bg-white/70 p-5">
          <Skeleton tone="light" className="h-5 w-32" />
          <Skeleton tone="light" className="h-3.5 w-full opacity-80" />
          <Skeleton tone="light" className="h-3.5 w-4/5 opacity-80" />
        </div>
      ))}
    </div>
    <div className="space-y-3">
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 rounded-2xl border border-orange-100 bg-white/70 px-4 py-3">
          <Skeleton tone="light" className="h-9 w-9 !rounded-full shrink-0" />
          <Skeleton tone="light" className="h-4 w-48 max-w-full" />
        </div>
      ))}
    </div>
  </div>
);

/** Profile skeleton — the Sanatani ID card + detail rows while loading. */
export const ProfileSkeleton: React.FC = () => (
  <div className="space-y-4" aria-hidden="true">
    <div className="rounded-3xl bg-temple-950 p-6 space-y-3">
      <Skeleton className="h-3 w-40" />
      <Skeleton className="h-9 w-56" />
      <Skeleton className="h-5 w-32 opacity-70" />
    </div>
    <div className="bg-white rounded-2xl border border-amber-100 p-4 sm:p-5 space-y-3">
      <Skeleton className="h-5 w-36" />
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="flex items-center justify-between rounded-xl bg-stone-50 border border-stone-100 px-3 py-2.5">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-4 w-20" />
        </div>
      ))}
    </div>
  </div>
);

export default Skeleton;
