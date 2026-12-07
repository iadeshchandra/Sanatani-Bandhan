import React from 'react';
import { Check } from 'lucide-react';

/* StageBar — the horizontal lifecycle stage bar (Wave 2, W2.3,
   Salesforce Path pattern). The caller shapes the stages
   (lib/approvalStages) and localises labels; this component draws
   the path: done stages filled, the current stage ringed, upcoming
   stages quiet, and a terminal branch (rejected / cancelled) shown
   as a caption under the bar — the path honestly stops where the
   request stopped. Colour stays in the temple family: emerald for
   done, saffron for current, stone for the rest. */

export interface StageBarStage {
  id: string;
  label: string;
  state: 'done' | 'current' | 'upcoming' | 'terminal-bad' | 'terminal-neutral';
}

interface StageBarProps {
  stages: readonly StageBarStage[];
  /** Terminal caption (e.g. "Rejected by …"), shown under the bar. */
  terminalLabel?: string | null;
  terminalTone?: 'rose' | 'stone';
  className?: string;
}

export const StageBar: React.FC<StageBarProps> = ({
  stages,
  terminalLabel,
  terminalTone = 'stone',
  className = '',
}) => {
  return (
    <div className={className}>
      <ol className="flex items-start">
        {stages.map((stage, i) => {
          const last = i === stages.length - 1;
          const bad = stage.state === 'terminal-bad';
          const neutral = stage.state === 'terminal-neutral';
          return (
            <li key={stage.id} className={`flex items-start ${last ? '' : 'flex-1'}`}>
              <div className="flex flex-col items-center gap-1 shrink-0">
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center border-2 ${
                    bad
                      ? 'bg-rose-600 border-rose-600 text-white'
                      : neutral
                        ? 'bg-stone-400 border-stone-400 text-white'
                        : stage.state === 'done'
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : stage.state === 'current'
                            ? 'bg-amber-50 border-amber-600 text-amber-700'
                            : 'bg-white border-stone-300 text-stone-300'
                  }`}
                >
                  {stage.state === 'done' || bad || neutral ? (
                    <Check size={12} strokeWidth={3.5} />
                  ) : stage.state === 'current' ? (
                    <span className="w-2 h-2 rounded-full bg-amber-600" />
                  ) : (
                    <span className="w-1.5 h-1.5 rounded-full bg-stone-300" />
                  )}
                </span>
                <span
                  className={`text-[9px] font-black uppercase tracking-wide text-center max-w-[64px] leading-tight ${
                    stage.state === 'upcoming' ? 'text-stone-400' : 'text-temple-800'
                  }`}
                >
                  {stage.label}
                </span>
              </div>
              {!last && (
                <span
                  className={`h-0.5 flex-1 mt-3 mx-1 rounded ${
                    stage.state === 'done' ? 'bg-emerald-300' : 'bg-stone-200'
                  }`}
                />
              )}
            </li>
          );
        })}
      </ol>
      {terminalLabel && (
        <p
          className={`mt-1.5 text-[11px] font-bold ${
            terminalTone === 'rose' ? 'text-rose-700' : 'text-stone-500'
          }`}
        >
          {terminalLabel}
        </p>
      )}
    </div>
  );
};
