import { Check, Coins, Shirt, X } from 'lucide-react';
import { equipOutfitItem } from '../lib/beepStore';
import { retroAudio } from '../lib/audio';
import {
  BASE_BODY_PIXELS,
  DEFAULT_EQUIPPED_OUTFITS,
  DEFAULT_OWNED_OUTFITS,
  OUTFIT_SHOP_ITEMS,
} from '../lib/outfits';
import type { UserPublic } from '../types';
import { PixelAvatar } from './PixelAvatar';

interface ProfileModalProps {
  profile: UserPublic | null;
  isMe: boolean;
  onClose: () => void;
}

export function ProfileModal({ profile, isMe, onClose }: ProfileModalProps) {
  if (!profile) return null;

  const ownedIds = profile.ownedOutfitIds || DEFAULT_OWNED_OUTFITS;
  const equippedIds = profile.equippedOutfitIds || DEFAULT_EQUIPPED_OUTFITS;

  // Strictly show ONLY outfits purchased from the shop (price > 0)
  const purchasedOutfits = OUTFIT_SHOP_ITEMS.filter(
    (item) => item.price > 0 && ownedIds.includes(item.id)
  );

  const handleEquip = async (itemId: string) => {
    if (!isMe) return;
    retroAudio.playButtonClick();
    await equipOutfitItem(profile, itemId);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${profile.handle}'s BEEP Profile`}
    >
      <div className="max-w-lg w-full lcd-screen pixel-box p-4 sm:p-5 space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 pb-2 border-b-2 border-[var(--lcd-ink)]">
          <div className="font-pixel-display text-xs flex items-center gap-2 truncate">
            <Shirt className="w-4 h-4 text-[#ff2e93] shrink-0" />
            <span>{isMe ? 'MY BEEP PROFILE' : `${profile.handle.toUpperCase()}'S PROFILE`}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              retroAudio.playButtonClick();
              onClose();
            }}
            aria-label="Close profile"
            className="pixel-btn px-2 py-1 bg-[var(--lcd-surface)] text-[var(--lcd-ink)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Identity + Current Tokens */}
        <div className="lcd-panel p-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <PixelAvatar pixels={profile.avatarPixels} size={64} />
            <div className="min-w-0">
              <div className="font-pixel-display text-xs truncate">{profile.handle}</div>
              <div className="font-pixel-mono text-sm opacity-80 mt-0.5 truncate">
                WEARING: {profile.outfitName.toUpperCase()}
              </div>
            </div>
          </div>

          <div className="px-3 py-2 bg-[var(--lcd-ink)] text-[var(--lcd-bg)] border-2 border-[var(--lcd-ink)] flex items-center gap-2 shrink-0">
            <Coins className="w-4 h-4 text-[#ffd60a]" />
            <div>
              <div className="font-pixel-mono text-[11px] leading-none opacity-80">TOKENS</div>
              <div className="font-pixel-display text-xs text-[#ffd60a]">
                {profile.bpBalance}
              </div>
            </div>
          </div>
        </div>

        {/* Purchased Outfits Only */}
        <div className="space-y-2">
          <div className="font-pixel-display text-[10px] flex items-center justify-between">
            <span>PURCHASED OUTFITS ({purchasedOutfits.length})</span>
          </div>

          {purchasedOutfits.length === 0 ? (
            <div className="lcd-panel p-4 text-center space-y-1">
              <div className="font-pixel-body text-xs font-bold">NO PURCHASED OUTFITS YET</div>
              <p className="font-pixel-mono text-sm opacity-85">
                {isMe
                  ? 'Chat with friends (100 tokens/hr) to unlock outfits from the 500+ token Outfit Shop!'
                  : `${profile.handle} hasn't bought any shop outfits yet.`}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[260px] overflow-y-auto pr-1">
              {purchasedOutfits.map((item) => {
                const wearing = equippedIds.includes(item.id);
                const previewPixels = BASE_BODY_PIXELS.map((baseCol, idx) =>
                  item.pixels[idx] ? item.pixels[idx] : baseCol
                );
                return (
                  <div
                    key={item.id}
                    className={`p-2 border-2 flex items-center gap-2.5 ${
                      wearing
                        ? 'border-[#ff2e93] bg-[#ff2e93]/10'
                        : 'border-[var(--lcd-ink)] bg-[var(--lcd-surface)]'
                    }`}
                  >
                    <PixelAvatar pixels={previewPixels} size={44} />
                    <div className="min-w-0 flex-1">
                      <div className="font-pixel-body text-[11px] font-bold truncate">
                        {item.name}
                      </div>
                      <div className="font-pixel-mono text-xs opacity-80 capitalize">
                        {item.category} · {item.price} TOKENS
                      </div>
                      {wearing ? (
                        <span className="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 bg-[var(--lcd-ink)] text-[var(--lcd-bg)] font-pixel-body text-[9px] font-bold">
                          <Check className="w-2.5 h-2.5" /> WEARING
                        </span>
                      ) : isMe ? (
                        <button
                          type="button"
                          onClick={() => void handleEquip(item.id)}
                          className="pixel-btn mt-1 px-2 py-0.5 bg-[var(--lcd-bg)] text-[var(--lcd-ink)] font-pixel-body text-[9px] font-bold cursor-pointer"
                        >
                          WEAR
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
