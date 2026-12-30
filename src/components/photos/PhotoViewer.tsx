import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Heart,
  Info,
  Maximize2,
  Minimize2,
  RotateCw,
  Share2,
  Sparkles,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { toast } from 'sonner';
import { authFetch } from '../../lib/firebase.ts';
import { cn, formatBytes, formatFullDateTime, safeUrl } from '../../lib/utils.ts';
import { SafeImage } from '../ui/SafeImage.tsx';
import type { PhotoItem } from '../../types/index.ts';

interface PhotoViewerProps {
  photos: PhotoItem[];
  activePhotoId: string | null;
  onClose: () => void;
  onSelectPhoto: (id: string) => void;
  onToggleFavorite: (photo: PhotoItem) => void;
  onRotate: (photo: PhotoItem) => void;
  onDownload: (photo: PhotoItem) => void;
  onShare: (photo: PhotoItem) => void;
  onDelete: (photo: PhotoItem) => void;
  onUpdateDetails: (
    photoId: string,
    fields: Partial<Pick<PhotoItem, 'title' | 'location' | 'category' | 'caption' | 'tags'>>
  ) => Promise<void>;
  isAuthenticated: boolean;
}

export const PhotoViewer: React.FC<PhotoViewerProps> = ({
  photos,
  activePhotoId,
  onClose,
  onSelectPhoto,
  onToggleFavorite,
  onRotate,
  onDownload,
  onShare,
  onDelete,
  onUpdateDetails,
  isAuthenticated,
}) => {
  const index = photos.findIndex((p) => p.id === activePhotoId);
  const photo = index >= 0 ? photos[index] : null;

  const [zoom, setZoom] = useState(1);
  const [infoOpen, setInfoOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setZoom(1);
    if (photo) {
      setEditTitle(photo.title || '');
      setEditLocation(photo.location || '');
    }
  }, [photo?.id]);

  const goPrev = () => {
    if (index > 0) onSelectPhoto(photos[index - 1].id);
  };
  const goNext = () => {
    if (index >= 0 && index < photos.length - 1) onSelectPhoto(photos[index + 1].id);
  };

  const toggleFullscreen = async () => {
    if (!containerRef.current) return;
    try {
      if (!document.fullscreenElement) {
        await containerRef.current.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // ignore unsupported fullscreen API errors
    }
  };

  useEffect(() => {
    if (!photo) return;
    const handleKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft') goPrev();
      else if (e.key === 'ArrowRight') goNext();
      else if (e.key.toLowerCase() === 'f') onToggleFavorite(photo);
      else if (e.key.toLowerCase() === 'r') onRotate(photo);
      else if (e.key.toLowerCase() === 'i') setInfoOpen((v) => !v);
      else if (e.key === '+' || e.key === '=') setZoom((z) => Math.min(3, +(z + 0.25).toFixed(2)));
      else if (e.key === '-') setZoom((z) => Math.max(1, +(z - 0.25).toFixed(2)));
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  });

  if (!photo) return null;

  const handleAnalyze = async () => {
    if (!isAuthenticated) {
      toast.info('Sign in with Google to run live Gemini AI analysis.');
      return;
    }
    setAnalyzing(true);
    try {
      const res = await authFetch('/api/ai/analyze', {
        method: 'POST',
        body: JSON.stringify({
          photoId: photo.id,
          filename: photo.filename,
          storageKey: photo.storageKey || undefined,
          sampleUrl: !photo.storageKey ? photo.storageUrl : undefined,
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || 'Analysis failed.');
      }
      const data = (await res.json()) as {
        skipped?: boolean;
        metadata?: {
          title: string;
          caption: string;
          category: string;
          tags: string[];
          suggestedLocation: string;
        };
      };
      if (data.metadata) {
        await onUpdateDetails(photo.id, {
          title: data.metadata.title,
          caption: data.metadata.caption,
          category: data.metadata.category,
          tags: data.metadata.tags,
          location: photo.location || data.metadata.suggestedLocation,
        });
        toast.success('Updated tags and caption with Gemini AI.');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to analyze photo.');
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-50 bg-black text-white flex flex-col lg:flex-row select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Photo viewer"
    >
      {/* Main Media Area */}
      <div className="relative flex-1 flex flex-col min-w-0 min-h-0">
        {/* Top toolbar */}
        <div className="absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-4 px-4 py-3 bg-gradient-to-b from-black/80 via-black/40 to-transparent">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close viewer"
              className="h-9 w-9 rounded-full flex items-center justify-center hover:bg-white/15 transition-colors shrink-0"
            >
              <X className="h-5 w-5" />
            </button>
            <div className="min-w-0 hidden sm:block">
              <p className="text-sm font-medium truncate">{photo.title || photo.filename}</p>
              <p className="text-[11px] text-white/70 tabular-nums">
                {index + 1} / {photos.length}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(1, +(z - 0.5).toFixed(2)))}
              aria-label="Zoom out"
              disabled={zoom <= 1}
              className="h-9 w-9 rounded-full flex items-center justify-center hover:bg-white/15 disabled:opacity-40 transition-colors"
            >
              <ZoomOut className="h-[18px] w-[18px]" />
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(3, +(z + 0.5).toFixed(2)))}
              aria-label="Zoom in"
              disabled={zoom >= 3}
              className="h-9 w-9 rounded-full flex items-center justify-center hover:bg-white/15 disabled:opacity-40 transition-colors"
            >
              <ZoomIn className="h-[18px] w-[18px]" />
            </button>
            <button
              type="button"
              onClick={() => onRotate(photo)}
              aria-label="Rotate image 90 degrees"
              className="h-9 w-9 rounded-full flex items-center justify-center hover:bg-white/15 transition-colors"
            >
              <RotateCw className="h-[18px] w-[18px]" />
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label="Toggle full screen"
              className="hidden sm:flex h-9 w-9 rounded-full items-center justify-center hover:bg-white/15 transition-colors"
            >
              {isFullscreen ? (
                <Minimize2 className="h-[18px] w-[18px]" />
              ) : (
                <Maximize2 className="h-[18px] w-[18px]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => onShare(photo)}
              aria-label="Share photo"
              className="h-9 w-9 rounded-full flex items-center justify-center hover:bg-white/15 transition-colors"
            >
              <Share2 className="h-[18px] w-[18px]" />
            </button>
            <button
              type="button"
              onClick={() => onDownload(photo)}
              aria-label="Download photo"
              className="h-9 w-9 rounded-full flex items-center justify-center hover:bg-white/15 transition-colors"
            >
              <Download className="h-[18px] w-[18px]" />
            </button>
            <button
              type="button"
              onClick={() => onToggleFavorite(photo)}
              aria-label={photo.isFavorite ? 'Remove favorite' : 'Favorite photo'}
              className="h-9 w-9 rounded-full flex items-center justify-center hover:bg-white/15 transition-colors"
            >
              <Heart
                className="h-[18px] w-[18px]"
                fill={photo.isFavorite ? '#60a5fa' : 'none'}
                color={photo.isFavorite ? '#60a5fa' : 'currentColor'}
              />
            </button>
            <button
              type="button"
              onClick={() => setInfoOpen((v) => !v)}
              aria-label="Photo details"
              className={cn(
                'h-9 w-9 rounded-full flex items-center justify-center transition-colors',
                infoOpen ? 'bg-white/25 text-white' : 'hover:bg-white/15'
              )}
            >
              <Info className="h-[18px] w-[18px]" />
            </button>
            <button
              type="button"
              onClick={() => {
                onDelete(photo);
                if (photos.length <= 1) onClose();
                else if (index < photos.length - 1) goNext();
                else goPrev();
              }}
              aria-label="Move to trash"
              className="h-9 w-9 rounded-full flex items-center justify-center hover:bg-danger/40 transition-colors"
            >
              <Trash2 className="h-[18px] w-[18px]" />
            </button>
          </div>
        </div>

        {/* Media canvas */}
        <div
          className="flex-1 flex items-center justify-center p-4 sm:p-10 overflow-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget && zoom === 1) onClose();
          }}
        >
          {photo.mediaType === 'video' ? (
            <video
              src={safeUrl(photo.storageUrl)}
              controls
              autoPlay
              className="max-h-full max-w-full rounded-lg outline-none"
            />
          ) : (
            <div
              className="transition-transform duration-200 ease-out"
              style={{
                transform: `scale(${zoom}) rotate(${photo.rotationDeg || 0}deg)`,
              }}
            >
              <SafeImage
                src={photo.storageUrl}
                alt={photo.title || photo.filename}
                loading="eager"
                className="max-h-[84vh] max-w-[92vw] object-contain"
              />
            </div>
          )}
        </div>

        {/* Previous / Next arrows */}
        {index > 0 && (
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous photo"
            className="absolute left-3 top-1/2 -translate-y-1/2 h-11 w-11 rounded-full bg-black/45 hover:bg-black/75 flex items-center justify-center transition-colors backdrop-blur-xs"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
        )}
        {index < photos.length - 1 && (
          <button
            type="button"
            onClick={goNext}
            aria-label="Next photo"
            className="absolute right-3 top-1/2 -translate-y-1/2 h-11 w-11 rounded-full bg-black/45 hover:bg-black/75 flex items-center justify-center transition-colors backdrop-blur-xs"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        )}
      </div>

      {/* Details drawer */}
      {infoOpen && (
        <aside className="w-full lg:w-[340px] bg-elevated text-foreground border-t lg:border-t-0 lg:border-l border-border p-5 overflow-y-auto space-y-5 max-h-[45vh] lg:max-h-screen shrink-0 select-text">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold">Details</h2>
            <button
              type="button"
              onClick={() => setInfoOpen(false)}
              aria-label="Close details"
              className="h-8 w-8 rounded-lg flex items-center justify-center text-muted hover:text-foreground hover:bg-surface-hover"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              onUpdateDetails(photo.id, {
                title: editTitle.trim(),
                location: editLocation.trim(),
              });
            }}
          >
            <div>
              <label className="block text-[11px] font-medium text-muted mb-1">Title</label>
              <input
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                maxLength={200}
                className="w-full h-9 px-3 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-muted mb-1">Location</label>
              <input
                type="text"
                value={editLocation}
                onChange={(e) => setEditLocation(e.target.value)}
                maxLength={200}
                placeholder="Add a location"
                className="w-full h-9 px-3 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
              />
            </div>
            <button
              type="submit"
              className="w-full h-9 rounded-lg border border-border text-xs font-medium hover:bg-surface-hover transition-colors"
            >
              Save title &amp; location
            </button>
          </form>

          <button
            type="button"
            onClick={handleAnalyze}
            disabled={analyzing}
            className="w-full inline-flex items-center justify-center gap-2 h-9 rounded-lg bg-primary-soft text-primary text-xs font-medium hover:opacity-90 transition-opacity disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {analyzing ? 'Analyzing with Gemini AI...' : 'Refresh Gemini AI tags'}
          </button>

          {photo.caption && (
            <div className="space-y-1">
              <p className="text-[11px] font-medium text-subtle">Description</p>
              <p className="text-xs text-foreground leading-relaxed">{photo.caption}</p>
            </div>
          )}

          {photo.tags.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-medium text-subtle">Search tags</p>
              <p className="text-xs text-muted leading-relaxed">
                {photo.tags.join(' · ')}
              </p>
            </div>
          )}

          <div className="border-t border-border pt-4 space-y-2.5 text-xs">
            <div className="flex justify-between gap-3">
              <span className="text-muted">Filename</span>
              <span className="font-mono text-right truncate max-w-[190px]">{photo.filename}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted">Date</span>
              <span className="text-right tabular-nums">{formatFullDateTime(photo.capturedAt)}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted">Category</span>
              <span className="text-right">{photo.category || 'Everyday'}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted">Dimensions</span>
              <span className="font-mono tabular-nums">
                {photo.width} × {photo.height}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted">File size</span>
              <span className="font-mono tabular-nums">{formatBytes(photo.sizeBytes)}</span>
            </div>
            {photo.cameraInfo && (
              <div className="flex justify-between gap-3">
                <span className="text-muted">Camera</span>
                <span className="text-right truncate max-w-[190px]">{photo.cameraInfo}</span>
              </div>
            )}
            {photo.exifSummary && (
              <div className="flex justify-between gap-3">
                <span className="text-muted">Exposure</span>
                <span className="font-mono text-right text-[11px]">{photo.exifSummary}</span>
              </div>
            )}
          </div>
        </aside>
      )}
    </div>
  );
};
