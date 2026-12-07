import React from 'react';
import { Check, Circle, Ban, Hourglass } from 'lucide-react';

/* StatusStepper — the vertical status stepper (Wave 2, W2.9,
   Swiggy/Zomato pattern). One rail for every lifecycle: the caller
   shapes the steps (lib/bookingSteps) and localises the labels; this
   component only draws them — done steps carry a check, the current
   step is the saffron ring, upcoming steps stay quiet. Timestamps
   render only when the caller supplies one (the record's own), so a
   step never shows an invented time. Terminal branches (standby /
   cancelled) render as a note under the rail, never as fake steps. */

export interface StepperStep {
  id: string;
  label: string;
  state: 'done' | 'current' | 'upcoming';
  /** Pre-formatted timestamp label, only when the record carries one. */
  atLabel?: string | null;
}

interface StatusStepperProps {
  steps: readonly StepperStep[];
  /** Terminal/held note shown under the rail (standby, cancelled…). */
  branchNote?: string | null;
  branchTone?: 'amber' | 'rose';
  className?: string;
}

export const StatusStepper: React.FC<StatusStepperProps> = ({
  steps,
  branchNote,
  branchTone = 'amber',
  className = '',
}) => {
  return (
    <div className={className}>
      <ol className="space-y-0">
        {steps.map((step, i) => {
          const last = i === steps.length - 1;
          return (
            <li key={step.id} className="flex gap-3">
              <div className="flex flex-col items-center">
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 border-2 ${
                    step.state === 'done'
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : step.state === 'current'
                        ? 'bg-amber-50 border-amber-600 text-amber-700'
                        : 'bg-white border-stone-300 text-stone-300'
                  }`}
                >
                  {step.state === 'done' ? (
                    <Check size={13} strokeWidth={3.5} />
                  ) : step.state === 'current' ? (
                    <span className="w-2 h-2 rounded-full bg-amber-600" />
                  ) : (
                    <Circle size={10} />
                  )}
                </span>
                {!last && (
                  <span
                    className={`w-0.5 flex-1 min-h-[18px] ${
                      step.state === 'done' ? 'bg-emerald-300' : 'bg-stone-200'
                    }`}
                  />
                )}
              </div>
              <div className={`pb-4 ${last ? 'pb-0' : ''}`}>
                <p
                  className={`text-sm leading-6 ${
                    step.state === 'upcoming'
                      ? 'text-stone-400 font-semibold'
                      : 'text-temple-900 font-bold'
                  }`}
                >
                  {step.label}
                </p>
                {step.atLabel && (
                  <p className="text-[11px] text-stone-500 -mt-0.5">{step.atLabel}</p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {branchNote && (
        <p
          className={`mt-2 flex items-start gap-1.5 text-xs font-semibold rounded-xl px-3 py-2 ${
            branchTone === 'rose'
              ? 'bg-rose-50 text-rose-700 border border-rose-200'
              : 'bg-amber-50 text-amber-800 border border-amber-200'
          }`}
        >
          {branchTone === 'rose' ? (
            <Ban size={13} className="mt-0.5 shrink-0" />
          ) : (
            <Hourglass size={13} className="mt-0.5 shrink-0" />
          )}
          {branchNote}
        </p>
      )}
    </div>
  );
};
