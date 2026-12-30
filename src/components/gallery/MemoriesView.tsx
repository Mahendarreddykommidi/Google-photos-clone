import React from 'react';
import { Play, Sparkles } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore.ts';
import { SafeImage } from '../ui/SafeImage.tsx';
import type { MemoryCollection } from '../../types/index.ts';

interface MemoriesViewProps {
  memories: MemoryCollection[];
  onUploadClick: () => void;
}

export const MemoriesView: React.FC<MemoriesViewProps> = ({ memories, onUploadClick }) => {
  const setSlideshowMemory = useAppStore((s) => s.setSlideshowMemory);

  return (
    <div className="space-y-8 pb-16">
      <div className="space-y-1">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight">
          Memories
        </h1>
        <p className="text-sm text-muted">
          Rediscover past years, seasonal stories, and your favorite highlights.
        </p>
      </div>

      {memories.length === 0 ? (
        <div className="border border-dashed border-border rounded-2xl py-20 px-6 text-center space-y-3 bg-surface/40">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-surface flex items-center justify-center text-muted">
            <Sparkles className="h-6 w-6" />
          </div>
          <h2 className="font-display text-lg font-semibold">No memories yet</h2>
          <p className="text-sm text-muted max-w-sm mx-auto">
            Upload photos across dates or mark favorites to generate story collections automatically.
          </p>
          <button
            type="button"
            onClick={onUploadClick}
            className="mt-2 px-4 py-2.5 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-hover transition-colors"
          >
            Upload photos
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {memories.map((memory, idx) => (
            <button
              key={memory.id}
              type="button"
              onClick={() => setSlideshowMemory(memory)}
              className={`group relative rounded-2xl overflow-hidden text-left bg-surface border border-border/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                idx === 0 ? 'md:col-span-2 aspect-[16/9] md:aspect-[21/9]' : 'aspect-[4/3]'
              }`}
            >
              <SafeImage
                src={memory.coverUrl}
                alt={memory.title}
                loading="eager"
                className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
              <div className="absolute inset-0 p-6 flex flex-col justify-between text-white">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-white/85">
                    {memory.badge}
                  </span>
                  <span className="h-9 w-9 rounded-full bg-white/20 backdrop-blur-xs flex items-center justify-center group-hover:bg-white/30 transition-colors">
                    <Play className="h-4 w-4 ml-0.5" fill="currentColor" />
                  </span>
                </div>
                <div className="space-y-1">
                  <h2
                    className={`font-serif font-medium tracking-tight leading-tight ${
                      idx === 0 ? 'text-3xl sm:text-4xl' : 'text-2xl'
                    }`}
                  >
                    {memory.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-white/85">
                    {memory.subtitle}
                    <span aria-hidden="true"> · </span>
                    <span className="tabular-nums">
                      {memory.photos.length} {memory.photos.length === 1 ? 'frame' : 'frames'}
                    </span>
                  </p>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Quick strip previews below */}
      {memories.length > 0 && (
        <section className="space-y-4 pt-4 border-t border-border">
          <h2 className="font-display text-base font-semibold">Featured moments</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5">
            {memories
              .flatMap((m) => m.photos)
              .filter((p, i, arr) => arr.findIndex((x) => x.id === p.id) === i)
              .slice(0, 6)
              .map((photo) => (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() =>
                    setSlideshowMemory({
                      id: 'quick_' + photo.id,
                      title: photo.title,
                      subtitle: photo.location || 'Featured moment',
                      badge: photo.category,
                      coverUrl: photo.thumbnailUrl,
                      photos: [photo],
                    })
                  }
                  className="group relative aspect-square rounded-xl overflow-hidden bg-surface"
                >
                  <SafeImage
                    src={photo.thumbnailUrl}
                    alt={photo.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                  />
                </button>
              ))}
          </div>
        </section>
      )}
    </div>
  );
};
