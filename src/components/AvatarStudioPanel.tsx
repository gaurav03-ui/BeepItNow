import { useState } from 'react';
import {
  Check,
  Coins,
  Download,
  Eraser,
  FileJson,
  FlipHorizontal2,
  PaintBucket,
  Pencil,
  RotateCcw,
  Save,
  Send,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import {
  buyOutfitItem,
  equipOutfitItem,
  getPairId,
  sendChatMessage,
  updateAvatarOutfit,
} from '../lib/beepStore';
import { retroAudio } from '../lib/audio';
import {
  BASE_BODY_PIXELS,
  DEFAULT_EQUIPPED_OUTFITS,
  DEFAULT_OWNED_OUTFITS,
  OUTFIT_SHOP_ITEMS,
  PIXEL_PALETTE,
} from '../lib/outfits';
import type { OutfitCategory, UserPublic } from '../types';
import { PixelAvatar } from './PixelAvatar';

interface AvatarStudioPanelProps {
  myProfile: UserPublic;
  friends: UserPublic[];
}

type StudioMode = 'shop' | 'paint';
type DrawTool = 'pencil' | 'bucket' | 'eraser';

const CATEGORY_TABS: Array<{ id: 'all' | OutfitCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'tshirt', label: 'T-Shirts' },
  { id: 'shirt', label: 'Shirts' },
  { id: 'jacket', label: 'Jackets' },
  { id: 'jeans', label: 'Jeans' },
  { id: 'shoes', label: 'Shoes' },
  { id: 'accessory', label: 'Accessories' },
];

export function AvatarStudioPanel({ myProfile, friends }: AvatarStudioPanelProps) {
  const [mode, setMode] = useState<StudioMode>('shop');
  const [category, setCategory] = useState<'all' | OutfitCategory>('all');
  const [pixels, setPixels] = useState<string[]>(() => [...myProfile.avatarPixels]);
  const [history, setHistory] = useState<string[][]>([]);
  const [outfitName, setOutfitName] = useState(myProfile.outfitName);
  const [selectedColor, setSelectedColor] = useState<string>('#FF2E93');
  const [tool, setTool] = useState<DrawTool>('pencil');
  const [mirrorX, setMirrorX] = useState(false);
  const [isDrawing, setIsDrawing] = useState(false);
  const [shareFriendUid, setShareFriendUid] = useState<string>(friends[0]?.uid || '');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const ownedIds = myProfile.ownedOutfitIds || DEFAULT_OWNED_OUTFITS;
  const equippedIds = myProfile.equippedOutfitIds || DEFAULT_EQUIPPED_OUTFITS;

  const filteredItems = OUTFIT_SHOP_ITEMS.filter(
    (item) => category === 'all' || item.category === category
  );

  const handleBuy = async (itemId: string) => {
    if (busy) return;
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await buyOutfitItem(myProfile, itemId);
      setPixels(res.nextPixels);
      retroAudio.playTradeFanfare();
      setStatusMsg('BOUGHT & EQUIPPED! LOOKING COZY!');
    } catch (err) {
      retroAudio.playErrorBuzz();
      setErrorMsg(err instanceof Error ? err.message : 'Could not purchase item.');
    } finally {
      setBusy(false);
    }
  };

  const handleEquip = async (itemId: string) => {
    if (busy) return;
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const nextPixels = await equipOutfitItem(myProfile, itemId);
      setPixels(nextPixels);
      retroAudio.playButtonClick();
      setStatusMsg('OUTFIT UPDATED!');
    } finally {
      setBusy(false);
    }
  };

  // Custom Pixel Paint Helpers
  const pushHistory = (snapshot: string[]) => {
    setHistory((prev) => [...prev.slice(-19), snapshot]);
  };

  const applyCell = (idx: number, currentPixels: string[]): string[] => {
    const next = [...currentPixels];
    const paintColor = tool === 'eraser' ? '' : selectedColor;

    if (tool === 'bucket') {
      const target = next[idx];
      if (target === paintColor) return currentPixels;
      const queue = [idx];
      const visited = new Set<number>();
      while (queue.length > 0) {
        const cur = queue.shift()!;
        if (visited.has(cur)) continue;
        visited.add(cur);
        if (next[cur] !== target) continue;
        next[cur] = paintColor;
        const x = cur % 16;
        const y = Math.floor(cur / 16);
        if (x > 0) queue.push(cur - 1);
        if (x < 15) queue.push(cur + 1);
        if (y > 0) queue.push(cur - 16);
        if (y < 15) queue.push(cur + 16);
      }
      return next;
    }

    next[idx] = paintColor;
    if (mirrorX) {
      const x = idx % 16;
      const y = Math.floor(idx / 16);
      next[y * 16 + (15 - x)] = paintColor;
    }
    return next;
  };

  const handlePointerDownCell = (idx: number) => {
    setIsDrawing(true);
    pushHistory([...pixels]);
    const next = applyCell(idx, pixels);
    if (next !== pixels) {
      setPixels(next);
      retroAudio.playPixelPaint();
    }
  };

  const handlePointerEnterCell = (idx: number) => {
    if (!isDrawing || tool === 'bucket') return;
    const next = applyCell(idx, pixels);
    if (next !== pixels) {
      setPixels(next);
    }
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    retroAudio.playButtonClick();
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setPixels(prev);
  };

  const handleSaveCustom = async () => {
    if (busy) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      await updateAvatarOutfit(myProfile.uid, outfitName, pixels);
      retroAudio.playScanSuccess();
      setStatusMsg('CUSTOM OUTFIT SAVED TO YOUR PROFILE!');
    } finally {
      setBusy(false);
    }
  };

  const handleExportNftPng = () => {
    retroAudio.playButtonClick();
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 580;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;

    ctx.fillStyle = '#0F380F';
    ctx.fillRect(0, 0, 480, 580);
    ctx.fillStyle = '#9BBC0F';
    ctx.fillRect(14, 14, 452, 552);
    ctx.fillStyle = '#0F380F';
    ctx.fillRect(24, 24, 432, 532);
    ctx.fillStyle = '#8BAC0F';
    ctx.fillRect(30, 30, 420, 520);

    ctx.fillStyle = '#FF2E93';
    ctx.fillRect(42, 42, 396, 48);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 20px monospace';
    ctx.fillText('BEEP // 8-BIT OUTFIT NFT', 58, 73);

    ctx.fillStyle = '#0F380F';
    ctx.fillRect(72, 108, 336, 336);
    ctx.fillStyle = '#9BBC0F';
    ctx.fillRect(80, 116, 320, 320);

    const scale = 20;
    const activePixels = mode === 'shop' ? myProfile.avatarPixels : pixels;
    for (let i = 0; i < 256; i++) {
      const c = activePixels[i];
      if (!c) continue;
      const x = i % 16;
      const y = Math.floor(i / 16);
      ctx.fillStyle = c;
      ctx.fillRect(80 + x * scale, 116 + y * scale, scale, scale);
    }

    ctx.fillStyle = '#0F380F';
    ctx.font = 'bold 22px monospace';
    ctx.fillText((outfitName || myProfile.outfitName).toUpperCase().slice(0, 24), 48, 482);
    ctx.font = 'bold 16px monospace';
    ctx.fillText(`WEARER: ${myProfile.handle.toUpperCase()}`, 48, 514);

    const link = document.createElement('a');
    link.download = `beep-outfit-${myProfile.handle.toLowerCase().replace(/\s+/g, '-')}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    setStatusMsg('EXPORTED OUTFIT NFT CARD PNG!');
  };

  const handleExportNftJson = () => {
    retroAudio.playButtonClick();
    const activePixels = mode === 'shop' ? myProfile.avatarPixels : pixels;
    const metadata = {
      name: `BEEP Outfit: ${outfitName || myProfile.outfitName}`,
      creator: myProfile.handle,
      pixelMatrix: activePixels,
    };
    const blob = new Blob([JSON.stringify(metadata, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `beep-outfit-nft.json`;
    link.click();
    URL.revokeObjectURL(url);
    setStatusMsg('EXPORTED OUTFIT NFT JSON!');
  };

  const handleShareWithFriend = async () => {
    const targetUid = shareFriendUid || friends[0]?.uid;
    if (!targetUid || busy) return;
    setBusy(true);
    try {
      const { pairId } = getPairId(myProfile.uid, targetUid);
      const activePixels = mode === 'shop' ? myProfile.avatarPixels : pixels;
      await sendChatMessage({
        chatId: pairId,
        senderId: myProfile.uid,
        recipientId: targetUid,
        text: `CHECK OUT MY OUTFIT: ${(outfitName || myProfile.outfitName).toUpperCase()}`,
        burnMode: 'keep',
        kind: 'nft_share',
        nftTitle: (outfitName || myProfile.outfitName).slice(0, 40),
        nftPixels: activePixels,
      });
      retroAudio.playSendChirp();
      setStatusMsg('SHARED OUTFIT IN FRIEND CHAT!');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="space-y-4 select-none"
      onPointerUp={() => setIsDrawing(false)}
      onPointerLeave={() => setIsDrawing(false)}
    >
      {/* Top Bar: Token Balance & Shop / Custom Paint Toggle */}
      <div className="lcd-panel p-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-pixel-display text-[11px]">OUTFIT SHOP &amp; WARDROBE</h2>
          <p className="font-pixel-mono text-base opacity-85 flex items-center gap-1.5">
            <Coins className="w-4 h-4 text-[#ff2e93]" />
            YOU HAVE <strong className="text-[#ff2e93]">{myProfile.bpBalance} TOKENS</strong> · CHAT 1 HR = 100 TOKENS
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              retroAudio.playButtonClick();
              setMode('shop');
            }}
            className={`pixel-btn px-3 py-2 font-pixel-body text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              mode === 'shop'
                ? 'bg-[#ff2e93] text-white'
                : 'bg-[var(--lcd-bg)] text-[var(--lcd-ink)]'
            }`}
          >
            <ShoppingBag className="w-4 h-4" />
            OUTFIT SHOP
          </button>
          <button
            type="button"
            onClick={() => {
              retroAudio.playButtonClick();
              setPixels([...myProfile.avatarPixels]);
              setMode('paint');
            }}
            className={`pixel-btn px-3 py-2 font-pixel-body text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              mode === 'paint'
                ? 'bg-[#ff2e93] text-white'
                : 'bg-[var(--lcd-bg)] text-[var(--lcd-ink)]'
            }`}
          >
            <Pencil className="w-4 h-4" />
            CUSTOM DRAW
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="p-2.5 bg-[var(--lcd-ink)] text-[var(--lcd-bg)] font-pixel-body text-xs flex items-center justify-between">
          <span>{statusMsg}</span>
          <button type="button" onClick={() => setStatusMsg(null)} className="px-2 font-bold cursor-pointer">
            X
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="p-2.5 bg-[#ff2e93] text-white font-pixel-body text-xs flex items-center justify-between">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="px-2 font-bold cursor-pointer">
            X
          </button>
        </div>
      )}

      {mode === 'shop' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left: Shop Categories & Items Grid */}
          <section className="lg:col-span-8 lcd-panel p-3 space-y-3">
            <div className="flex flex-wrap gap-1.5 pb-2 border-b-2 border-[var(--lcd-ink)]">
              {CATEGORY_TABS.map((tab) => {
                const active = category === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      retroAudio.playButtonClick();
                      setCategory(tab.id);
                    }}
                    className={`px-2.5 py-1 border-2 border-[var(--lcd-ink)] font-pixel-body text-[11px] font-bold cursor-pointer ${
                      active
                        ? 'bg-[var(--lcd-ink)] text-[var(--lcd-bg)]'
                        : 'bg-[var(--lcd-bg)] text-[var(--lcd-ink)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[420px] overflow-y-auto pr-1">
              {filteredItems.map((item) => {
                const owned = ownedIds.includes(item.id);
                const wearing = equippedIds.includes(item.id);
                const previewPixels = BASE_BODY_PIXELS.map((baseCol, idx) =>
                  item.pixels[idx] ? item.pixels[idx] : baseCol
                );

                return (
                  <div
                    key={item.id}
                    className={`p-2.5 border-2 flex items-center gap-3 ${
                      wearing
                        ? 'border-[#ff2e93] bg-[#ff2e93]/10'
                        : 'border-[var(--lcd-ink)] bg-[var(--lcd-bg)]'
                    }`}
                  >
                    <PixelAvatar pixels={previewPixels} size={52} />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="font-pixel-body text-xs font-bold truncate">
                        {item.name}
                      </div>
                      <div className="font-pixel-mono text-sm opacity-80 capitalize">
                        {item.category} · {item.price === 0 ? 'FREE' : `${item.price} TOKENS`}
                      </div>
                      <div>
                        {wearing ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[var(--lcd-ink)] text-[var(--lcd-bg)] font-pixel-body text-[10px] font-bold">
                            <Check className="w-3 h-3" /> WEARING
                          </span>
                        ) : owned ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleEquip(item.id)}
                            className="pixel-btn px-2.5 py-1 bg-[var(--lcd-surface)] text-[var(--lcd-ink)] font-pixel-body text-[10px] font-bold cursor-pointer"
                          >
                            WEAR
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleBuy(item.id)}
                            className="pixel-btn px-2.5 py-1 bg-[#ff2e93] text-white font-pixel-body text-[10px] font-bold cursor-pointer"
                          >
                            BUY · {item.price}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Right: Live Equipped Avatar & Share/Export */}
          <section className="lg:col-span-4 lcd-panel p-4 space-y-4">
            <div className="flex flex-col items-center text-center gap-2 p-3 bg-[var(--lcd-bg)] border-2 border-[var(--lcd-ink)]">
              <PixelAvatar pixels={myProfile.avatarPixels} size={112} />
              <div className="font-pixel-body text-xs font-bold">{myProfile.handle}</div>
              <div className="font-pixel-mono text-sm opacity-85">
                WEARING: {myProfile.outfitName.toUpperCase()}
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t-2 border-[var(--lcd-ink)]">
              <div className="font-pixel-display text-[10px]">EXPORT AS NFT CARD</div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleExportNftPng}
                  className="pixel-btn px-2.5 py-2 bg-[var(--lcd-bg)] text-[var(--lcd-ink)] font-pixel-body text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  PNG CARD
                </button>
                <button
                  type="button"
                  onClick={handleExportNftJson}
                  className="pixel-btn px-2.5 py-2 bg-[var(--lcd-bg)] text-[var(--lcd-ink)] font-pixel-body text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <FileJson className="w-3.5 h-3.5" />
                  JSON
                </button>
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t-2 border-[var(--lcd-ink)]">
              <div className="font-pixel-display text-[10px]">SHOW OFF TO A FRIEND</div>
              {friends.length === 0 ? (
                <p className="font-pixel-mono text-sm opacity-75">
                  Add a friend via QR to share your outfit in Chat!
                </p>
              ) : (
                <div className="flex gap-2">
                  <select
                    value={shareFriendUid || friends[0]?.uid || ''}
                    onChange={(e) => setShareFriendUid(e.target.value)}
                    className="flex-1 min-w-0 px-2 py-2 bg-[var(--lcd-bg)] text-[var(--lcd-ink)] border-2 border-[var(--lcd-ink)] font-pixel-body text-xs"
                  >
                    {friends.map((f) => (
                      <option key={f.uid} value={f.uid}>
                        {f.handle}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleShareWithFriend()}
                    className="pixel-btn px-3 py-2 bg-[#ff2e93] text-white font-pixel-body text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5" />
                    SEND
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Custom 16x16 Pixel Editor */}
          <section className="lg:col-span-7 lcd-panel p-4 flex flex-col items-center gap-3">
            <div className="w-full flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'pencil', icon: Pencil, label: 'DRAW' },
                    { id: 'bucket', icon: PaintBucket, label: 'FILL' },
                    { id: 'eraser', icon: Eraser, label: 'ERASE' },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const active = tool === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        retroAudio.playButtonClick();
                        setTool(item.id);
                      }}
                      className={`px-2.5 py-1.5 border-2 border-[var(--lcd-ink)] font-pixel-body text-[10px] font-bold flex items-center gap-1 cursor-pointer ${
                        active
                          ? 'bg-[#ff2e93] text-white'
                          : 'bg-[var(--lcd-bg)] text-[var(--lcd-ink)]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {item.label}
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => {
                    retroAudio.playButtonClick();
                    setMirrorX((v) => !v);
                  }}
                  className={`px-2.5 py-1.5 border-2 border-[var(--lcd-ink)] font-pixel-body text-[10px] font-bold flex items-center gap-1 cursor-pointer ${
                    mirrorX
                      ? 'bg-[var(--lcd-ink)] text-[var(--lcd-bg)]'
                      : 'bg-[var(--lcd-bg)] text-[var(--lcd-ink)]'
                  }`}
                >
                  <FlipHorizontal2 className="w-3.5 h-3.5" />
                  MIRROR
                </button>

                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={history.length === 0}
                  className="px-2.5 py-1.5 border-2 border-[var(--lcd-ink)] bg-[var(--lcd-bg)] text-[var(--lcd-ink)] font-pixel-body text-[10px] font-bold flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  UNDO
                </button>
              </div>
            </div>

            <div
              className="grid grid-cols-16 border-4 border-[var(--lcd-ink)] bg-[var(--lcd-bg)] touch-none"
              style={{ width: 'min(100%, 360px)', aspectRatio: '1 / 1' }}
            >
              {pixels.map((color, idx) => (
                <div
                  key={idx}
                  onPointerDown={() => handlePointerDownCell(idx)}
                  onPointerEnter={() => handlePointerEnterCell(idx)}
                  className="border-[0.5px] border-[var(--lcd-ink)]/20 cursor-crosshair"
                  style={{ backgroundColor: color || 'transparent' }}
                />
              ))}
            </div>

            <div className="w-full">
              <div className="grid grid-cols-8 sm:grid-cols-16 gap-1.5">
                {PIXEL_PALETTE.map((hex, idx) => {
                  const isSelected = selectedColor === hex && tool !== 'eraser';
                  return (
                    <button
                      key={idx}
                      type="button"
                      aria-label={hex ? `Color ${hex}` : 'Transparent'}
                      onClick={() => {
                        retroAudio.playButtonClick();
                        if (!hex) {
                          setTool('eraser');
                        } else {
                          setSelectedColor(hex);
                          if (tool === 'eraser') setTool('pencil');
                        }
                      }}
                      className={`h-7 border-2 cursor-pointer ${
                        isSelected ? 'border-[#ff2e93] scale-110' : 'border-[var(--lcd-ink)]'
                      }`}
                      style={{
                        backgroundColor: hex || 'transparent',
                        backgroundImage: !hex
                          ? 'repeating-linear-gradient(45deg, transparent, transparent 3px, rgba(15,56,15,0.25) 3px, rgba(15,56,15,0.25) 6px)'
                          : undefined,
                      }}
                    />
                  );
                })}
              </div>
            </div>
          </section>

          {/* Right Save & Share Custom Draw */}
          <section className="lg:col-span-5 lcd-panel p-4 space-y-4">
            <div className="space-y-2">
              <label className="block font-pixel-display text-[10px]">CUSTOM OUTFIT NAME</label>
              <input
                type="text"
                value={outfitName}
                onChange={(e) => setOutfitName(e.target.value)}
                maxLength={32}
                className="w-full px-3 py-2 bg-[var(--lcd-bg)] text-[var(--lcd-ink)] border-2 border-[var(--lcd-ink)] font-pixel-body text-xs"
              />
            </div>

            <div className="flex items-center gap-4 p-3 bg-[var(--lcd-bg)] border-2 border-[var(--lcd-ink)]">
              <PixelAvatar pixels={pixels} size={80} />
              <div className="space-y-1">
                <div className="font-pixel-body text-xs font-bold">{outfitName || 'CUSTOM FIT'}</div>
                <div className="font-pixel-mono text-sm text-[#ff2e93] font-bold">
                  CUSTOM PIXEL LOOK
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleSaveCustom()}
              disabled={busy}
              className="pixel-btn w-full px-4 py-2.5 bg-[#ff2e93] text-white font-pixel-body text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              WEAR THIS CUSTOM OUTFIT
            </button>

            <div className="grid grid-cols-2 gap-2 pt-2 border-t-2 border-[var(--lcd-ink)]">
              <button
                type="button"
                onClick={handleExportNftPng}
                className="pixel-btn px-3 py-2 bg-[var(--lcd-bg)] text-[var(--lcd-ink)] font-pixel-body text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                NFT PNG
              </button>
              <button
                type="button"
                onClick={handleExportNftJson}
                className="pixel-btn px-3 py-2 bg-[var(--lcd-bg)] text-[var(--lcd-ink)] font-pixel-body text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                NFT JSON
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
