import { useEffect, useRef } from 'react';

interface SparkleParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  shape: 'square' | 'plus';
}

const LIGHT_COLORS = ['#FF2E93', '#FF85C0', '#9BBC0F', '#FFD60A', '#0F380F'];
const DARK_COLORS = ['#FF3EA5', '#FF85C0', '#5CFF47', '#FFD60A', '#FFFFFF'];

interface PixelSparklesProps {
  enabled: boolean;
  darkMode: boolean;
}

export function PixelSparkles({ enabled, darkMode }: PixelSparklesProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<SparkleParticle[]>([]);
  const lastSpawnRef = useRef<number>(0);

  useEffect(() => {
    if (!enabled) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const palette = darkMode ? DARK_COLORS : LIGHT_COLORS;

    const handleMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastSpawnRef.current < 24) return;
      lastSpawnRef.current = now;

      const count = 2;
      for (let i = 0; i < count; i++) {
        const snapX = Math.round((e.clientX + (Math.random() - 0.5) * 14) / 3) * 3;
        const snapY = Math.round((e.clientY + (Math.random() - 0.5) * 14) / 3) * 3;
        particlesRef.current.push({
          x: snapX,
          y: snapY,
          vx: (Math.random() - 0.5) * 1.4,
          vy: (Math.random() - 0.8) * 1.6,
          size: Math.random() > 0.5 ? 4 : 3,
          color: palette[Math.floor(Math.random() * palette.length)],
          life: 0,
          maxLife: 20 + Math.floor(Math.random() * 14),
          shape: Math.random() > 0.65 ? 'plus' : 'square',
        });
      }
      if (particlesRef.current.length > 90) {
        particlesRef.current.splice(0, particlesRef.current.length - 90);
      }
    };

    window.addEventListener('pointermove', handleMove, { passive: true });

    let rafId = 0;
    const render = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const list = particlesRef.current;
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i];
        p.life += 1;
        p.x += p.vx;
        p.y += p.vy;
        if (p.life >= p.maxLife) {
          list.splice(i, 1);
          continue;
        }
        const alpha = 1 - p.life / p.maxLife;
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.fillStyle = p.color;
        const px = Math.round(p.x / 2) * 2;
        const py = Math.round(p.y / 2) * 2;
        if (p.shape === 'plus') {
          ctx.fillRect(px - p.size, py, p.size * 3, p.size);
          ctx.fillRect(px, py - p.size, p.size, p.size * 3);
        } else {
          ctx.fillRect(px, py, p.size, p.size);
        }
      }
      ctx.globalAlpha = 1;
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', handleMove);
    };
  }, [enabled, darkMode]);

  if (!enabled) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50"
    />
  );
}
