import React, { useMemo, useState } from 'react';
import {
  Archive,
  Check,
  CheckSquare,
  Download,
  FolderPlus,
  Heart,
  ImagePlus,
  Play,
  RotateCcw,
  Share2,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore.ts';
import { cn, formatDisplayDate, groupPhotosChronologically } from '../../lib/utils.ts';
import { SafeImage } from '../ui/SafeImage.tsx';
import { ConfirmDialog } from '../ui/Modal.tsx';
import type { GroupMode, PhotoItem } from '../../types/index.ts';

interface PhotoGalleryProps {
  title: string;
  subtitle?: string;
  photos: PhotoItem[];
  loading?: boolean;
  mode?: 'default' | 'archive' | 'trash' | 'search' | 'favorites';
  searchMode?: 'semantic' | 'fallback' | null;
  searchScores?: Record<string, number>;
  availableCategories?: string[];
  availableYears?: string[];
  onToggleFavorite: (photo: PhotoItem) => void;
  onBulkFavorite: (photos: PhotoItem[], value: boolean) => void;
  onBulkArchive: (photos: PhotoItem[], archive: boolean) => void;
  onMoveToTrash: (photos: PhotoItem[]) => void;
  onRestore: (photos: PhotoItem[]) => void;
  onPermanentDelete: (photos: PhotoItem[]) => void;
  onDownload: (photo: PhotoItem) => void;
  onSharePhotos: (photos: PhotoItem[]) => void;
  onClearSearch?: () => void;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
  headerExtra?: React.ReactNode;
}

const PAGE_SIZE = 24;

export const PhotoGallery: React.FC<PhotoGalleryProps> = ({
  title,
  subtitle,
  photos,
  loading = false,
  mode = 'default',
  searchMode = null,
  searchScores,
  availableCategories = [],
  availableYears = [],
  onToggleFavorite,
  onBulkFavorite,
  onBulkArchive,
  onMoveToTrash,
  onRestore,
  onPermanentDelete,
  onDownload,
  onSharePhotos,
  onClearSearch,
  emptyActionLabel,
  onEmptyAction,
  headerExtra,
}) => {
  const groupMode = useAppStore((s) => s.groupMode);
  const setGroupMode = useAppStore((s) => s.setGroupMode);
  const selectedIds = useAppStore((s) => s.selectedPhotoIds);
  const toggleSelect = useAppStore((s) => s.toggleSelectPhoto);
  const selectAll = useAppStore((s) => s.selectAllPhotos);
  const clearSelection = useAppStore((s) => s.clearSelection);
  const setViewerPhotoId = useAppStore((s) => s.setViewerPhotoId);
  const setAlbumPickerPhotoIds = useAppStore((s) => s.setAlbumPickerPhotoIds);
  const searchFilters = useAppStore((s) => s.searchFilters);
  const setSearchFilters = useAppStore((s) => s.setSearchFilters);

  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [confirmDelete, setConfirmDelete] = useState<PhotoItem[] | null>(null);

  const sliced = useMemo(() => photos.slice(0, visibleCount), [photos, visibleCount]);
  const grouped = useMemo(
    () => (mode === 'search' ? [{ key: 'results', label: 'Search results', photos: sliced }] : groupPhotosChronologically(sliced, groupMode)),
    [sliced, groupMode, mode]
  );

  const selectedPhotos = useMemo(
    () => photos.filter((p) => selectedIds.includes(p.id)),
    [photos, selectedIds]
  );
  const hasSelection = selectedPhotos.length > 0;
  const allSelected = photos.length > 0 && selectedPhotos.length === photos.length;

  const groupTabs: Array<{ id: GroupMode; label: string }> = [
    { id: 'day', label: 'Day' },
    { id: 'month', label: 'Month' },
    { id: 'year', label: 'Year' },
  ];

  return (
    <div className="space-y-6 pb-24">
      {/* Header row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
              {title}
            </h1>
            {mode === 'search' && searchMode === 'semantic' && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-primary">
                <Sparkles className="h-3.5 w-3.5" />
                Semantic match
              </span>
            )}
          </div>
          {subtitle && (
            <p className="text-sm text-muted tabular-nums">{subtitle}</p>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {headerExtra}
          {mode !== 'search' && photos.length > 0 && (
            <div className="flex items-center gap-0.5 p-1 rounded-lg bg-surface border border-border/60">
              {groupTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setGroupMode(tab.id)}
                  className={cn(
                    'px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap',
                    groupMode === tab.id
                      ? 'bg-elevated text-foreground shadow-xs'
                      : 'text-muted hover:text-foreground'
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
          {mode === 'search' && onClearSearch && (
            <button
              type="button"
              onClick={onClearSearch}
              className="px-3 py-1.5 rounded-lg border border-border text-xs font-medium text-foreground hover:bg-surface-hover transition-colors whitespace-nowrap"
            >
              Clear search
            </button>
          )}
        </div>
      </div>

      {/* Filter bar in search view */}
      {mode === 'search' && (
        <div className="flex flex-wrap items-center gap-2 pb-2 border-b border-border">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-surface">
            {(['all', 'photo', 'video'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setSearchFilters({ mediaType: t })}
                className={cn(
                  'px-3 py-1 rounded-md text-xs font-medium capitalize transition-colors whitespace-nowrap',
                  searchFilters.mediaType === t
                    ? 'bg-elevated text-foreground shadow-xs'
                    : 'text-muted hover:text-foreground'
                )}
              >
                {t === 'all' ? 'All media' : `${t}s`}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setSearchFilters({ favoritesOnly: !searchFilters.favoritesOnly })}
            className={cn(
              'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap',
              searchFilters.favoritesOnly
                ? 'border-primary bg-primary-soft text-primary'
                : 'border-border text-muted hover:text-foreground hover:bg-surface-hover'
            )}
          >
            <Heart className="h-3.5 w-3.5" fill={searchFilters.favoritesOnly ? 'currentColor' : 'none'} />
            Favorites
          </button>

          {availableCategories.length > 0 && (
            <select
              value={searchFilters.category}
              onChange={(e) => setSearchFilters({ category: e.target.value })}
              className="h-8 px-2.5 rounded-lg border border-border bg-elevated text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
            >
              <option value="">All categories</option>
              {availableCategories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          )}

          {availableYears.length > 0 && (
            <select
              value={searchFilters.dateYear}
              onChange={(e) => setSearchFilters({ dateYear: e.target.value })}
              className="h-8 px-2.5 rounded-lg border border-border bg-elevated text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
            >
              <option value="">All years</option>
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {/* Trash banner */}
      {mode === 'trash' && photos.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-surface border border-border text-sm">
          <p className="text-muted">
            Items in Trash stay here until you restore them or delete them permanently.
          </p>
          <button
            type="button"
            onClick={() => setConfirmDelete(photos)}
            className="text-xs font-medium text-danger hover:underline whitespace-nowrap"
          >
            Empty trash
          </button>
        </div>
      )}

      {/* Multi-select contextual bar */}
      {hasSelection && (
        <div className="sticky top-[72px] z-30 flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-elevated border border-primary/30 shadow-md">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={clearSelection}
              aria-label="Clear selection"
              className="h-8 w-8 rounded-lg flex items-center justify-center text-muted hover:text-foreground hover:bg-surface-hover"
            >
              <X className="h-4 w-4" />
            </button>
            <span className="text-sm font-medium text-foreground tabular-nums">
              {selectedPhotos.length} selected
            </span>
            <button
              type="button"
              onClick={() =>
                allSelected ? clearSelection() : selectAll(photos.map((p) => p.id))
              }
              className="text-xs font-medium text-primary hover:underline whitespace-nowrap"
            >
              {allSelected ? 'Deselect all' : 'Select all'}
            </button>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {mode !== 'trash' ? (
              <>
                <button
                  type="button"
                  onClick={() => onBulkFavorite(selectedPhotos, true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium hover:bg-surface-hover transition-colors whitespace-nowrap"
                >
                  <Heart className="h-3.5 w-3.5" /> Favorite
                </button>
                <button
                  type="button"
                  onClick={() => setAlbumPickerPhotoIds(selectedPhotos.map((p) => p.id))}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium hover:bg-surface-hover transition-colors whitespace-nowrap"
                >
                  <FolderPlus className="h-3.5 w-3.5" /> Add to album
                </button>
                <button
                  type="button"
                  onClick={() => onSharePhotos(selectedPhotos)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium hover:bg-surface-hover transition-colors whitespace-nowrap"
                >
                  <Share2 className="h-3.5 w-3.5" /> Share
                </button>
                <button
                  type="button"
                  onClick={() => onBulkArchive(selectedPhotos, mode !== 'archive')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium hover:bg-surface-hover transition-colors whitespace-nowrap"
                >
                  <Archive className="h-3.5 w-3.5" />
                  {mode === 'archive' ? 'Unarchive' : 'Archive'}
                </button>
                <button
                  type="button"
                  onClick={() => selectedPhotos.forEach((p) => onDownload(p))}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium hover:bg-surface-hover transition-colors whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" /> Download
                </button>
                <button
                  type="button"
                  onClick={() => onMoveToTrash(selectedPhotos)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-danger hover:bg-danger/10 transition-colors whitespace-nowrap"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Trash
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onRestore(selectedPhotos)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-primary hover:bg-primary-soft transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Restore
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(selectedPhotos)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-danger hover:bg-danger/10 transition-colors whitespace-nowrap"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete forever
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Loading skeletons */}
      {loading && (
        <div className="space-y-6">
          <div className="h-5 w-32 bg-surface rounded-md animate-pulse" />
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-2.5">
            {Array.from({ length: 10 }).map((_, i) => (
              <div
                key={i}
                className="aspect-[4/3] rounded-xl bg-surface animate-pulse"
              />
            ))}
          </div>
        </div>
      )}

      {/* Empty state */}
      {!loading && photos.length === 0 && (
        <div className="border border-dashed border-border rounded-2xl py-20 px-6 text-center space-y-3 bg-surface/40">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-surface flex items-center justify-center text-muted">
            <ImagePlus className="h-6 w-6" strokeWidth={1.6} />
          </div>
          <h2 className="font-display text-lg font-semibold text-foreground">
            {mode === 'favorites'
              ? 'No favorites yet'
              : mode === 'archive'
                ? 'Archive is empty'
                : mode === 'trash'
                  ? 'Trash is empty'
                  : mode === 'search'
                    ? 'No matching photos found'
                    : 'Your library is empty'}
          </h2>
          <p className="text-sm text-muted max-w-sm mx-auto">
            {mode === 'favorites'
              ? 'Click the heart icon on any photo to keep your best moments here.'
              : mode === 'archive'
                ? 'Archived photos are tucked away from the main timeline without deleting them.'
                : mode === 'trash'
                  ? 'Deleted photos appear here before they are permanently removed.'
                  : mode === 'search'
                    ? 'Try a broader keyword, clear your filters, or search by subject like mountains or dog.'
                    : 'Upload your first photos or drag and drop files anywhere onto this page.'}
          </p>
          {emptyActionLabel && onEmptyAction && (
            <button
              type="button"
              onClick={onEmptyAction}
              className="mt-2 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-hover transition-colors"
            >
              {emptyActionLabel}
            </button>
          )}
        </div>
      )}

      {/* Chronological photo grid */}
      {!loading && photos.length > 0 && (
        <div className="space-y-8">
          {grouped.map((group) => {
            const groupAllSelected = group.photos.every((p) => selectedIds.includes(p.id));
            return (
              <section key={group.key} className="space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2.5">
                    <h2 className="font-display text-sm font-semibold text-foreground">
                      {group.label}
                    </h2>
                    <span className="text-xs text-subtle tabular-nums">
                      · {group.photos.length}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const ids = group.photos.map((p) => p.id);
                      if (groupAllSelected) {
                        selectAll(selectedIds.filter((id) => !ids.includes(id)));
                      } else {
                        selectAll(Array.from(new Set([...selectedIds, ...ids])));
                      }
                    }}
                    className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-foreground transition-colors"
                  >
                    <CheckSquare className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">
                      {groupAllSelected ? 'Unselect group' : 'Select group'}
                    </span>
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-2.5">
                  {group.photos.map((photo) => {
                    const isSelected = selectedIds.includes(photo.id);
                    const matchScore = searchScores?.[photo.id];
                    return (
                      <article
                        key={photo.id}
                        className={cn(
                          'group relative aspect-[4/3] rounded-xl overflow-hidden bg-surface cursor-pointer transition-all duration-150',
                          isSelected && 'ring-2 ring-primary ring-offset-2 ring-offset-background'
                        )}
                        onClick={() => {
                          if (hasSelection) {
                            toggleSelect(photo.id);
                          } else {
                            setViewerPhotoId(photo.id);
                          }
                        }}
                      >
                        <SafeImage
                          src={photo.thumbnailUrl}
                          alt={photo.title || photo.filename}
                          fallbackLabel={photo.title}
                          rotationDeg={photo.rotationDeg}
                          className={cn(
                            'w-full h-full object-cover',
                            isSelected ? 'scale-[0.95] rounded-lg' : 'group-hover:scale-[1.03]'
                          )}
                        />

                        {/* Subtle bottom gradient scrim on hover */}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/35 opacity-0 group-hover:opacity-100 transition-opacity duration-150 pointer-events-none" />

                        {/* Selection checkbox */}
                        <button
                          type="button"
                          aria-label={isSelected ? 'Deselect photo' : 'Select photo'}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleSelect(photo.id);
                          }}
                          className={cn(
                            'absolute top-2.5 left-2.5 h-6 w-6 rounded-full border-2 flex items-center justify-center transition-all duration-150',
                            isSelected
                              ? 'bg-primary border-primary text-white opacity-100 scale-100'
                              : 'border-white/90 bg-black/25 text-transparent opacity-0 group-hover:opacity-100 hover:bg-black/45'
                          )}
                        >
                          <Check className="h-3.5 w-3.5" strokeWidth={3} />
                        </button>

                        {/* Video play indicator */}
                        {photo.mediaType === 'video' && (
                          <div className="absolute top-2.5 right-2.5 h-7 w-7 rounded-full bg-black/55 text-white flex items-center justify-center backdrop-blur-xs">
                            <Play className="h-3.5 w-3.5 ml-0.5" fill="currentColor" />
                          </div>
                        )}

                        {/* Quick favorite action */}
                        {mode !== 'trash' && photo.mediaType === 'photo' && (
                          <button
                            type="button"
                            aria-label={photo.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleFavorite(photo);
                            }}
                            className={cn(
                              'absolute top-2.5 right-2.5 h-7 w-7 rounded-full flex items-center justify-center transition-all duration-150',
                              photo.isFavorite
                                ? 'bg-black/50 text-white opacity-100'
                                : 'bg-black/35 text-white opacity-0 group-hover:opacity-100 hover:bg-black/55'
                            )}
                          >
                            <Heart
                              className="h-3.5 w-3.5"
                              fill={photo.isFavorite ? 'currentColor' : 'none'}
                            />
                          </button>
                        )}

                        {/* Subtle caption overlay on hover */}
                        <div className="absolute inset-x-0 bottom-0 p-2.5 text-white opacity-0 group-hover:opacity-100 transition-opacity duration-150 pointer-events-none">
                          <p className="text-xs font-medium truncate">
                            {photo.title || photo.filename}
                          </p>
                          <p className="text-[11px] text-white/80 truncate">
                            {photo.location || formatDisplayDate(photo.capturedAt)}
                            {matchScore ? ` · ${Math.round(matchScore * 100)}% match` : ''}
                          </p>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            );
          })}

          {photos.length > visibleCount && (
            <div className="flex justify-center pt-4">
              <button
                type="button"
                onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
                className="px-5 py-2.5 rounded-xl border border-border text-sm font-medium text-foreground hover:bg-surface-hover transition-colors"
              >
                Load more ({photos.length - visibleCount} remaining)
              </button>
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        title="Permanently delete?"
        description={`This will permanently remove ${confirmDelete?.length ?? 0} item${
          (confirmDelete?.length ?? 0) === 1 ? '' : 's'
        }. This action cannot be undone.`}
        confirmLabel="Delete forever"
        destructive
        onConfirm={() => {
          if (confirmDelete) onPermanentDelete(confirmDelete);
          setConfirmDelete(null);
        }}
      />
    </div>
  );
};
