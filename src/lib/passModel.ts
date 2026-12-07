/**
 * passModel.ts — Best-Systems Wave 2, W2.13 (Paytm tickets): one pass
 * model for every booking (pure logic, no React, no Firebase).
 * ============================================================================
 * The My Passes shelf holds two kinds of booking today — festival
 * event tickets and pooja bookings — behind ONE shape, so the shelf
 * lists, sorts and opens them the same way. The shape carries only
 * facts the records themselves carry; the event pass's QR sheet
 * still renders the family's real EventPassCard (the shelf's honesty
 * law), and this model never re-draws it — it only shapes the row
 * and the pooja pass sheet.
 */

export interface PassView {
  kind: 'event' | 'pooja';
  /** The underlying record id. */
  id: string;
  title: string;
  /** yyyy-mm-dd the pass is for, or null when the record has none. */
  dateISO: string | null;
  /** Epoch ms of the pass day (local noon), for sorting; null = undated. */
  startMs: number | null;
  /** A short facts line (tier × qty / time slot / temple), as recorded. */
  detail: string;
  /** Raw status/state string — render through StatusChip. */
  status: string;
}

export interface EventTicketLike {
  id: string;
  tierName?: string | null;
  tierId?: string | null;
  qty?: number | null;
  paymentState?: string | null;
}

export interface PoojaBookingLike {
  id: string;
  poojaName?: string | null;
  bookingDate?: string | null;
  timeSlot?: string | null;
  status?: string | null;
  devoteeName?: string | null;
}

export function dayStartMs(dateISO: string | null): number | null {
  if (!dateISO) return null;
  const [y, m, d] = dateISO.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d, 12, 0, 0).getTime();
}

export function passFromEventTicket(
  ticket: EventTicketLike,
  eventTitle: string,
  eventDateISO: string | null
): PassView {
  const tier = (ticket.tierName || ticket.tierId || '').trim();
  const qty = typeof ticket.qty === 'number' && ticket.qty > 0 ? ticket.qty : 1;
  return {
    kind: 'event',
    id: ticket.id,
    title: eventTitle,
    dateISO: eventDateISO ? eventDateISO.slice(0, 10) : null,
    startMs: dayStartMs(eventDateISO),
    detail: [tier, `×${qty}`].filter(Boolean).join(' · '),
    // The raw payment state; the shelf renders its own localised
    // label for tickets (stateLabel) — this field only keeps the
    // shape uniform across kinds.
    status: (ticket.paymentState || '').trim(),
  };
}

export function passFromPoojaBooking(booking: PoojaBookingLike): PassView {
  const dateISO = booking.bookingDate ? booking.bookingDate.slice(0, 10) : null;
  return {
    kind: 'pooja',
    id: booking.id,
    title: (booking.poojaName || '').trim(),
    dateISO,
    startMs: dayStartMs(dateISO),
    detail: (booking.timeSlot || '').trim(),
    status: (booking.status || '').trim(),
  };
}

/** Upcoming first (undated last among upcoming), then past, newest first. */
export function sortPassViews(passes: readonly PassView[], todayStartMs: number): PassView[] {
  const upcoming = passes
    .filter((p) => p.startMs === null || p.startMs >= todayStartMs)
    .sort((a, b) => (a.startMs ?? Number.MAX_SAFE_INTEGER) - (b.startMs ?? Number.MAX_SAFE_INTEGER));
  const past = passes
    .filter((p) => p.startMs !== null && p.startMs < todayStartMs)
    .sort((a, b) => (b.startMs ?? 0) - (a.startMs ?? 0));
  return [...upcoming, ...past];
}
