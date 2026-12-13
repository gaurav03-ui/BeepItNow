import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import { Camera, Copy, Download, QrCode, Upload, UserPlus, VideoOff } from 'lucide-react';
import { addFriendByCode } from '../lib/beepStore';
import { retroAudio } from '../lib/audio';
import type { UserPublic } from '../types';
import { PipTip } from './PipMascot';

interface QrSyncPanelProps {
  myProfile: UserPublic;
  darkMode: boolean;
  onFriendAdded: (friendUid: string, friendProfile: UserPublic | null) => void;
  initialAddCode?: string | null;
}

export function QrSyncPanel({
  myProfile,
  onFriendAdded,
  initialAddCode,
}: QrSyncPanelProps) {
  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const scanCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const handlingScanRef = useRef(false);

  const [codeInput, setCodeInput] = useState(initialAddCode || '');
  const [scanningCamera, setScanningCamera] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?add=${myProfile.friendCode}`
      : `beep://add/${myProfile.friendCode}`;

  // Render crisp high-contrast pixelated QR code (scannable by both phone cameras and jsQR)
  useEffect(() => {
    const canvas = qrCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const qr = QRCode.create(shareUrl, { errorCorrectionLevel: 'M' });
    const size = qr.modules.size;
    const scale = 8;
    const quietZone = 24;
    const framePad = 8;
    const total = size * scale + (quietZone + framePad) * 2;
    canvas.width = total;
    canvas.height = total;

    ctx.imageSmoothingEnabled = false;

    // Hot pink pixel outer frame outside the quiet zone
    ctx.fillStyle = '#FF2E93';
    ctx.fillRect(0, 0, total, total);

    // High-luminance LCD paper quiet zone for rock-solid scanning
    ctx.fillStyle = '#E8F7B2';
    ctx.fillRect(framePad, framePad, total - framePad * 2, total - framePad * 2);

    // Crisp deep black-green pixel modules
    ctx.fillStyle = '#0F380F';
    const offset = framePad + quietZone;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (qr.modules.get(r, c)) {
          ctx.fillRect(offset + c * scale, offset + r * scale, scale, scale);
        }
      }
    }
  }, [shareUrl]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setScanningCamera(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const submitFriendCode = async (raw: string) => {
    if (!raw.trim() || busy) return;
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await addFriendByCode(myProfile.uid, raw);
      retroAudio.playScanSuccess();
      setCodeInput('');
      setStatusMsg(`ADDED ${res.handle.toUpperCase()} TO YOUR CHAT LIST!`);
      onFriendAdded(res.friendUid, res.profile);
    } catch (err) {
      retroAudio.playErrorBuzz();
      setErrorMsg(err instanceof Error ? err.message : 'Could not add friend.');
    } finally {
      setBusy(false);
      handlingScanRef.current = false;
    }
  };

  // Dedicated camera scanning loop once <video> mounts
  useEffect(() => {
    if (!scanningCamera || !streamRef.current) return;
    const video = videoRef.current;
    if (!video) return;

    video.srcObject = streamRef.current;
    void video.play().catch(() => {});

    let rafId = 0;
    const scanFrame = () => {
      if (!streamRef.current || !videoRef.current) return;
      const v = videoRef.current;
      if (v.readyState >= v.HAVE_CURRENT_DATA && v.videoWidth > 0 && v.videoHeight > 0 && !handlingScanRef.current) {
        const canvas = scanCanvasRef.current || document.createElement('canvas');
        canvas.width = v.videoWidth;
        canvas.height = v.videoHeight;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
          const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const decoded = jsQR(imgData.data, imgData.width, imgData.height, {
            inversionAttempts: 'attemptBoth',
          });
          if (decoded?.data) {
            handlingScanRef.current = true;
            stopCamera();
            void submitFriendCode(decoded.data);
            return;
          }
        }
      }
      rafId = requestAnimationFrame(scanFrame);
    };

    rafId = requestAnimationFrame(scanFrame);
    return () => cancelAnimationFrame(rafId);
  }, [scanningCamera]);

  const handleCopyInvite = async () => {
    retroAudio.playButtonClick();
    try {
      await navigator.clipboard.writeText(myProfile.friendCode);
      setStatusMsg(`COPIED FRIEND CODE: ${myProfile.friendCode}`);
    } catch {
      setStatusMsg(`SHARE CODE: ${myProfile.friendCode}`);
    }
  };

  const handleCopyLink = async () => {
    retroAudio.playButtonClick();
    try {
      await navigator.clipboard.writeText(shareUrl);
      setStatusMsg('COPIED INVITE LINK!');
    } catch {
      setStatusMsg(shareUrl);
    }
  };

  const handleDownloadQr = () => {
    const canvas = qrCanvasRef.current;
    if (!canvas) return;
    retroAudio.playButtonClick();
    const link = document.createElement('a');
    link.download = `beep-qr-${myProfile.friendCode}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    setStatusMsg('SAVED PIXEL QR IMAGE!');
  };

  const handleUploadQrImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setStatusMsg(null);

    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      const canvas = scanCanvasRef.current || document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'attemptBoth',
        });
        if (decoded?.data) {
          void submitFriendCode(decoded.data);
        } else {
          retroAudio.playErrorBuzz();
          setErrorMsg('No QR code found in that image. Try a clearer screenshot or paste their BP code.');
        }
      }
      URL.revokeObjectURL(objectUrl);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setErrorMsg('Could not open that image file.');
    };
    img.src = objectUrl;
  };

  const startCameraScanner = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    handlingScanRef.current = false;
    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorMsg('Camera is unavailable here. Upload a QR screenshot or type their Friend Code!');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
      });
      streamRef.current = stream;
      setScanningCamera(true);
    } catch {
      retroAudio.playErrorBuzz();
      setErrorMsg('Camera permission was blocked. Upload their QR image or paste their Friend Code below.');
      setScanningCamera(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: My Pixelated QR Code */}
        <section className="lg:col-span-6 lcd-panel p-4 flex flex-col items-center text-center gap-3">
          <div className="w-full flex items-center justify-between pb-2 border-b-2 border-[var(--lcd-ink)]">
            <h2 className="font-pixel-display text-[11px] flex items-center gap-1.5">
              <QrCode className="w-4 h-4 text-[#ff2e93]" />
              YOUR PIXEL QR
            </h2>
            <span className="font-pixel-mono text-lg font-bold">{myProfile.friendCode}</span>
          </div>

          <canvas
            ref={qrCanvasRef}
            className="border-2 border-[var(--lcd-ink)] max-w-[240px] w-full h-auto"
          />

          <p className="font-pixel-body text-xs opacity-85 max-w-sm">
            LET A FRIEND SCAN THIS QR CODE OR SEND THEM YOUR FRIEND CODE TO CHAT &amp; EARN TOKENS!
          </p>

          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopyInvite()}
              className="pixel-btn px-3 py-2 bg-[var(--lcd-bg)] text-[var(--lcd-ink)] font-pixel-body text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              COPY CODE
            </button>
            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className="pixel-btn px-3 py-2 bg-[var(--lcd-bg)] text-[var(--lcd-ink)] font-pixel-body text-xs font-bold cursor-pointer"
            >
              COPY LINK
            </button>
            <button
              type="button"
              onClick={handleDownloadQr}
              className="pixel-btn px-3 py-2 bg-[#ff2e93] text-white font-pixel-body text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              SAVE QR
            </button>
          </div>
        </section>

        {/* Right: Scan / Upload / Enter Friend QR */}
        <section className="lg:col-span-6 lcd-panel p-4 space-y-4">
          <div className="pb-2 border-b-2 border-[var(--lcd-ink)]">
            <h2 className="font-pixel-display text-[11px]">ADD A FRIEND</h2>
          </div>

          {statusMsg && (
            <div className="p-2.5 bg-[var(--lcd-ink)] text-[var(--lcd-bg)] font-pixel-body text-xs">
              {statusMsg}
            </div>
          )}

          {errorMsg && (
            <div className="p-2.5 bg-[#ff2e93] text-white font-pixel-body text-xs">
              {errorMsg}
            </div>
          )}

          {/* Manual Code Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitFriendCode(codeInput);
            }}
            className="space-y-2"
          >
            <label className="block font-pixel-body text-xs font-bold">
              PASTE FRIEND CODE OR INVITE LINK
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                placeholder="BP-XXXX-XXXX"
                className="flex-1 min-w-0 px-3 py-2 bg-[var(--lcd-bg)] text-[var(--lcd-ink)] border-2 border-[var(--lcd-ink)] font-pixel-mono text-lg uppercase"
              />
              <button
                type="submit"
                disabled={busy || !codeInput.trim()}
                className="pixel-btn px-4 py-2 bg-[#ff2e93] text-white font-pixel-body text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <UserPlus className="w-4 h-4" />
                ADD
              </button>
            </div>
          </form>

          {/* Camera & Image QR Scanner */}
          <div className="space-y-2.5 pt-2 border-t-2 border-[var(--lcd-ink)]">
            <div className="font-pixel-body text-xs font-bold">SCAN PIXEL QR CODE</div>
            <div className="flex flex-wrap gap-2">
              {!scanningCamera ? (
                <button
                  type="button"
                  onClick={() => void startCameraScanner()}
                  className="pixel-btn px-3 py-2 bg-[var(--lcd-bg)] text-[var(--lcd-ink)] font-pixel-body text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Camera className="w-4 h-4 text-[#ff2e93]" />
                  USE CAMERA
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopCamera}
                  className="pixel-btn px-3 py-2 bg-[#ff2e93] text-white font-pixel-body text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <VideoOff className="w-4 h-4" />
                  STOP CAMERA
                </button>
              )}

              <label className="pixel-btn px-3 py-2 bg-[var(--lcd-bg)] text-[var(--lcd-ink)] font-pixel-body text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-4 h-4 text-[#ff2e93]" />
                UPLOAD QR IMAGE
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleUploadQrImage}
                  className="hidden"
                />
              </label>
            </div>

            {scanningCamera && (
              <div className="border-4 border-[#ff2e93] bg-black overflow-hidden">
                <video
                  ref={videoRef}
                  className="w-full max-h-[240px] object-cover"
                  muted
                  playsInline
                />
              </div>
            )}
            <canvas ref={scanCanvasRef} className="hidden" />
          </div>
        </section>
      </div>

      <PipTip
        title="PIP'S QR TIP"
        message="Want to test on one computer? Open BEEP in a second browser profile or share your saved QR image with a friend—as soon as you scan it, they appear right in your Chat list!"
      />
    </div>
  );
}
