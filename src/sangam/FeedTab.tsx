import React, { useEffect, useMemo, useRef, useState, lazy, Suspense } from 'react';
import { useSangam, type AuthorInfo } from './sangamStore';
import { Card, Btn, Field, inputCls, Modal, AuthorLine, EmptyState, SyncLabel, useLocaleText, T } from './ui';
import type { SangamPost, PostKind, SangamReport } from './types';
import { isEdited, validatePostEditText, validateCommentEditText, POST_TEXT_MAX, COMMENT_TEXT_MAX } from './edits';
import { uploadFile, resolveVaultUrl } from '../lib/fileVault';
import { ServiceCardFeedItem } from './ServiceCardFeedItem';
import { applyServiceCardDensity, serviceCardCooldownRemainingMs, cooldownMessage } from './serviceCard';
import { SevaNoticeTab } from '../components/purohit/tabs/SevaNoticeTab';
import { GUIDES, useGuide, TourPill, TourLink, CoachMark } from '../components/guide';
import { useAuthWorkspace } from '../context/AuthWorkspaceContext';
import { useLanguage } from '../context/LanguageContext';
import { StoriesRail, CreateStorySheet, groupStoriesByAuthor, type Story } from './stories';
import { subscribeStories } from './stories/storyService';
import { rankFeed, emptyUserSignals, type UserSignals, type FeedWeights, DEFAULT_FEED_WEIGHTS } from '../ranking/feed';
import { loadUserSignals, loadRankingConfig, trackInteraction } from '../ranking/storage';
import { FestivalMomentsRail } from './FestivalMomentsRail';
import { TodayCommunitiesCard } from './TodayCommunitiesCard';
import { activeMomentWindows } from './festivalMoments';
import { LiveAartiCard } from './LiveAartiCard';
import { DarshanViewer } from '../darshan/DarshanViewer';
import { shouldShowPinnedAarti, type PinnedAarti } from './liveAarti';
import { isVideoFile } from '../video/uploadGuidance';
import { VideoGuidanceSheet } from '../video/VideoGuidanceSheet';
import type { VideoGuideLang } from '../video/i18n';
import { SafetySheet } from '../social/SafetySheet';
import { subscribeSafetyLists } from '../social/safetyService';
import { filterHiddenAuthors } from '../social/safety';
import { useModerationHides } from './moderation';
import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { friendlyErrorText } from '../lib/friendlyError';

const StoryViewer = lazy(() => import('./stories/StoryViewer').then((m) => ({ default: m.StoryViewer })));

/* Sangam Feed — the personal home feed.
 * =====================================================================
 * CHRONOLOGICAL BY DEFAULT — no engagement-bait ranking, ever. Posts
 * from followed organisations, verified purohits/jyotishis, and the
 * community, newest first. Interactions in Sanatani language: Ashirvad
 * (🙏) instead of "like". Counts are honest, never inflated.
 */

const KIND_TABS: Array<{ id: PostKind | 'all'; en: string; bn: string; hi: string; icon: string }> = [
  { id: 'all', en: 'All', bn: 'সব', hi: 'सभी', icon: '🪔' },
  { id: 'text', en: 'Thoughts', bn: 'ভাবনা', hi: 'विचार', icon: '💬' },
  { id: 'shloka', en: 'Shloka', bn: 'শ্লোক', hi: 'श्लोक', icon: '📿' },
  { id: 'photo', en: 'Photos', bn: 'ছবি', hi: 'चित्र', icon: '🖼️' },
  { id: 'seva', en: 'Seva', bn: 'সেবা', hi: 'सेवा', icon: '🤲' },
  { id: 'event', en: 'Events', bn: 'অনুষ্ঠান', hi: 'आयोजन', icon: '🎪' },
  { id: 'service_card', en: 'Seva Notices', bn: 'সেবা বিজ্ঞপ্তি', hi: 'सेवा सूचनाएँ', icon: '🪔' },
];

/** Renders a post photo: resolves `vault://` uploads to blob URLs, passes
 *  plain https: URLs through untouched. Shows a soft placeholder while the
 *  vault file loads (and nothing at all if it is gone). */
const FeedImage: React.FC<{ url: string }> = ({ url }) => {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    resolveVaultUrl(url).then((r) => { if (live) setSrc(r); }).catch(() => { if (live) setSrc(null); });
    return () => { live = false; };
  }, [url]);
  if (!src) return <div className="w-full h-40 bg-stone-100 animate-pulse rounded-xl" aria-hidden="true" />;
  return (
    <div className="mt-3 rounded-xl overflow-hidden border border-stone-100">
      {/* eslint-disable-next-line jsx-a11y/alt-text */}
      <img src={src} className="w-full max-h-80 object-cover" loading="lazy" />
    </div>
  );
};

const PostCard: React.FC<{ post: SangamPost; author: AuthorInfo }> = ({ post, author }) => {  const { toggleAshirvad, addComment, sharePost, volunteerSeva, reportContent, comments, online, subscribeComments, editPost, deletePost, editComment, deleteComment } = useSangam();
  const { tr } = useLocaleText();
  const [commentOpen, setCommentOpen] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [shareOpen, setShareOpen] = useState(false);
  const [shareNote, setShareNote] = useState('');
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<SangamReport['reason']>('spam');
  const [reportDetails, setReportDetails] = useState('');
  const [safetyOpen, setSafetyOpen] = useState(false);
  // QUEUED #12: author edit state (post + per-comment inline editing).
  const [editOpen, setEditOpen] = useState(false);
  const [editText, setEditText] = useState('');
  const [editImageUrl, setEditImageUrl] = useState('');
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [commentEditText, setCommentEditText] = useState('');
  const [confirmDeleteCommentId, setConfirmDeleteCommentId] = useState<string | null>(null);
  // Author post delete (owner-approved rules fix, 2026-10-20): two-tap confirm.
  const [confirmDeletePost, setConfirmDeletePost] = useState(false);

  const gave = (post.ashirvadBy || []).includes(author.uid);
  const volunteered = (post.volunteers || []).includes(author.uid);
  const postComments = comments[post.id] || [];

  // Live thread: subscribe when the drawer opens, unsubscribe on close.
  // The subscription merges cloud comments with unsynced local ones by id.
  useEffect(() => {
    if (!commentOpen) return;
    const unsub = subscribeComments(post.id);
    return unsub;
  }, [commentOpen, post.id, subscribeComments]);

  const doComment = async () => {
    if (!commentText.trim()) return;
    await addComment(post.id, author, commentText);
    setCommentText('');
  };

  const doShare = async () => {
    const note = shareNote;
    setShareNote('');
    setShareOpen(false); // close immediately — sync is best-effort
    await sharePost(post, author, note);
  };

  const doReport = async () => {
    const reason = reportReason;
    const details = reportDetails;
    setReportOpen(false); // close immediately — sync is best-effort
    setReportDetails('');
    await reportContent(author.uid, author.name, 'post', post.id, reason, details);
  };

  // QUEUED #12: author edit/delete handlers.
  const openEdit = () => {
    setEditText(post.text);
    setEditImageUrl(post.imageUrl || '');
    setSafetyOpen(false);
    setEditOpen(true);
  };

  const doEdit = async () => {
    const v = validatePostEditText(editText);
    if (!v.ok) return;
    const edits: { text: string; imageUrl?: string } = { text: v.text };
    if (post.kind === 'photo' || post.imageUrl) edits.imageUrl = editImageUrl.trim() || undefined;
    setEditOpen(false); // close immediately — sync is best-effort
    await editPost(post.id, edits);
  };

  const doCommentEdit = async (commentId: string) => {
    const v = validateCommentEditText(commentEditText);
    if (!v.ok) return;
    setEditingCommentId(null);
    await editComment(post.id, commentId, v.text);
  };

  const doCommentDelete = async (commentId: string) => {
    setConfirmDeleteCommentId(null);
    await deleteComment(post.id, commentId);
  };

  const doPostDelete = async () => {
    setConfirmDeletePost(false);
    setSafetyOpen(false); // close immediately — the post leaves the feed at once
    await deletePost(post.id);
  };

  const sevaFull = post.kind === 'seva' && post.seva && (post.volunteers || []).length >= post.seva.slots;

  return (
    <Card>
      <AuthorLine
        name={post.authorName} sanId={post.authorSanId} kind={post.authorKind}
        tier={post.authorTier} official={post.isOfficialPagePost} time={post.createdAt}
        uid={post.authorUid}
      />
      {post.sharedFrom && (
        <div className="mt-2 text-[11px] text-stone-500 bg-stone-50 border border-stone-100 rounded-xl px-3 py-1.5">
          🔁 {tr('Shared from', 'শেয়ার করা', 'साझा')} <span className="font-bold">{post.sharedFrom.authorName}</span>
          <span className="font-mono"> ({post.sharedFrom.authorSanId})</span>
          <span> — {tr('with attribution', 'কৃতিত্বসহ', 'श्रेय सहित')}</span>
        </div>
      )}
      <p className="mt-2.5 text-[15px] text-stone-800 whitespace-pre-wrap leading-relaxed">{post.text}</p>
      {post.kind === 'shloka' && post.shlokaRef && (
        <div className="mt-2 text-xs font-bold text-amber-700 bg-amber-50 border border-amber-100 rounded-xl px-3 py-1.5 inline-block">
          📿 {post.shlokaRef}
        </div>
      )}
      {post.imageUrl && <FeedImage url={post.imageUrl} />}
      {post.kind === 'seva' && post.seva && (
        <div className="mt-3 bg-emerald-50 border border-emerald-200 rounded-xl p-3">
          <div className="text-sm font-extrabold text-emerald-900">🤲 {tr('Seva opportunity', 'সেবার সুযোগ', 'सेवा अवसर')}</div>
          <div className="text-xs text-emerald-800 mt-1">
            📍 {post.seva.venue} · 📅 {post.seva.date} · ⏱️ {tr('about', 'প্রায়', 'लगभग')} {post.seva.hoursEach}h
          </div>
          <div className="mt-2 flex items-center gap-2">
            <div className="flex-1 h-2 bg-emerald-100 rounded-full overflow-hidden">
              <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${Math.min(100, (post.seva.slotsTaken / post.seva.slots) * 100)}%` }} />
            </div>
            <span className="text-[11px] font-bold text-emerald-800">{post.seva.slotsTaken}/{post.seva.slots}</span>
          </div>
          <Btn
            variant="soft" className="mt-2 w-full !border-emerald-300 !text-emerald-800 !bg-white"
            disabled={volunteered || sevaFull}
            onClick={() => volunteerSeva(post.id, author.uid)}
          >
            {volunteered ? `✓ ${tr('You volunteered — dhanyavaad!', 'আপনি স্বেচ্ছাসেবক — ধন্যবাদ!', 'आप स्वयंसेवक बने — धन्यवाद!')}`
              : sevaFull ? tr('Slots full', 'স্লট পূর্ণ', 'स्लॉट भरे')
              : `🙏 ${tr('Volunteer', 'স্বেচ্ছাসেবক হোন', 'स्वयंसेवक बनें')}`}
          </Btn>
        </div>
      )}

      {/* Honest counts — never inflated */}
      <div className="mt-3 flex items-center gap-4 text-xs text-stone-500 font-semibold">
        <span>🙏 {post.ashirvadCount} <T en="Ashirvad" bn="আশীর্বাদ" hi="आशीर्वाद" /></span>
        <span>💬 {post.commentCount}</span>
        <span>🔁 {post.shareCount}</span>
        {isEdited(post) && <span className="text-temple-500">✏️ {tr('Edited', 'সম্পাদিত', 'संपादित')}</span>}
        {post.status === 'reported' && <span className="text-amber-600">⚠️ {tr('Under review', 'পর্যালোচনাধীন', 'समीक्षाधीन')}</span>}
      </div>

      <div className="mt-2 pt-2 border-t border-stone-100 flex items-center gap-1">
        <button
          onClick={() => {
            toggleAshirvad(post.id, author.uid);
            // Ranking signal: track locally, never leaves the device.
            trackInteraction('ashirvad', post.authorUid, post.kind).catch(() => {});
          }}
          aria-pressed={gave}
          className={`flex-1 py-2.5 rounded-xl text-sm font-bold min-h-[44px] transition-colors ${gave ? 'bg-orange-100 text-orange-700' : 'text-stone-600 hover:bg-orange-50'}`}
        >
          {gave ? '🙏 ✓' : '🙏'} <T en="Ashirvad" bn="আশীর্বাদ" hi="आशीर्वाद" />
        </button>
        <button
          onClick={() => setCommentOpen((v) => !v)}
          className="flex-1 py-2.5 rounded-xl text-sm font-bold text-stone-600 hover:bg-stone-50 min-h-[44px]"
        >
          💬 <T en="Comment" bn="মন্তব্য" hi="टिप्पणी" />
        </button>
        <button
          onClick={() => setShareOpen(true)}
          className="flex-1 py-2.5 rounded-xl text-sm font-bold text-stone-600 hover:bg-stone-50 min-h-[44px]"
        >
          🔁 <T en="Share" bn="শেয়ার" hi="साझा" />
        </button>
        <button
          onClick={() => setSafetyOpen(true)}
          aria-label={tr('More actions', 'আরও', 'अधिक')}
          className="px-3 py-2.5 rounded-xl text-temple-500 hover:bg-stone-50 hover:text-stone-600 min-h-[44px] min-w-[44px]"
        >
          ⋯
        </button>
      </div>

      {commentOpen && (
        <div className="mt-2 pt-2 border-t border-stone-100">
          {postComments.length === 0 && (
            <div className="text-xs text-temple-500 italic py-2">{tr('No comments yet — be the first to respond with kindness.', 'এখনও কোনো মন্তব্য নেই।', 'अभी कोई टिप्पणी नहीं।')}</div>
          )}
          {postComments.map((c) => (
            <div key={c.id} className="py-2 border-b border-stone-50 last:border-0">
              <AuthorLine name={c.authorName} sanId={c.authorSanId} kind={c.authorKind} tier={c.authorTier} time={c.createdAt} uid={c.authorUid} />
              {editingCommentId === c.id ? (
                <div className="mt-1 ml-12">
                  <textarea
                    value={commentEditText} onChange={(e) => setCommentEditText(e.target.value)}
                    rows={2} maxLength={COMMENT_TEXT_MAX} className={inputCls}
                  />
                  <div className="flex gap-2 mt-1.5">
                    <Btn variant="soft" onClick={() => doCommentEdit(c.id)} disabled={!validateCommentEditText(commentEditText).ok} className="!px-3 !py-2 text-xs min-h-[40px]">
                      ✓ {tr('Save', 'সংরক্ষণ', 'सहेजें')}
                    </Btn>
                    <button onClick={() => setEditingCommentId(null)} className="px-3 py-2 text-xs font-bold text-stone-500 rounded-xl min-h-[40px]">
                      {tr('Cancel', 'বাতিল', 'रद्द')}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <p className="text-sm text-stone-700 mt-1 ml-12">
                    {c.text}
                    {isEdited(c) && <span className="text-[11px] text-temple-500"> · {tr('edited', 'সম্পাদিত', 'संपादित')}</span>}
                  </p>
                  {c.authorUid === author.uid && (
                    <div className="ml-12 mt-1 flex gap-2">
                      <button
                        onClick={() => { setCommentEditText(c.text); setEditingCommentId(c.id); setConfirmDeleteCommentId(null); }}
                        className="text-xs font-bold text-stone-500 hover:text-orange-700 px-2 py-2 rounded-lg min-h-[40px]"
                      >
                        ✏️ {tr('Edit', 'সম্পাদনা', 'संपादित')}
                      </button>
                      {confirmDeleteCommentId === c.id ? (
                        <button
                          onClick={() => doCommentDelete(c.id)}
                          className="text-xs font-bold text-white bg-red-600 px-3 py-2 rounded-lg min-h-[40px]"
                        >
                          {tr('Tap again to delete', 'মুছতে আবার ট্যাপ করুন', 'हटाने के लिए फिर टैप करें')}
                        </button>
                      ) : (
                        <button
                          onClick={() => setConfirmDeleteCommentId(c.id)}
                          className="text-xs font-bold text-stone-500 hover:text-red-700 px-2 py-2 rounded-lg min-h-[40px]"
                        >
                          🗑️ {tr('Delete', 'মুছুন', 'हटाएँ')}
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          ))}
          <div className="flex gap-2 mt-2">
            <input
              value={commentText} onChange={(e) => setCommentText(e.target.value)}
              placeholder={tr('Write a kind comment…', 'সদয় মন্তব্য লিখুন…', 'सदय टिप्पणी लिखें…')}
              className={inputCls} maxLength={500}
              onKeyDown={(e) => { if (e.key === 'Enter') doComment(); }}
            />
            <Btn onClick={doComment} disabled={!commentText.trim()} className="!px-4">{tr('Post', 'পোস্ট', 'पोस्ट')}</Btn>
          </div>
          {!online && <div className="text-[11px] text-amber-600 mt-1">📴 {tr('Offline — your comment is saved on this device.', 'অফলাইন — মন্তব্য ডিভাইসে সংরক্ষিত।', 'ऑफ़लाइन — टिप्पणी डिवाइस पर सहेजी।')}</div>}
        </div>
      )}

      {shareOpen && (
        <Modal onClose={() => setShareOpen(false)} title={<T en="Share with attribution" bn="কৃতিত্বসহ শেয়ার" hi="श्रेय सहित साझा" />}>
          <p className="text-xs text-stone-500 mb-3">
            {tr('The original author is always credited. Add your own note below.', 'মূল লেখককে সর্বদা কৃতিত্ব দেওয়া হয়।', 'मूल लेखक को सदैव श्रेय दिया जाता है।')}
          </p>
          <Field label={<T en="Your note (optional)" bn="আপনার নোট" hi="आपकी टिप्पणी" />}>
            <textarea value={shareNote} onChange={(e) => setShareNote(e.target.value)} rows={3} maxLength={300} className={inputCls} />
          </Field>
          <Btn onClick={doShare} className="w-full mt-3">🔁 <T en="Share now" bn="শেয়ার করুন" hi="साझा करें" /></Btn>
        </Modal>
      )}

      {safetyOpen && post.authorUid !== author.uid && (
        <SafetySheet
          viewerUid={author.uid}
          targetUid={post.authorUid}
          targetName={post.authorName}
          onClose={() => setSafetyOpen(false)}
          onReport={() => setReportOpen(true)}
        />
      )}
      {safetyOpen && post.authorUid === author.uid && (
        <Modal onClose={() => { setSafetyOpen(false); setConfirmDeletePost(false); }} title={<T en="Your post" bn="আপনার পোস্ট" hi="आपकी पोस्ट" />}>
          <div className="space-y-2">
            <Btn onClick={openEdit} className="w-full">
              ✏️ <T en="Edit post" bn="পোস্ট সম্পাদনা করুন" hi="पोस्ट संपादित करें" />
            </Btn>
            <Btn variant="soft" onClick={() => { setSafetyOpen(false); setReportOpen(true); }} className="w-full">
              ⚠️ <T en="Report this post" bn="এই পোস্ট রিপোর্ট করুন" hi="इस पोस्ट की रिपोर्ट करें" />
            </Btn>
            {/* Author delete (owner-approved rules fix, 2026-10-20): the
                author may now delete their own post — real cloud delete,
                two-tap confirm mirroring the comment delete in #12. */}
            {confirmDeletePost ? (
              <>
                <Btn variant="danger" onClick={doPostDelete} className="w-full">
                  🗑️ {tr('Tap again to delete', 'মুছতে আবার ট্যাপ করুন', 'हटाने के लिए फिर टैप करें')}
                </Btn>
                <p className="text-xs text-stone-500 leading-relaxed pt-1">
                  {tr(
                    'This removes your post for everyone, right away. This cannot be undone.',
                    'এটি সবার জন্য আপনার পোস্টটি এখনই সরিয়ে দেবে। এটি ফিরিয়ে আনা যাবে না।',
                    'यह आपकी पोस्ट सभी के लिए तुरंत हटा देगा। इसे वापस नहीं लाया जा सकता।',
                  )}
                </p>
              </>
            ) : (
              <Btn variant="soft" onClick={() => setConfirmDeletePost(true)} className="w-full">
                🗑️ <T en="Delete post" bn="পোস্ট মুছুন" hi="पोस्ट हटाएँ" />
              </Btn>
            )}
          </div>
        </Modal>
      )}

      {editOpen && (
        <Modal onClose={() => setEditOpen(false)} title={<T en="Edit post" bn="পোস্ট সম্পাদনা" hi="पोस्ट संपादित करें" />}>
          <Field label={<T en="Your words" bn="আপনার কথা" hi="आपके शब्द" />}>
            <textarea value={editText} onChange={(e) => setEditText(e.target.value)} rows={4} maxLength={POST_TEXT_MAX} className={inputCls} />
          </Field>
          {(post.kind === 'photo' || post.imageUrl) && (
            <Field label={<T en="Photo link" bn="ছবির লিংক" hi="चित्र लिंक" />}>
              <input value={editImageUrl} onChange={(e) => setEditImageUrl(e.target.value)} className={inputCls} placeholder="https://" maxLength={500} />
            </Field>
          )}
          <Btn onClick={doEdit} disabled={!validatePostEditText(editText).ok} className="w-full mt-3">
            ✓ {tr('Save changes', 'পরিবর্তন সংরক্ষণ করুন', 'परिवर्तन सहेजें')}
          </Btn>
          {!online && <div className="text-[11px] text-amber-600 mt-2">📴 {tr('Offline — your edit is saved on this device.', 'অফলাইন — সম্পাদনা ডিভাইসে সংরক্ষিত।', 'ऑफ़लाइन — संपादन डिवाइस पर सहेजा।')}</div>}
        </Modal>
      )}

      {reportOpen && (
        <Modal onClose={() => setReportOpen(false)} title={<T en="Report content" bn="বিষয়বস্তু রিপোর্ট" hi="सामग्री रिपोर्ट" />}>
          <p className="text-xs text-stone-500 mb-3">
            {tr('Reports go to platform moderators. False reports may limit your account.', 'রিপোর্ট মডারেটরদের কাছে যায়।', 'रिपोर्ट मॉडरेटरों को जाती है।')}
          </p>
          <Field label={<T en="Reason" bn="কারণ" hi="कारण" />}>
            <select value={reportReason} onChange={(e) => setReportReason(e.target.value as SangamReport['reason'])} className={inputCls}>
              <option value="spam">{tr('Spam', 'স্প্যাম', 'स्पैम')}</option>
              <option value="impersonation">{tr('Impersonation', 'ছদ্মবেশ', 'छद्मवेश')}</option>
              <option value="inappropriate">{tr('Inappropriate', 'অনুপযুক্ত', 'अनुचित')}</option>
              <option value="misinformation">{tr('Misinformation', 'ভুল তথ্য', 'गलत जानकारी')}</option>
              <option value="other">{tr('Other', 'অন্যান্য', 'अन्य')}</option>
            </select>
          </Field>
          <Field label={<T en="Details (optional)" bn="বিস্তারিত" hi="विवरण" />}>
            <textarea value={reportDetails} onChange={(e) => setReportDetails(e.target.value)} rows={2} maxLength={300} className={inputCls} />
          </Field>
          <Btn variant="danger" onClick={doReport} className="w-full mt-3">{tr('Submit report', 'রিপোর্ট জমা দিন', 'रिपोर्ट भेजें')}</Btn>
        </Modal>
      )}
    </Card>
  );
};

const Composer: React.FC<{ author: AuthorInfo; pageContext?: { orgId: string; orgName: string } }> = ({ author, pageContext }) => {
  const { createPost, posts } = useSangam();
  const { tr, lang } = useLocaleText();
  const [noticeOpen, setNoticeOpen] = useState(false);
  const vgl: VideoGuideLang = lang === 'bn' ? 'bn' : lang === 'hi' ? 'hi' : 'en';
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<PostKind>('text');
  const [text, setText] = useState('');
  const [shlokaRef, setShlokaRef] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [sevaVenue, setSevaVenue] = useState('');
  const [sevaDate, setSevaDate] = useState('');
  const [sevaSlots, setSevaSlots] = useState('10');
  const [sevaHours, setSevaHours] = useState('3');
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [showVideoGuide, setShowVideoGuide] = useState(false);
  const photoRef = useRef<HTMLInputElement>(null);

  /* Seva Notice door (discoverability fix #11): a service_card is a SEVA
   * NOTICE by a verified provider. Firestore rules accept service_cards
   * only from authorKind purohit/jyotish, so the door appears for exactly
   * those authors — never while posting as an org page. The desk itself
   * (SevaNoticeTab) re-derives the provider identity, re-checks the
   * 1-per-72h rhythm and validates the editorial bar — this door is a
   * relocation of the existing composer, weakening no gate. */
  const isProvider = !pageContext && (author.kind === 'purohit' || author.kind === 'jyotish');
  const noticeCooldownMs = isProvider ? serviceCardCooldownRemainingMs(posts, author.uid) : 0;
  const noticeLang: 'en' | 'hi' | 'bn' = lang === 'hi' ? 'hi' : lang === 'bn' ? 'bn' : 'en';
  const noticeHrs = Math.ceil(noticeCooldownMs / 3600000);
  const noticeDoor = isProvider ? (
    <>
      <button
        type="button"
        onClick={() => setNoticeOpen(true)}
        className="w-full mt-2 flex items-center justify-between gap-2 px-4 py-3 rounded-xl border border-dashed border-amber-300 bg-amber-50 hover:bg-amber-100 text-left min-h-[48px]"
      >
        <span className="text-sm font-bold text-amber-800">
          🪔 {tr('Seva Notice', 'সেবা বিজ্ঞপ্তি', 'सेवा सूचना')}
        </span>
        <span className="text-[11px] font-semibold text-amber-700 text-right">
          {noticeCooldownMs > 0
            ? (noticeLang === 'hi' ? `अगली सूचना ~${noticeHrs} घंटे में` : noticeLang === 'bn' ? `পরের বিজ্ঞপ্তি ~${noticeHrs} ঘণ্টা পর` : `Next notice in ~${noticeHrs}h`)
            : tr('Share a seva offering →', 'সেবার আহ্বান শেয়ার করুন →', 'सेवा प्रस्ताव साझा करें →')}
        </span>
      </button>
      {noticeOpen && (
        <Modal onClose={() => setNoticeOpen(false)} title={<>🪔 {tr('Seva Notice', 'সেবা বিজ্ঞপ্তি', 'सेवा सूचना')}</>}>
          <SevaNoticeTab />
        </Modal>
      )}
    </>
  ) : null;

  /** Upload a photo from the device into the public File Vault tier, then
   *  attach the resulting vault:// URL to the post. Images are compressed
   *  client-side before upload (see lib/fileVault).
   *  Videos are intercepted → warm guidance sheet (we never host video). */
  const onPhotoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (isVideoFile(file)) {
      setShowVideoGuide(true);
      return;
    }
    setUploading(true);
    setUploadError(null);
    try {
      const res = await uploadFile(file, {
        visibility: 'public',
        category: 'gallery',
        ownerUid: author.uid,
        fileName: file.name,
      });
      setImageUrl(res.url);
    } catch (err: any) {
      console.error(err);
      setUploadError(friendlyErrorText(err, lang, 'save'));
    }
    setUploading(false);
  };

  const post = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    const input = {
        kind, text,
        shlokaRef: kind === 'shloka' ? shlokaRef.trim() || undefined : undefined,
        imageUrl: kind === 'photo' ? imageUrl.trim() || undefined : undefined,
        seva: kind === 'seva' ? {
          venue: sevaVenue.trim() || tr('To be announced', 'ঘোষণা করা হবে', 'घोषणा होगी'),
          date: sevaDate || new Date().toISOString().slice(0, 10),
          slots: Math.max(1, parseInt(sevaSlots, 10) || 10),
          slotsTaken: 0,
          hoursEach: Math.max(1, parseInt(sevaHours, 10) || 3),
        } : undefined,
      };
    setText(''); setShlokaRef(''); setImageUrl(''); setSevaVenue(''); setSevaDate('');
    setKind('text'); setOpen(false); setBusy(false); // close immediately — sync is best-effort
    try {
      await createPost(author, input, pageContext);
    } finally { /* local state already updated */ }
  };

  if (!open) {
    return (
      <Card className="!p-3">
        <button
          onClick={() => setOpen(true)}
          className="w-full text-left px-4 py-3 rounded-xl bg-stone-50 hover:bg-stone-100 text-stone-500 text-sm font-semibold min-h-[48px]"
        >
          {tr('Share a thought, shloka, or seva appeal…', 'ভাবনা, শ্লোক বা সেবার আবেদন শেয়ার করুন…', 'विचार, श्लोक या सेवा निवेदन साझा करें…')}
        </button>
        {noticeDoor}
      </Card>
    );
  }

  return (
    <Card>
      {pageContext && (
        <div className="mb-3 flex items-center gap-2 text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-xl px-3 py-2">
          🏛️ {tr('Posting as', 'হিসেবে পোস্ট', 'के रूप में पोस्ट')} {pageContext.orgName}
          <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-indigo-600 text-white text-[10px] font-black px-2 py-0.5">🏛️ OFFICIAL</span>
        </div>
      )}
      <div className="flex gap-1.5 flex-wrap mb-3">
        {(['text', 'shloka', 'photo', 'seva'] as PostKind[]).map((k) => (
          <button
            key={k}
            onClick={() => setKind(k)}
            className={`px-3 py-2 rounded-xl text-xs font-bold min-h-[44px] ${kind === k ? 'bg-orange-600 text-temple-900' : 'bg-stone-100 text-stone-600'}`}
          >
            {k === 'text' ? `💬 ${tr('Thought', 'ভাবনা', 'विचार')}`
              : k === 'shloka' ? `📿 ${tr('Shloka', 'শ্লোক', 'श्लोक')}`
              : k === 'photo' ? `🖼️ ${tr('Photo', 'ছবি', 'चित्र')}`
              : `🤲 ${tr('Seva appeal', 'সেবার আবেদন', 'सेवा निवेदन')}`}
          </button>
        ))}
      </div>
      {noticeDoor}
      <textarea
        value={text} onChange={(e) => setText(e.target.value)} rows={4} maxLength={1000}
        placeholder={kind === 'shloka'
          ? tr('Share a shloka with its meaning…', 'অর্থসহ শ্লোক শেয়ার করুন…', 'अर्थ सहित श्लोक साझा करें…')
          : kind === 'seva'
            ? tr('Describe the seva needed — what, where, when…', 'কী সেবা দরকার বর্ণনা করুন…', 'क्या सेवा चाहिए वर्णन करें…')
            : tr('What is on your heart today?', 'আজ আপনার হৃদয়ে কী?', 'आज आपके हृदय में क्या है?')}
        className={inputCls}
      />
      {kind === 'shloka' && (
        <div className="mt-2">
          <Field label={<T en="Source (e.g. Bhagavad Gita 2.47)" bn="উৎস" hi="स्रोत" />}>
            <input value={shlokaRef} onChange={(e) => setShlokaRef(e.target.value)} className={inputCls} maxLength={80} />
          </Field>
        </div>
      )}
      {kind === 'photo' && (
        <div className="mt-2 space-y-2">
          <Field label={<T en="Photo" bn="ছবি" hi="चित्र" />}>
            <input value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} className={inputCls} placeholder="https://" maxLength={500} />
          </Field>
          <div>
            <input ref={photoRef} type="file" accept="image/*" className="hidden" onChange={onPhotoFile} aria-hidden />
            <Btn variant="ghost" onClick={() => photoRef.current?.click()} disabled={uploading} className="w-full">
              {uploading
                ? tr('Uploading…', 'আপলোড হচ্ছে…', 'अपलोड हो रहा…')
                : `📤 ${tr('Upload from this device', 'এই ডিভাইস থেকে আপলোড', 'इस डिवाइस से अपलोड')}`}
            </Btn>
            {uploadError && <p className="text-xs text-red-600 mt-1">{uploadError}</p>}
            {imageUrl.startsWith('vault://') && (
              <p className="text-[11px] text-emerald-700 mt-1">✅ {tr('Photo attached — it will appear with your post.', 'ছবি যুক্ত হয়েছে — পোস্টের সঙ্গে দেখা যাবে।', 'चित्र जुड़ गया — पोस्ट के साथ दिखेगा।')}</p>
            )}
          </div>
        </div>
      )}
      {kind === 'seva' && (
        <div className="grid grid-cols-2 gap-2 mt-2">
          <Field label={<T en="Venue" bn="স্থান" hi="स्थान" />}><input value={sevaVenue} onChange={(e) => setSevaVenue(e.target.value)} className={inputCls} maxLength={80} /></Field>
          <Field label={<T en="Date" bn="তারিখ" hi="तिथि" />}><input type="date" value={sevaDate} onChange={(e) => setSevaDate(e.target.value)} className={inputCls} /></Field>
          <Field label={<T en="Volunteers needed" bn="স্বেচ্ছাসেবক" hi="स्वयंसेवक" />}><input type="number" min={1} max={500} value={sevaSlots} onChange={(e) => setSevaSlots(e.target.value)} className={inputCls} /></Field>
          <Field label={<T en="Hours each" bn="ঘণ্টা" hi="घंटे" />}><input type="number" min={1} max={24} value={sevaHours} onChange={(e) => setSevaHours(e.target.value)} className={inputCls} /></Field>
        </div>
      )}
      <div className="flex gap-2 mt-3">
        <Btn variant="ghost" onClick={() => setOpen(false)} className="flex-1">{tr('Cancel', 'বাতিল', 'रद्द')}</Btn>
        <Btn onClick={post} disabled={!text.trim() || busy} className="flex-1">
          {busy ? tr('Posting…', 'পোস্ট হচ্ছে…', 'पोस्ट हो रहा…') : `🪔 ${tr('Share to Sangam', 'সঙ্গমে শেয়ার', 'संगम में साझा')}`}
        </Btn>
      </div>
      {showVideoGuide && (
        <VideoGuidanceSheet
          context="feed"
          author={author}
          lang={vgl}
          onClose={() => setShowVideoGuide(false)}
        />
      )}
    </Card>
  );
};

export const FeedTab: React.FC<{ author: AuthorInfo; pageContext?: { orgId: string; orgName: string }; highlightPostId?: string; onOpenEvents?: () => void }> = ({ author, pageContext, highlightPostId, onOpenEvents }) => {
  const { posts, online, lastSyncedAt, follows } = useSangam();
  const { firebaseUser } = useAuthWorkspace();
  const { t } = useLanguage();
  const guideUid = ((firebaseUser as { uid?: string } | null)?.uid || 'anon') as string;
  const sevabazarGuide = useGuide('sevabazar', guideUid);
  const { tr, lang } = useLocaleText();
  const [kindFilter, setKindFilter] = useState<PostKind | 'all'>('all');
  const [followingOnly, setFollowingOnly] = useState(false);
  // Ranking: 'ranked' (Facebook-style, Sanatani values) or 'recent' (chronological).
  const [rankMode, setRankMode] = useState<'ranked' | 'recent'>('ranked');
  const [userSignals, setUserSignals] = useState<UserSignals>(emptyUserSignals());
  // Step 5 (safety): block/mute lists — blocked/muted authors' posts are filtered from the feed.
  const [blockedUids, setBlockedUids] = useState<Set<string>>(new Set());
  const [mutedUids, setMutedUids] = useState<Set<string>>(new Set());
  useEffect(() => subscribeSafetyLists(author.uid, (b, m) => {
    setBlockedUids(b);
    setMutedUids(m);
  }), [author.uid]);
  const [feedWeights, setFeedWeights] = useState<FeedWeights>(DEFAULT_FEED_WEIGHTS);
  // AUDIT FIX #9: content hidden by the owner via GodMode → Moderation.
  const hiddenIds = useModerationHides();

  // Load ranking signals + weights once.
  useEffect(() => {
    loadUserSignals().then(setUserSignals).catch(() => {});
    loadRankingConfig().then((cfg) => setFeedWeights(cfg.feed)).catch(() => {});
  }, []);

  // Stories state.
  const [storyList, setStoryList] = useState<Story[]>([]);
  const [viewerAt, setViewerAt] = useState<{ authorUid: string; index: number } | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [viewedIds, setViewedIds] = useState<Set<string>>(new Set());
  const storyLang: 'en' | 'hi' | 'bn' = lang === 'hi' ? 'hi' : lang === 'bn' ? 'bn' : 'en';
  // Expiry is lazy: re-filter every minute so stories that expire mid-session
  // vanish from the viewer instead of lingering (same pattern as StoriesRail).
  const [storyTick, setStoryTick] = useState(0);

  useEffect(() => {
    const unsub = subscribeStories((s) => setStoryList(s));
    const t = window.setInterval(() => setStoryTick((x) => x + 1), 60_000);
    return () => { unsub(); window.clearInterval(t); };
  }, []);

  const storyGroups = useMemo(() => {
    void storyTick;
    const visible = hiddenIds.size > 0 ? storyList.filter((s) => !hiddenIds.has(s.id)) : storyList;
    return groupStoriesByAuthor(visible, Date.now());
  }, [storyList, hiddenIds, storyTick]);

  const followedIds = useMemo(() => new Set(follows.map((f) => `${f.targetType}:${f.targetId}`)), [follows]);

  /* Live aarti pinned cards — Seva Bazar Phase 3.
   * Followed orgs with pinnedAarti.enabled that are currently live. */
  const [liveAartis, setLiveAartis] = useState<Array<{ orgId: string; orgName: string; videoId: string; title?: string }>>([]);
  /** The live aarti currently open in the in-app DarshanViewer (null = closed). */
  const [watchAarti, setWatchAarti] = useState<{ orgName: string; videoId: string; title?: string } | null>(null);
  useEffect(() => {
    let live = true;
    const run = async () => {
      try {
        const followedOrgIds = follows.filter((f) => f.targetType === 'org').map((f) => f.targetId);
        if (followedOrgIds.length === 0) {
          if (live) setLiveAartis([]);
          return;
        }
        // Live orgs right now.
        const liveSnap = await getDocs(query(collection(db, 'orgLiveStatus'), where('isLive', '==', true)));
        const liveIds = new Set(liveSnap.docs.map((d) => d.id).filter((id) => followedOrgIds.includes(id)));
        if (liveIds.size === 0) {
          if (live) setLiveAartis([]);
          return;
        }
        const out: Array<{ orgId: string; orgName: string; videoId: string; title?: string }> = [];
        for (const orgId of liveIds) {
          const orgSnap = await getDoc(doc(db, 'orgPages', orgId));
          const pin = (orgSnap.exists() ? (orgSnap.data() as { pinnedAarti?: PinnedAarti }).pinnedAarti : undefined);
          const status = liveSnap.docs.find((d) => d.id === orgId)?.data() as { videoId?: string; title?: string } | undefined;
          if (shouldShowPinnedAarti(pin, { isLive: true, videoId: status?.videoId ?? null })) {
            out.push({
              orgId,
              orgName: pin!.orgName || (orgSnap.data() as { name?: string }).name || 'Temple',
              videoId: status?.videoId || '',
              title: status?.title,
            });
          }
        }
        if (live) setLiveAartis(out.filter((a) => a.videoId));
      } catch {
        if (live) setLiveAartis([]);
      }
    };
    run();
    const t = setInterval(run, 5 * 60 * 1000); // re-check every 5 min
    return () => { live = false; clearInterval(t); };
  }, [follows]);

  const visible = useMemo(() => {
    let list = posts.filter((p) => p.status !== 'removed');
    // Step 5 (safety): hide posts from blocked/muted authors.
    list = filterHiddenAuthors(list, blockedUids, mutedUids);
    // AUDIT FIX #9: hide content the owner removed via GodMode → Moderation.
    if (hiddenIds.size > 0) list = list.filter((p) => !hiddenIds.has(p.id));
    if (kindFilter !== 'all') list = list.filter((p) => p.kind === kindFilter);
    if (followingOnly) {
      list = list.filter((p) => {
        if (p.authorUid === author.uid) return true;
        if (p.isOfficialPagePost && p.orgId && followedIds.has(`org:${p.orgId}`)) return true;
        if ((p.authorKind === 'purohit' || p.authorKind === 'jyotish') && p.authorRoleId && followedIds.has(`${p.authorKind}:${p.authorRoleId}`)) return true;
        return false;
      });
    }
    // Ranking: Facebook-style (meaningful over viral) or chronological.
    // The owner chose ranked as default; users can switch to Recent anytime.
    let sorted: SangamPost[];
    if (rankMode === 'ranked' && kindFilter === 'all' && !followingOnly) {
      const ranked = rankFeed(list, userSignals, feedWeights);
      sorted = ranked.map((r) => r.post);
    } else {
      // Chronological, newest first.
      sorted = [...list].sort((a, b) => b.createdAt - a.createdAt);
    }
    // Seva Bazar: service cards are guests — ≤15% of the mixed feed.
    // (Explicit "Seva Notices" filter shows them all; the cap is for discovery.)
    const capped = kindFilter === 'all' ? applyServiceCardDensity(sorted) : sorted;
    // Search deep-link (?post=): the target must be present even if ranking
    // or the density cap pushed it out — otherwise the landing scrolls
    // nowhere. Blocked/muted/moderation-hidden posts stay hidden (safety
    // wins): they never reach `list`, so they are never re-added here.
    if (highlightPostId && !capped.some((p) => p.id === highlightPostId)) {
      const target = list.find((p) => p.id === highlightPostId);
      if (target) return [target, ...capped];
    }
    return capped;
  }, [posts, kindFilter, followingOnly, followedIds, author.uid, rankMode, userSignals, feedWeights, blockedUids, mutedUids, hiddenIds, highlightPostId]);

  // Search deep-link landing (audit #5): clear filters that could hide the
  // target, flash a highlight ring on it, and scroll it into view once the
  // list renders it.
  const [deepHighlight, setDeepHighlight] = useState<string | undefined>(undefined);
  useEffect(() => {
    if (!highlightPostId) return;
    setKindFilter('all');
    setFollowingOnly(false);
    setDeepHighlight(highlightPostId);
    const t = setTimeout(() => setDeepHighlight(undefined), 4000);
    return () => clearTimeout(t);
  }, [highlightPostId]);
  // Scroll once per target — the live feed re-renders on every snapshot,
  // and re-scrolling on each update would yank the reader back forever.
  const scrolledForRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!highlightPostId || scrolledForRef.current === highlightPostId) return;
    const el = document.getElementById(`sangam-post-${highlightPostId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      scrolledForRef.current = highlightPostId;
    }
  }, [highlightPostId, visible]);

  return (
    <div className="space-y-4">
      {/* WAVE 3 (W3.6): day-first — the pillar opens on TODAY (tithi +
          today's community gatherings) before any feed content. The
          feed's ranked default below is the owner's recorded choice
          and is untouched. */}
      <TodayCommunitiesCard onOpenEvents={onOpenEvents} />

      {/* 🪔 Today's moments — 24h stories */}
      <StoriesRail
        uid={author.uid}
        lang={storyLang}
        viewedIds={viewedIds}
        hiddenIds={hiddenIds}
        onOpenViewer={(authorUid, index) => setViewerAt({ authorUid, index })}
        onCreate={() => setCreateOpen(true)}
      />

      {/* 🪔 Festival Moments — time-bound rail during festivals (Phase 4) */}
      {activeMomentWindows().map((w) => {
        const moments = posts.filter(
          (p) => p.kind === 'festival_moment' && p.status === 'active' && p.festival === w.festival.nameEn
        );
        return (
          <FestivalMomentsRail
            key={w.festival.nameEn}
            festivalName={w.festival.nameEn}
            moments={moments}
            lang={storyLang}
          />
        );
      })}

      {/* 🔴 Live aarti — pinned when a followed temple is live (Phase 3).
          Tap opens DarshanViewer IN-APP (audit 2026-10-20: it used to eject
          the devotee to a new browser tab — the video law is "in-app via
          YouTube", never a tab ejection). */}
      {liveAartis.map((a) => (
        <LiveAartiCard
          key={a.orgId}
          orgName={a.orgName}
          videoId={a.videoId}
          title={a.title}
          onWatch={() => setWatchAarti({ orgName: a.orgName, videoId: a.videoId, title: a.title })}
        />
      ))}

      <div className="flex items-center justify-between gap-2 flex-wrap">
        <SyncLabel online={online} lastSyncedAt={lastSyncedAt} />
        <div className="flex items-center gap-2 flex-wrap">
          {/* Ranking mode toggle: Ranked (default) or Recent (chronological) */}
          <div className="flex rounded-xl border border-stone-200 overflow-hidden" role="tablist" aria-label="Feed order">
            {(['ranked', 'recent'] as const).map((m) => (
              <button
                key={m} type="button" role="tab" aria-selected={rankMode === m}
                onClick={() => setRankMode(m)}
                className={`px-3 min-h-[44px] text-xs font-bold ${rankMode === m ? 'bg-cta text-white' : 'bg-white text-stone-600'}`}
              >
                {m === 'ranked'
                  ? tr('✨ For You', '✨ আপনার জন্য', '✨ आपके लिए')
                  : tr('🕐 Recent', '🕐 সাম্প্রতিক', '🕐 हाल के')}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-xs font-bold text-stone-600 cursor-pointer min-h-[44px]">
            <input type="checkbox" checked={followingOnly} onChange={(e) => setFollowingOnly(e.target.checked)} className="w-5 h-5 accent-orange-600" />
            {tr('Following only', 'শুধু অনুসরণ', 'केवल अनुसरण')}
          </label>
        </div>
      </div>

      <Composer author={author} pageContext={pageContext} />

      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {KIND_TABS.map((k) => (
          <button
            key={k.id}
            onClick={() => setKindFilter(k.id)}
            className={`px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap min-h-[44px] ${kindFilter === k.id ? 'bg-cta text-white' : 'bg-white border border-stone-200 text-stone-600'}`}
          >
            {k.icon} {k.id === 'all' ? tr('All', 'সব', 'सभी') : k.en}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <Card>
          <EmptyState
            icon="🪔"
            title={<T en="The sangam is quiet here" bn="এখানে নীরবতা" hi="यहाँ शांति है" />}
            body={tr('Follow organisations and verified guides, or share the first thought.', 'প্রতিষ্ঠান অনুসরণ করুন।', 'संस्थाओं का अनुसरण करें।')}
          />
        </Card>
      ) : (
        visible.map((p) => (
          <div
            key={p.id}
            id={`sangam-post-${p.id}`}
            style={{ scrollMarginTop: 96 }}
            className={deepHighlight === p.id ? 'rounded-3xl ring-2 ring-amber-400 ring-offset-2 shadow-lg transition-shadow' : undefined}
          >
            {p.kind === 'service_card' ? (
              <ServiceCardFeedItem post={p} author={author} />
            ) : (
              <PostCard post={p} author={author} />
            )}
          </div>
        ))
      )}
      {/* Wave 1: the stopping cue. The loaded feed is finite and fully
          rendered above — when the reader reaches this line they have
          genuinely seen everything, and the feed says so instead of
          pulling them further. (The same cue the NotificationPanel
          already uses.) */}
      {visible.length > 0 && (
        <div className="py-6 text-center">
          <p className="text-sm font-black text-temple-800">{t('surfaces.sangam.allCaughtUpTitle')}</p>
          <p className="text-xs text-temple-500 mt-1">{t('surfaces.sangam.allCaughtUpBody')}</p>
        </div>
      )}
      {/* Quick Guide: Seva Bazar notices — invitational only, never auto-plays. */}
      {sevabazarGuide.pillVisible && (
        <TourPill guide={GUIDES.sevabazar} uid={guideUid} onStart={sevabazarGuide.start} onDismiss={sevabazarGuide.dismissPill} />
      )}
      {sevabazarGuide.tourActive && <CoachMark guide={GUIDES.sevabazar} onFinish={sevabazarGuide.finish} />}

      {/* Story viewer (lazy) */}
      {viewerAt && (
        <Suspense fallback={null}>
          <StoryViewer
            groups={storyGroups}
            startAuthorUid={viewerAt.authorUid}
            startIndex={viewerAt.index}
            uid={author.uid}
            viewerName={author.name}
            lang={storyLang}
            onClose={() => setViewerAt(null)}
            onViewed={(id) => setViewedIds((prev) => new Set(prev).add(id))}
          />
        </Suspense>
      )}

      {/* Story creator */}
      {createOpen && (
        <CreateStorySheet
          uid={author.uid}
          authorName={author.name}
          authorSanId={author.sanId}
          lang={storyLang}
          onClose={() => setCreateOpen(false)}
          onCreated={() => setCreateOpen(false)}
        />
      )}

      {/* 🔴 Live aarti viewer — in-app darshan (youtube-nocookie) */}
      {watchAarti && (
        <DarshanViewer
          templeName={watchAarti.orgName}
          videoId={watchAarti.videoId}
          streamTitle={watchAarti.title}
          lang={storyLang}
          onClose={() => setWatchAarti(null)}
        />
      )}
    </div>
  );
};
