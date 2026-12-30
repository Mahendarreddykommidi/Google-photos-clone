import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  AUTO_UPLOAD_ALLOWED_TYPES,
  inferMimeTypeFromFile,
  uploadFileDirectly,
} from '../lib/autoUpload.ts';
import type { PhotoItem } from '../types/index.ts';

interface DirectoryHandleLike {
  name: string;
  values: () => AsyncIterable<FileSystemHandle>;
}

interface UseFolderAutoSyncOptions {
  existingPhotos: PhotoItem[];
  isAuthenticated: boolean;
  autoAiTagging: boolean;
  onSynced: (photo: PhotoItem, signedUrl: string) => void;
}

export interface SyncedFolderEntry {
  id: string;
  filename: string;
  syncedAt: string;
}

const POLL_INTERVAL_MS = 4000;

export function isFolderWatchSupported(): boolean {
  return typeof window !== 'undefined' && 'showDirectoryPicker' in window;
}

export function useFolderAutoSync({
  existingPhotos,
  isAuthenticated,
  autoAiTagging,
  onSynced,
}: UseFolderAutoSyncOptions) {
  const [folderName, setFolderName] = useState<string | null>(null);
  const [isWatching, setIsWatching] = useState(false);
  const [syncingNow, setSyncingNow] = useState(false);
  const [syncedCount, setSyncedCount] = useState(0);
  const [lastScanAt, setLastScanAt] = useState<string | null>(null);
  const [recentEntries, setRecentEntries] = useState<SyncedFolderEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [onlyNewFiles, setOnlyNewFiles] = useState(true);

  const dirHandleRef = useRef<DirectoryHandleLike | null>(null);
  const seenKeysRef = useRef<Set<string>>(new Set());
  const scanningRef = useRef(false);
  const pollTimerRef = useRef<number | null>(null);
  const existingPhotosRef = useRef<PhotoItem[]>(existingPhotos);
  const autoAiTaggingRef = useRef(autoAiTagging);
  const onSyncedRef = useRef(onSynced);

  useEffect(() => {
    existingPhotosRef.current = existingPhotos;
  }, [existingPhotos]);

  useEffect(() => {
    autoAiTaggingRef.current = autoAiTagging;
  }, [autoAiTagging]);

  useEffect(() => {
    onSyncedRef.current = onSynced;
  }, [onSynced]);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const scanFolder = useCallback(async (baselineOnly = false) => {
    const handle = dirHandleRef.current;
    if (!handle || scanningRef.current) return;
    scanningRef.current = true;
    if (!baselineOnly) setSyncingNow(true);
    setError(null);

    try {
      const existingHashes = new Set(
        existingPhotosRef.current.map((p) => p.sha256Hash).filter(Boolean)
      );
      const pendingFiles: File[] = [];

      for await (const entry of handle.values()) {
        if (entry.kind !== 'file') continue;
        try {
          const file = await (entry as FileSystemFileHandle).getFile();
          const mime = inferMimeTypeFromFile(file);
          if (!AUTO_UPLOAD_ALLOWED_TYPES.has(mime)) continue;
          const fileKey = `${file.name}:${file.size}:${file.lastModified}`;
          if (seenKeysRef.current.has(fileKey)) continue;
          seenKeysRef.current.add(fileKey);
          if (!baselineOnly) {
            pendingFiles.push(file);
          }
        } catch {
          // Skip files currently being written or locked by OS
        }
      }

      if (!baselineOnly && pendingFiles.length > 0) {
        let added = 0;
        for (const file of pendingFiles) {
          const res = await uploadFileDirectly({
            file,
            existingHashes,
            autoAiTagging: autoAiTaggingRef.current,
            sourceLabel: `Auto-synced from ${handle.name}`,
            defaultTag: 'auto-sync',
          });
          if (res.status === 'uploaded') {
            added++;
            onSyncedRef.current(res.photo, res.signedUrl);
            setSyncedCount((c) => c + 1);
            setRecentEntries((prev) =>
              [
                {
                  id: res.photo.id,
                  filename: res.photo.filename,
                  syncedAt: new Date().toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  }),
                },
                ...prev,
              ].slice(0, 6)
            );
          }
        }
        if (added > 0) {
          toast.success(
            added === 1
              ? `Auto-synced "${pendingFiles[0].name}"`
              : `Auto-synced ${added} new photos from ${handle.name}`
          );
        }
      }
      setLastScanAt(
        new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to read watched folder.'
      );
    } finally {
      scanningRef.current = false;
      setSyncingNow(false);
    }
  }, []);

  const stopWatching = useCallback(() => {
    stopPolling();
    dirHandleRef.current = null;
    seenKeysRef.current.clear();
    setIsWatching(false);
    setFolderName(null);
    setSyncingNow(false);
    setError(null);
  }, [stopPolling]);

  const startWatching = useCallback(async () => {
    if (!isAuthenticated) {
      toast.info('Please sign in with Google to enable folder auto-sync.');
      return;
    }
    if (!isFolderWatchSupported()) {
      setError(
        'Automatic folder watching requires a Chromium desktop browser (Chrome, Edge, or Brave). Use Instant Camera on mobile.'
      );
      return;
    }
    try {
      const picker = (
        window as unknown as {
          showDirectoryPicker: (opts?: { mode?: 'read' }) => Promise<DirectoryHandleLike>;
        }
      ).showDirectoryPicker;
      const handle = await picker({ mode: 'read' });
      dirHandleRef.current = handle;
      seenKeysRef.current.clear();
      setFolderName(handle.name);
      setSyncedCount(0);
      setRecentEntries([]);
      setError(null);
      setIsWatching(true);

      // Baseline scan so choosing "Only newly captured files" skips older photos
      await scanFolder(onlyNewFiles);
      stopPolling();
      pollTimerRef.current = window.setInterval(() => {
        scanFolder(false);
      }, POLL_INTERVAL_MS);
      toast.success(
        onlyNewFiles
          ? `Watching "${handle.name}" for newly added photos.`
          : `Syncing "${handle.name}" and watching for new photos.`
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(
        err instanceof Error ? err.message : 'Could not open selected folder.'
      );
    }
  }, [isAuthenticated, onlyNewFiles, scanFolder, stopPolling]);

  // Stop cleanly if signed out or unmounted
  useEffect(() => {
    if (!isAuthenticated && isWatching) {
      stopWatching();
    }
  }, [isAuthenticated, isWatching, stopWatching]);

  useEffect(() => {
    return () => stopPolling();
  }, [stopPolling]);

  return {
    supported: isFolderWatchSupported(),
    folderName,
    isWatching,
    syncingNow,
    syncedCount,
    lastScanAt,
    recentEntries,
    error,
    onlyNewFiles,
    setOnlyNewFiles,
    startWatching,
    stopWatching,
    scanNow: () => scanFolder(false),
  };
}
