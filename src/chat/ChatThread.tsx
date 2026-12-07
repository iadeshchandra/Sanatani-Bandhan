/**
 * ChatThread.tsx — the full conversation view.
 * =============================================================
 * Warm bubbles (amber/stone — never corporate blue). Own messages
 * right-aligned saffron; theirs left-aligned warm white.
 * States: sent ✓ → delivered ✓✓ → read (subtle warm grey).
 * Typing indicator, date dividers, blessing picker, and a request
 * button whose money-request wiring lands in Phase 2.
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Modal, T, useLocaleText } from "../solo/ui";
import {
  clearTyping,
  markDelivered,
  markRead,
  pinMessage,
  sendMessage,
  setTyping,
  toggleReaction,
  unpinMessage,
  type ChatThreadLive,
} from "./chatService";
import {
  REACTION_EMOJIS,
  buildPinSnapshot,
  buildReplySnapshot,
  hasReacted,
  isPinned,
  summarizeReactions,
} from "./chatKit";
import { useLanguage } from "../context/LanguageContext";
import { markChatOpen, useChatMessages } from "./useChat";
import { MessageListSkeleton } from "./ChatSkeletons";
import { BlessingCard, BLESSING_OCCASIONS } from "./BlessingCard";
import { ChatAvatar, VerifiedBadge, formatChatTime } from "./ChatList";
import RequestModal, { type RequestRecipient } from "./RequestModal";
import { RequestCardLoader } from "./MoneyRequestCard";
import { ReceiptCard } from "./ReceiptCard";
import { VoicePlayer } from "./VoicePlayer";
import { VoiceRecorder } from "./VoiceRecorder";
import { uploadFile } from "../lib/fileVault";
import { buildVoiceMeta, isValidVoiceMeta } from "./voice";
import { getOrgSenderRole } from "./p2pService";
import {
  counterpartSurface,
  latestOrderContext,
  orderStageLabel,
  type ThreadOrderContext,
} from "./threadProfile";
import { CounterpartProfileSheet } from "./CounterpartProfileSheet";
import { sevaOrderStage } from "../sangam/sevaBooking";
import { getSevaBazarOrder } from "../lib/sevaBazarOrders";
import { formatMoney } from "./types";
import type { ChatMessage, ChatParticipant, ReceiptMeta, ReplySnapshot } from "./types";

/* ------------------------------------------------------------------ */
/* WAVE 3 (W3.3) — reply quote + reaction chips                        */
/* ------------------------------------------------------------------ */

/** The quoted-message block inside a bubble (snapshot, tone-aware). */
const QuoteBlock: React.FC<{ replyTo: ReplySnapshot; mine: boolean }> = ({ replyTo, mine }) => (
  <div
    className={`mb-1.5 rounded-lg px-2.5 py-1.5 text-xs leading-snug border-l-4 ${
      mine
        ? "bg-white/15 border-amber-200/80 text-amber-50"
        : "bg-amber-50 border-amber-500 text-stone-600"
    }`}
  >
    <span className="font-extrabold block truncate">{replyTo.senderName}</span>
    {replyTo.text && <span className="block truncate opacity-90">{replyTo.text}</span>}
  </div>
);

/** Aggregate reaction chips under a bubble — counts only, never names. */
const ReactionChips: React.FC<{
  list: string[] | undefined;
  uid: string;
  onToggle: (emoji: string, mine: boolean) => void;
}> = ({ list, uid, onToggle }) => {
  const summary = summarizeReactions(list, uid);
  if (summary.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1 mt-1">
      {summary.map((r) => (
        <button
          key={r.emoji}
          type="button"
          onClick={() => onToggle(r.emoji, r.mine)}
          aria-pressed={r.mine}
          className={`min-h-[32px] px-2 rounded-full text-xs font-bold border transition-colors ${
            r.mine
              ? "bg-amber-100 border-amber-400 text-amber-900"
              : "bg-white border-stone-200 text-stone-600 hover:border-amber-300"
          }`}
        >
          {r.emoji} {r.count}
        </button>
      ))}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Message state                                                       */
/* ------------------------------------------------------------------ */

type MsgState = "sent" | "delivered" | "read";

function messageState(
  msg: ChatMessage,
  thread: ChatThreadLive | null,
  uid: string,
): MsgState {
  if (msg.senderId !== uid || !thread) return "sent";
  const otherKeys = thread.participants.filter((p) => p !== uid);
  if (otherKeys.length === 0) return "sent";
  // Read if EVERY other participant's lastReadAt covers this message.
  const allRead = otherKeys.every(
    (k) => (thread.lastReadAt?.[k] ?? 0) >= msg.createdAt,
  );
  if (allRead) return "read";
  const anyDelivered = otherKeys.some(
    (k) => (thread.lastDeliveredAt?.[k] ?? 0) >= msg.createdAt,
  );
  return anyDelivered ? "delivered" : "sent";
}

const StateTicks: React.FC<{ state: MsgState }> = ({ state }) => {
  if (state === "read")
    return (
      <span className="text-amber-700/70 text-xs font-bold" aria-label="Read">
        ✓✓
      </span>
    );
  if (state === "delivered")
    return (
      <span className="text-stone-400 text-xs font-bold" aria-label="Delivered">
        ✓✓
      </span>
    );
  return (
    <span className="text-stone-400 text-xs" aria-label="Sent">
      ✓
    </span>
  );
};

/* ------------------------------------------------------------------ */
/* Date dividers                                                       */
/* ------------------------------------------------------------------ */

function dayKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function dayLabel(ts: number, lang: string): string {
  const locale = lang === "bn" ? "bn-IN" : lang === "hi" ? "hi-IN" : "en-IN";
  const d = new Date(ts);
  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ).getTime();
  if (d.getTime() >= startOfToday)
    return lang === "bn" ? "আজ" : lang === "hi" ? "आज" : "Today";
  if (d.getTime() >= startOfToday - 86400000)
    return lang === "bn" ? "গতকাল" : lang === "hi" ? "कल" : "Yesterday";
  return d.toLocaleDateString(locale, {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/* ------------------------------------------------------------------ */
/* Blessing picker                                                     */
/* ------------------------------------------------------------------ */

const BlessingPicker: React.FC<{
  onPick: (occasionKey: string) => void;
  onClose: () => void;
}> = ({ onPick, onClose }) => {
  const { lang } = useLocaleText();
  return (
    <Modal
      title={<T en="Send a blessing" bn="আশীর্বাদ পাঠান" hi="आशीर्वाद भेजें" />}
      onClose={onClose}
    >
      <div className="grid grid-cols-2 gap-3">
        {BLESSING_OCCASIONS.map((b) => (
          <button
            key={b.key}
            type="button"
            onClick={() => onPick(b.key)}
            className={`rounded-2xl bg-gradient-to-br ${b.gradient} text-white p-4 text-left min-h-[88px] shadow-sm hover:shadow-md transition-shadow`}
          >
            <div className="text-2xl" aria-hidden>
              {b.emoji}
            </div>
            <div className="text-sm font-extrabold mt-1">
              {lang === "bn"
                ? b.labelBn
                : lang === "hi"
                  ? b.labelHi
                  : b.labelEn}
            </div>
            <div className={`text-xs ${b.accent} opacity-90`}>
              {b.greetingSa}
            </div>
          </button>
        ))}
      </div>
    </Modal>
  );
};

/* ------------------------------------------------------------------ */
/* Pinned order strip (QUEUED #28)                                     */
/* ------------------------------------------------------------------ */

/**
 * Slim context bar under the header when this thread carries a Seva
 * Bazar order: which booking the conversation belongs to, and where it
 * stands. The anchor is the receipt message already in the thread
 * (`latestOrderContext`); the live status is the same single read
 * ReceiptCard performs. Fails quiet — no receipt, no strip; unknown
 * stage, no strip. Tap → My Bookings (the marketplace bookings view).
 */
const ThreadOrderStrip: React.FC<{
  ctx: ThreadOrderContext;
  lang: string;
  onOpen: () => void;
}> = ({ ctx, lang, onOpen }) => {
  const [label, setLabel] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    getSevaBazarOrder(ctx.orderId)
      .then((o) => {
        if (!alive) return;
        setLabel(o ? orderStageLabel(sevaOrderStage(String(o.status ?? '')), lang) : null);
      })
      .catch(() => {
        if (alive) setLabel(null);
      });
    return () => {
      alive = false;
    };
  }, [ctx.orderId, lang]);

  if (!label) return null;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="shrink-0 w-full bg-amber-100/80 hover:bg-amber-100 border-b border-amber-200 px-4 py-2 min-h-[44px] flex items-center gap-2 text-left"
      aria-label="View this seva booking"
    >
      <span aria-hidden>🧾</span>
      <span className="flex-1 min-w-0 text-xs font-bold text-amber-900 truncate">
        <T en="Seva booking" bn="সেবা বুকিং" hi="सेवा बुकिंग" />
        {ctx.providerName ? ` · ${ctx.providerName}` : ''} — {label}
      </span>
      <span className="text-xs font-black text-amber-800 shrink-0">
        {formatMoney(ctx.amount, ctx.currency)} ›
      </span>
    </button>
  );
};

/* ------------------------------------------------------------------ */
/* ChatThread                                                          */
/* ------------------------------------------------------------------ */

export const ChatThread: React.FC<{
  uid: string;
  chatId: string;
  thread: ChatThreadLive | null;
  onBack: () => void;
  /** Seva Bazar Phase 2 — provider taps "Received ✓" on a receipt. */
  onReceiptConfirm?: (receipt: ReceiptMeta) => void;
}> = ({ uid, chatId, thread, onBack, onReceiptConfirm }) => {
  const { lang } = useLocaleText();
  const navigate = useNavigate();
  const { messages, loading } = useChatMessages(chatId);
  // QUEUED #28: in-thread profile + pinned order context.
  const [profileOpen, setProfileOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [blessingOpen, setBlessingOpen] = useState(false);
  const [requestOpen, setRequestOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  // Step 5 (safety): for direct chats, either party blocking the other quiets the thread.
  const [chatBlocked, setChatBlocked] = useState(false);
  // WAVE 3 (W3.3): reply target + the message whose react palette is open.
  const { t } = useLanguage();
  const [replyTarget, setReplyTarget] = useState<ReplySnapshot | null>(null);
  const [paletteFor, setPaletteFor] = useState<string | null>(null);
  const [pinNote, setPinNote] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const otherKey = thread
    ? (thread.participants.find((p) => p !== uid) ?? thread.participants[0])
    : null;
  const person: ChatParticipant | undefined =
    thread && otherKey ? thread.participantInfo[otherKey] : undefined;
  // QUEUED #28: profile surface exists ONLY for direct threads with a
  // resolved counterpart (org threads keep today's static header), and
  // the order strip anchors on the latest receipt in this thread.
  const surface = useMemo(
    () => counterpartSurface(thread, uid),
    [thread, uid],
  );
  const orderCtx = useMemo(() => latestOrderContext(messages), [messages]);
  const otherTyping = Boolean(otherKey && thread?.typing?.[otherKey]);

  // Step 5 (safety): for direct chats, either party blocking the other quiets the thread.
  useEffect(() => {
    if (thread?.type !== 'direct' || !otherKey) { setChatBlocked(false); return; }
    let alive = true;
    (async () => {
      const { hasBlocked } = await import('../social/safetyService');
      const [a, b] = await Promise.all([hasBlocked(uid, otherKey), hasBlocked(otherKey, uid)]);
      if (alive) setChatBlocked(a || b);
    })();
    return () => { alive = false; };
  }, [thread?.type, otherKey, uid]);

  /* Phase 2 — money request wiring: recipient + org-sender context for RequestModal. */
  const recipient: RequestRecipient | null = useMemo(() => {
    if (!thread || !otherKey || !person) return null;
    if (thread.type === "org") {
      const orgId = person.orgId ?? otherKey;
      const orgName = person.orgName ?? person.displayName;
      return {
        id: otherKey,
        name: orgName,
        orgId,
        orgName,
        orgLogoUrl: person.orgLogoUrl,
      };
    }
    return {
      id: otherKey,
      name: person.displayName,
      photoUrl: person.photoUrl,
    };
  }, [thread, otherKey, person]);
  const [orgSender, setOrgSender] = useState<{
    orgId: string;
    orgName: string;
    orgLogoUrl?: string;
  } | null>(null);
  useEffect(() => {
    if (thread?.type !== "org" || !recipient?.orgId) {
      setOrgSender(null);
      return;
    }
    let alive = true;
    getOrgSenderRole(recipient.orgId, uid).then((role) => {
      if (alive) {
        setOrgSender(
          role
            ? {
                orgId: recipient.orgId as string,
                orgName: recipient.orgName ?? recipient.name,
                orgLogoUrl: recipient.orgLogoUrl,
              }
            : null,
        );
      }
    });
    return () => {
      alive = false;
    };
  }, [thread?.type, recipient, uid]);
  const me: ChatParticipant | undefined = thread
    ? thread.participantInfo[uid]
    : undefined;

  // Recently active: subtle presence from lastReadAt (no separate presence system).
  const recentlyActive = useMemo(() => {
    if (!otherKey || !thread?.lastReadAt?.[otherKey]) return false;
    return Date.now() - thread.lastReadAt[otherKey] < 5 * 60 * 1000;
  }, [otherKey, thread]);

  /* Auto-scroll on new messages */
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length]);

  /* Tell the notification layer this thread is on screen (no buzz for it). */
  useEffect(() => {
    markChatOpen(chatId);
    return () => markChatOpen(null);
  }, [chatId]);

  /* Mark read + delivered when viewing (only when there's something new). */
  useEffect(() => {
    if (!thread || messages.length === 0) return;
    const latest = messages[messages.length - 1];
    const unread = thread.unreadCounts?.[uid] ?? 0;
    if (unread > 0 || latest.senderId !== uid) {
      markRead(chatId, uid).catch(() => {});
    }
    if ((thread.lastDeliveredAt?.[uid] ?? 0) < latest.createdAt) {
      markDelivered(chatId, uid).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatId, uid, messages.length]);

  /* Clear typing flag on unmount */
  useEffect(() => {
    return () => {
      clearTyping(chatId, uid);
      if (typingTimer.current) clearTimeout(typingTimer.current);
    };
  }, [chatId, uid]);

  const handleDraftChange = (v: string) => {
    setDraft(v);
    setTyping(chatId, uid, true);
    if (typingTimer.current) clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => setTyping(chatId, uid, false), 2500);
  };

  const sendText = async () => {
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    setDraft("");
    setTyping(chatId, uid, false);
    const reply = replyTarget;
    setReplyTarget(null);
    try {
      await sendMessage(chatId, uid, "text", text, reply ? { replyTo: reply } : undefined);
    } catch {
      // Send failed — restore the draft so no word is lost.
      setDraft(text);
      setReplyTarget(reply);
    } finally {
      setSending(false);
    }
  };

  /* WAVE 3 (W3.3) — chat-kit actions. All writes follow the existing
   * best-effort discipline: the kit never blocks the conversation. */
  const nameOf = (senderId: string): string =>
    thread?.participantInfo[senderId]?.displayName ??
    (senderId === uid ? (thread?.participantInfo[uid]?.displayName ?? 'You') : 'Sanatani');

  const startReply = (m: ChatMessage) => {
    setReplyTarget(buildReplySnapshot(m, nameOf(m.senderId)));
    setPaletteFor(null);
  };

  const doToggleReaction = async (m: ChatMessage, emoji: string) => {
    const mine = hasReacted(thread?.reactions?.[m.id], emoji, uid);
    try {
      await toggleReaction(chatId, m.id, emoji, uid, mine);
    } catch { /* best-effort — the chip simply stays as it was */ }
    setPaletteFor(null);
  };

  const doPin = async (m: ChatMessage) => {
    try {
      const ok = await pinMessage(
        chatId,
        buildPinSnapshot(m, nameOf(m.senderId), uid, Date.now()),
      );
      if (!ok) {
        setPinNote(t('surfaces.wave3.pinFull'));
        setTimeout(() => setPinNote(''), 3000);
      }
    } catch { /* best-effort */ }
  };

  const doUnpin = async (messageId: string) => {
    try {
      await unpinMessage(chatId, messageId);
    } catch { /* best-effort */ }
  };

  const sendBlessing = async (occasionKey: string) => {
    setBlessingOpen(false);
    if (sending) return;
    setSending(true);
    try {
      const b =
        BLESSING_OCCASIONS.find((x) => x.key === occasionKey) ??
        BLESSING_OCCASIONS[0];
      await sendMessage(chatId, uid, "blessing", b.greetingSa, {
        blessingMeta: {
          occasion: b.key,
          occasionBn: b.labelBn,
          occasionHi: b.labelHi,
        },
      });
    } catch {
      /* blessing failed to send — the picker simply closes, nothing lost */
    } finally {
      setSending(false);
    }
  };

  /** Voice note: blob → File Vault → message with voiceMeta. */
  const sendVoice = async (blob: Blob, durationMs: number) => {
    if (sending) return;
    setSending(true);
    try {
      // 'public' visibility: any logged-in user can resolve the pointer,
      // but the pointer itself travels only inside participant-gated messages.
      const { url } = await uploadFile(blob, {
        visibility: 'public',
        category: 'voice',
        ownerUid: uid,
        fileName: `voice-note-${Date.now()}.webm`,
      });
      const voiceMeta = buildVoiceMeta(url, durationMs, blob.type || 'audio/webm');
      if (!isValidVoiceMeta(voiceMeta)) throw new Error('chat: invalid voice attachment');
      await sendMessage(chatId, uid, 'voice', '', { voiceMeta });
    } finally {
      setSending(false);
    }
  };

  /* QUEUED #28: the header identity block — avatar + name + presence.
   * In direct threads it becomes a ≥44px tap target opening the
   * counterpart profile sheet; org threads keep it static. */
  const headerIdentity = (
    <>
      {person && <ChatAvatar person={person} size={40} />}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          <span className="font-extrabold truncate">
            {person?.displayName ?? "…"}
          </span>
          {person && <VerifiedBadge person={person} compact />}
        </div>
        <div className="text-[11px] text-amber-200/80 flex items-center gap-1">
          {otherTyping ? (
            <span className="italic">
              <T en="typing…" bn="লিখছেন…" hi="लिख रहे हैं…" />
            </span>
          ) : (
            <>
              <span
                className={`w-1.5 h-1.5 rounded-full ${recentlyActive ? "bg-emerald-300" : "bg-amber-200/40"}`}
                aria-hidden
              />
              <span>
                {recentlyActive ? (
                  <T
                    en="Recently active"
                    bn="সম্প্রতি সক্রিয়"
                    hi="हाल में सक्रिय"
                  />
                ) : (
                  <T en="Sanatani" bn="সনাতনী" hi="सनातनी" />
                )}
              </span>
            </>
          )}
        </div>
      </div>
    </>
  );

  let lastDay = "";

  return (
    <div className="flex flex-col h-full bg-[#faf7f2]">
      {/* Header */}
      <div className="shrink-0 bg-gradient-to-r from-amber-800 via-orange-700 to-amber-800 text-amber-50 px-2 py-2 flex items-center gap-2">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to conversations"
          className="w-11 h-11 min-h-[44px] min-w-[44px] rounded-full hover:bg-white/10 flex items-center justify-center text-xl"
        >
          ←
        </button>
        {surface ? (
          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            aria-label={`View profile of ${person?.displayName ?? "counterpart"}`}
            className="flex items-center gap-2 flex-1 min-w-0 min-h-[44px] text-left rounded-xl hover:bg-white/10 px-1 -mx-1"
          >
            {headerIdentity}
          </button>
        ) : (
          <div className="flex items-center gap-2 flex-1 min-w-0 px-1 -mx-1">
            {headerIdentity}
          </div>
        )}
      </div>

      {/* QUEUED #28: pinned order context — only when this thread's
          latest receipt names THIS counterpart as the provider. */}
      {orderCtx && otherKey && orderCtx.providerUid === otherKey && (
        <ThreadOrderStrip
          ctx={orderCtx}
          lang={lang}
          onOpen={() => navigate("/app/home/marketplace")}
        />
      )}

      {/* WAVE 3 (W3.3): pinned messages strip — snapshots from the
          thread doc, so it renders fully offline. */}
      {(thread?.pinnedMessages?.length ?? 0) > 0 && (
        <div className="shrink-0 bg-amber-50 border-b border-amber-200 px-4 py-2 space-y-1">
          <div className="text-[10px] font-black uppercase tracking-widest text-amber-800">
            📌 {t('surfaces.wave3.pinnedTitle')}
          </div>
          {thread!.pinnedMessages!.map((p) => (
            <div key={p.messageId} className="flex items-center gap-2 text-xs text-stone-700">
              <span className="flex-1 min-w-0 truncate">
                <span className="font-bold">{p.senderName}:</span> {p.text}
              </span>
              <button
                type="button"
                onClick={() => void doUnpin(p.messageId)}
                aria-label={t('surfaces.wave3.unpin')}
                className="shrink-0 min-w-[32px] min-h-[32px] rounded-lg text-stone-400 hover:text-rose-600 font-bold"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
      {pinNote && (
        <div className="shrink-0 bg-amber-100 border-b border-amber-200 px-4 py-1.5 text-xs font-bold text-amber-900">
          {pinNote}
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {loading ? (
          <MessageListSkeleton />
        ) : messages.length === 0 ? (
          <div className="text-center py-14 px-6">
            <div className="text-4xl mb-3" aria-hidden>
              🙏
            </div>
            <p className="text-sm text-stone-500 leading-relaxed">
              <T
                en="Begin with a blessing. Every word here is between verified Sanatanis."
                bn="একটি আশীর্বাদ দিয়ে শুরু করুন। এখানকার প্রতিটি কথা যাচাইকৃত সনাতনীদের মধ্যে।"
                hi="आशीर्वाद से शुरुआत करें। यहां का हर शब्द सत्यापित सनातनियों के बीच है।"
              />
            </p>
          </div>
        ) : (
          messages.map((m) => {
            const mine = m.senderId === uid;
            const dk = dayKey(m.createdAt);
            const showDay = dk !== lastDay;
            lastDay = dk;
            return (
              <React.Fragment key={m.id}>
                {showDay && (
                  <div className="flex justify-center py-2">
                    <span className="text-[11px] font-bold text-stone-500 bg-stone-200/70 rounded-full px-3 py-1">
                      {dayLabel(m.createdAt, lang)}
                    </span>
                  </div>
                )}
                <div
                  className={`flex flex-col ${mine ? "items-end" : "items-start"}`}
                >
                  {m.kind === "blessing" && m.blessingMeta ? (
                    <div className={`max-w-[80%] ${mine ? "ml-auto" : ""}`}>
                      <BlessingCard
                        occasion={m.blessingMeta.occasion}
                        compact
                      />
                      <div
                        className={`text-[10px] text-stone-400 mt-1 ${mine ? "text-right" : ""}`}
                      >
                        {formatChatTime(m.createdAt, lang)}{" "}
                        {mine && (
                          <StateTicks state={messageState(m, thread, uid)} />
                        )}
                      </div>
                    </div>
                  ) : m.kind === "request_card" ? (
                    <div className={`max-w-[85%] ${mine ? "ml-auto" : ""}`}>
                      {m.requestId ? (
                        <RequestCardLoader
                          requestId={m.requestId}
                          currentUid={uid}
                        />
                      ) : (
                        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3">
                          <div className="text-sm font-bold text-amber-900">
                            🙏 {m.text}
                          </div>
                        </div>
                      )}
                      <div
                        className={`text-[10px] text-stone-400 mt-1 ${mine ? "text-right" : ""}`}
                      >
                        {formatChatTime(m.createdAt, lang)}{" "}
                        {mine && (
                          <StateTicks state={messageState(m, thread, uid)} />
                        )}
                      </div>
                    </div>
                  ) : m.kind === "receipt" && m.receiptMeta ? (
                    <div className={`max-w-[85%] ${mine ? "ml-auto" : ""}`}>
                      <ReceiptCard
                        receipt={m.receiptMeta}
                        viewerUid={uid}
                        onConfirm={onReceiptConfirm}
                      />
                      <div
                        className={`text-[10px] text-stone-400 mt-1 ${mine ? "text-right" : ""}`}
                      >
                        {formatChatTime(m.createdAt, lang)}{" "}
                        {mine && (
                          <StateTicks state={messageState(m, thread, uid)} />
                        )}
                      </div>
                    </div>
                  ) : m.kind === "voice" && m.voiceMeta ? (
                    <div className={`max-w-[85%] ${mine ? "ml-auto" : ""}`}>
                      <div
                        className={`px-2.5 py-2 rounded-2xl shadow-sm ${
                          mine
                            ? "bg-gradient-to-br from-amber-600 to-orange-600 rounded-br-md"
                            : "bg-white border border-stone-200/70 rounded-bl-md"
                        }`}
                      >
                        {m.replyTo && <QuoteBlock replyTo={m.replyTo} mine={mine} />}
                        <VoicePlayer meta={m.voiceMeta} mine={mine} lang={lang} />
                      </div>
                      <div
                        className={`text-[10px] text-stone-400 mt-1 ${mine ? "text-right" : ""}`}
                      >
                        {formatChatTime(m.createdAt, lang)}{" "}
                        {mine && (
                          <StateTicks state={messageState(m, thread, uid)} />
                        )}
                      </div>
                    </div>
                  ) : (
                    <div
                      className={`max-w-[80%] px-3.5 py-2.5 rounded-2xl text-[15px] leading-relaxed shadow-sm ${
                        mine
                          ? "bg-gradient-to-br from-amber-600 to-orange-600 text-amber-50 rounded-br-md"
                          : "bg-white text-stone-900 border border-stone-200/70 rounded-bl-md"
                      }`}
                    >
                      {m.replyTo && <QuoteBlock replyTo={m.replyTo} mine={mine} />}
                      <div className="whitespace-pre-wrap break-words">
                        {m.text}
                      </div>
                      <div
                        className={`text-[10px] mt-1 flex items-center gap-1 ${mine ? "justify-end text-amber-100/80" : "text-stone-400"}`}
                      >
                        {formatChatTime(m.createdAt, lang)}
                        {mine && (
                          <StateTicks state={messageState(m, thread, uid)} />
                        )}
                      </div>
                    </div>
                  )}
                  {/* WAVE 3 (W3.3): reaction chips + the quiet action row
                      on free-form messages (text + voice). Structured
                      cards (blessing/request/receipt) keep their own
                      actions and stay untouched. */}
                  {(m.kind === "text" || m.kind === "voice") && (
                    <>
                      <ReactionChips
                        list={thread?.reactions?.[m.id]}
                        uid={uid}
                        onToggle={(emoji) => void doToggleReaction(m, emoji)}
                      />
                      <div className="flex items-center gap-1 mt-0.5">
                        <button
                          type="button"
                          onClick={() => startReply(m)}
                          className="min-h-[32px] px-2 rounded-lg text-[11px] font-bold text-stone-400 hover:text-amber-800 hover:bg-amber-50"
                        >
                          ↩ {t('surfaces.wave3.reply')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setPaletteFor(paletteFor === m.id ? null : m.id)}
                          aria-expanded={paletteFor === m.id}
                          className="min-h-[32px] px-2 rounded-lg text-[11px] font-bold text-stone-400 hover:text-amber-800 hover:bg-amber-50"
                        >
                          🙏 {t('surfaces.wave3.react')}
                        </button>
                        <button
                          type="button"
                          onClick={() => void (isPinned(thread?.pinnedMessages, m.id) ? doUnpin(m.id) : doPin(m))}
                          className="min-h-[32px] px-2 rounded-lg text-[11px] font-bold text-stone-400 hover:text-amber-800 hover:bg-amber-50"
                        >
                          📌 {isPinned(thread?.pinnedMessages, m.id) ? t('surfaces.wave3.unpin') : t('surfaces.wave3.pin')}
                        </button>
                      </div>
                      {paletteFor === m.id && (
                        <div className="flex gap-1 mt-1">
                          {REACTION_EMOJIS.map((emoji) => (
                            <button
                              key={emoji}
                              type="button"
                              onClick={() => void doToggleReaction(m, emoji)}
                              aria-pressed={hasReacted(thread?.reactions?.[m.id], emoji, uid)}
                              className={`w-11 h-11 min-h-[44px] min-w-[44px] rounded-full text-xl border flex items-center justify-center transition-colors ${
                                hasReacted(thread?.reactions?.[m.id], emoji, uid)
                                  ? "bg-amber-100 border-amber-400"
                                  : "bg-white border-stone-200 hover:border-amber-300"
                              }`}
                            >
                              {emoji}
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              </React.Fragment>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Typing indicator line */}
      {otherTyping && (
        <div className="px-4 pb-1 text-xs text-amber-700 italic shrink-0">
          {person?.displayName}{" "}
          <T en="is typing…" bn="লিখছেন…" hi="लिख रहे हैं…" />
        </div>
      )}

      {/* Input bar — Step 5 (safety): blocked chats show a banner, input disabled. */}
      {chatBlocked ? (
        <div className="shrink-0 bg-stone-50 border-t border-stone-200 px-4 py-4 text-center">
          <div className="text-2xl mb-1" aria-hidden>🕊️</div>
          <p className="text-sm text-stone-600">
            {lang === 'bn'
              ? 'এই কথোপকথনটি শান্ত রাখা হয়েছে।'
              : lang === 'hi'
                ? 'यह बातचीत शांत रखी गई है।'
                : 'This conversation is kept quiet.'}
          </p>
        </div>
      ) : (
      <>
      {/* WAVE 3 (W3.3): the reply quote bar above the composer. */}
      {replyTarget && (
        <div className="shrink-0 bg-amber-50 border-t border-amber-200 px-4 py-2 flex items-center gap-2">
          <span aria-hidden>↩</span>
          <span className="flex-1 min-w-0 text-xs text-stone-600 truncate">
            <span className="font-bold text-stone-800">{replyTarget.senderName}</span>
            {replyTarget.text ? ` · ${replyTarget.text}` : ''}
          </span>
          <button
            type="button"
            onClick={() => setReplyTarget(null)}
            aria-label={t('surfaces.wave3.cancelReply')}
            className="shrink-0 min-w-[32px] min-h-[32px] rounded-lg text-stone-400 hover:text-rose-600 font-bold"
          >
            ✕
          </button>
        </div>
      )}
      <div className="shrink-0 bg-white border-t border-stone-200 px-2 py-2 flex items-end gap-1.5">
        <button
          type="button"
          onClick={() => setBlessingOpen(true)}
          aria-label="Send a blessing"
          title="Blessing"
          className="w-11 h-11 min-h-[44px] min-w-[44px] rounded-full bg-amber-100 hover:bg-amber-200 text-xl flex items-center justify-center shrink-0"
        >
          🪔
        </button>
        {/* AUDIT 2026-10-20: disabled while the thread isn't resolved —
            recipient is null until threads load or when the deep-linked id
            is unknown; a silent no-op here stranded the money-request CTA. */}
        <button
          type="button"
          onClick={() => setRequestOpen(true)}
          disabled={!recipient}
          aria-label="Send a money request"
          title="Money request"
          className="w-11 h-11 min-h-[44px] min-w-[44px] rounded-full bg-amber-100 hover:bg-amber-200 disabled:opacity-40 disabled:hover:bg-amber-100 text-xl flex items-center justify-center shrink-0"
        >
          🙏
        </button>
        <button
          type="button"
          onClick={() => setVoiceOpen(true)}
          aria-label={lang === "bn" ? "ভয়েস নোট রেকর্ড করুন" : lang === "hi" ? "वॉइस नोट रिकॉर्ड करें" : "Record a voice note"}
          title="Voice note"
          className="w-11 h-11 min-h-[44px] min-w-[44px] rounded-full bg-amber-100 hover:bg-amber-200 text-xl flex items-center justify-center shrink-0"
        >
          🎙️
        </button>
        <input
          value={draft}
          onChange={(e) => handleDraftChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              sendText();
            }
          }}
          placeholder={
            lang === "bn"
              ? "বার্তা লিখুন…"
              : lang === "hi"
                ? "संदेश लिखें…"
                : "Write a message…"
          }
          className="flex-1 min-w-0 min-h-[44px] px-4 rounded-full border border-stone-300 bg-stone-50 text-[15px] text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
        />
        <button
          type="button"
          onClick={sendText}
          disabled={!draft.trim() || sending}
          aria-label="Send message"
          className="w-11 h-11 min-h-[44px] min-w-[44px] rounded-full bg-amber-700 hover:bg-amber-800 disabled:opacity-40 text-amber-50 flex items-center justify-center shrink-0 text-lg"
        >
          ➤
        </button>
      </div>
      </>
      )}

      {blessingOpen && (
        <BlessingPicker
          onPick={sendBlessing}
          onClose={() => setBlessingOpen(false)}
        />
      )}

      {voiceOpen && (
        <VoiceRecorder
          chatId={chatId}
          uid={uid}
          lang={lang}
          onSend={sendVoice}
          onClose={() => setVoiceOpen(false)}
        />
      )}

      {requestOpen && recipient && (
        <RequestModal
          open={requestOpen}
          onClose={() => setRequestOpen(false)}
          chatId={chatId}
          currentUser={{
            uid,
            displayName: me?.displayName ?? "You",
            photoUrl: me?.photoUrl,
          }}
          recipient={recipient}
          asOrg={orgSender}
        />
      )}

      {/* QUEUED #28: counterpart profile sheet (direct threads only —
          `surface` is null for org threads, so this can never mount
          there). Booking inside is provider-gated by the sheet itself. */}
      {profileOpen && surface && (
        <CounterpartProfileSheet
          viewerUid={uid}
          viewerName={me?.displayName ?? "Sanatani"}
          counterpartUid={surface.counterpartUid}
          person={surface.person}
          onClose={() => setProfileOpen(false)}
        />
      )}
    </div>
  );
};
