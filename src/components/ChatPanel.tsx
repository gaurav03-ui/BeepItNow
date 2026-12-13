import { useEffect, useRef, useState } from 'react';
import {
  Coins,
  Dices,
  Eye,
  Flame,
  Lock,
  Mic,
  Pause,
  Play,
  QrCode,
  Send,
  Smile,
  Sparkles,
  Square,
  Trash2,
  User,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import {
  awardChatTokens,
  burnEspionageMessage,
  purgeBurnedMessage,
  sendChatMessage,
  updateUserSettings,
} from '../lib/beepStore';
import { retroAudio } from '../lib/audio';
import type { BurnMode, ChatMessage, UserPublic } from '../types';
import { PipTip } from './PipMascot';
import { PixelAvatar } from './PixelAvatar';

interface ChatPanelProps {
  myProfile: UserPublic;
  friends: UserPublic[];
  selectedFriendUid: string | null;
  onSelectFriend: (uid: string) => void;
  messages: ChatMessage[];
  activeChatId: string | null;
  burnMode: BurnMode;
  onOpenQr: () => void;
  onOpenOutfits: () => void;
  onInspectProfile: (profile: UserPublic) => void;
}

// 100 tokens per 3600 seconds (1 hour) = 1 token every 36 seconds of active chat
const SECONDS_PER_TOKEN = 36;
const HOUR_SECONDS = 3600;
const MAX_VOICE_SECONDS = 15;

const PIXEL_STICKERS = [
  { id: 'love', label: '♥ LOVE', text: '♥ SENDING PIXEL LOVE! ♥' },
  { id: 'ribbit', label: '🐸 RIBBIT', text: '🐸 RIBBIT-RIBBIT! COZY VIBES!' },
  { id: 'hype', label: '🔥 HYPE', text: '🔥 THAT IS SO COOL!' },
  { id: 'vibe', label: '🎵 VIBE', text: '🎵 JAMMING TO 8-BIT BEATS!' },
  { id: 'gg', label: '✨ GG', text: '✨ GG! HIGH-FIVE!' },
  { id: 'lol', label: '😂 LOL', text: '😂 HAHAHA BEEP-BEEP!' },
];

const QUICK_REACTIONS = ['♥', '🐸', '🔥', '✨'];

function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  return candidates.find((c) => MediaRecorder.isTypeSupported(c)) || '';
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read audio clip.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to process voice note.'));
    reader.readAsDataURL(blob);
  });
}

function formatSec(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export function ChatPanel({
  myProfile,
  friends,
  selectedFriendUid,
  onSelectFriend,
  messages,
  activeChatId,
  burnMode,
  onOpenQr,
  onOpenOutfits,
  onInspectProfile,
}: ChatPanelProps) {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [showStickers, setShowStickers] = useState(false);
  const [buzzing, setBuzzing] = useState(false);

  const [revealedLocal, setRevealedLocal] = useState<
    Record<string, { text: string; voiceDataUrl?: string; voiceDurationSec?: number; expiresAt: number }>
  >({});
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [chatSeconds, setChatSeconds] = useState(0);
  const [sessionTokens, setSessionTokens] = useState(0);

  // Voice Note recording & playback state
  const [recording, setRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const [playingMsgId, setPlayingMsgId] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const recordSecRef = useRef(0);
  const cancelRecordRef = useRef(false);
  const audioElRef = useRef<HTMLAudioElement | null>(null);

  const lastActivityRef = useRef<number>(Date.now());
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const lastSeenMsgIdRef = useRef<string | null>(null);

  const selectedFriend = friends.find((f) => f.uid === selectedFriendUid) || null;
  const isSecretOn = burnMode !== 'keep';

  const touchActivity = () => {
    lastActivityRef.current = Date.now();
  };

  // Cleanup recorder & audio on unmount
  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        cancelRecordRef.current = true;
        mediaRecorderRef.current.stop();
      }
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (audioElRef.current) {
        audioElRef.current.pause();
        audioElRef.current = null;
      }
    };
  }, []);

  // Continuous 1-hour chat token timer (100 tokens/hr = 1 token every 36s)
  useEffect(() => {
    if (!selectedFriend) return;
    lastActivityRef.current = Date.now();

    const interval = window.setInterval(() => {
      const idleMs = Date.now() - lastActivityRef.current;
      if (document.visibilityState !== 'visible' || idleMs > 180000) return;

      setChatSeconds((prev) => {
        const next = prev + 1;
        if (next % SECONDS_PER_TOKEN === 0) {
          setSessionTokens((t) => t + 1);
          void awardChatTokens(myProfile.uid, 1);
          if (next % HOUR_SECONDS === 0) {
            retroAudio.playTradeFanfare();
          }
        }
        return next >= HOUR_SECONDS ? 0 : next;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [selectedFriend, myProfile.uid]);

  // Recording elapsed timer + auto-stop at MAX_VOICE_SECONDS
  useEffect(() => {
    if (!recording) return;
    const timer = window.setInterval(() => {
      recordSecRef.current += 1;
      setRecordSec(recordSecRef.current);
      if (recordSecRef.current >= MAX_VOICE_SECONDS) {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
          mediaRecorderRef.current.stop();
        }
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [recording]);

  // Ephemeral reveal countdown
  useEffect(() => {
    const hasActive = Object.keys(revealedLocal).length > 0;
    if (!hasActive) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      setNowTick(now);
      setRevealedLocal((prev) => {
        let changed = false;
        const next: typeof prev = {};
        for (const [id, entry] of Object.entries(prev)) {
          if (entry.expiresAt > now) {
            next[id] = entry;
          } else {
            changed = true;
            retroAudio.playBurnFizzle();
          }
        }
        return changed ? next : prev;
      });
    }, 500);
    return () => window.clearInterval(timer);
  }, [revealedLocal]);

  useEffect(() => {
    setRevealedLocal({});
    setPlayingMsgId(null);
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current = null;
    }
    lastSeenMsgIdRef.current = null;
  }, [activeChatId]);

  // Incoming message audio & pager buzz triggers
  useEffect(() => {
    if (messages.length === 0) return;
    const latest = messages[messages.length - 1];
    if (
      lastSeenMsgIdRef.current &&
      latest.id !== lastSeenMsgIdRef.current &&
      latest.senderId !== myProfile.uid &&
      !latest.burned
    ) {
      if (latest.kind === 'interaction' && latest.interactionType === 'buzz') {
        retroAudio.playPagerBuzz();
        setBuzzing(true);
        window.setTimeout(() => setBuzzing(false), 750);
      } else if (latest.kind === 'interaction') {
        retroAudio.playReactionPop();
      } else {
        retroAudio.playReceiveChime();
      }
      touchActivity();
    }
    lastSeenMsgIdRef.current = latest.id;
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'auto' });
  }, [messages, myProfile.uid]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChatId || !selectedFriend || !draft.trim() || sending) return;
    touchActivity();
    setChatError(null);
    setSending(true);
    try {
      await sendChatMessage({
        chatId: activeChatId,
        senderId: myProfile.uid,
        recipientId: selectedFriend.uid,
        text: draft,
        burnMode,
        kind: 'text',
      });
      setDraft('');
      retroAudio.playSendChirp();
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Could not send message.');
    } finally {
      setSending(false);
    }
  };

  const sendFunInteraction = async (
    interactionType: string,
    text: string,
    sound: 'buzz' | 'dice' | 'pop' = 'pop'
  ) => {
    if (!activeChatId || !selectedFriend || sending) return;
    touchActivity();
    setChatError(null);
    setSending(true);
    try {
      await sendChatMessage({
        chatId: activeChatId,
        senderId: myProfile.uid,
        recipientId: selectedFriend.uid,
        text,
        burnMode: 'keep',
        kind: 'interaction',
        interactionType,
      });
      if (sound === 'buzz') retroAudio.playPagerBuzz();
      else if (sound === 'dice') retroAudio.playDiceRoll();
      else retroAudio.playReactionPop();
      setShowStickers(false);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Could not send interaction.');
    } finally {
      setSending(false);
    }
  };

  const handleBuzzFriend = () => {
    if (!selectedFriend) return;
    setBuzzing(true);
    window.setTimeout(() => setBuzzing(false), 750);
    void sendFunInteraction('buzz', `⚡ ${myProfile.handle.toUpperCase()} BUZZED YOUR PAGER!`, 'buzz');
  };

  const handleRollDice = () => {
    const roll = Math.floor(Math.random() * 6) + 1;
    void sendFunInteraction('dice', `🎲 ROLLED A ${roll} ON THE PIXEL DIE!`, 'dice');
  };

  const handleFlipCoin = () => {
    const face = Math.random() < 0.5 ? 'HEADS' : 'TAILS';
    void sendFunInteraction('coin', `🪙 FLIPPED A COIN: ${face}!`, 'dice');
  };

  const handleThrowRps = () => {
    const picks = ['🪨 ROCK', '📄 PAPER', '✂️ SCISSORS'];
    const pick = picks[Math.floor(Math.random() * picks.length)];
    void sendFunInteraction('rps', `✊ RPS THROW: ${pick}!`, 'dice');
  };

  const handleStartVoiceRecord = async () => {
    if (!activeChatId || !selectedFriend || recording || sending) return;
    setChatError(null);
    touchActivity();

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setChatError('Voice recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      chunksRef.current = [];
      cancelRecordRef.current = false;
      recordSecRef.current = 0;
      setRecordSec(0);

      const mimeType = pickSupportedAudioMime();
      const recorder = new MediaRecorder(stream, {
        ...(mimeType ? { mimeType } : {}),
        audioBitsPerSecond: 16000,
      });

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        if (mediaStreamRef.current) {
          mediaStreamRef.current.getTracks().forEach((t) => t.stop());
          mediaStreamRef.current = null;
        }
        setRecording(false);
        const duration = Math.max(1, recordSecRef.current);
        if (cancelRecordRef.current || chunksRef.current.length === 0) {
          chunksRef.current = [];
          return;
        }

        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        chunksRef.current = [];
        try {
          const dataUrl = await blobToDataUrl(blob);
          setSending(true);
          await sendChatMessage({
            chatId: activeChatId,
            senderId: myProfile.uid,
            recipientId: selectedFriend.uid,
            text: `🎙️ VOICE NOTE (${duration}s)`,
            burnMode,
            kind: 'voice',
            voiceDataUrl: dataUrl,
            voiceDurationSec: duration,
          });
          retroAudio.playSendChirp();
        } catch (err) {
          retroAudio.playErrorBuzz();
          setChatError(err instanceof Error ? err.message : 'Could not send voice note.');
        } finally {
          setSending(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setRecording(true);
      retroAudio.playVoiceStart();
    } catch {
      retroAudio.playErrorBuzz();
      setChatError('Microphone permission is blocked. Allow mic access to send voice notes!');
    }
  };

  const handleStopAndSendVoice = () => {
    if (!mediaRecorderRef.current || mediaRecorderRef.current.state === 'inactive') return;
    cancelRecordRef.current = false;
    mediaRecorderRef.current.stop();
  };

  const handleCancelVoice = () => {
    if (!mediaRecorderRef.current || mediaRecorderRef.current.state === 'inactive') return;
    cancelRecordRef.current = true;
    mediaRecorderRef.current.stop();
    retroAudio.playButtonClick();
  };

  const playVoiceUrl = (msgId: string, dataUrl: string) => {
    if (!dataUrl) return;
    if (playingMsgId === msgId && audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current = null;
      setPlayingMsgId(null);
      return;
    }

    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current = null;
    }

    const audio = new Audio(dataUrl);
    audioElRef.current = audio;
    setPlayingMsgId(msgId);
    audio.onended = () => {
      setPlayingMsgId((cur) => (cur === msgId ? null : cur));
      if (audioElRef.current === audio) audioElRef.current = null;
    };
    audio.onerror = () => {
      setPlayingMsgId((cur) => (cur === msgId ? null : cur));
      setChatError('Could not play this voice format on this browser.');
    };
    void audio.play().catch(() => {
      setPlayingMsgId(null);
    });
  };

  const handleToggleQuickSecret = async () => {
    retroAudio.playButtonClick();
    touchActivity();
    const nextMode: BurnMode = isSecretOn ? 'keep' : 'once';
    await updateUserSettings(myProfile.uid, { burnMode: nextMode });
  };

  const handleRevealOnce = async (msg: ChatMessage) => {
    if (!activeChatId || msg.burned) return;
    touchActivity();
    const isVoice = msg.kind === 'voice';
    const extraMs = isVoice ? Math.max(12000, ((msg.voiceDurationSec || 5) + 8) * 1000) : 12000;
    const durationMs = msg.burnMode === 'timer_10s' && !isVoice ? 10000 : extraMs;

    const cachedText = msg.text;
    const cachedVoice = msg.voiceDataUrl;
    const cachedDur = msg.voiceDurationSec;

    retroAudio.playButtonClick();
    setRevealedLocal((prev) => ({
      ...prev,
      [msg.id]: {
        text: cachedText,
        voiceDataUrl: cachedVoice,
        voiceDurationSec: cachedDur,
        expiresAt: Date.now() + durationMs,
      },
    }));

    if (isVoice && cachedVoice) {
      playVoiceUrl(msg.id, cachedVoice);
    }

    await burnEspionageMessage(
      activeChatId,
      msg.id,
      msg.recipientId === myProfile.uid,
      Boolean(msg.voiceDataUrl)
    );
  };

  const handleBurnNow = async (msg: ChatMessage) => {
    if (!activeChatId) return;
    retroAudio.playBurnFizzle();
    if (playingMsgId === msg.id && audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current = null;
      setPlayingMsgId(null);
    }
    setRevealedLocal((prev) => {
      const next = { ...prev };
      delete next[msg.id];
      return next;
    });
    if (!msg.burned) {
      await burnEspionageMessage(
        activeChatId,
        msg.id,
        msg.recipientId === myProfile.uid,
        Boolean(msg.voiceDataUrl)
      );
    }
  };

  const handlePurge = async (msgId: string) => {
    if (!activeChatId) return;
    retroAudio.playButtonClick();
    await purgeBurnedMessage(activeChatId, msgId);
  };

  const mins = String(Math.floor(chatSeconds / 60)).padStart(2, '0');
  const secs = String(chatSeconds % 60).padStart(2, '0');
  const hourPct = Math.min(100, Math.round((chatSeconds / HOUR_SECONDS) * 100));

  return (
    <div
      className={`grid grid-cols-1 lg:grid-cols-12 gap-4 h-full min-h-[520px] ${
        buzzing ? 'animate-beep-buzz' : ''
      }`}
      onPointerDown={touchActivity}
    >
      {/* Left Pane: Friends List */}
      <aside className="lg:col-span-4 lcd-panel p-3 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2 pb-2 border-b-2 border-[var(--lcd-ink)]">
          <h2 className="font-pixel-display text-[11px] tracking-tight">
            FRIENDS ({friends.length})
          </h2>
          <button
            type="button"
            onClick={() => {
              retroAudio.playButtonClick();
              onOpenQr();
            }}
            className="pixel-btn px-2.5 py-1.5 bg-[#ff2e93] text-white font-pixel-body text-[11px] font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <QrCode className="w-3.5 h-3.5" />
            ADD QR
          </button>
        </div>

        {friends.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center p-2">
            <PipTip
              title="NO FRIENDS YET"
              message="Ribbit! Add a buddy using their Pixel QR Code or Friend Code to send voice notes, play mini-games, and earn tokens."
              actionLabel="Add a Friend"
              onAction={onOpenQr}
            />
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto space-y-2 pr-1">
            {friends.map((friend) => {
              const active = friend.uid === selectedFriendUid;
              return (
                <div
                  key={friend.uid}
                  className={`w-full p-2.5 border-2 flex items-center gap-2.5 ${
                    active
                      ? 'bg-[var(--lcd-ink)] text-[var(--lcd-bg)] border-[var(--lcd-ink)]'
                      : 'bg-[var(--lcd-bg)] text-[var(--lcd-ink)] border-[var(--lcd-ink)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      retroAudio.playButtonClick();
                      onSelectFriend(friend.uid);
                    }}
                    className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer"
                  >
                    <PixelAvatar pixels={friend.avatarPixels} size={40} />
                    <div className="min-w-0 flex-1">
                      <div className="font-pixel-body text-xs font-bold truncate">
                        {friend.handle}
                      </div>
                      <div className="font-pixel-mono text-sm opacity-80 truncate">
                        {friend.bpBalance} TOKENS
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    title={`View ${friend.handle}'s profile`}
                    onClick={() => {
                      retroAudio.playButtonClick();
                      onInspectProfile(friend);
                    }}
                    className="pixel-btn p-1.5 bg-[var(--lcd-surface)] text-[var(--lcd-ink)] cursor-pointer shrink-0"
                  >
                    <User className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </aside>

      {/* Right Pane: Cozy Retro Chat Screen + Voice Notes + Interactions */}
      <section className="lg:col-span-8 lcd-panel p-3 flex flex-col min-h-[460px]">
        {!selectedFriend ? (
          <div className="flex-1 flex items-center justify-center p-4">
            <PipTip
              title="PICK A FRIEND TO CHAT"
              message="Select a friend on the left—or scan a QR code! Chatting straight for 1 hour earns 100 Tokens for 500+ Token Outfits."
              actionLabel="Open QR Scanner"
              onAction={onOpenQr}
            />
          </div>
        ) : (
          <>
            {/* Active Chat Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b-2 border-[var(--lcd-ink)]">
              <button
                type="button"
                onClick={() => {
                  retroAudio.playButtonClick();
                  onInspectProfile(selectedFriend);
                }}
                className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer hover:opacity-90"
                title="View Friend's Profile"
              >
                <PixelAvatar pixels={selectedFriend.avatarPixels} size={36} />
                <div className="min-w-0">
                  <div className="font-pixel-body text-xs font-bold truncate flex items-center gap-1.5">
                    <span>{selectedFriend.handle}</span>
                    <span className="px-1.5 py-0.5 bg-[var(--lcd-bg)] text-[var(--lcd-ink)] border border-[var(--lcd-ink)] font-pixel-mono text-[10px]">
                      PROFILE
                    </span>
                  </div>
                  <div className="font-pixel-mono text-sm opacity-80 truncate">
                    {isSecretOn ? 'Secret Burn Active' : 'Saved Chat Mode'}
                  </div>
                </div>
              </button>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleToggleQuickSecret()}
                  className={`pixel-btn px-2.5 py-1.5 font-pixel-body text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                    isSecretOn
                      ? 'bg-[var(--lcd-ink)] text-[var(--lcd-bg)]'
                      : 'bg-[var(--lcd-bg)] text-[var(--lcd-ink)]'
                  }`}
                >
                  <Flame className="w-3.5 h-3.5 text-[#ff2e93]" />
                  {isSecretOn ? 'SECRET: ON' : 'SECRET: OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    retroAudio.playButtonClick();
                    onOpenOutfits();
                  }}
                  className="pixel-btn px-2.5 py-1.5 bg-[#ff2e93] text-white font-pixel-body text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Coins className="w-3.5 h-3.5" />
                  {myProfile.bpBalance} TOKENS
                </button>
              </div>
            </div>

            {/* 1-Hour Straight Chat = 100 Tokens Progress Strip */}
            <div className="py-2 mb-2 border-b-2 border-[var(--lcd-ink)] flex flex-wrap items-center justify-between gap-2">
              <div className="font-pixel-mono text-sm flex items-center gap-2">
                <Coins className="w-4 h-4 text-[#ff2e93]" />
                <span>
                  CHAT TIMER: {mins}:{secs} / 60:00 (100 TOKENS/HR)
                </span>
                {sessionTokens > 0 && (
                  <span className="text-[#ff2e93] font-bold">+{sessionTokens} EARNED</span>
                )}
              </div>
              <div className="w-32 h-3 border-2 border-[var(--lcd-ink)] bg-[var(--lcd-bg)] p-0.5">
                <div
                  className="h-full bg-[#ff2e93]"
                  style={{ width: `${Math.max(4, hourPct)}%` }}
                />
              </div>
            </div>

            {chatError && (
              <div className="mb-2 p-2 bg-[#ff2e93] text-white font-pixel-body text-[11px] flex items-center justify-between">
                <span>{chatError}</span>
                <button type="button" onClick={() => setChatError(null)} className="px-1.5 font-bold cursor-pointer">
                  X
                </button>
              </div>
            )}

            {/* Message Feed */}
            <div
              ref={scrollRef}
              className="flex-1 overflow-y-auto space-y-2.5 pr-1 py-1 max-h-[320px]"
            >
              {messages.length === 0 ? (
                <div className="h-full min-h-[200px] flex items-center justify-center p-4">
                  <PipTip
                    title={`CHAT WITH ${selectedFriend.handle.toUpperCase()}`}
                    message="Send text, record voice notes, buzz their pager, or roll dice together! Every 1 hour of straight chatting earns 100 Tokens."
                  />
                </div>
              ) : (
                messages.map((msg) => {
                  const isMine = msg.senderId === myProfile.uid;
                  const localReveal = revealedLocal[msg.id];
                  const secsLeft = localReveal
                    ? Math.max(0, Math.ceil((localReveal.expiresAt - nowTick) / 1000))
                    : 0;
                  const isEphemeral =
                    msg.burnMode !== 'keep' && (msg.kind === 'text' || msg.kind === 'voice');
                  const isPlaying = playingMsgId === msg.id;

                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[88%] p-2.5 border-2 border-[var(--lcd-ink)] ${
                          msg.kind === 'interaction' && !msg.burned
                            ? 'bg-[#ff2e93]/15 text-[var(--lcd-ink)] border-[#ff2e93]'
                            : isMine
                              ? 'bg-[var(--lcd-ink)] text-[var(--lcd-bg)]'
                              : 'bg-[var(--lcd-bg)] text-[var(--lcd-ink)]'
                        }`}
                      >
                        {msg.kind === 'nft_share' && msg.nftPixels && (
                          <div className="flex items-center gap-3">
                            <PixelAvatar pixels={msg.nftPixels} size={48} />
                            <div>
                              <div className="font-pixel-display text-[10px] flex items-center gap-1">
                                <Sparkles className="w-3 h-3 text-[#ff2e93]" />
                                {msg.nftTitle || 'PIXEL OUTFIT'}
                              </div>
                              <div className="font-pixel-body text-[11px] mt-1">{msg.text}</div>
                            </div>
                          </div>
                        )}

                        {msg.kind === 'interaction' && (
                          <div className="font-pixel-body text-xs font-bold flex items-center gap-2">
                            <Sparkles className="w-3.5 h-3.5 text-[#ff2e93] shrink-0" />
                            <span>{msg.text}</span>
                          </div>
                        )}

                        {(msg.kind === 'text' || msg.kind === 'voice') && (
                          <>
                            {localReveal ? (
                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between gap-2 text-[10px] font-pixel-mono border-b border-current pb-1">
                                  <span className="flex items-center gap-1 text-[#ff2e93] font-bold">
                                    <Flame className="w-3 h-3" />
                                    POOF IN {secsLeft}S
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => void handleBurnNow(msg)}
                                    className="underline cursor-pointer"
                                  >
                                    DONE
                                  </button>
                                </div>

                                {localReveal.voiceDataUrl ? (
                                  <div className="flex items-center gap-2.5">
                                    <button
                                      type="button"
                                      onClick={() => playVoiceUrl(msg.id, localReveal.voiceDataUrl!)}
                                      className="pixel-btn p-2 bg-[#ff2e93] text-white cursor-pointer"
                                    >
                                      {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                                    </button>
                                    <div>
                                      <div className="font-pixel-body text-[11px] font-bold">
                                        SECRET VOICE ({localReveal.voiceDurationSec || 1}s)
                                      </div>
                                      <div className="flex items-end gap-0.5 h-3 mt-1">
                                        {[4, 9, 6, 11, 7, 10, 5, 8].map((h, i) => (
                                          <span
                                            key={i}
                                            className={`w-1 bg-[#ff2e93] ${isPlaying ? 'animate-pulse' : ''}`}
                                            style={{ height: `${h}px` }}
                                          />
                                        ))}
                                      </div>
                                    </div>
                                  </div>
                                ) : (
                                  <p className="font-pixel-body text-xs break-words">
                                    {localReveal.text}
                                  </p>
                                )}
                              </div>
                            ) : msg.burned ? (
                              <div className="flex items-center justify-between gap-3 opacity-75">
                                <span className="font-pixel-mono text-sm flex items-center gap-1.5">
                                  <Flame className="w-3.5 h-3.5 text-[#ff2e93]" />
                                  POOF! SIGNAL BURNED
                                </span>
                                <button
                                  type="button"
                                  onClick={() => void handlePurge(msg.id)}
                                  title="Clear"
                                  className="p-1 hover:text-[#ff2e93] cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : !isMine && isEphemeral ? (
                              <div className="space-y-2">
                                <div className="font-pixel-mono text-sm flex items-center gap-1.5">
                                  <Lock className="w-3.5 h-3.5 text-[#ff2e93]" />
                                  {msg.kind === 'voice'
                                    ? `SECRET VOICE NOTE (${msg.voiceDurationSec || 1}s)`
                                    : 'SECRET BEEP (READ ONCE)'}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => void handleRevealOnce(msg)}
                                  className="pixel-btn px-2.5 py-1 bg-[#ff2e93] text-white font-pixel-body text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
                                >
                                  {msg.kind === 'voice' ? (
                                    <Volume2 className="w-3.5 h-3.5" />
                                  ) : (
                                    <Eye className="w-3.5 h-3.5" />
                                  )}
                                  {msg.kind === 'voice' ? 'LISTEN ONCE' : 'TAP TO READ'}
                                </button>
                              </div>
                            ) : msg.kind === 'voice' ? (
                              <div className="space-y-1.5">
                                <div className="flex items-center gap-2.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      msg.voiceDataUrl && playVoiceUrl(msg.id, msg.voiceDataUrl)
                                    }
                                    className="pixel-btn p-2 bg-[#ff2e93] text-white cursor-pointer"
                                  >
                                    {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                                  </button>
                                  <div>
                                    <div className="font-pixel-body text-[11px] font-bold">
                                      VOICE NOTE · {msg.voiceDurationSec || 1}s
                                    </div>
                                    <div className="flex items-end gap-0.5 h-3 mt-1">
                                      {[4, 10, 6, 12, 8, 11, 5, 9, 7, 10].map((h, i) => (
                                        <span
                                          key={i}
                                          className={`w-1 ${
                                            isMine ? 'bg-[var(--lcd-bg)]' : 'bg-[var(--lcd-ink)]'
                                          } ${isPlaying ? 'animate-pulse' : 'opacity-75'}`}
                                          style={{ height: `${h}px` }}
                                        />
                                      ))}
                                    </div>
                                  </div>
                                </div>
                                {isMine && isEphemeral && (
                                  <div className="flex items-center justify-between gap-2 font-pixel-mono text-xs opacity-75">
                                    <span>BURNS AFTER 1 LISTEN</span>
                                    <button
                                      type="button"
                                      onClick={() => void handleBurnNow(msg)}
                                      className="underline cursor-pointer"
                                    >
                                      BURN
                                    </button>
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div className="space-y-1">
                                <p className="font-pixel-body text-xs break-words">{msg.text}</p>
                                {isMine && isEphemeral && (
                                  <div className="flex items-center justify-between gap-2 pt-1 font-pixel-mono text-xs opacity-75">
                                    <span>BURNS AFTER 1 READ</span>
                                    <button
                                      type="button"
                                      onClick={() => void handleBurnNow(msg)}
                                      className="underline cursor-pointer"
                                    >
                                      BURN
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}
                          </>
                        )}
                      </div>

                      {/* Quick Pixel Reaction Buttons on Friend's Saved Messages */}
                      {!isMine && !msg.burned && msg.kind !== 'interaction' && (
                        <div className="flex items-center gap-1 mt-1">
                          {QUICK_REACTIONS.map((emoji) => (
                            <button
                              key={emoji}
                              type="button"
                              disabled={sending}
                              onClick={() =>
                                void sendFunInteraction(
                                  'react',
                                  `${emoji} REACTED TO ${selectedFriend.handle.toUpperCase()}!`,
                                  'pop'
                                )
                              }
                              className="px-1.5 py-0.5 border border-[var(--lcd-ink)] bg-[var(--lcd-bg)] text-[11px] hover:bg-[#ff2e93] hover:text-white cursor-pointer"
                              title={`React with ${emoji}`}
                            >
                              {emoji}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Fun Chatter Interactions Tray */}
            <div className="pt-2 mt-2 border-t-2 border-[var(--lcd-ink)] space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={sending}
                  onClick={handleBuzzFriend}
                  className="pixel-btn px-2 py-1 bg-[#ff2e93] text-white font-pixel-body text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Zap className="w-3 h-3" />
                  BUZZ!
                </button>
                <button
                  type="button"
                  disabled={sending}
                  onClick={handleRollDice}
                  className="pixel-btn px-2 py-1 bg-[var(--lcd-bg)] text-[var(--lcd-ink)] font-pixel-body text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Dices className="w-3 h-3 text-[#ff2e93]" />
                  DICE
                </button>
                <button
                  type="button"
                  disabled={sending}
                  onClick={handleFlipCoin}
                  className="pixel-btn px-2 py-1 bg-[var(--lcd-bg)] text-[var(--lcd-ink)] font-pixel-body text-[10px] font-bold cursor-pointer"
                >
                  🪙 COIN
                </button>
                <button
                  type="button"
                  disabled={sending}
                  onClick={handleThrowRps}
                  className="pixel-btn px-2 py-1 bg-[var(--lcd-bg)] text-[var(--lcd-ink)] font-pixel-body text-[10px] font-bold cursor-pointer"
                >
                  ✊ RPS
                </button>
                <button
                  type="button"
                  onClick={() => {
                    retroAudio.playButtonClick();
                    setShowStickers((v) => !v);
                  }}
                  className={`pixel-btn px-2 py-1 font-pixel-body text-[10px] font-bold flex items-center gap-1 cursor-pointer ${
                    showStickers
                      ? 'bg-[var(--lcd-ink)] text-[var(--lcd-bg)]'
                      : 'bg-[var(--lcd-bg)] text-[var(--lcd-ink)]'
                  }`}
                >
                  <Smile className="w-3 h-3 text-[#ff2e93]" />
                  STICKERS
                </button>
              </div>

              {showStickers && (
                <div className="flex flex-wrap gap-1.5 p-2 bg-[var(--lcd-bg)] border-2 border-[var(--lcd-ink)]">
                  {PIXEL_STICKERS.map((sticker) => (
                    <button
                      key={sticker.id}
                      type="button"
                      disabled={sending}
                      onClick={() =>
                        void sendFunInteraction('sticker', sticker.text, 'pop')
                      }
                      className="pixel-btn px-2 py-1 bg-[var(--lcd-surface)] text-[var(--lcd-ink)] font-pixel-body text-[10px] font-bold cursor-pointer"
                    >
                      {sticker.label}
                    </button>
                  ))}
                </div>
              )}

              {/* Composer + Voice Note Controls */}
              {recording ? (
                <div className="flex flex-wrap items-center justify-between gap-2 p-2 bg-[#ff2e93]/15 border-2 border-[#ff2e93]">
                  <div className="flex items-center gap-2 font-pixel-body text-xs font-bold text-[#ff2e93]">
                    <span className="w-2.5 h-2.5 bg-[#ff2e93] animate-ping" />
                    <span>
                      RECORDING VOICE... {formatSec(recordSec)} / {formatSec(MAX_VOICE_SECONDS)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCancelVoice}
                      className="pixel-btn px-2.5 py-1.5 bg-[var(--lcd-bg)] text-[var(--lcd-ink)] font-pixel-body text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      CANCEL
                    </button>
                    <button
                      type="button"
                      onClick={handleStopAndSendVoice}
                      className="pixel-btn px-3 py-1.5 bg-[#ff2e93] text-white font-pixel-body text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Square className="w-3.5 h-3.5" />
                      SEND VOICE
                    </button>
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={(e) => void handleSend(e)}
                  className="flex gap-2"
                >
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => void handleStartVoiceRecord()}
                    title="Record a retro voice note (max 15s)"
                    className="pixel-btn px-3 py-2 bg-[var(--lcd-bg)] text-[var(--lcd-ink)] font-pixel-body text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Mic className="w-4 h-4 text-[#ff2e93]" />
                    <span className="hidden sm:inline">VOICE</span>
                  </button>
                  <input
                    type="text"
                    value={draft}
                    onChange={(e) => {
                      touchActivity();
                      setDraft(e.target.value);
                    }}
                    maxLength={500}
                    placeholder={
                      isSecretOn ? 'Send a secret 1-read beep...' : 'Send a cozy beep...'
                    }
                    className="flex-1 min-w-0 px-3 py-2 bg-[var(--lcd-bg)] text-[var(--lcd-ink)] border-2 border-[var(--lcd-ink)] font-pixel-body text-xs placeholder:opacity-60 focus:outline-none focus:ring-2 focus:ring-[#ff2e93]"
                  />
                  <button
                    type="submit"
                    disabled={sending || !draft.trim()}
                    className="pixel-btn px-4 py-2 bg-[#ff2e93] text-white font-pixel-display text-[10px] flex items-center gap-1.5 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" />
                    SEND
                  </button>
                </form>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
