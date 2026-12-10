/**
 * groups/GroupThread.tsx — the group conversation view.
 * =======================================================
 * Warm bubbles (amber/stone — never corporate blue). Own messages
 * right-aligned saffron; others left-aligned with sender attribution
 * (name + small avatar above the bubble). System messages render as
 * centered warm pills ("🙏 Anjali joined the satsang").
 *
 * Read state: a message counts as read when EVERY other member's
 * lastReadAt covers it. Typing: "X is typing…" / "3 people typing…".
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, T, useLocaleText } from '../../solo/ui';
import {
  markGroupDelivered,
  markGroupRead,
  pinGroupMessage,
  sendGroupMessage,
  setGroupTyping,
  toggleGroupReaction,
  unpinGroupMessage,
} from './groupService';
import type { GroupChat } from './types';
import { isGroupOpen, markGroupOpen, useGroupMessages, useGroupTypingLabel } from './useGroups';
import { MessageListSkeleton } from '../ChatSkeletons';
import { BlessingCard, BLESSING_OCCASIONS } from '../BlessingCard';
import { ChatAvatar, formatChatTime } from '../ChatList';
import { VoicePlayer } from '../VoicePlayer';
import { VoiceRecorder } from '../VoiceRecorder';
import { uploadFile } from '../../lib/fileVault';
import { buildVoiceMeta, isValidVoiceMeta } from '../voice';
import { groupTypeIcon, typingLabel, type GroupMessage, type GroupType } from './types';
import { gt } from './i18n';
import {
  REACTION_EMOJIS,
  buildPinSnapshot,
  buildReplySnapshot,
  hasReacted,
  isPinned,
  summarizeReactions,
} from '../chatKit';
import { useLanguage } from '../../context/LanguageContext';
import type { ReplySnapshot } from '../types';

/** WAVE 3 (W3.3) — the quoted-message block inside a group bubble. */
const GroupQuoteBlock: React.FC<{ replyTo: ReplySnapshot; mine: boolean }> = ({ replyTo, mine }) => (
  <div
    className={`mb-1.5 rounded-lg px-2.5 py-1.5 text-xs leading-snug border-l-4 ${
      mine
        ? 'bg-white/15 border-amber-200/80 text-amber-50'
        : 'bg-amber-50 border-amber-500 text-stone-600'
    }`}
  >
    <span className="font-extrabold block truncate">{replyTo.senderName}</span>
    {replyTo.text && <span className="block truncate opacity-90">{replyTo.text}</span>}
  </div>
);

/** RULES-FEATURES (F3) — aggregate reaction chips under a group
 *  bubble, mirroring the DM thread: counts only, never names. */
const GroupReactionChips: React.FC<{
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
              ? 'bg-amber-100 border-amber-400 text-amber-900'
              : 'bg-white border-stone-200 text-stone-600 hover:border-amber-300'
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

type MsgState = 'sent' | 'delivered' | 'read';

function messageState(msg: GroupMessage, group: GroupChat | null, uid: string): MsgState {
  if (msg.senderId !== uid || !group) return 'sent';
  const others = group.memberIds.filter((p) => p !== uid);
  if (others.length === 0) return 'sent';
  const allRead = others.every((k) => (group.lastReadAt?.[k] ?? 0) >= msg.createdAt);
  if (allRead) return 'read';
  const anyDelivered = others.some((k) => (group.lastDeliveredAt?.[k] ?? 0) >= msg.createdAt);
  return anyDelivered ? 'delivered' : 'sent';
}

const StateTicks: React.FC<{ state: MsgState }> = ({ state }) => {
  if (state === 'read')
    return (
      <span className="text-amber-700/70 text-xs font-bold" aria-label="Read">
        ✓✓
      </span>
    );
  if (state === 'delivered')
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
/* Date dividers (mirrors 1:1 thread)                                  */
/* ------------------------------------------------------------------ */

function dayKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function dayLabel(ts: number, lang: string): string {
  const locale = lang === 'bn' ? 'bn-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN';
  const d = new Date(ts);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (d.getTime() >= startOfToday) return lang === 'bn' ? 'আজ' : lang === 'hi' ? 'आज' : 'Today';
  if (d.getTime() >= startOfToday - 86400000) return lang === 'bn' ? 'গতকাল' : lang === 'hi' ? 'कल' : 'Yesterday';
  return d.toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });
}

/* ------------------------------------------------------------------ */
/* Blessing picker                                                     */
/* ------------------------------------------------------------------ */

const BlessingPicker: React.FC<{ onPick: (occasionKey: string) => void; onClose: () => void }> = ({
  onPick,
  onClose,
}) => {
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
              {lang === 'bn' ? b.labelBn : lang === 'hi' ? b.labelHi : b.labelEn}
            </div>
            <div className={`text-xs ${b.accent} opacity-90`}>{b.greetingSa}</div>
          </button>
        ))}
      </div>
    </Modal>
  );
};

/* ------------------------------------------------------------------ */
/* Group avatar — type icon in a warm medallion                        */
/* ------------------------------------------------------------------ */

export const GroupAvatar: React.FC<{ type: GroupType; size?: number; name?: string }> = ({
  type,
  size = 48,
  name,
}) => (
  <div
    className="rounded-full bg-gradient-to-br from-amber-600 to-orange-700 text-amber-50 flex items-center justify-center shrink-0"
    style={{ width: size, height: size, fontSize: size * 0.45 }}
    aria-label={name ?? 'Group'}
    role="img"
  >
    <span aria-hidden>{groupTypeIcon(type)}</span>
  </div>
);

/* ------------------------------------------------------------------ */
/* GroupThread                                                         */
/* ------------------------------------------------------------------ */

export const GroupThread: React.FC<{
  uid: string;
  groupId: string;
  group: GroupChat | null;
  onBack: () => void;
  onInfo: () => void;
}> = ({ uid, groupId, group, onBack, onInfo }) => {
  const { lang } = useLocaleText();
  const { t } = useLanguage();
  const { messages, loading } = useGroupMessages(groupId);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  // WAVE 3 (W3.3): reply target. RULES-FEATURES (F3): reactions/pins
  // now ride on the group doc too (rules member branch allows exactly
  // pinnedMessages + reactions), same chatKit as the DM thread.
  const [replyTarget, setReplyTarget] = useState<ReplySnapshot | null>(null);
  const [paletteFor, setPaletteFor] = useState<string | null>(null);
  const [pinNote, setPinNote] = useState('');
  const [blessingOpen, setBlessingOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const typingText = useGroupTypingLabel(group, uid, lang);
  const memberCount = group?.memberIds.length ?? 0;

  const me = useMemo(() => group?.memberInfo[uid], [group, uid]);

  /* Auto-scroll on new messages */
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  /* Tell the notification layer this group is on screen. */
  useEffect(() => {
    markGroupOpen(groupId);
    return () => markGroupOpen(null);
  }, [groupId]);

  /* Mark read + delivered when viewing. */
  useEffect(() => {
    if (!group || messages.length === 0) return;
    const latest = messages[messages.length - 1];
    const unread = group.unreadCounts?.[uid] ?? 0;
    if (unread > 0 || latest.senderId !== uid) {
      markGroupRead(groupId, uid).catch(() => {});
    }
    if ((group.lastDeliveredAt?.[uid] ?? 0) < latest.createdAt) {
      markGroupDelivered(groupId, uid).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId, uid, messages.length]);

  /* Clear typing flag on unmount */
  useEffect(() => {
    return () => {
      setGroupTyping(groupId, uid, false);
      if (typingTimer.current) clearTimeout(typingTimer.current);
    };
  }, [groupId, uid]);

  const handleDraftChange = (v: string) => {
    setDraft(v);
    setGroupTyping(groupId, uid, true);
    if (typingTimer.current) clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => setGroupTyping(groupId, uid, false), 2500);
  };

  const sendText = async () => {
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    setDraft('');
    setGroupTyping(groupId, uid, false);
    const reply = replyTarget;
    setReplyTarget(null);
    try {
      await sendGroupMessage(groupId, uid, 'text', text, {
        senderAvatar: me?.photoUrl,
        ...(reply ? { replyTo: reply } : {}),
      });
    } catch {
      setDraft(text);
      setReplyTarget(reply);
    } finally {
      setSending(false);
    }
  };

  const sendBlessing = async (occasionKey: string) => {
    setBlessingOpen(false);
    if (sending) return;
    setSending(true);
    try {
      const b = BLESSING_OCCASIONS.find((x) => x.key === occasionKey) ?? BLESSING_OCCASIONS[0];
      await sendGroupMessage(groupId, uid, 'blessing', b.greetingSa, {
        blessingMeta: { occasion: b.key, occasionBn: b.labelBn, occasionHi: b.labelHi },
        senderAvatar: me?.photoUrl,
      });
    } catch {
      /* blessing failed — the picker simply closes, nothing lost */
    } finally {
      setSending(false);
    }
  };

  /** Voice note: blob → File Vault → group message with voiceMeta. */
  const sendVoice = async (blob: Blob, durationMs: number) => {
    if (sending) return;
    setSending(true);
    try {
      const { url } = await uploadFile(blob, {
        visibility: 'public',
        category: 'voice',
        ownerUid: uid,
        fileName: `voice-note-${Date.now()}.webm`,
      });
      const voiceMeta = buildVoiceMeta(url, durationMs, blob.type || 'audio/webm');
      if (!isValidVoiceMeta(voiceMeta)) throw new Error('groups: invalid voice attachment');
      await sendGroupMessage(groupId, uid, 'voice', '', {
        voiceMeta,
        senderAvatar: me?.photoUrl,
      });
    } finally {
      setSending(false);
    }
  };

  /* RULES-FEATURES (F3) — chat-kit actions on the group doc. All
   * writes follow the DM thread's best-effort discipline: a failed
   * reaction/pin never blocks the conversation. */
  const doToggleReaction = async (m: GroupMessage, emoji: string) => {
    const mine = hasReacted(group?.reactions?.[m.id], emoji, uid);
    try {
      await toggleGroupReaction(groupId, m.id, emoji, uid, mine);
    } catch { /* best-effort — the chip simply stays as it was */ }
    setPaletteFor(null);
  };

  const doPin = async (m: GroupMessage) => {
    try {
      const ok = await pinGroupMessage(
        groupId,
        buildPinSnapshot(m, m.senderName, uid, Date.now()),
      );
      if (!ok) {
        setPinNote(t('surfaces.wave3.pinFull'));
        setTimeout(() => setPinNote(''), 3000);
      }
    } catch { /* best-effort */ }
  };

  const doUnpin = async (messageId: string) => {
    try {
      await unpinGroupMessage(groupId, messageId);
    } catch { /* best-effort */ }
  };

  // Suppress unused-import warning for the registry helper used via effects.
  void isGroupOpen;

  let lastDay = '';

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
        {group && <GroupAvatar type={group.type} size={40} name={group.name} />}
        <div className="flex-1 min-w-0">
          <div className="font-extrabold truncate">{group?.name ?? '…'}</div>
          <div className="text-[11px] text-amber-200/80">
            {typingText ? (
              <span className="italic">{typingText}</span>
            ) : (
              <span>
                👥 {memberCount} {gt(lang, memberCount === 1 ? 'list.member' : 'list.members')}
              </span>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onInfo}
          aria-label={gt(lang, 'thread.info')}
          className="w-11 h-11 min-h-[44px] min-w-[44px] rounded-full hover:bg-white/10 flex items-center justify-center text-xl"
        >
          ⓘ
        </button>
      </div>

      {/* RULES-FEATURES (F3): pinned messages strip — snapshots from
          the group doc, so it renders fully offline. */}
      {(group?.pinnedMessages?.length ?? 0) > 0 && (
        <div className="shrink-0 bg-amber-50 border-b border-amber-200 px-4 py-2 space-y-1">
          <div className="text-[10px] font-black uppercase tracking-widest text-amber-800">
            📌 {t('surfaces.wave3.pinnedTitle')}
          </div>
          {group!.pinnedMessages!.map((p) => (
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
            <p className="text-sm text-stone-500 leading-relaxed">{gt(lang, 'thread.empty')}</p>
          </div>
        ) : (
          messages.map((m) => {
            const mine = m.senderId === uid;
            const dk = dayKey(m.createdAt);
            const showDay = dk !== lastDay;
            lastDay = dk;

            // System messages: centered warm pills.
            if (m.kind === 'system') {
              return (
                <React.Fragment key={m.id}>
                  {showDay && (
                    <div className="flex justify-center py-2">
                      <span className="text-[11px] font-bold text-stone-500 bg-stone-200/70 rounded-full px-3 py-1">
                        {dayLabel(m.createdAt, lang)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-center py-1">
                    <span className="text-[12px] text-amber-900/80 bg-amber-100/80 border border-amber-200/60 rounded-full px-3 py-1.5 text-center max-w-[90%]">
                      {m.text}
                    </span>
                  </div>
                </React.Fragment>
              );
            }

            const sender = group?.memberInfo[m.senderId];
            return (
              <React.Fragment key={m.id}>
                {showDay && (
                  <div className="flex justify-center py-2">
                    <span className="text-[11px] font-bold text-stone-500 bg-stone-200/70 rounded-full px-3 py-1">
                      {dayLabel(m.createdAt, lang)}
                    </span>
                  </div>
                )}
                <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[80%] ${mine ? 'ml-auto' : ''}`}>
                    {/* Sender attribution for others' messages */}
                    {!mine && (
                      <div className="flex items-center gap-1.5 mb-1 ml-1">
                        {sender?.photoUrl || m.senderAvatar ? (
                          <img
                            src={sender?.photoUrl || m.senderAvatar}
                            alt={m.senderName}
                            className="w-5 h-5 rounded-full object-cover"
                          />
                    ) : (
                          <span className="w-5 h-5 rounded-full bg-amber-200 text-amber-800 text-[9px] font-extrabold flex items-center justify-center">
                            {(m.senderName || '?').slice(0, 1).toUpperCase()}
                          </span>
                        )}
                        <span className="text-[11px] font-bold text-amber-800/90 truncate max-w-[140px]">
                          {m.senderName}
                        </span>
                      </div>
                    )}
                    {m.kind === 'blessing' && m.blessingMeta ? (
                      <>
                        <BlessingCard occasion={m.blessingMeta.occasion} compact />
                        <div className={`text-[10px] text-stone-400 mt-1 ${mine ? 'text-right' : ''}`}>
                          {formatChatTime(m.createdAt, lang)}{' '}
                          {mine && <StateTicks state={messageState(m, group, uid)} />}
                        </div>
                      </>
                    ) : m.kind === 'voice' && m.voiceMeta ? (
                      <div
                        className={`px-2.5 py-2 rounded-2xl shadow-sm ${
                          mine
                            ? 'bg-gradient-to-br from-amber-600 to-orange-600 rounded-br-md'
                            : 'bg-white border border-stone-200/70 rounded-bl-md'
                        }`}
                      >
                        {m.replyTo && <GroupQuoteBlock replyTo={m.replyTo} mine={mine} />}
                        <VoicePlayer meta={m.voiceMeta} mine={mine} lang={lang} />
                        <div className={`text-[10px] mt-1 flex items-center gap-1 ${mine ? 'justify-end text-amber-100/80' : 'text-stone-400'}`}>
                          {formatChatTime(m.createdAt, lang)}
                          {mine && <StateTicks state={messageState(m, group, uid)} />}
                        </div>
                      </div>
                    ) : (
                      <div
                        className={`px-3.5 py-2.5 rounded-2xl text-[15px] leading-relaxed shadow-sm ${
                          mine
                            ? 'bg-gradient-to-br from-amber-600 to-orange-600 text-amber-50 rounded-br-md'
                            : 'bg-white text-stone-900 border border-stone-200/70 rounded-bl-md'
                        }`}
                      >
                        {m.replyTo && <GroupQuoteBlock replyTo={m.replyTo} mine={mine} />}
                        <div className="whitespace-pre-wrap break-words">{m.text}</div>
                        <div
                          className={`text-[10px] mt-1 flex items-center gap-1 ${mine ? 'justify-end text-amber-100/80' : 'text-stone-400'}`}
                        >
                          {formatChatTime(m.createdAt, lang)}
                          {mine && <StateTicks state={messageState(m, group, uid)} />}
                        </div>
                      </div>
                    )}
                    {/* WAVE 3 (W3.3) reply + RULES-FEATURES (F3)
                        reaction chips, palette and pin — the same
                        chat-kit row the DM thread carries, writing to
                        the group doc. */}
                    {(m.kind === 'text' || m.kind === 'voice') && (
                      <>
                        <GroupReactionChips
                          list={group?.reactions?.[m.id]}
                          uid={uid}
                          onToggle={(emoji) => void doToggleReaction(m, emoji)}
                        />
                        <div className={`flex items-center gap-1 mt-0.5 ${mine ? 'justify-end' : ''}`}>
                          <button
                            type="button"
                            onClick={() => {
                              setReplyTarget(buildReplySnapshot(m, m.senderName));
                              setPaletteFor(null);
                            }}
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
                            onClick={() => void (isPinned(group?.pinnedMessages, m.id) ? doUnpin(m.id) : doPin(m))}
                            className="min-h-[32px] px-2 rounded-lg text-[11px] font-bold text-stone-400 hover:text-amber-800 hover:bg-amber-50"
                          >
                            📌 {isPinned(group?.pinnedMessages, m.id) ? t('surfaces.wave3.unpin') : t('surfaces.wave3.pin')}
                          </button>
                        </div>
                        {paletteFor === m.id && (
                          <div className={`flex gap-1 mt-1 ${mine ? 'justify-end' : ''}`}>
                            {REACTION_EMOJIS.map((emoji) => (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => void doToggleReaction(m, emoji)}
                                aria-pressed={hasReacted(group?.reactions?.[m.id], emoji, uid)}
                                className={`w-11 h-11 min-h-[44px] min-w-[44px] rounded-full text-xl border flex items-center justify-center transition-colors ${
                                  hasReacted(group?.reactions?.[m.id], emoji, uid)
                                    ? 'bg-amber-100 border-amber-400'
                                    : 'bg-white border-stone-200 hover:border-amber-300'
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
                </div>
              </React.Fragment>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Typing indicator line */}
      {typingText && (
        <div className="px-4 pb-1 text-xs text-amber-700 italic shrink-0">{typingText}</div>
      )}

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

      {/* Input bar — blessings + text. (Money requests stay 1:1 for now.) */}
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
        <button
          type="button"
          onClick={() => setVoiceOpen(true)}
          aria-label="Record a voice note"
          title="Voice note"
          className="w-11 h-11 min-h-[44px] min-w-[44px] rounded-full bg-amber-100 hover:bg-amber-200 text-xl flex items-center justify-center shrink-0"
        >
          🎙️
        </button>
        <input
          value={draft}
          onChange={(e) => handleDraftChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              sendText();
            }
          }}
          placeholder={gt(lang, 'thread.write')}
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

      {blessingOpen && <BlessingPicker onPick={sendBlessing} onClose={() => setBlessingOpen(false)} />}

      {voiceOpen && (
        <VoiceRecorder
          chatId={groupId}
          uid={uid}
          lang={lang}
          onSend={sendVoice}
          onClose={() => setVoiceOpen(false)}
        />
      )}
    </div>
  );
};
