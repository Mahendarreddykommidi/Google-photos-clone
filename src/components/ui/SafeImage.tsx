import React, { useState } from 'react';
import { ImageOff } from 'lucide-react';
import { cn, safeUrl } from '../../lib/utils.ts';

interface SafeImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
  rotationDeg?: number;
  loading?: 'lazy' | 'eager';
  onClick?: () => void;
}

export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  alt,
  className,
  fallbackLabel,
  rotationDeg = 0,
  loading = 'lazy',
  onClick,
}) => {
  const [failed, setFailed] = useState(false);
  const validSrc = safeUrl(src);

  if (!validSrc || failed) {
    return (
      <div
        onClick={onClick}
        className={cn(
          'flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-surface via-surface-hover to-border/60 text-muted p-4 text-center select-none',
          className
        )}
      >
        <ImageOff className="h-6 w-6 opacity-60" strokeWidth={1.5} />
        <span className="text-xs font-medium line-clamp-2 max-w-[160px]">
          {fallbackLabel || alt || 'Media preview'}
        </span>
      </div>
    );
  }

  return (
    <img
      src={validSrc}
      alt={alt}
      loading={loading}
      referrerPolicy="no-referrer"
      onClick={onClick}
      onError={() => setFailed(true)}
      style={rotationDeg ? { transform: `rotate(${rotationDeg}deg)` } : undefined}
      className={cn('object-cover transition-transform duration-200 ease-out', className)}
    />
  );
};
