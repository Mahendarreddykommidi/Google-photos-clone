import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Globe,
  Image as ImageIcon,
  Lock,
  Pencil,
  Plus,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore.ts';
import { SafeImage } from '../ui/SafeImage.tsx';
import { ConfirmDialog, Modal } from '../ui/Modal.tsx';
import type { AlbumItem, AlbumPhotoLink, PhotoItem, ShareTarget } from '../../types/index.ts';
import { cn } from '../../lib/utils.ts';

interface AlbumsViewProps {
  albums: AlbumItem[];
  links: AlbumPhotoLink[];
  photos: PhotoItem[];
  onCreateAlbum: (title: string, description: string, isPublic: boolean) => Promise<AlbumItem | null>;
  onUpdateAlbum: (
    albumId: string,
    fields: Partial<Pick<AlbumItem, 'title' | 'description' | 'coverPhotoUrl' | 'coverPhotoId' | 'photoCount' | 'isPublic'>>
  ) => Promise<void>;
  onDeleteAlbum: (albumId: string) => Promise<void>;
  onAddPhotos: (album: AlbumItem, photoIds: string[]) => Promise<void>;
  onRemovePhoto: (album: AlbumItem, photoId: string) => Promise<void>;
  onShareAlbum: (target: ShareTarget) => void;
}

export const AlbumsView: React.FC<AlbumsViewProps> = ({
  albums,
  links,
  photos,
  onCreateAlbum,
  onUpdateAlbum,
  onDeleteAlbum,
  onAddPhotos,
  onRemovePhoto,
  onShareAlbum,
}) => {
  const activeAlbumId = useAppStore((s) => s.activeAlbumId);
  const setActiveAlbumId = useAppStore((s) => s.setActiveAlbumId);
  const setViewerPhotoId = useAppStore((s) => s.setViewerPhotoId);

  const [createOpen, setCreateOpen] = useState(false);
  const [editAlbum, setEditAlbum] = useState<AlbumItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AlbumItem | null>(null);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [selectedToAdd, setSelectedToAdd] = useState<string[]>([]);

  const [titleInput, setTitleInput] = useState('');
  const [descInput, setDescInput] = useState('');
  const [publicInput, setPublicInput] = useState(false);

  const activeAlbum = useMemo(
    () => albums.find((a) => a.id === activeAlbumId) ?? null,
    [albums, activeAlbumId]
  );

  const albumPhotosMap = useMemo(() => {
    const map = new Map<string, PhotoItem[]>();
    for (const album of albums) {
      const pids = new Set(links.filter((l) => l.albumId === album.id).map((l) => l.photoId));
      map.set(
        album.id,
        photos.filter((p) => !p.isTrashed && pids.has(p.id))
      );
    }
    return map;
  }, [albums, links, photos]);

  const openCreate = () => {
    setTitleInput('');
    setDescInput('');
    setPublicInput(false);
    setCreateOpen(true);
  };

  const openEdit = (album: AlbumItem) => {
    setTitleInput(album.title);
    setDescInput(album.description);
    setPublicInput(album.isPublic);
    setEditAlbum(album);
  };

  const handleShare = (album: AlbumItem) => {
    const items = albumPhotosMap.get(album.id) ?? [];
    onShareAlbum({
      type: 'album',
      id: album.id,
      title: album.title,
      previewUrls: items.map((p) => p.thumbnailUrl).slice(0, 24),
      storageKeys: items.map((p) => p.storageKey).filter(Boolean),
      previewMeta: `${items.length} ${items.length === 1 ? 'item' : 'items'} · ${album.description || 'Shared album'}`,
    });
  };

  if (activeAlbum) {
    const items = albumPhotosMap.get(activeAlbum.id) ?? [];
    const availableToAdd = photos.filter(
      (p) => !p.isTrashed && !items.some((x) => x.id === p.id)
    );

    return (
      <div className="space-y-6 pb-16">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setActiveAlbumId(null)}
              className="h-9 w-9 rounded-lg flex items-center justify-center text-muted hover:text-foreground hover:bg-surface-hover transition-colors shrink-0"
              aria-label="Back to albums"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-2xl font-semibold tracking-tight truncate">
                {activeAlbum.title}
              </h1>
              <p className="text-xs text-muted flex items-center gap-2">
                <span className="tabular-nums">
                  {items.length} {items.length === 1 ? 'item' : 'items'}
                </span>
                <span aria-hidden="true">·</span>
                <span>{activeAlbum.isPublic ? 'Public album' : 'Private album'}</span>
                {activeAlbum.description && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="truncate max-w-md">{activeAlbum.description}</span>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => {
                setSelectedToAdd([]);
                setAddModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-primary text-white text-xs font-medium hover:bg-primary-hover transition-colors whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" /> Add photos
            </button>
            <button
              type="button"
              onClick={() => handleShare(activeAlbum)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-border text-xs font-medium hover:bg-surface-hover transition-colors whitespace-nowrap"
            >
              <Share2 className="h-3.5 w-3.5" /> Share
            </button>
            <button
              type="button"
              onClick={() => openEdit(activeAlbum)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border text-xs font-medium hover:bg-surface-hover transition-colors whitespace-nowrap"
            >
              <Pencil className="h-3.5 w-3.5" /> Edit
            </button>
            <button
              type="button"
              onClick={() => setDeleteTarget(activeAlbum)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border text-xs font-medium text-danger hover:bg-danger/10 transition-colors whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5" /> Delete
            </button>
          </div>
        </div>

        {items.length === 0 ? (
          <div className="border border-dashed border-border rounded-2xl py-16 text-center space-y-3 bg-surface/40">
            <p className="font-display font-semibold">This album is empty</p>
            <p className="text-sm text-muted">Add photos from your library to organize this collection.</p>
            <button
              type="button"
              onClick={() => {
                setSelectedToAdd([]);
                setAddModalOpen(true);
              }}
              className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-hover transition-colors"
            >
              Add photos
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-2.5">
            {items.map((photo) => {
              const isCover = activeAlbum.coverPhotoId === photo.id;
              return (
                <div
                  key={photo.id}
                  onClick={() => setViewerPhotoId(photo.id)}
                  className="group relative aspect-[4/3] rounded-xl overflow-hidden bg-surface cursor-pointer"
                >
                  <SafeImage
                    src={photo.thumbnailUrl}
                    alt={photo.title}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/35 opacity-0 group-hover:opacity-100 transition-opacity" />
                  <div className="absolute top-2 right-2 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    {!isCover && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onUpdateAlbum(activeAlbum.id, {
                            coverPhotoId: photo.id,
                            coverPhotoUrl: photo.thumbnailUrl,
                          });
                        }}
                        className="px-2 py-1 rounded-md bg-black/60 text-white text-[10px] font-medium hover:bg-black/80"
                      >
                        Set cover
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label="Remove from album"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemovePhoto(activeAlbum, photo.id);
                      }}
                      className="h-6 w-6 rounded-md bg-black/60 text-white flex items-center justify-center hover:bg-danger"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="absolute inset-x-0 bottom-0 p-2.5 text-white opacity-0 group-hover:opacity-100 transition-opacity">
                    <p className="text-xs font-medium truncate">
                      {photo.title}
                      {isCover ? ' · Cover' : ''}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Add Photos Picker Modal */}
        <Modal
          open={addModalOpen}
          onClose={() => setAddModalOpen(false)}
          title={`Add photos to ${activeAlbum.title}`}
          size="lg"
        >
          {availableToAdd.length === 0 ? (
            <p className="text-sm text-muted py-6 text-center">
              All active photos are already in this album.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 max-h-[50vh] overflow-y-auto p-1">
                {availableToAdd.map((p) => {
                  const picked = selectedToAdd.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() =>
                        setSelectedToAdd((prev) =>
                          prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id]
                        )
                      }
                      className={cn(
                        'relative aspect-square rounded-lg overflow-hidden bg-surface transition-all',
                        picked && 'ring-2 ring-primary ring-offset-2 ring-offset-elevated'
                      )}
                    >
                      <SafeImage src={p.thumbnailUrl} alt={p.title} className="w-full h-full object-cover" />
                    </button>
                  );
                })}
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-border text-sm font-medium hover:bg-surface-hover"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={selectedToAdd.length === 0}
                  onClick={async () => {
                    await onAddPhotos(activeAlbum, selectedToAdd);
                    setAddModalOpen(false);
                  }}
                  className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-hover disabled:opacity-50"
                >
                  Add {selectedToAdd.length || ''} photo{selectedToAdd.length === 1 ? '' : 's'}
                </button>
              </div>
            </div>
          )}
        </Modal>

        {/* Edit Modal */}
        <Modal
          open={Boolean(editAlbum)}
          onClose={() => setEditAlbum(null)}
          title="Edit album"
          size="sm"
        >
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!editAlbum || !titleInput.trim()) return;
              await onUpdateAlbum(editAlbum.id, {
                title: titleInput.trim(),
                description: descInput.trim(),
                isPublic: publicInput,
              });
              setEditAlbum(null);
            }}
          >
            <div>
              <label className="block text-xs font-medium text-muted mb-1">Album title</label>
              <input
                type="text"
                required
                maxLength={120}
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1">Description</label>
              <textarea
                rows={3}
                maxLength={500}
                value={descInput}
                onChange={(e) => setDescInput(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 resize-none"
              />
            </div>
            <label className="flex items-center gap-2.5 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={publicInput}
                onChange={(e) => setPublicInput(e.target.checked)}
                className="rounded border-border text-primary focus:ring-primary"
              />
              Allow public sharing link
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditAlbum(null)}
                className="px-4 py-2 rounded-lg border border-border text-sm font-medium hover:bg-surface-hover"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-hover"
              >
                Save changes
              </button>
            </div>
          </form>
        </Modal>

        <ConfirmDialog
          open={Boolean(deleteTarget)}
          onClose={() => setDeleteTarget(null)}
          title="Delete album?"
          description={`"${deleteTarget?.title ?? ''}" will be removed. Photos inside this album stay safe in your library.`}
          confirmLabel="Delete album"
          destructive
          onConfirm={async () => {
            if (!deleteTarget) return;
            await onDeleteAlbum(deleteTarget.id);
            setDeleteTarget(null);
            setActiveAlbumId(null);
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-16">
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight">Albums</h1>
          <p className="text-sm text-muted tabular-nums">
            {albums.length} {albums.length === 1 ? 'collection' : 'collections'}
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-hover transition-colors whitespace-nowrap"
        >
          <Plus className="h-4 w-4" /> Create album
        </button>
      </div>

      {albums.length === 0 ? (
        <div className="border border-dashed border-border rounded-2xl py-20 text-center space-y-3 bg-surface/40">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-surface flex items-center justify-center text-muted">
            <BookOpen className="h-6 w-6" />
          </div>
          <h2 className="font-display text-lg font-semibold">Create your first album</h2>
          <p className="text-sm text-muted max-w-sm mx-auto">
            Group trips, milestones, and shared memories into tidy albums.
          </p>
          <button
            type="button"
            onClick={openCreate}
            className="mt-2 px-4 py-2.5 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-hover"
          >
            New album
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {albums.map((album) => {
            const items = albumPhotosMap.get(album.id) ?? [];
            const cover = album.coverPhotoUrl || items[0]?.thumbnailUrl || '';
            return (
              <div
                key={album.id}
                onClick={() => setActiveAlbumId(album.id)}
                className="group cursor-pointer space-y-2.5"
              >
                <div className="relative aspect-[4/3] rounded-2xl overflow-hidden bg-surface border border-border/60">
                  {cover ? (
                    <SafeImage
                      src={cover}
                      alt={album.title}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-muted gap-1.5">
                      <ImageIcon className="h-7 w-7 opacity-40" />
                      <span className="text-xs">No cover photo</span>
                    </div>
                  )}
                </div>
                <div className="px-0.5 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-foreground truncate">
                      {album.title}
                    </h2>
                    {album.isPublic ? (
                      <Globe className="h-3.5 w-3.5 text-muted shrink-0" />
                    ) : (
                      <Lock className="h-3.5 w-3.5 text-subtle shrink-0" />
                    )}
                  </div>
                  <p className="text-xs text-muted tabular-nums">
                    {items.length} {items.length === 1 ? 'item' : 'items'}
                    <span aria-hidden="true"> · </span>
                    {album.isPublic ? 'Shared' : 'Private'}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Album Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create album"
        size="sm"
      >
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!titleInput.trim()) return;
            await onCreateAlbum(titleInput, descInput, publicInput);
            setCreateOpen(false);
          }}
        >
          <div>
            <label className="block text-xs font-medium text-muted mb-1">Album title</label>
            <input
              type="text"
              required
              autoFocus
              maxLength={120}
              placeholder="Summer Road Trip 2026"
              value={titleInput}
              onChange={(e) => setTitleInput(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1">Description (optional)</label>
            <textarea
              rows={3}
              maxLength={500}
              placeholder="Notes or location details..."
              value={descInput}
              onChange={(e) => setDescInput(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 resize-none"
            />
          </div>
          <label className="flex items-center gap-2.5 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={publicInput}
              onChange={(e) => setPublicInput(e.target.checked)}
              className="rounded border-border text-primary focus:ring-primary"
            />
            Make album shareable by link
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 rounded-lg border border-border text-sm font-medium hover:bg-surface-hover"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-hover"
            >
              Create
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
