import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, X } from 'lucide-react';
import { formatDisplayDate } from '../../lib/utils.ts';
import { SafeImage } from '../ui/SafeImage.tsx';
import type { MemoryCollection } from '../../types/index.ts';

interface SlideshowModalProps {
  memory: MemoryCollection | null;
  onClose: () => void;
}

export const SlideshowModal: React.FC<SlideshowModalProps> = ({ memory, onClose }) => {
  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    setIdx(0);
    setPlaying(true);
  }, [memory?.id]);

  useEffect(() => {
    if (!memory || !playing || memory.photos.length <= 1) return;
    const timer = window.setInterval(() => {
      setIdx((i) => (i + 1) % memory.photos.length);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [memory, playing]);

  useEffect(() => {
    if (!memory) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === ' ') {
        e.preventDefault();
        setPlaying((p) => !p);
      } else if (e.key === 'ArrowRight') {
        setIdx((i) => (i + 1) % memory.photos.length);
      } else if (e.key === 'ArrowLeft') {
        setIdx((i) => (i - 1 + memory.photos.length) % memory.photos.length);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [memory, onClose]);

  if (!memory || memory.photos.length === 0) return null;
  const current = memory.photos[idx] ?? memory.photos[0];

  return (
    <div
      className="fixed inset-0 z-50 bg-black text-white flex flex-col justify-between p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={memory.title}
    >
      {/* Top progress bars */}
      <div className="space-y-4 relative z-20">
        <div className="flex items-center gap-1.5 max-w-4xl mx-auto">
          {memory.photos.map((p, i) => (
            <div key={p.id} className="h-1 flex-1 rounded-full bg-white/25 overflow-hidden">
              <div
                className="h-full bg-white transition-all duration-300"
                style={{ width: i <= idx ? '100%' : '0%' }}
              />
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between max-w-5xl mx-auto">
          <div>
            <p className="font-serif text-xl sm:text-2xl font-medium">{memory.title}</p>
            <p className="text-xs text-white/75">{memory.subtitle}</p>
          </div>
          <div className="flex items-center gap-2">
            {memory.photos.length > 1 && (
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                aria-label={playing ? 'Pause slideshow' : 'Play slideshow'}
                className="h-9 w-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center"
              >
                {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close slideshow"
              className="h-9 w-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      </div>

      {/* Main frame */}
      <div className="flex-1 flex items-center justify-center my-4 min-h-0 relative">
        <SafeImage
          src={current.storageUrl}
          alt={current.title}
          loading="eager"
          className="max-h-full max-w-full object-contain rounded-xl"
        />
        {memory.photos.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => setIdx((i) => (i - 1 + memory.photos.length) % memory.photos.length)}
              aria-label="Previous slide"
              className="absolute left-2 sm:left-6 top-1/2 -translate-y-1/2 h-11 w-11 rounded-full bg-black/50 hover:bg-black/75 flex items-center justify-center"
            >
              <ChevronLeft className="h-6 w-6" />
            </button>
            <button
              type="button"
              onClick={() => setIdx((i) => (i + 1) % memory.photos.length)}
              aria-label="Next slide"
              className="absolute right-2 sm:right-6 top-1/2 -translate-y-1/2 h-11 w-11 rounded-full bg-black/50 hover:bg-black/75 flex items-center justify-center"
            >
              <ChevronRight className="h-6 w-6" />
            </button>
          </>
        )}
      </div>

      {/* Caption footer */}
      <div className="text-center space-y-1 max-w-2xl mx-auto">
        <p className="text-sm font-medium">{current.title}</p>
        <p className="text-xs text-white/70">
          {current.location ? `${current.location} · ` : ''}
          {formatDisplayDate(current.capturedAt)}
        </p>
      </div>
    </div>
  );
};
