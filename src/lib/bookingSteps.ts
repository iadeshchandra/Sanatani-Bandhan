/**
 * bookingSteps.ts — Best-Systems Wave 2, W2.9 (Swiggy/Zomato): the
 * booking status stepper model (pure logic, no React, no Firebase).
 * ============================================================================
 * A pooja booking moves Booked → Confirmed → In progress → Completed.
 * Standby is a held state at the confirmation step ("booked, awaiting
 * the desk's confirmation"), and Cancelled is a terminal branch that
 * keeps its reason. The record carries only two timestamps —
 * createdAt (the booking moment) and updatedAt (the last change) —
 * so the stepper stamps Booked with createdAt and the CURRENT stage
 * with updatedAt, and invents no per-step times.
 */

export type BookingStepId = 'booked' | 'confirmed' | 'in-progress' | 'completed';

export const BOOKING_PATH: readonly BookingStepId[] = [
  'booked',
  'confirmed',
  'in-progress',
  'completed',
];

export interface BookingStep {
  id: BookingStepId;
  state: 'done' | 'current' | 'upcoming';
  /** Epoch ms the record honestly carries for this step, or null. */
  atMs: number | null;
}

export interface BookingProgress {
  steps: BookingStep[];
  /** 'flow' while the booking is live; the terminal branch otherwise. */
  branch: 'flow' | 'standby' | 'cancelled';
  cancellationReason: string | null;
}

function toMs(v: number | string | undefined | null): number | null {
  if (typeof v === 'number' && Number.isFinite(v) && v > 0) return v;
  if (typeof v === 'string' && v.trim()) {
    const parsed = Date.parse(v);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

export interface BookingLike {
  status?: string | null;
  createdAt?: number | string | null;
  updatedAt?: number | string | null;
  cancellationReason?: string | null;
}

export function bookingProgressOf(booking: BookingLike): BookingProgress {
  const status = (booking.status || '').trim();
  const createdMs = toMs(booking.createdAt);
  const updatedMs = toMs(booking.updatedAt);

  if (status === 'Cancelled') {
    return {
      steps: BOOKING_PATH.map((id, i) => ({
        id,
        state: i === 0 ? ('done' as const) : ('upcoming' as const),
        atMs: i === 0 ? createdMs : null,
      })),
      branch: 'cancelled',
      cancellationReason: (booking.cancellationReason || '').trim() || null,
    };
  }

  // Where the booking stands on the path. Unknown/free-form statuses
  // (the type allows string) read as Confirmed — the booking exists
  // and has not been completed or cancelled.
  const currentIndex =
    status === 'Completed'
      ? 3
      : status === 'In-Progress'
        ? 2
        : 1; // Confirmed, Standby and anything else stand at confirmation

  const steps = BOOKING_PATH.map((id, i) => {
    const state =
      i < currentIndex || status === 'Completed' ? 'done' : i === currentIndex ? 'current' : 'upcoming';
    let atMs: number | null = null;
    if (i === 0) atMs = createdMs;
    else if (i === currentIndex && status !== 'Completed') atMs = updatedMs;
    else if (status === 'Completed' && i === 3) atMs = updatedMs;
    return { id, state: state as BookingStep['state'], atMs };
  });

  return {
    steps,
    branch: status === 'Standby' ? 'standby' : 'flow',
    cancellationReason: null,
  };
}
