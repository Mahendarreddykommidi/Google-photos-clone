import React, { useState } from 'react';
import { BookOpen, Plus } from 'lucide-react';
import { Modal } from '../ui/Modal.tsx';
import { SafeImage } from '../ui/SafeImage.tsx';
import type { AlbumItem } from '../../types/index.ts';

interface AlbumPickerModalProps {
  photoIds: string[];
  albums: AlbumItem[];
  onClose: () => void;
  onAddToAlbum: (album: AlbumItem, photoIds: string[]) => Promise<void>;
  onCreateAndAdd: (title: string, photoIds: string[]) => Promise<void>;
}

export const AlbumPickerModal: React.FC<AlbumPickerModalProps> = ({
  photoIds,
  albums,
  onClose,
  onAddToAlbum,
  onCreateAndAdd,
}) => {
  const [newTitle, setNewTitle] = useState('');
  const [busy, setBusy] = useState(false);

  if (photoIds.length === 0) return null;

  return (
    <Modal
      open={photoIds.length > 0}
      onClose={onClose}
      title={`Add ${photoIds.length} ${photoIds.length === 1 ? 'item' : 'items'} to album`}
      size="sm"
    >
      <div className="space-y-4">
        <form
          className="flex items-center gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!newTitle.trim()) return;
            setBusy(true);
            await onCreateAndAdd(newTitle.trim(), photoIds);
            setNewTitle('');
            setBusy(false);
            onClose();
          }}
        >
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            maxLength={120}
            placeholder="New album name..."
            className="flex-1 h-9 px-3 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
          />
          <button
            type="submit"
            disabled={busy || !newTitle.trim()}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-primary text-white text-xs font-medium hover:bg-primary-hover disabled:opacity-50 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" /> Create
          </button>
        </form>

        <div className="divide-y divide-border border border-border rounded-xl overflow-hidden max-h-64 overflow-y-auto">
          {albums.length === 0 ? (
            <div className="p-6 text-center text-xs text-muted flex flex-col items-center gap-2">
              <BookOpen className="h-5 w-5 opacity-50" />
              No existing albums yet. Create one above.
            </div>
          ) : (
            albums.map((album) => (
              <button
                key={album.id}
                type="button"
                onClick={async () => {
                  setBusy(true);
                  await onAddToAlbum(album, photoIds);
                  setBusy(false);
                  onClose();
                }}
                className="w-full p-2.5 flex items-center gap-3 hover:bg-surface-hover transition-colors text-left"
              >
                <div className="h-10 w-10 rounded-lg overflow-hidden bg-surface shrink-0">
                  <SafeImage
                    src={album.coverPhotoUrl}
                    alt={album.title}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground truncate">{album.title}</p>
                  <p className="text-xs text-muted tabular-nums">
                    {album.photoCount} {album.photoCount === 1 ? 'item' : 'items'}
                  </p>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </Modal>
  );
};
