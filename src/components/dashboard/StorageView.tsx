import React, { useMemo } from 'react';
import { Cloud, Film, HardDrive, Image, Trash2 } from 'lucide-react';
import { formatBytes, formatDisplayDate } from '../../lib/utils.ts';
import { SafeImage } from '../ui/SafeImage.tsx';
import type { PhotoItem } from '../../types/index.ts';

interface StorageViewProps {
  photos: PhotoItem[];
  usedBytes: number;
  quotaBytes: number;
  onOpenPhoto: (photoId: string) => void;
  onOpenTrash: () => void;
}

export const StorageView: React.FC<StorageViewProps> = ({
  photos,
  usedBytes,
  quotaBytes,
  onOpenPhoto,
  onOpenTrash,
}) => {
  const availableBytes = Math.max(0, quotaBytes - usedBytes);
  const pct = Math.min(100, (usedBytes / Math.max(quotaBytes, 1)) * 100);

  const stats = useMemo(() => {
    const photoCount = photos.filter((p) => p.mediaType === 'photo' && !p.isTrashed).length;
    const videoCount = photos.filter((p) => p.mediaType === 'video' && !p.isTrashed).length;
    const trashBytes = photos
      .filter((p) => p.isTrashed)
      .reduce((sum, p) => sum + (p.sizeBytes || 0), 0);

    const byCategory = new Map<string, { bytes: number; count: number }>();
    for (const p of photos) {
      const cat = p.category || 'Everyday';
      const prev = byCategory.get(cat) ?? { bytes: 0, count: 0 };
      byCategory.set(cat, { bytes: prev.bytes + (p.sizeBytes || 0), count: prev.count + 1 });
    }
    const categories = Array.from(byCategory.entries())
      .map(([name, info]) => ({ name, ...info }))
      .sort((a, b) => b.bytes - a.bytes);

    const largest = [...photos]
      .sort((a, b) => (b.sizeBytes || 0) - (a.sizeBytes || 0))
      .slice(0, 6);

    return { photoCount, videoCount, trashBytes, categories, largest };
  }, [photos]);

  return (
    <div className="space-y-8 pb-16 max-w-5xl">
      <div className="space-y-1">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight">
          Storage
        </h1>
        <p className="text-sm text-muted">
          Track library capacity, media counts, and largest files.
        </p>
      </div>

      {/* Main capacity overview */}
      <div className="rounded-2xl border border-border bg-elevated p-6 space-y-5">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-muted">Used storage</p>
            <p className="font-display text-3xl font-semibold tabular-nums">
              {formatBytes(usedBytes)}{' '}
              <span className="text-base font-normal text-muted">
                of {formatBytes(quotaBytes)}
              </span>
            </p>
          </div>
          <p className="text-sm text-muted tabular-nums">
            {formatBytes(availableBytes)} available
          </p>
        </div>

        <div className="h-3 w-full rounded-full bg-surface overflow-hidden">
          <div
            className="h-full rounded-full bg-primary transition-all duration-300"
            style={{ width: `${Math.max(pct, usedBytes > 0 ? 1.5 : 0)}%` }}
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2 border-t border-border">
          <div className="space-y-1">
            <p className="text-xs text-muted flex items-center gap-1.5">
              <Image className="h-3.5 w-3.5" /> Photos
            </p>
            <p className="font-mono text-lg font-medium tabular-nums">{stats.photoCount}</p>
          </div>
          <div className="space-y-1">
            <p className="text-xs text-muted flex items-center gap-1.5">
              <Film className="h-3.5 w-3.5" /> Videos
            </p>
            <p className="font-mono text-lg font-medium tabular-nums">{stats.videoCount}</p>
          </div>
          <div className="space-y-1">
            <p className="text-xs text-muted flex items-center gap-1.5">
              <Cloud className="h-3.5 w-3.5" /> Total capacity
            </p>
            <p className="font-mono text-lg font-medium tabular-nums">{formatBytes(quotaBytes)}</p>
          </div>
          <button
            type="button"
            onClick={onOpenTrash}
            className="text-left space-y-1 hover:opacity-80 transition-opacity"
          >
            <p className="text-xs text-muted flex items-center gap-1.5">
              <Trash2 className="h-3.5 w-3.5" /> In Trash
            </p>
            <p className="font-mono text-lg font-medium tabular-nums text-primary">
              {formatBytes(stats.trashBytes)}
            </p>
          </button>
        </div>
      </div>

      {/* Category breakdown */}
      <div className="grid md:grid-cols-12 gap-8">
        <section className="md:col-span-5 space-y-4">
          <h2 className="font-display text-base font-semibold">Breakdown by category</h2>
          {stats.categories.length === 0 ? (
            <p className="text-sm text-muted">No files stored yet.</p>
          ) : (
            <div className="space-y-3">
              {stats.categories.map((cat) => {
                const catPct = usedBytes > 0 ? (cat.bytes / usedBytes) * 100 : 0;
                return (
                  <div key={cat.name} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-foreground">
                        {cat.name}{' '}
                        <span className="text-subtle font-normal tabular-nums">
                          · {cat.count}
                        </span>
                      </span>
                      <span className="font-mono text-muted tabular-nums">
                        {formatBytes(cat.bytes)}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-surface overflow-hidden">
                      <div
                        className="h-full rounded-full bg-primary/80"
                        style={{ width: `${Math.max(catPct, 2)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Largest files */}
        <section className="md:col-span-7 space-y-4">
          <h2 className="font-display text-base font-semibold flex items-center gap-2">
            <HardDrive className="h-4 w-4 text-muted" /> Largest files
          </h2>
          {stats.largest.length === 0 ? (
            <p className="text-sm text-muted">Upload files to review storage usage.</p>
          ) : (
            <div className="divide-y divide-border border border-border rounded-2xl bg-elevated overflow-hidden">
              {stats.largest.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onOpenPhoto(p.id)}
                  className="w-full px-4 py-3 flex items-center justify-between gap-4 hover:bg-surface-hover transition-colors text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-10 w-14 rounded-lg overflow-hidden bg-surface shrink-0">
                      <SafeImage src={p.thumbnailUrl} alt={p.title} className="w-full h-full object-cover" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{p.filename}</p>
                      <p className="text-xs text-muted tabular-nums">
                        {p.width}×{p.height} · {formatDisplayDate(p.capturedAt)}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-xs font-medium text-foreground tabular-nums shrink-0">
                    {formatBytes(p.sizeBytes)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
