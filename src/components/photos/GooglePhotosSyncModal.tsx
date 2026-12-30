import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Loader2,
  RefreshCw,
  Smartphone,
  AlertCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  auth,
  authFetch,
  connectGooglePhotosToken,
  getCachedGoogleAccessToken,
} from '../../lib/firebase.ts';
import { createPhotoDoc } from '../../lib/firestoreApi.ts';
import { generateId } from '../../lib/utils.ts';
import { Modal } from '../ui/Modal.tsx';
import type { PhotoItem } from '../../types/index.ts';

interface GooglePhotosSyncModalProps {
  open: boolean;
  onClose: () => void;
  existingPhotos: PhotoItem[];
  isAuthenticated: boolean;
  autoAiTagging: boolean;
  onImported: (photo: PhotoItem, signedUrl: string) => void;
  onOpenDeviceUpload: () => void;
  onOpenAutoSync?: () => void;
}

interface PickedMediaItem {
  id: string;
  createTime?: string;
  type?: 'PHOTO' | 'VIDEO' | string;
  mediaFile?: {
    baseUrl?: string;
    mimeType?: string;
    filename?: string;
    mediaFileMetadata?: {
      width?: number;
      height?: number;
    };
  };
}

type SyncStep = 'idle' | 'connecting' | 'picking' | 'importing' | 'done' | 'error';

export const GooglePhotosSyncModal: React.FC<GooglePhotosSyncModalProps> = ({
  open,
  onClose,
  existingPhotos,
  isAuthenticated,
  autoAiTagging,
  onImported,
  onOpenDeviceUpload,
  onOpenAutoSync,
}) => {
  const [step, setStep] = useState<SyncStep>('idle');
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [pickerUri, setPickerUri] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [progressText, setProgressText] = useState('');
  const [importedCount, setImportedCount] = useState(0);
  const [skippedCount, setSkippedCount] = useState(0);
  const pollTimerRef = useRef<number | null>(null);
  const accessTokenRef = useRef<string | null>(null);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const cleanupSession = useCallback(async (sid: string | null, token: string | null) => {
    if (!sid || !token) return;
    try {
      await authFetch(`/api/google-photos/session/${encodeURIComponent(sid)}`, {
        method: 'DELETE',
        headers: { 'X-Google-Photos-Token': token },
      });
    } catch {
      // ignore cleanup failures
    }
  }, []);

  useEffect(() => {
    if (!open) {
      stopPolling();
      setStep('idle');
      setErrorMsg(null);
      setProgressText('');
      setImportedCount(0);
      setSkippedCount(0);
      if (sessionId && accessTokenRef.current) {
        cleanupSession(sessionId, accessTokenRef.current);
      }
      setSessionId(null);
      setPickerUri(null);
    }
  }, [open, stopPolling, cleanupSession, sessionId]);

  const importPickedItems = useCallback(
    async (sid: string, token: string) => {
      if (!auth.currentUser) return;
      stopPolling();
      setStep('importing');
      setProgressText('Loading your selected photos from Google Photos...');

      try {
        const res = await authFetch(
          `/api/google-photos/session/${encodeURIComponent(sid)}/items`,
          { headers: { 'X-Google-Photos-Token': token } }
        );
        const data = (await res.json()) as {
          mediaItems?: PickedMediaItem[];
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || 'Could not load picked items.');
        }

        const items = data.mediaItems || [];
        if (items.length === 0) {
          setStep('done');
          setImportedCount(0);
          setSkippedCount(0);
          await cleanupSession(sid, token);
          return;
        }

        const existingHashes = new Set(existingPhotos.map((p) => p.sha256Hash).filter(Boolean));
        let added = 0;
        let skipped = 0;

        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          const mf = item.mediaFile;
          if (!mf?.baseUrl) {
            skipped++;
            continue;
          }
          const isVideo = item.type === 'VIDEO' || Boolean(mf.mimeType?.startsWith('video/'));
          const filename = mf.filename || `google_photo_${i + 1}.${isVideo ? 'mp4' : 'jpg'}`;
          setProgressText(`Syncing ${i + 1} of ${items.length}: ${filename}`);

          const importRes = await authFetch('/api/google-photos/import', {
            method: 'POST',
            headers: { 'X-Google-Photos-Token': token },
            body: JSON.stringify({
              baseUrl: mf.baseUrl,
              mimeType: mf.mimeType || (isVideo ? 'video/mp4' : 'image/jpeg'),
              filename,
              isVideo,
            }),
          });
          if (!importRes.ok) {
            skipped++;
            continue;
          }
          const uploaded = (await importRes.json()) as {
            storageKey: string;
            storageUrl: string;
            mimeType: string;
            sizeBytes: number;
            sha256Hash: string;
            originalFilename: string;
          };

          if (existingHashes.has(uploaded.sha256Hash)) {
            skipped++;
            await authFetch(`/api/media/${encodeURIComponent(uploaded.storageKey)}`, {
              method: 'DELETE',
            }).catch(() => undefined);
            continue;
          }
          existingHashes.add(uploaded.sha256Hash);

          const photoId = generateId('photo');
          let title = uploaded.originalFilename.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
          let caption = '';
          let category = isVideo ? 'Videos' : 'Everyday';
          let tags: string[] = ['google-photos'];
          let location = '';

          if (autoAiTagging && !isVideo) {
            try {
              const aiRes = await authFetch('/api/ai/analyze', {
                method: 'POST',
                body: JSON.stringify({
                  photoId,
                  filename: uploaded.originalFilename,
                  storageKey: uploaded.storageKey,
                }),
              });
              if (aiRes.ok) {
                const aiData = (await aiRes.json()) as {
                  metadata?: {
                    title: string;
                    caption: string;
                    category: string;
                    tags: string[];
                    suggestedLocation: string;
                  };
                };
                if (aiData.metadata) {
                  title = aiData.metadata.title || title;
                  caption = aiData.metadata.caption || '';
                  category = aiData.metadata.category || category;
                  tags = Array.from(new Set([...(aiData.metadata.tags || []), 'google-photos'])).slice(0, 25);
                  location = aiData.metadata.suggestedLocation || '';
                }
              }
            } catch {
              // continue with metadata fallback
            }
          }

          const photoDoc: Omit<PhotoItem, 'createdAt' | 'updatedAt'> = {
            id: photoId,
            ownerId: auth.currentUser.uid,
            filename: uploaded.originalFilename,
            title: title.slice(0, 200),
            mediaType: isVideo ? 'video' : 'photo',
            mimeType: uploaded.mimeType,
            storageUrl: `/api/media/${uploaded.storageKey}`,
            thumbnailUrl: `/api/media/${uploaded.storageKey}`,
            storageKey: uploaded.storageKey,
            sizeBytes: uploaded.sizeBytes,
            width: mf.mediaFileMetadata?.width || 1600,
            height: mf.mediaFileMetadata?.height || 1200,
            sha256Hash: uploaded.sha256Hash,
            capturedAt: item.createTime || new Date().toISOString(),
            location: location.slice(0, 200),
            category: category.slice(0, 60),
            caption: caption.slice(0, 600),
            tags,
            cameraInfo: 'Synced from Google Photos',
            exifSummary: '',
            isFavorite: false,
            isArchived: false,
            isTrashed: false,
            trashedAt: '',
            rotationDeg: 0,
          };

          await createPhotoDoc(photoDoc);
          onImported(photoDoc, uploaded.storageUrl);
          added++;
        }

        setImportedCount(added);
        setSkippedCount(skipped);
        setStep('done');
        await cleanupSession(sid, token);
        setSessionId(null);
        setPickerUri(null);
        if (added > 0) {
          toast.success(`Synced ${added} ${added === 1 ? 'item' : 'items'} from Google Photos.`);
        } else if (skipped > 0) {
          toast.info(`All ${skipped} selected item(s) were already in your library.`);
        }
      } catch (err) {
        setStep('error');
        setErrorMsg(err instanceof Error ? err.message : 'Failed to sync selected items.');
      }
    },
    [existingPhotos, autoAiTagging, onImported, stopPolling, cleanupSession]
  );

  const checkSessionOnce = useCallback(
    async (sid: string, token: string) => {
      try {
        const res = await authFetch(
          `/api/google-photos/session/${encodeURIComponent(sid)}`,
          { headers: { 'X-Google-Photos-Token': token } }
        );
        if (!res.ok) return false;
        const data = (await res.json()) as { mediaItemsSet?: boolean };
        if (data.mediaItemsSet) {
          await importPickedItems(sid, token);
          return true;
        }
        return false;
      } catch {
        return false;
      }
    },
    [importPickedItems]
  );

  const startSyncSession = async () => {
    setErrorMsg(null);
    setStep('connecting');
    try {
      let gToken = getCachedGoogleAccessToken();
      if (!gToken) {
        gToken = await connectGooglePhotosToken();
      }
      accessTokenRef.current = gToken;

      const res = await authFetch('/api/google-photos/session', {
        method: 'POST',
        headers: { 'X-Google-Photos-Token': gToken },
      });
      const data = (await res.json()) as {
        id?: string;
        pickerUri?: string;
        error?: string;
      };

      // If cached token didn't carry the Photos scope or expired, re-prompt once
      if (res.status === 401 || res.status === 403) {
        gToken = await connectGooglePhotosToken();
        accessTokenRef.current = gToken;
        const retryRes = await authFetch('/api/google-photos/session', {
          method: 'POST',
          headers: { 'X-Google-Photos-Token': gToken },
        });
        const retryData = (await retryRes.json()) as {
          id?: string;
          pickerUri?: string;
          error?: string;
        };
        if (!retryRes.ok || !retryData.id || !retryData.pickerUri) {
          throw new Error(retryData.error || 'Could not start Google Photos picker.');
        }
        setSessionId(retryData.id);
        setPickerUri(`${retryData.pickerUri}/autoclose`);
        setStep('picking');
        stopPolling();
        pollTimerRef.current = window.setInterval(() => {
          checkSessionOnce(retryData.id!, gToken!);
        }, 3000);
        return;
      }

      if (!res.ok || !data.id || !data.pickerUri) {
        throw new Error(data.error || 'Could not start Google Photos picker.');
      }

      setSessionId(data.id);
      setPickerUri(`${data.pickerUri}/autoclose`);
      setStep('picking');
      stopPolling();
      pollTimerRef.current = window.setInterval(() => {
        checkSessionOnce(data.id!, gToken!);
      }, 3000);
    } catch (err) {
      setStep('error');
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not connect to Google Photos. Please allow pop-ups and try again.'
      );
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Sync with Google Photos"
      description="Pull photos and videos backed up from your mobile device directly into Lumina Photos."
      size="md"
    >
      <div className="space-y-5">
        {step === 'idle' && (
          <div className="space-y-4">
            <p className="text-sm text-muted leading-relaxed">
              Google Photos uses a secure picker so you choose exactly which backed-up mobile photos and videos to sync into Lumina Photos. Duplicates are skipped automatically.
            </p>

            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={startSyncSession}
                disabled={!isAuthenticated}
                className="flex flex-col items-start gap-2.5 p-4 rounded-xl border border-border bg-surface hover:bg-surface-hover transition-colors text-left disabled:opacity-60"
              >
                <div className="h-9 w-9 rounded-lg bg-elevated border border-border flex items-center justify-center">
                  <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden="true">
                    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                  </svg>
                </div>
                <div>
                  <p className="text-sm font-semibold text-foreground">Sync from Google Photos</p>
                  <p className="text-xs text-muted mt-0.5">
                    {isAuthenticated
                      ? 'Pick backed-up mobile photos from your Google account.'
                      : 'Sign in with Google first to connect.'}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenDeviceUpload();
                }}
                className="flex flex-col items-start gap-2.5 p-4 rounded-xl border border-border bg-surface hover:bg-surface-hover transition-colors text-left"
              >
                <div className="h-9 w-9 rounded-lg bg-primary-soft text-primary flex items-center justify-center">
                  <Smartphone className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-foreground">Upload from this device</p>
                  <p className="text-xs text-muted mt-0.5">
                    Select photos or videos directly from your phone camera roll.
                  </p>
                </div>
              </button>
            </div>

            {onOpenAutoSync && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border text-xs">
                <span className="text-muted">Want newly captured photos synced automatically?</span>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAutoSync();
                  }}
                  className="font-medium text-primary hover:underline whitespace-nowrap"
                >
                  Open Instant Camera &amp; Folder Watch
                </button>
              </div>
            )}
          </div>
        )}

        {step === 'connecting' && (
          <div className="py-10 flex flex-col items-center justify-center gap-3 text-center">
            <Loader2 className="h-7 w-7 text-primary animate-spin" />
            <p className="text-sm font-medium text-foreground">Preparing Google Photos session...</p>
            <p className="text-xs text-muted">Complete the Google permission prompt if shown.</p>
          </div>
        )}

        {step === 'picking' && pickerUri && (
          <div className="space-y-4 py-2 text-center">
            <div className="mx-auto h-12 w-12 rounded-2xl bg-primary-soft text-primary flex items-center justify-center">
              <ExternalLink className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <h3 className="font-display text-base font-semibold">Select photos in Google Photos</h3>
              <p className="text-xs text-muted max-w-sm mx-auto leading-relaxed">
                Open Google Photos below, select the mobile photos or videos you want to sync, and tap <strong>Done</strong>. This dialog will detect your selection automatically.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
              <a
                href={pickerUri}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-white text-sm font-medium hover:bg-primary-hover transition-colors"
              >
                Open Google Photos
                <ExternalLink className="h-4 w-4" />
              </a>
              <button
                type="button"
                onClick={() => {
                  if (sessionId && accessTokenRef.current) {
                    checkSessionOnce(sessionId, accessTokenRef.current);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-border text-sm font-medium hover:bg-surface-hover transition-colors"
              >
                <RefreshCw className="h-4 w-4" />
                Check selection
              </button>
            </div>
            <p className="text-[11px] text-subtle flex items-center justify-center gap-1.5 pt-1">
              <Loader2 className="h-3 w-3 animate-spin" />
              Waiting for you to finish selecting...
            </p>
          </div>
        )}

        {step === 'importing' && (
          <div className="py-10 flex flex-col items-center justify-center gap-3 text-center">
            <Loader2 className="h-7 w-7 text-primary animate-spin" />
            <p className="text-sm font-medium text-foreground">Syncing selected media</p>
            <p className="text-xs text-muted">{progressText}</p>
          </div>
        )}

        {step === 'done' && (
          <div className="py-6 flex flex-col items-center justify-center gap-3 text-center">
            <div className="h-12 w-12 rounded-2xl bg-success/10 text-success flex items-center justify-center">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h3 className="font-display text-lg font-semibold">Sync complete</h3>
            <p className="text-sm text-muted tabular-nums">
              {importedCount} {importedCount === 1 ? 'item' : 'items'} added to Lumina Photos
              {skippedCount > 0 ? ` · ${skippedCount} skipped (duplicates or unavailable)` : ''}
            </p>
            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={startSyncSession}
                className="px-4 py-2 rounded-lg border border-border text-sm font-medium hover:bg-surface-hover"
              >
                Sync more
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-hover"
              >
                Done
              </button>
            </div>
          </div>
        )}

        {step === 'error' && (
          <div className="py-6 flex flex-col items-center justify-center gap-3 text-center">
            <div className="h-12 w-12 rounded-2xl bg-danger/10 text-danger flex items-center justify-center">
              <AlertCircle className="h-6 w-6" />
            </div>
            <h3 className="font-display text-base font-semibold">Couldn&apos;t complete sync</h3>
            <p className="text-xs text-muted max-w-sm leading-relaxed">{errorMsg}</p>
            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={startSyncSession}
                className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-hover"
              >
                Try again
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-border text-sm font-medium hover:bg-surface-hover"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
