import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileImage, RefreshCw, Upload, X } from 'lucide-react';
import { toast } from 'sonner';
import { auth, authFetch } from '../../lib/firebase.ts';
import { createPhotoDoc } from '../../lib/firestoreApi.ts';
import {
  computeFileSha256,
  formatBytes,
  generateId,
  measureImageDimensions,
} from '../../lib/utils.ts';
import { Modal } from '../ui/Modal.tsx';
import type { PhotoItem } from '../../types/index.ts';

interface UploadModalProps {
  open: boolean;
  onClose: () => void;
  existingPhotos: PhotoItem[];
  isAuthenticated: boolean;
  autoAiTagging: boolean;
  onUploaded: (photo: PhotoItem, signedUrl?: string) => void;
  onPromptSignIn: () => void;
  onOpenGoogleSync?: () => void;
}

interface QueueItem {
  id: string;
  file: File;
  previewUrl: string;
  status: 'queued' | 'uploading' | 'analyzing' | 'done' | 'error' | 'cancelled';
  progress: number;
  error?: string;
  isDuplicate: boolean;
}

const ALLOWED_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'video/mp4',
  'video/webm',
]);
const MAX_SIZE_BYTES = 50 * 1024 * 1024;

export const UploadModal: React.FC<UploadModalProps> = ({
  open,
  onClose,
  existingPhotos,
  isAuthenticated,
  autoAiTagging,
  onUploaded,
  onPromptSignIn,
  onOpenGoogleSync,
}) => {
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const xhrsRef = useRef<Map<string, XMLHttpRequest>>(new Map());

  useEffect(() => {
    if (!open) {
      queue.forEach((q) => {
        if (q.previewUrl) URL.revokeObjectURL(q.previewUrl);
      });
      setQueue([]);
    }
  }, [open]);

  const addFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      const existingHashes = new Set(existingPhotos.map((p) => p.sha256Hash).filter(Boolean));
      const additions: QueueItem[] = [];

      for (const file of files) {
        const mime = file.type.toLowerCase();
        if (mime === 'image/heic' || mime === 'image/heif' || /\.heic$/i.test(file.name)) {
          toast.warning(`${file.name}: HEIC preview isn't supported in all browsers. Convert to JPG or WEBP for full support.`);
          continue;
        }
        if (!ALLOWED_TYPES.has(mime)) {
          toast.error(`${file.name}: Unsupported file format.`);
          continue;
        }
        if (file.size > MAX_SIZE_BYTES) {
          toast.error(`${file.name}: Exceeds 50 MB file limit.`);
          continue;
        }
        const sha = await computeFileSha256(file);
        const isDuplicate = Boolean(sha && existingHashes.has(sha));
        additions.push({
          id: generateId('upl'),
          file,
          previewUrl: file.type.startsWith('image/') ? URL.createObjectURL(file) : '',
          status: 'queued',
          progress: 0,
          isDuplicate,
        });
      }

      if (additions.length > 0) {
        setQueue((prev) => [...prev, ...additions]);
      }
    },
    [existingPhotos]
  );

  const patchItem = (id: string, patch: Partial<QueueItem>) => {
    setQueue((prev) => prev.map((q) => (q.id === id ? { ...q, ...patch } : q)));
  };

  const cancelItem = (id: string) => {
    const xhr = xhrsRef.current.get(id);
    if (xhr) {
      xhr.abort();
      xhrsRef.current.delete(id);
    }
    patchItem(id, { status: 'cancelled', error: 'Cancelled' });
  };

  const removeItem = (id: string) => {
    cancelItem(id);
    setQueue((prev) => {
      const target = prev.find((q) => q.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((q) => q.id !== id);
    });
  };

  const uploadSingle = async (item: QueueItem) => {
    if (!isAuthenticated || !auth.currentUser) {
      onPromptSignIn();
      return;
    }

    patchItem(item.id, { status: 'uploading', progress: 5, error: undefined });
    const dims = await measureImageDimensions(item.file);
    const idToken = await auth.currentUser.getIdToken();

    try {
      const uploadResult = await new Promise<{
        storageKey: string;
        storageUrl: string;
        mimeType: string;
        sizeBytes: number;
        sha256Hash: string;
        originalFilename: string;
      }>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhrsRef.current.set(item.id, xhr);
        xhr.open('POST', '/api/media/upload');
        xhr.setRequestHeader('Authorization', `Bearer ${idToken}`);
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) {
            patchItem(item.id, { progress: Math.round((e.loaded / e.total) * 85) });
          }
        };
        xhr.onload = () => {
          xhrsRef.current.delete(item.id);
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(JSON.parse(xhr.responseText));
          } else {
            try {
              const err = JSON.parse(xhr.responseText) as { error?: string };
              reject(new Error(err.error || 'Upload failed.'));
            } catch {
              reject(new Error('Upload failed.'));
            }
          }
        };
        xhr.onabort = () => {
          xhrsRef.current.delete(item.id);
          reject(new Error('__CANCELLED__'));
        };
        xhr.onerror = () => {
          xhrsRef.current.delete(item.id);
          reject(new Error('Network error while uploading.'));
        };
        const form = new FormData();
        form.append('file', item.file);
        xhr.send(form);
      });

      const photoId = generateId('photo');
      let title = item.file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
      let caption = '';
      let category = item.file.type.startsWith('video/') ? 'Videos' : 'Everyday';
      let tags: string[] = [];
      let location = '';

      if (autoAiTagging && item.file.type.startsWith('image/')) {
        patchItem(item.id, { status: 'analyzing', progress: 92 });
        try {
          const aiRes = await authFetch('/api/ai/analyze', {
            method: 'POST',
            body: JSON.stringify({
              photoId,
              filename: uploadResult.originalFilename,
              storageKey: uploadResult.storageKey,
            }),
          });
          if (aiRes.ok) {
            const data = (await aiRes.json()) as {
              metadata?: {
                title: string;
                caption: string;
                category: string;
                tags: string[];
                suggestedLocation: string;
              };
            };
            if (data.metadata) {
              title = data.metadata.title || title;
              caption = data.metadata.caption || '';
              category = data.metadata.category || category;
              tags = data.metadata.tags || [];
              location = data.metadata.suggestedLocation || '';
            }
          }
        } catch {
          // Graceful metadata fallback if AI key isn't set
        }
      }

      const photoDoc: Omit<PhotoItem, 'createdAt' | 'updatedAt'> = {
        id: photoId,
        ownerId: auth.currentUser.uid,
        filename: uploadResult.originalFilename,
        title: title.slice(0, 200),
        mediaType: item.file.type.startsWith('video/') ? 'video' : 'photo',
        mimeType: uploadResult.mimeType,
        storageUrl: `/api/media/${uploadResult.storageKey}`,
        thumbnailUrl: `/api/media/${uploadResult.storageKey}`,
        storageKey: uploadResult.storageKey,
        sizeBytes: uploadResult.sizeBytes,
        width: dims.width,
        height: dims.height,
        sha256Hash: uploadResult.sha256Hash,
        capturedAt: new Date(item.file.lastModified || Date.now()).toISOString(),
        location: location.slice(0, 200),
        category: category.slice(0, 60),
        caption: caption.slice(0, 600),
        tags: tags.slice(0, 25),
        cameraInfo: '',
        exifSummary: '',
        isFavorite: false,
        isArchived: false,
        isTrashed: false,
        trashedAt: '',
        rotationDeg: 0,
      };

      await createPhotoDoc(photoDoc);
      patchItem(item.id, { status: 'done', progress: 100 });
      onUploaded(photoDoc, uploadResult.storageUrl);
    } catch (err) {
      if (err instanceof Error && err.message === '__CANCELLED__') return;
      patchItem(item.id, {
        status: 'error',
        error: err instanceof Error ? err.message : 'Upload failed.',
      });
    }
  };

  const handleUploadAll = async () => {
    if (!isAuthenticated) {
      toast.info('Please sign in with Google to upload photos to your cloud library.');
      onPromptSignIn();
      return;
    }
    const pending = queue.filter((q) => q.status === 'queued' || q.status === 'error');
    if (pending.length === 0) return;
    await Promise.all(pending.map((item) => uploadSingle(item)));
    toast.success('Upload batch finished.');
  };

  const queuedCount = queue.filter((q) => q.status === 'queued' || q.status === 'error').length;
  const activeCount = queue.filter((q) => q.status === 'uploading' || q.status === 'analyzing').length;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Upload photos & videos"
      description="JPG, PNG, WEBP, GIF, MP4, WEBM up to 50 MB each. Duplicate files are flagged automatically."
      size="lg"
    >
      <div className="space-y-5">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            if (e.dataTransfer.files?.length) addFiles(e.dataTransfer.files);
          }}
          onClick={() => inputRef.current?.click()}
          className={`border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-colors ${
            dragging
              ? 'border-primary bg-primary-soft/50'
              : 'border-border hover:border-primary/50 hover:bg-surface/60'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,.heic"
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) addFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <div className="mx-auto h-11 w-11 rounded-xl bg-primary-soft text-primary flex items-center justify-center mb-3">
            <Upload className="h-5 w-5" />
          </div>
          <p className="text-sm font-medium text-foreground">
            Drag and drop files here, or click to browse
          </p>
          <p className="text-xs text-muted mt-1">
            {autoAiTagging
              ? 'Uploaded images are automatically tagged with Gemini AI for semantic search.'
              : 'Automatic AI tagging is paused in Settings.'}
          </p>
        </div>

        {onOpenGoogleSync && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface/60 px-4 py-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground">Photos on your phone?</p>
              <p className="text-xs text-muted">
                Pull backed-up mobile photos directly from Google Photos.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenGoogleSync}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-border bg-elevated text-xs font-medium text-foreground hover:bg-surface-hover transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Sync from Google Photos
            </button>
          </div>
        )}

        {queue.length > 0 && (
          <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
            {queue.map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-3 p-2.5 rounded-xl border border-border bg-surface/50"
              >
                <div className="h-12 w-12 rounded-lg overflow-hidden bg-surface flex items-center justify-center shrink-0">
                  {item.previewUrl ? (
                    <img
                      src={item.previewUrl}
                      alt={item.file.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <FileImage className="h-5 w-5 text-muted" />
                  )}
                </div>

                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-foreground truncate">
                      {item.file.name}
                    </p>
                    <span className="text-[11px] text-muted font-mono tabular-nums shrink-0">
                      {formatBytes(item.file.size)}
                    </span>
                  </div>

                  {item.isDuplicate && item.status === 'queued' && (
                    <p className="text-[11px] text-warning flex items-center gap-1">
                      <AlertTriangle className="h-3 w-3 shrink-0" />
                      Possible duplicate already in your library
                    </p>
                  )}

                  {(item.status === 'uploading' || item.status === 'analyzing') && (
                    <div className="space-y-1">
                      <div className="h-1.5 w-full rounded-full bg-border overflow-hidden">
                        <div
                          className="h-full rounded-full bg-primary transition-all duration-150"
                          style={{ width: `${item.progress}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-primary">
                        {item.status === 'analyzing'
                          ? 'Generating Gemini AI tags...'
                          : `Uploading ${item.progress}%`}
                      </p>
                    </div>
                  )}

                  {item.status === 'done' && (
                    <p className="text-[11px] text-success flex items-center gap-1">
                      <CheckCircle2 className="h-3 w-3" /> Uploaded
                    </p>
                  )}

                  {item.status === 'error' && (
                    <p className="text-[11px] text-danger">{item.error}</p>
                  )}
                  {item.status === 'cancelled' && (
                    <p className="text-[11px] text-muted">Cancelled</p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    item.status === 'uploading' ? cancelItem(item.id) : removeItem(item.id)
                  }
                  aria-label="Remove or cancel"
                  className="h-7 w-7 rounded-lg flex items-center justify-center text-muted hover:text-foreground hover:bg-surface-hover shrink-0"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between gap-3 pt-2 border-t border-border">
          <span className="text-xs text-muted tabular-nums">
            {queue.length} {queue.length === 1 ? 'file' : 'files'} in queue
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-border text-sm font-medium hover:bg-surface-hover"
            >
              Close
            </button>
            <button
              type="button"
              disabled={queuedCount === 0 || activeCount > 0}
              onClick={handleUploadAll}
              className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-hover disabled:opacity-50 whitespace-nowrap"
            >
              {activeCount > 0
                ? 'Uploading...'
                : queuedCount > 0
                  ? `Upload ${queuedCount}`
                  : 'Upload'}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
};
