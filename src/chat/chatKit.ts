/**
 * chat/chatKit.ts — WAVE 3 (W3.3) chat-kit pure helpers.
 * =====================================================
 * Reply snapshots, reaction math and pin math for the existing chat
 * surfaces. Kept free of Firebase imports so every function is
 * unit-testable (the same discipline as comments.ts / threadProfile.ts).
 *
 * Storage law (rules-verified, see wave3 NOTES):
 * - Messages are immutable — a reply quote rides on the NEW message.
 * - Reactions + pins live on the DM/org THREAD doc (`chats/{id}`),
 *   whose update rule lets participants change any field except
 *   `participants`. Group chats carry the SAME two fields on the
 *   GROUP doc (`chatGroups/{id}`) — the rules programme (2026-12)
 *   added a member update branch pinned to exactly
 *   `pinnedMessages` + `reactions` (pins ≤3, reactions a map), so
 *   groups get the full kit too (see rules-features NOTES, F3).
 */
import type { ChatMessage, PinnedMessageSnapshot, ReplySnapshot } from './types';

/* ------------------------------------------------------------------ */
/* Reply snapshots                                                     */
/* ------------------------------------------------------------------ */

export const REPLY_TEXT_MAX = 140;

/** Build the quote snapshot for a message being replied to. Non-text
 *  kinds quote by their label text when they carry one (blessing
 *  greeting, request title); otherwise the excerpt is empty and the UI
 *  falls back to a kind label. */
export function buildReplySnapshot(
  msg: Pick<ChatMessage, 'id' | 'text'>,
  senderName: string,
): ReplySnapshot {
  const text = (msg.text || '').replace(/\s+/g, ' ').trim().slice(0, REPLY_TEXT_MAX);
  return { messageId: msg.id, senderName, text };
}

/* ------------------------------------------------------------------ */
/* Reactions                                                           */
/* ------------------------------------------------------------------ */

/** The reaction palette — acknowledgement, never a score. 🙏 first:
 *  in this app the folded hands are the native gesture (Ashirvad). */
export const REACTION_EMOJIS = ['🙏', '❤️', '🪔', '😊'] as const;

const SEP = '|';

export function reactionEntry(emoji: string, uid: string): string {
  return `${emoji}${SEP}${uid}`;
}

export function parseReactionEntry(entry: string): { emoji: string; uid: string } | null {
  const i = entry.lastIndexOf(SEP);
  if (i <= 0) return null;
  return { emoji: entry.slice(0, i), uid: entry.slice(i + 1) };
}

/** Toggle one person's reaction: present → removed, absent → added.
 *  One entry per (emoji, uid) — duplicates can never accumulate. */
export function toggleReactionList(
  list: readonly string[] | undefined,
  emoji: string,
  uid: string,
): string[] {
  const cur = list ? [...list] : [];
  const entry = reactionEntry(emoji, uid);
  const at = cur.indexOf(entry);
  if (at >= 0) cur.splice(at, 1);
  else cur.push(entry);
  return cur;
}

export function hasReacted(list: readonly string[] | undefined, emoji: string, uid: string): boolean {
  return !!list && list.includes(reactionEntry(emoji, uid));
}

export interface ReactionSummary {
  emoji: string;
  count: number;
  mine: boolean;
}

/** Aggregate chips for one message: counts only, no names — a reaction
 *  is an acknowledgement, not a public scoreboard of people. Palette
 *  order first, then any other emoji in first-seen order. */
export function summarizeReactions(
  list: readonly string[] | undefined,
  myUid: string,
): ReactionSummary[] {
  if (!list || list.length === 0) return [];
  const byEmoji = new Map<string, { count: number; mine: boolean }>();
  for (const entry of list) {
    const parsed = parseReactionEntry(entry);
    if (!parsed) continue;
    const slot = byEmoji.get(parsed.emoji) || { count: 0, mine: false };
    slot.count += 1;
    if (parsed.uid === myUid) slot.mine = true;
    byEmoji.set(parsed.emoji, slot);
  }
  const ordered: ReactionSummary[] = [];
  for (const emoji of REACTION_EMOJIS) {
    const slot = byEmoji.get(emoji);
    if (slot) {
      ordered.push({ emoji, count: slot.count, mine: slot.mine });
      byEmoji.delete(emoji);
    }
  }
  for (const [emoji, slot] of byEmoji) ordered.push({ emoji, count: slot.count, mine: slot.mine });
  return ordered;
}

/* ------------------------------------------------------------------ */
/* Pinned messages                                                     */
/* ------------------------------------------------------------------ */

export const MAX_PINNED = 3;

export function buildPinSnapshot(
  msg: Pick<ChatMessage, 'id' | 'text'>,
  senderName: string,
  pinnedBy: string,
  now: number,
): PinnedMessageSnapshot {
  return {
    messageId: msg.id,
    senderName,
    text: (msg.text || '').replace(/\s+/g, ' ').trim().slice(0, REPLY_TEXT_MAX),
    pinnedBy,
    pinnedAt: now,
  };
}

export function isPinned(pins: readonly PinnedMessageSnapshot[] | undefined, messageId: string): boolean {
  return !!pins && pins.some((p) => p.messageId === messageId);
}

/** Add a pin. Returns the SAME array reference when nothing changed
 *  (already pinned, or the cap is reached) so callers can detect the
 *  no-op and say so honestly instead of pretending. */
export function applyPin(
  pins: readonly PinnedMessageSnapshot[] | undefined,
  snap: PinnedMessageSnapshot,
): readonly PinnedMessageSnapshot[] {
  const cur = pins ? [...pins] : [];
  if (cur.some((p) => p.messageId === snap.messageId)) return pins ?? cur;
  if (cur.length >= MAX_PINNED) return pins ?? cur;
  cur.push(snap);
  return cur;
}

export function removePin(
  pins: readonly PinnedMessageSnapshot[] | undefined,
  messageId: string,
): PinnedMessageSnapshot[] {
  return (pins ? [...pins] : []).filter((p) => p.messageId !== messageId);
}
