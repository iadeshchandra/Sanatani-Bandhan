import React, { useState, useEffect, useRef } from 'react';
import { appLocale } from '../../lib/format';
import { Send, Phone, MessageSquare, ShieldCheck, CheckCircle2, User, Loader2, X } from 'lucide-react';
import { db } from '../../lib/firebase';
import { collection, doc, query, onSnapshot, orderBy, serverTimestamp, addDoc, setDoc } from 'firebase/firestore';
import { useAuthWorkspace } from '../../context/AuthWorkspaceContext';
import { scanMessage, createBypassFlag, fetchCustomPatterns, bypassWarningMessage, type CustomPattern } from '../../lib/bypassGuard';

interface DirectMessageChatProps {
  recipientId: string;
  recipientName: string;
  recipientPhone: string;
  contextType: 'PUROHIT' | 'VIVAH' | 'SOCIAL' | 'MARKETPLACE';
  onClose?: () => void;
  /** Enable marketplace anti-bypass scanning. orderId links flags to the order. */
  bypassScan?: { enabled: boolean; orderId?: string };
}

type TriCopy = { en: string; bn: string; hi: string };
/** Warm trilingual resolver — reads the active language at call time, falls back to English. */
const chatLang = (): 'en' | 'bn' | 'hi' => {
  try {
    // Canonical key first ('sb-lang'), legacy key second — the app migrates
    // legacy → canonical at boot, but a mid-session language switch only
    // writes the canonical key.
    const lang = localStorage.getItem('sb-lang') || localStorage.getItem('sanatani_lang') || 'en';
    if (lang === 'bn') return 'bn';
    if (lang === 'hi') return 'hi';
  } catch {
    /* sandboxed iframe — fall through to English */
  }
  return 'en';
};
const trChat = (copy: TriCopy): string => copy[chatLang()];

export const DirectMessageChat: React.FC<DirectMessageChatProps> = ({
  recipientId,
  recipientName,
  recipientPhone,
  contextType,
  onClose,
  bypassScan,
}) => {
  const { currentUser: session } = useAuthWorkspace();
  const [messages, setMessages] = useState<any[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [bypassWarned, setBypassWarned] = useState(false);
  const customPatternsRef = useRef<CustomPattern[] | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  // Defects batch (2026-12-11): tri-state — null means presence is
  // UNKNOWN and nothing renders. The old fallback invented a random
  // online/offline state (users.isOnline is written nowhere, so the
  // invention was the only presence ever shown).
  const [isRecipientOnline, setIsRecipientOnline] = useState<boolean | null>(null);
  const [isRecipientTyping, setIsRecipientTyping] = useState(false);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lastTypingTime = useRef<number>(0);

  const chatId = [session?.id, recipientId].sort().join('_');

  useEffect(() => {
    if (!recipientId) return;
    const userRef = doc(db, 'users', recipientId);
    const unsubPresence = onSnapshot(userRef, (docSnap) => {
      if (docSnap.exists() && typeof docSnap.data().isOnline === 'boolean') {
        setIsRecipientOnline(docSnap.data().isOnline);
      } else {
        setIsRecipientOnline(null);
      }
    }, (err) => console.warn("Firebase DM Chat sync (presence):", err.message));
    return () => unsubPresence();
  }, [recipientId]);


  useEffect(() => {
    if (!session?.id || !recipientId) return;

    // Ensure chat document exists
    setDoc(doc(db, 'chats', chatId), {
      participants: [session.id, recipientId],
      participantNames: {
        [session.id]: session.name || 'User',
        [recipientId]: recipientName
      },
      updatedAt: serverTimestamp()
    }, { merge: true });

    const chatDocRef = doc(db, 'chats', chatId);
    const unsubChatDoc = onSnapshot(chatDocRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data.typing && data.typing[recipientId]) {
          setIsRecipientTyping(true);
        } else {
          setIsRecipientTyping(false);
        }
      }
    }, (err) => console.warn("Firebase DM Chat sync (chatDoc):", err.message));

    const q = query(
      collection(db, 'chats', chatId, 'messages'),
      orderBy('timestamp', 'asc')
    );

    const unsub = onSnapshot(q, (snapshot) => {
      const msgs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setMessages(msgs);
      setLoading(false);
      setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    }, (err) => console.warn("Firebase DM Chat sync (messages):", err.message));

    return () => { unsub(); unsubChatDoc(); };
  }, [chatId, session, recipientId]);

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setNewMessage(e.target.value);
    
    if (!session?.id) return;

    const now = Date.now();
    if (now - lastTypingTime.current > 2000) {
      lastTypingTime.current = now;
      setDoc(doc(db, 'chats', chatId), {
        [`typing.${session.id}`]: true
      }, { merge: true });
    }

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      setDoc(doc(db, 'chats', chatId), {
        [`typing.${session.id}`]: false
      }, { merge: true });
    }, 2500);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || !session?.id) return;

    const msg = newMessage.trim();
    setNewMessage('');

    await addDoc(collection(db, 'chats', chatId, 'messages'), {
      text: msg,
      senderId: session.id,
      senderName: session.name || 'User',
      timestamp: serverTimestamp()
    });

    // Marketplace anti-bypass scan: flag for review, never block.
    if (bypassScan?.enabled) {
      try {
        if (customPatternsRef.current === null) {
          customPatternsRef.current = await fetchCustomPatterns(db);
        }
        const result = scanMessage(msg, customPatternsRef.current || []);
        if (result.flagged) {
          setBypassWarned(true);
          await createBypassFlag(db, session.id, {
            orderId: bypassScan.orderId,
            chatId,
            messageText: msg,
            reasons: result.reasons,
            severity: result.severity,
            recipientUid: recipientId,
          });
        }
      } catch (err) {
        console.warn('[bypassGuard] scan failed:', err);
      }
    }
    
    setDoc(doc(db, 'chats', chatId), {
      updatedAt: serverTimestamp(),
      lastMessage: msg,
      [`typing.${session.id}`]: false
    }, { merge: true });
    
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    lastTypingTime.current = 0;
  };

  const handleWhatsApp = () => {
    if (!recipientPhone) {
      alert("No phone number available for this user.");
      return;
    }
    const cleanPhone = recipientPhone.replace(/\D/g, '');
    let text = `Hari Om ${recipientName} ji, I found your profile on Sanatani Bandhan.`;
    if (contextType === 'PUROHIT') text = `Hari Om ${recipientName} ji, I would like to consult with you regarding your Purohit services on Sanatani Bandhan.`;
    if (contextType === 'VIVAH') text = `Hari Om ${recipientName} ji, I am reaching out regarding your Vivah profile on Sanatani Bandhan.`;
    
    window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`, '_blank');
  };

  return (
    <div className="flex flex-col h-full bg-temple-50 border border-temple-200 rounded-2xl overflow-hidden shadow-sm">
      {/* Chat Header */}
      <div className="bg-white border-b border-temple-200 p-4 flex items-center justify-between shadow-sm z-10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-saffron-100 to-saffron-100 border border-saffron-200 flex items-center justify-center text-saffron-700 shadow-sm">
            <User size={18} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-black text-temple-800 text-sm">{recipientName}</h3>
              {isRecipientOnline !== null && (
                <div className="flex items-center gap-1">
                  <span className={`w-1.5 h-1.5 rounded-full ${isRecipientOnline ? 'bg-emerald-500 animate-pulse' : 'bg-temple-300'}`}></span>
                  <span className={`text-[9px] font-bold uppercase tracking-widest ${isRecipientOnline ? 'text-emerald-600' : 'text-temple-400'}`}>
                    {isRecipientOnline
                      ? trChat({ en: 'Online', bn: 'অনলাইন', hi: 'ऑनलाइन' })
                      : trChat({ en: 'Offline', bn: 'অফলাইন', hi: 'ऑफ़लाइन' })}
                  </span>
                </div>
              )}
            </div>
            <p className="text-[10px] font-bold text-emerald-600 flex items-center gap-1 uppercase tracking-widest mt-0.5">
              <CheckCircle2 size={10} /> {trChat({ en: 'Secure End-to-End Chat', bn: 'নিরাপদ এন্ড-টু-এন্ড চ্যাট', hi: 'सुरक्षित एंड-टू-एंड चैट' })}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {recipientPhone && (
            <button onClick={handleWhatsApp} className="p-2 bg-green-50 text-green-600 hover:bg-green-100 rounded-xl transition-colors border border-green-200 shadow-sm flex items-center gap-1.5 px-3">
              <MessageSquare size={14} />
              <span className="text-[10px] font-black uppercase tracking-widest hidden sm:block">WhatsApp</span>
            </button>
          )}
          {onClose && (
            <button onClick={onClose} className="p-2 bg-temple-100 text-temple-600 hover:bg-temple-200 rounded-xl transition-colors">
              <X size={16} />
            </button>
          )}
        </div>
      </div>

      {/* Chat Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-temple-50 custom-scrollbar">
        <div className="text-center mb-6">
          <span className="bg-temple-200/50 text-temple-500 text-[9px] font-black uppercase tracking-widest px-3 py-1 rounded-full">
            Chat Started with {recipientName}
          </span>
          <p className="text-xs text-temple-400 font-medium mt-3 max-w-xs mx-auto">
            {contextType === 'PUROHIT' && 'Discuss muhurats, dakshina, and ritual preparations directly.'}
            {contextType === 'VIVAH' && 'Respectful communication is monitored for community safety.'}
            {contextType === 'SOCIAL' && 'Connect and network securely within the community.'}
          </p>
        </div>

        {loading ? (
          <div className="flex justify-center items-center py-8">
            <Loader2 className="w-5 h-5 text-temple-400 animate-spin" />
          </div>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center py-10 opacity-50">
            <MessageSquare size={32} className="text-temple-300 mb-3" />
            <p className="text-sm font-bold text-temple-500">
              {trChat({
                en: 'No messages yet — begin with a blessing 🙏',
                bn: 'এখনও কোনো বার্তা নেই — একটি আশীর্বাদ দিয়ে শুরু করুন 🙏',
                hi: 'अभी कोई संदेश नहीं — एक आशीर्वाद से शुरुआत करें 🙏',
              })}
            </p>
            <p className="text-xs text-temple-400 mt-1">
              {trChat({
                en: 'Your words travel safely here.',
                bn: 'আপনার কথা এখানে নিরাপদে পৌঁছায়।',
                hi: 'आपकी बात यहाँ सुरक्षित पहुँचती है।',
              })}
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMe = msg.senderId === session?.id;
            return (
              <div key={msg.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[75%] rounded-2xl p-3 ${
                  isMe 
                    ? 'bg-saffron-500 text-white rounded-tr-sm shadow-sm' 
                    : 'bg-white text-temple-800 border border-temple-200 rounded-tl-sm shadow-sm'
                }`}>
                  <p className="text-sm">{msg.text}</p>
                  <p className={`text-[9px] mt-1.5 font-bold ${isMe ? 'text-saffron-200' : 'text-temple-400'}`}>
                    {msg.timestamp?.toDate ? msg.timestamp.toDate().toLocaleTimeString(appLocale(), { hour: '2-digit', minute: '2-digit' }) : 'Just now'}
                  </p>
                </div>
              </div>
            );
          })
        )}
                {isRecipientTyping && (
          <div className="flex justify-start animate-in fade-in slide-in-from-bottom-2 duration-300">
            <div className="bg-white text-temple-500 border border-temple-200 rounded-2xl rounded-tl-sm shadow-sm p-4 py-3 flex items-center gap-1.5 w-fit">
              <span className="w-1.5 h-1.5 bg-temple-400 rounded-full animate-bounce"></span>
              <span className="w-1.5 h-1.5 bg-temple-400 rounded-full animate-bounce" style={{ animationDelay: '0.15s' }}></span>
              <span className="w-1.5 h-1.5 bg-temple-400 rounded-full animate-bounce" style={{ animationDelay: '0.3s' }}></span>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Chat Input */}
      <div className="bg-white border-t border-temple-200 p-3">
        {bypassWarned && (
          <div className="mb-2 bg-amber-50 border border-amber-300 rounded-xl p-2.5 flex gap-2 items-start">
            <p className="text-[11px] text-amber-900 leading-snug">{bypassWarningMessage(chatLang() === 'bn' ? 'bn' : 'en')}</p>
            <button type="button" onClick={() => setBypassWarned(false)} className="text-amber-700 shrink-0 p-1" aria-label={trChat({ en: 'Dismiss', bn: 'বাতিল', hi: 'हटाएँ' })}><X size={14} /></button>
          </div>
        )}
        <form onSubmit={handleSend} className="flex items-center gap-2 relative">
          <input
            type="text"
            value={newMessage}
            onChange={handleInputChange}
            placeholder={trChat({ en: 'Type your message...', bn: 'আপনার বার্তা লিখুন…', hi: 'अपना संदेश लिखें…' })}
            className="flex-1 bg-temple-50 border border-temple-200 rounded-xl pl-4 pr-12 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-saffron-500 focus:border-transparent transition-all shadow-inner"
          />
          <button 
            type="submit" 
            disabled={!newMessage.trim()}
            className="absolute right-1.5 top-1.5 bottom-1.5 aspect-square bg-saffron-500 hover:bg-saffron-600 disabled:bg-temple-300 text-white rounded-lg flex items-center justify-center transition-colors shadow-sm"
          >
            <Send size={16} className={newMessage.trim() ? 'ml-0.5' : ''} />
          </button>
        </form>
        <p className="text-center mt-2 text-[9px] font-bold text-temple-400 flex items-center justify-center gap-1">
          <ShieldCheck size={10} /> Protected by Sanatani Security
        </p>
      </div>
    </div>
  );
};
