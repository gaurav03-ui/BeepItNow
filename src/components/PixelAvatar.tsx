interface PixelAvatarProps {
  pixels: string[];
  size?: number;
  className?: string;
}

export function PixelAvatar({ pixels, size = 48, className = '' }: PixelAvatarProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className={`shrink-0 bg-[var(--lcd-surface)] border-2 border-[var(--lcd-ink)] ${className}`}
      aria-label="8-bit pixel avatar"
    >
      {pixels.slice(0, 256).map((color, idx) => {
        if (!color) return null;
        const x = idx % 16;
        const y = Math.floor(idx / 16);
        return <rect key={idx} x={x} y={y} width={1} height={1} fill={color} />;
      })}
    </svg>
  );
}
