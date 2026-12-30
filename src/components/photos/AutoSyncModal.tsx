import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  FolderSync,
  Loader2,
  RefreshCw,
  RotateCcw,
  Square,
  AlertCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { Modal } from '../ui/Modal.tsx';
import { uploadFileDirectly } from '../../lib/autoUpload.ts';
import { cn, generateId } from '../../lib/utils.ts';
import type { PhotoItem } from '../../types/index.ts';
import type { SyncedFolderEntry } from '../../hooks/useFolderAutoSync.ts';

interface FolderWatchState {
  supported: boolean;
  folderName: string | null;
  isWatching: boolean;
  syncingNow: boolean;
  syncedCount: number;
  lastScanAt: string | null;
  recentEntries: SyncedFolderEntry[];
  error: string | null;
  onlyNewFiles: boolean;
  setOnlyNewFiles: (next: boolean) => void;
  startWatching: () => Promise<void>;
  stopWatching: () => void;
  scanNow: () => Promise<void>;
}

interface AutoSyncModalProps {
  open: boolean;
  onClose: () => void;
  existingPhotos: PhotoItem[];
  isAuthenticated: boolean;
  autoAiTagging: boolean;
  folderWatch: FolderWatchState;
  onSynced: (photo: PhotoItem, signedUrl: string) => void;
  onPromptSignIn: () => void;
  onOpenGooglePhotosSync: () => void;
}

interface CaptureFeedItem {
  id: string;
  filename: string;
  previewUrl: string;
  status: 'uploading' | 'analyzing' | 'synced' | 'error' | 'duplicate';
  progress: number;
  error?: string;
}

export const AutoSyncModal: React.FC<AutoSyncModalProps> = ({
  open,
  onClose,
  existingPhotos,
  isAuthenticated,
  autoAiTagging,
  folderWatch,
  onSynced,
  onPromptSignIn,
  onOpenGooglePhotosSync,
}) => {
  const [tab, setTab] = useState<'camera' | 'folder'>('camera');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [flash, setFlash] = useState(false);
  const [captures, setCaptures] = useState<CaptureFeedItem[]>([]);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user' = facingMode) => {
      setCameraError(null);
      stopCamera();
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          'Live camera preview is not supported in this browser. Use "Open device camera" below.'
        );
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: mode }, width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        setCameraActive(true);
      } catch (err) {
        setCameraError(
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Camera permission denied. Allow camera access or use "Open device camera" below.'
            : 'Could not open live camera preview. You can still capture using "Open device camera" below.'
        );
      }
    },
    [facingMode, stopCamera]
  );

  // Clean up camera stream whenever modal closes or tab changes
  useEffect(() => {
    if (!open || tab !== 'camera') {
      stopCamera();
    }
    if (!open) {
      setCaptures((prev) => {
        prev.forEach((c) => {
          if (c.previewUrl) URL.revokeObjectURL(c.previewUrl);
        });
        return [];
      });
      setCameraError(null);
    }
  }, [open, tab, stopCamera]);

  const syncCapturedFile = useCallback(
    async (file: File) => {
      if (!isAuthenticated) {
        toast.info('Sign in with Google to auto-sync captured photos.');
        onPromptSignIn();
        return;
      }

      const id = generateId('cap');
      const previewUrl = file.type.startsWith('image/') ? URL.createObjectURL(file) : '';
      setCaptures((prev) =>
        [
          {
            id,
            filename: file.name,
            previewUrl,
            status: 'uploading' as const,
            progress: 10,
          },
          ...prev,
        ].slice(0, 12)
      );

      const existingHashes = new Set(existingPhotos.map((p) => p.sha256Hash).filter(Boolean));
      try {
        const result = await uploadFileDirectly({
          file,
          existingHashes,
          autoAiTagging,
          sourceLabel: 'Instant Camera Auto-Sync',
          defaultTag: 'camera-capture',
          onProgress: (percent, stage) => {
            setCaptures((prev) =>
              prev.map((c) =>
                c.id === id
                  ? {
                      ...c,
                      progress: percent,
                      status: stage === 'analyzing' ? 'analyzing' : 'uploading',
                    }
                  : c
              )
            );
          },
        });

        if (result.status === 'uploaded') {
          setCaptures((prev) =>
            prev.map((c) => (c.id === id ? { ...c, status: 'synced', progress: 100 } : c))
          );
          onSynced(result.photo, result.signedUrl);
          toast.success(`Synced "${result.photo.title}" directly to your library.`);
        } else if (result.reason === 'duplicate') {
          setCaptures((prev) =>
            prev.map((c) => (c.id === id ? { ...c, status: 'duplicate', progress: 100 } : c))
          );
        } else {
          setCaptures((prev) =>
            prev.map((c) =>
              c.id === id ? { ...c, status: 'error', error: result.message } : c
            )
          );
        }
      } catch (err) {
        setCaptures((prev) =>
          prev.map((c) =>
            c.id === id
              ? {
                  ...c,
                  status: 'error',
                  error: err instanceof Error ? err.message : 'Auto-sync failed.',
                }
              : c
          )
        );
      }
    },
    [isAuthenticated, existingPhotos, autoAiTagging, onSynced, onPromptSignIn]
  );

  const captureSnapshot = () => {
    const video = videoRef.current;
    if (!video || !cameraActive) return;
    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, width, height);

    setFlash(true);
    window.setTimeout(() => setFlash(false), 160);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const stamp = new Date()
          .toISOString()
          .replace(/[:.]/g, '-')
          .slice(0, 19);
        const file = new File([blob], `capture_${stamp}.jpg`, {
          type: 'image/jpeg',
          lastModified: Date.now(),
        });
        syncCapturedFile(file);
      },
      'image/jpeg',
      0.92
    );
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Auto-sync new captures"
      description="Automatically save newly captured photos directly into Lumina Photos."
      size="lg"
    >
      <div className="space-y-5">
        {/* Segmented tabs */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-surface border border-border">
          <button
            type="button"
            onClick={() => setTab('camera')}
            className={cn(
              'flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-sm font-medium transition-colors',
              tab === 'camera'
                ? 'bg-elevated text-foreground shadow-sm border border-border'
                : 'text-muted hover:text-foreground'
            )}
          >
            <Camera className="h-4 w-4" />
            Instant camera
          </button>
          <button
            type="button"
            onClick={() => setTab('folder')}
            className={cn(
              'flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-sm font-medium transition-colors',
              tab === 'folder'
                ? 'bg-elevated text-foreground shadow-sm border border-border'
                : 'text-muted hover:text-foreground'
            )}
          >
            <FolderSync className="h-4 w-4" />
            Watch folder
            {folderWatch.isWatching && (
              <span className="text-[11px] font-semibold text-success">ON</span>
            )}
          </button>
        </div>

        {/* Tab 1: Instant Camera Capture */}
        {tab === 'camera' && (
          <div className="space-y-4">
            <div className="relative aspect-video rounded-2xl overflow-hidden bg-surface border border-border flex items-center justify-center">
              <video
                ref={videoRef}
                playsInline
                muted
                className={cn(
                  'w-full h-full object-cover',
                  !cameraActive && 'hidden'
                )}
              />
              {flash && (
                <div className="absolute inset-0 bg-white/80 pointer-events-none" />
              )}

              {!cameraActive && (
                <div className="p-6 text-center space-y-3 max-w-sm">
                  <div className="mx-auto h-12 w-12 rounded-2xl bg-primary-soft text-primary flex items-center justify-center">
                    <Camera className="h-6 w-6" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-foreground">
                      Capture directly to your library
                    </p>
                    <p className="text-xs text-muted leading-relaxed">
                      Every photo or video you capture here uploads, gets tagged with Gemini AI, and syncs instantly without extra steps.
                    </p>
                  </div>
                  {cameraError && (
                    <p className="text-xs text-danger">{cameraError}</p>
                  )}
                </div>
              )}

              {cameraActive && (
                <div className="absolute bottom-4 inset-x-0 flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      const next = facingMode === 'environment' ? 'user' : 'environment';
                      setFacingMode(next);
                      startCamera(next);
                    }}
                    aria-label="Switch camera"
                    className="h-10 w-10 rounded-full bg-black/60 text-white backdrop-blur flex items-center justify-center hover:bg-black/80 transition-colors"
                  >
                    <RotateCcw className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={captureSnapshot}
                    aria-label="Capture and sync photo"
                    className="h-14 w-14 rounded-full bg-white border-4 border-primary shadow-lg hover:scale-105 active:scale-95 transition-transform"
                  />
                  <button
                    type="button"
                    onClick={stopCamera}
                    aria-label="Stop camera"
                    className="h-10 w-10 rounded-full bg-black/60 text-white backdrop-blur flex items-center justify-center hover:bg-black/80 transition-colors"
                  >
                    <Square className="h-4 w-4 fill-current" />
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <input
                ref={nativeCameraInputRef}
                type="file"
                accept="image/*,video/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  const files = e.target.files;
                  if (files?.length) {
                    Array.from(files).forEach((f) => syncCapturedFile(f));
                  }
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => nativeCameraInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-white text-sm font-medium hover:bg-primary-hover transition-colors whitespace-nowrap"
              >
                <Camera className="h-4 w-4" />
                Open device camera
              </button>
              {!cameraActive && (
                <button
                  type="button"
                  onClick={() => startCamera(facingMode)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-border text-sm font-medium text-foreground hover:bg-surface-hover transition-colors whitespace-nowrap"
                >
                  Start live preview
                </button>
              )}
            </div>

            {captures.length > 0 && (
              <div className="space-y-2 border-t border-border pt-3">
                <p className="text-xs font-medium text-subtle">Captured this session</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                  {captures.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center gap-3 p-2 rounded-xl border border-border bg-surface/50"
                    >
                      <div className="h-11 w-11 rounded-lg overflow-hidden bg-surface shrink-0 flex items-center justify-center">
                        {item.previewUrl ? (
                          <img
                            src={item.previewUrl}
                            alt={item.filename}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Camera className="h-4 w-4 text-muted" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium text-foreground truncate">
                          {item.filename}
                        </p>
                        {item.status === 'uploading' && (
                          <p className="text-[11px] text-primary flex items-center gap-1">
                            <Loader2 className="h-3 w-3 animate-spin" /> Syncing {item.progress}%
                          </p>
                        )}
                        {item.status === 'analyzing' && (
                          <p className="text-[11px] text-primary flex items-center gap-1">
                            <Loader2 className="h-3 w-3 animate-spin" /> Tagging with Gemini AI...
                          </p>
                        )}
                        {item.status === 'synced' && (
                          <p className="text-[11px] text-success flex items-center gap-1">
                            <CheckCircle2 className="h-3 w-3" /> Synced to library
                          </p>
                        )}
                        {item.status === 'duplicate' && (
                          <p className="text-[11px] text-muted">Already in library</p>
                        )}
                        {item.status === 'error' && (
                          <p className="text-[11px] text-danger truncate">{item.error}</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Watched Folder Auto-Sync */}
        {tab === 'folder' && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-border bg-surface/50 p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-foreground">
                    {folderWatch.isWatching
                      ? `Watching “${folderWatch.folderName}”`
                      : 'Watch a folder for newly saved photos'}
                  </p>
                  <p className="text-xs text-muted leading-relaxed max-w-md">
                    Pick a folder on your computer where new phone photos arrive (such as Camera Roll, Downloads, or a cloud-synced folder). Lumina Photos checks every few seconds while this tab stays open and automatically uploads new items.
                  </p>
                </div>

                {folderWatch.isWatching ? (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => folderWatch.scanNow()}
                      disabled={folderWatch.syncingNow}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-border bg-elevated text-xs font-medium hover:bg-surface-hover disabled:opacity-50"
                    >
                      <RefreshCw
                        className={cn('h-3.5 w-3.5', folderWatch.syncingNow && 'animate-spin')}
                      />
                      Scan now
                    </button>
                    <button
                      type="button"
                      onClick={folderWatch.stopWatching}
                      className="px-3.5 py-2 rounded-lg border border-border text-xs font-medium text-danger hover:bg-danger/10"
                    >
                      Stop
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={!folderWatch.supported}
                    onClick={() => {
                      if (!isAuthenticated) {
                        onPromptSignIn();
                        return;
                      }
                      folderWatch.startWatching();
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-white text-sm font-medium hover:bg-primary-hover disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <FolderSync className="h-4 w-4" />
                    Choose folder
                  </button>
                )}
              </div>

              {!folderWatch.isWatching && folderWatch.supported && (
                <label className="flex items-center gap-2.5 text-xs text-muted cursor-pointer select-none pt-1">
                  <input
                    type="checkbox"
                    checked={folderWatch.onlyNewFiles}
                    onChange={(e) => folderWatch.setOnlyNewFiles(e.target.checked)}
                    className="rounded border-border text-primary focus:ring-primary"
                  />
                  Only sync photos added after I start watching (skip older files)
                </label>
              )}

              {!folderWatch.supported && (
                <div className="flex items-start gap-2 text-xs text-warning bg-warning/10 rounded-xl px-3.5 py-2.5">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    Folder auto-sync requires a Chromium desktop browser (Chrome, Edge, or Brave). On mobile, use <strong>Instant camera</strong> or <strong>Google Photos Sync</strong>.
                  </span>
                </div>
              )}

              {folderWatch.error && (
                <p className="text-xs text-danger">{folderWatch.error}</p>
              )}

              {folderWatch.isWatching && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-3 border-t border-border text-xs">
                  <div>
                    <p className="text-subtle">Synced so far</p>
                    <p className="font-mono font-semibold text-foreground tabular-nums mt-0.5">
                      {folderWatch.syncedCount}
                    </p>
                  </div>
                  <div>
                    <p className="text-subtle">Last checked</p>
                    <p className="font-mono font-semibold text-foreground tabular-nums mt-0.5">
                      {folderWatch.lastScanAt || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-subtle">Check interval</p>
                    <p className="font-mono font-semibold text-foreground tabular-nums mt-0.5">
                      Every 4s
                    </p>
                  </div>
                </div>
              )}
            </div>

            {folderWatch.recentEntries.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-subtle">Recently auto-synced</p>
                <div className="divide-y divide-border rounded-xl border border-border overflow-hidden">
                  {folderWatch.recentEntries.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs bg-elevated"
                    >
                      <span className="truncate font-medium text-foreground flex items-center gap-2">
                        <CheckCircle2 className="h-3.5 w-3.5 text-success shrink-0" />
                        {entry.filename}
                      </span>
                      <span className="font-mono text-subtle tabular-nums shrink-0">
                        {entry.syncedAt}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Honest browser boundary note + Google Photos shortcut */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border text-xs text-muted">
          <p className="leading-relaxed max-w-md">
            Web browsers cannot read your phone&apos;s camera roll silently when this site is closed. Keep this tab open for auto-sync, or pull backed-up shots from Google Photos.
          </p>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenGooglePhotosSync();
            }}
            className="text-primary font-medium hover:underline whitespace-nowrap shrink-0"
          >
            Open Google Photos Sync
          </button>
        </div>
      </div>
    </Modal>
  );
};
