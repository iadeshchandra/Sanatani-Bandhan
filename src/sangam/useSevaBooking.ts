/* Seva Bazar Phase 2 — booking orchestration hook.
 * =====================================================================
 * Owns the booking journey state: booking sheet → chat thread →
 * provider "Received ✓" handshake. Reuses the chat primitives
 * (getOrCreateDirectChat / sendMessage) and the EXISTING order
 * lifecycle (orderTransition paid → accepted).
 */

import { useState } from 'react';
import type { SangamPost } from './types';
import type { ReceiptMeta } from '../chat/types';
import { sendMessage } from '../chat/chatService';
import { orderTransition, getMarketplaceOrder } from '../lib/marketplace';
import { confirmDialog } from '../components/common/ui/ConfirmDialog';
import { formatMoney } from '../lib/money';
import { useToast } from '../context/ToastContext';

export function useSevaBooking(viewer: { uid: string; name: string }, lang: 'en' | 'hi' | 'bn') {
  const { showToast } = useToast();
  const [bookingPost, setBookingPost] = useState<SangamPost | null>(null);
  const [chatId, setChatId] = useState<string | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const openBooking = (post: SangamPost) => setBookingPost(post);
  const closeBooking = () => setBookingPost(null);

  const handleBooked = (orderId: string, cid: string) => {
    setBookingPost(null);
    setChatId(cid);
    setChatOpen(true);
  };

  const closeChat = () => {
    setChatOpen(false);
    setChatId(null);
  };

  /**
   * Provider taps "Received ✓" on a token-advance receipt: a warm
   * handshake message in the thread + the order's paid → accepted
   * transition (existing rail2 lifecycle — the muhurat is now held).
   * The handshake message is the durable record; the order move is
   * bookkeeping that fails gently.
   */
  const confirmReceipt = async (receipt: ReceiptMeta, cid: string, confirmerUid: string) => {
    if (confirming) return;
    // BATCH 5 — gig-accept honesty in chat: "Received ✓" moves the order
    // to accepted, so the money facts are confirmed explicitly first.
    // The order doc (read-only fetch) carries the snapshotted split;
    // if the fetch fails, fall back to confirming the receipt amount
    // alone — never block the handshake on a display read.
    let order: Awaited<ReturnType<typeof getMarketplaceOrder>> = null;
    try { order = await getMarketplaceOrder(receipt.orderId); } catch { order = null; }
    const warn = lang === 'bn'
      ? 'অনুগ্রহ করে তখনই নিশ্চিত করুন যখন অর্থ সত্যিই আপনার কাছে পৌঁছেছে।'
      : lang === 'hi'
        ? 'कृपया तभी पुष्टि करें जब धन वास्तव में आपके पास पहुँच गया हो।'
        : 'Please confirm only when the money has actually reached you.';
    const facts = order
      ? (lang === 'bn'
          ? `দক্ষিণা ${formatMoney(order.amountGross, order.currency)} · সেবা অবদান (${order.commissionPercent}%) ${formatMoney(order.commissionAmount, order.currency)} · আপনি পান ${formatMoney(order.providerNet, order.currency)}।`
          : lang === 'hi'
            ? `दक्षिणा ${formatMoney(order.amountGross, order.currency)} · सेवा योगदान (${order.commissionPercent}%) ${formatMoney(order.commissionAmount, order.currency)} · आपको मिलता है ${formatMoney(order.providerNet, order.currency)}।`
            : `Dakshina ${formatMoney(order.amountGross, order.currency)} · Seva contribution (${order.commissionPercent}%) ${formatMoney(order.commissionAmount, order.currency)} · You receive ${formatMoney(order.providerNet, order.currency)}.`)
      : (lang === 'bn'
          ? `ভক্ত ${formatMoney(receipt.amount, receipt.currency)} পাঠিয়েছেন বলে জানিয়েছেন।`
          : lang === 'hi'
            ? `भक्त ने ${formatMoney(receipt.amount, receipt.currency)} भेजने की सूचना दी है।`
            : `The devotee reports paying ${formatMoney(receipt.amount, receipt.currency)}.`);
    const ok = await confirmDialog({
      title: lang === 'bn' ? 'দক্ষিণা প্রাপ্তি নিশ্চিত করবেন?' : lang === 'hi' ? 'दक्षिणा प्राप्ति की पुष्टि करें?' : 'Confirm dakshina received?',
      message: `${facts} ${warn}`,
      confirmLabel: lang === 'bn' ? 'পেয়েছি ✓' : lang === 'hi' ? 'मिल गया ✓' : 'Received ✓',
    });
    if (!ok) return;
    setConfirming(true);
    try {
      const msg =
        lang === 'bn'
          ? `🙏 প্রাপ্তি নিশ্চিত — আপনার মুহূর্ত সংরক্ষিত রইল। শীঘ্রই সামগ্রী ও সময় নিয়ে কথা হবে। 🪔`
          : lang === 'hi'
            ? `🙏 प्राप्ति सुनिश्चित — आपका मुहूर्त सुरक्षित रहा। सामग्री और समय पर शीघ्र बात होगी। 🪔`
            : `🙏 Received with thanks — your muhurat is held. We'll speak soon about samagri and timing. 🪔`;
      await sendMessage(cid, confirmerUid, 'text', msg);
      try {
        await orderTransition(receipt.orderId, 'accepted');
      } catch (e: unknown) {
        showToast(
          (e as Error)?.message ||
            (lang === 'bn'
              ? 'বার্তা গেছে, কিন্তু বুকিং অবস্থা বদলায়নি — ডেস্ক থেকে আবার চেষ্টা করুন।'
              : lang === 'hi'
                ? 'संदेश गया, पर बुकिंग स्थिति नहीं बदली — डेस्क से पुनः प्रयास करें।'
                : 'Message sent, but the booking status did not move — please retry from your desk.'),
          'warning'
        );
      }
    } catch (e: unknown) {
      showToast(
        (e as Error)?.message ||
          (lang === 'bn' ? 'নিশ্চিত করা যায়নি' : lang === 'hi' ? 'पुष्टि नहीं हो पाई' : 'Could not confirm receipt'),
        'error'
      );
    } finally {
      setConfirming(false);
    }
  };

  return {
    bookingPost,
    openBooking,
    closeBooking,
    handleBooked,
    chatId,
    chatOpen,
    closeChat,
    confirming,
    confirmReceipt,
  };
}
