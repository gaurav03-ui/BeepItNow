import { useEffect, useState } from 'react';
import { ChevronRight, Sparkles, X } from 'lucide-react';
import { retroAudio } from '../lib/audio';
import type { ActiveTab } from '../types';

// Animated 16x16 cozy pixel cartoon frog mascot ("Pip")
const PIP_IDLE = [
  '................',
  '...GGG....GGG...',
  '..GWWWG..GWWWG..',
  '..GWKWG..GWKWG..',
  '..GGGGGGGGGGGG..',
  '.GGGGGGGGGGGGGG.',
  '.GPPPGGGGGGPPPG.',
  '.GGGGKKKKKKGGGG.',
  '..GGGGGGGGGGGG..',
  '...GGGGGGGGGG...',
  '..GGYYYYYYYYGG..',
  '..GGYYYYYYYYGG..',
  '...GGGGGGGGGG...',
  '..GGG......GGG..',
  '..KKK......KKK..',
  '................',
];

const PIP_BLINK = [
  '................',
  '...GGG....GGG...',
  '..GGGG....GGGG..',
  '..GKKG....GKKG..',
  '..GGGGGGGGGGGG..',
  '.GGGGGGGGGGGGGG.',
  '.GPPPGGGGGGPPPG.',
  '.GGGGKKKKKKGGGG.',
  '..GGGGGGGGGGGG..',
  '...GGGGGGGGGG...',
  '..GGYYYYYYYYGG..',
  '..GGYYYYYYYYGG..',
  '...GGGGGGGGGG...',
  '..GGG......GGG..',
  '..KKK......KKK..',
  '................',
];

const PIP_COLORS: Record<string, string> = {
  '.': '',
  G: '#5CFF47',
  W: '#FFFFFF',
  K: '#0F380F',
  P: '#FF85C0',
  Y: '#E4F59C',
};

export function PipSprite({ size = 64 }: { size?: number }) {
  const [blink, setBlink] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => {
      setBlink(true);
      window.setTimeout(() => setBlink(false), 180);
    }, 3200);
    return () => window.clearInterval(id);
  }, []);

  const frame = blink ? PIP_BLINK : PIP_IDLE;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className="shrink-0"
      aria-label="Pip the pixel mascot"
    >
      {frame.map((row, y) =>
        row.split('').map((ch, x) => {
          const fill = PIP_COLORS[ch];
          if (!fill) return null;
          return <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={fill} />;
        })
      )}
    </svg>
  );
}

interface PipTipProps {
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function PipTip({ title, message, actionLabel, onAction }: PipTipProps) {
  return (
    <div className="p-4 bg-[var(--lcd-bg)] border-2 border-[var(--lcd-ink)] flex flex-col sm:flex-row items-center gap-4 text-left max-w-lg mx-auto">
      <div className="p-2 bg-[var(--lcd-surface)] border-2 border-[var(--lcd-ink)] shrink-0">
        <PipSprite size={56} />
      </div>
      <div className="space-y-2 flex-1">
        <div className="font-pixel-display text-[10px] text-[#ff2e93] flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5" />
          {title}
        </div>
        <p className="font-pixel-body text-xs leading-relaxed">{message}</p>
        {actionLabel && onAction && (
          <button
            type="button"
            onClick={() => {
              retroAudio.playButtonClick();
              onAction();
            }}
            className="pixel-btn px-3 py-1.5 bg-[#ff2e93] text-white font-pixel-body text-xs font-bold cursor-pointer"
          >
            {actionLabel}
          </button>
        )}
      </div>
    </div>
  );
}

interface PipTutorialModalProps {
  open: boolean;
  onClose: () => void;
  onJumpToTab: (tab: ActiveTab) => void;
}

const TUTORIAL_STEPS: Array<{
  title: string;
  text: string;
  tabLabel: string;
  tab: ActiveTab;
}> = [
  {
    title: 'HI! I AM PIP — YOUR POCKET GUIDE',
    text: 'Ribbit! Welcome to BEEP, your cozy 1990s pixel pager. Everything saves automatically to the cloud, and you can change your name anytime in Settings!',
    tabLabel: 'Open Settings',
    tab: 'settings',
  },
  {
    title: '1. ADD FRIENDS WITH PIXEL QR',
    text: 'Tap "Add Friend" to show your Pixel QR Code or scan a friend’s QR badge. As soon as you scan, they appear right in your Chat list!',
    tabLabel: 'Open Add Friend',
    tab: 'qr',
  },
  {
    title: '2. VOICE NOTES, GAMES & 100 TOKENS/HR',
    text: 'Send text or retro Voice Notes, buzz friends, roll dice, or toss stickers! Chatting straight for 1 hour earns 100 Tokens, and Secret Burn erases reads after 1 view.',
    tabLabel: 'Open Chat',
    tab: 'chat',
  },
  {
    title: '3. LUXURY 500+ TOKEN OUTFITS',
    text: 'Tap any profile to see purchased outfits & current tokens! Spend 500+ earned Tokens in "Outfits" on Shirts, Jackets, Jeans, Shoes, and Accessories.',
    tabLabel: 'Open Outfits',
    tab: 'outfits',
  },
];

export function PipTutorialModal({ open, onClose, onJumpToTab }: PipTutorialModalProps) {
  const [step, setStep] = useState(0);

  if (!open) return null;

  const current = TUTORIAL_STEPS[step];
  const isLast = step === TUTORIAL_STEPS.length - 1;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
      <div className="max-w-lg w-full pixel-shell-card p-3 sm:p-4">
        <div className="lcd-screen p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-2 border-b-2 border-[var(--lcd-ink)]">
            <span className="font-pixel-display text-[10px]">
              PIP&apos;S GUIDE · {step + 1}/{TUTORIAL_STEPS.length}
            </span>
            <button
              type="button"
              onClick={() => {
                retroAudio.playButtonClick();
                onClose();
              }}
              aria-label="Close tutorial"
              className="p-1 border border-[var(--lcd-ink)] hover:bg-[#ff2e93] hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-4">
            <div className="p-2.5 bg-[var(--lcd-surface)] border-2 border-[var(--lcd-ink)] shrink-0">
              <PipSprite size={76} />
            </div>
            <div className="space-y-2 text-center sm:text-left">
              <h3 className="font-pixel-display text-[11px] text-[#ff2e93]">
                {current.title}
              </h3>
              <p className="font-pixel-body text-xs leading-relaxed">{current.text}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t-2 border-[var(--lcd-ink)]">
            <button
              type="button"
              onClick={() => {
                retroAudio.playButtonClick();
                onJumpToTab(current.tab);
                onClose();
              }}
              className="px-3 py-2 border-2 border-[var(--lcd-ink)] bg-[var(--lcd-surface)] font-pixel-body text-xs font-bold cursor-pointer"
            >
              {current.tabLabel}
            </button>

            <div className="flex items-center gap-2">
              {step > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    retroAudio.playButtonClick();
                    setStep((s) => s - 1);
                  }}
                  className="px-3 py-2 border-2 border-[var(--lcd-ink)] bg-[var(--lcd-bg)] font-pixel-body text-xs font-bold cursor-pointer"
                >
                  BACK
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  retroAudio.playButtonClick();
                  if (isLast) {
                    setStep(0);
                    onClose();
                  } else {
                    setStep((s) => s + 1);
                  }
                }}
                className="pixel-btn px-4 py-2 bg-[#ff2e93] text-white font-pixel-body text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                {isLast ? 'GOT IT!' : 'NEXT'}
                {!isLast && <ChevronRight className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
