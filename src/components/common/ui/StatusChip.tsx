import React from 'react';
import { Chip, type ChipTone } from './Chip';

/* StatusChip — the semantic layer over Chip for WORKFLOW statuses
   (Wave 1, Monday pattern). Colour is reserved for status only, drawn
   from the Chip tone family — never a local pill, never sky/blue.
   One tone map for every desk, so "Pending" is the same amber in the
   bookings desk, the treasury and the directory.

   One-tap change: pass `flow` (the ordered statuses a record may move
   through) + `onAdvance`, and the chip becomes a button that moves the
   record to the NEXT status in the flow. Terminal and destructive
   states (Completed, Cancelled) are never a tap target — a status with
   no successor in the flow renders as a plain chip, so cancelling
   always stays a deliberate act in the detail view. */

export const STATUS_TONES: Record<string, ChipTone> = {
  Pending: 'amber',
  Standby: 'amber',
  Awaiting: 'amber',
  Confirmed: 'emerald',
  Approved: 'emerald',
  Paid: 'emerald',
  Completed: 'stone',
  Done: 'stone',
  Issued: 'stone',
  'In-Progress': 'peacock',
  Ongoing: 'peacock',
  Cancelled: 'rose',
  Rejected: 'rose',
  Failed: 'rose',
  Overdue: 'rose',
};

export function statusToneFor(status: string): ChipTone {
  return STATUS_TONES[status] ?? 'neutral';
}

/** The status a one-tap advance moves to, or null when the flow ends here. */
export function nextInFlow(status: string, flow: readonly string[]): string | null {
  const idx = flow.indexOf(status);
  if (idx < 0 || idx >= flow.length - 1) return null;
  return flow[idx + 1];
}

interface StatusChipProps {
  status: string;
  /** Localised label; defaults to the raw status string. */
  label?: string;
  surface?: 'light' | 'dark';
  /** Ordered statuses for one-tap advance (see header note). */
  flow?: readonly string[];
  onAdvance?: (nextStatus: string) => void;
  /** Tooltip for the tappable state, e.g. "Tap to mark Confirmed". */
  advanceTitle?: string;
  className?: string;
}

export const StatusChip: React.FC<StatusChipProps> = ({
  status,
  label,
  surface = 'light',
  flow,
  onAdvance,
  advanceTitle,
  className = '',
}) => {
  const next = flow && onAdvance ? nextInFlow(status, flow) : null;
  return (
    <Chip
      tone={statusToneFor(status)}
      surface={surface}
      dot
      onClick={next ? () => onAdvance!(next) : undefined}
      title={next ? advanceTitle : undefined}
      className={className}
    >
      {label ?? status}
    </Chip>
  );
};
