import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext.tsx';
import { useAppStore } from '../store/useAppStore.ts';
import { authFetch } from '../lib/firebase.ts';
import { buildSampleSeed } from '../lib/sampleData.ts';
import {
  DEFAULT_QUOTA_BYTES,
  fetchAlbumPhotoLinks,
  fetchAlbums,
  fetchFaceGroups,
  fetchPhotos,
  fetchSharedLinks,
} from '../lib/firestoreApi.ts';
import type {
  AlbumItem,
  AlbumPhotoLink,
  FaceGroup,
  MemoryCollection,
  PhotoItem,
  SharedLink,
} from '../types/index.ts';

const DEMO_SEED = buildSampleSeed('demo_preview_user');

export function useLibraryData() {
  const { user, profile, authReady } = useAuth();
  const demoMode = useAppStore((s) => s.demoMode);
  const queryClient = useQueryClient();
  const uid = user?.uid ?? '';
  const enabled = authReady && Boolean(uid);

  const [demoPhotos, setDemoPhotos] = useState<PhotoItem[]>(DEMO_SEED.photos);
  const [demoAlbums, setDemoAlbums] = useState<AlbumItem[]>(DEMO_SEED.albums);
  const [demoLinks, setDemoLinks] = useState<AlbumPhotoLink[]>(DEMO_SEED.albumPhotos);
  const [demoGroups, setDemoGroups] = useState<FaceGroup[]>(DEMO_SEED.faceGroups);
  const [demoShares, setDemoShares] = useState<SharedLink[]>([]);
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const indexedRef = useRef<Set<string>>(new Set());

  const photosQuery = useQuery({
    queryKey: ['photos', uid],
    queryFn: () => fetchPhotos(uid),
    enabled,
    staleTime: 60_000,
  });

  const albumsQuery = useQuery({
    queryKey: ['albums', uid],
    queryFn: () => fetchAlbums(uid),
    enabled,
    staleTime: 60_000,
  });

  const linksQuery = useQuery({
    queryKey: ['albumPhotos', uid],
    queryFn: () => fetchAlbumPhotoLinks(uid),
    enabled,
    staleTime: 60_000,
  });

  const groupsQuery = useQuery({
    queryKey: ['faceGroups', uid],
    queryFn: () => fetchFaceGroups(uid),
    enabled,
    staleTime: 60_000,
  });

  const sharesQuery = useQuery({
    queryKey: ['sharedLinks', uid],
    queryFn: () => fetchSharedLinks(uid),
    enabled,
    staleTime: 60_000,
  });

  const rawPhotos = useMemo(
    () => (enabled ? photosQuery.data ?? [] : demoMode ? demoPhotos : []),
    [enabled, photosQuery.data, demoMode, demoPhotos]
  );

  // Batch sign private server-uploaded storage keys when photos load
  const storageKeys = useMemo(
    () => Array.from(new Set(rawPhotos.map((p) => p.storageKey).filter(Boolean))),
    [rawPhotos]
  );

  useEffect(() => {
    if (!enabled || storageKeys.length === 0) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await authFetch('/api/media/sign', {
          method: 'POST',
          body: JSON.stringify({ keys: storageKeys }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as { urls?: Record<string, string> };
        if (!cancelled && data.urls) {
          setSignedUrls((prev) => ({ ...prev, ...data.urls }));
        }
      } catch (err) {
        console.warn('Media URL signing skipped:', err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled, storageKeys]);

  // Background batch-index photo summaries for Gemini semantic search (runs once per photo per session)
  useEffect(() => {
    if (!enabled || rawPhotos.length === 0) return;
    const unindexed = rawPhotos.filter((p) => !p.isTrashed && !indexedRef.current.has(p.id));
    if (unindexed.length === 0) return;
    const batch = unindexed.slice(0, 15).map((p) => ({
      photoId: p.id,
      summaryText: `${p.title}. ${p.caption}. Category: ${p.category}. Location: ${p.location}. Tags: ${p.tags.join(', ')}. Filename: ${p.filename}`,
    }));
    batch.forEach((b) => indexedRef.current.add(b.photoId));
    authFetch('/api/ai/index-batch', {
      method: 'POST',
      body: JSON.stringify({ items: batch }),
    }).catch(() => {
      // Graceful silent skip if Gemini key isn't configured
    });
  }, [enabled, rawPhotos]);

  // Merge freshly signed URLs onto photo items
  const photos = useMemo(
    () =>
      rawPhotos.map((p) => {
        if (p.storageKey && signedUrls[p.storageKey]) {
          return {
            ...p,
            storageUrl: signedUrls[p.storageKey],
            thumbnailUrl: signedUrls[p.storageKey],
          };
        }
        return p;
      }),
    [rawPhotos, signedUrls]
  );

  const albums = enabled ? albumsQuery.data ?? [] : demoMode ? demoAlbums : [];
  const albumLinks = enabled ? linksQuery.data ?? [] : demoMode ? demoLinks : [];
  const faceGroups = enabled ? groupsQuery.data ?? [] : demoMode ? demoGroups : [];
  const sharedLinks = enabled ? sharesQuery.data ?? [] : demoMode ? demoShares : [];

  const activePhotos = useMemo(
    () => photos.filter((p) => !p.isTrashed && !p.isArchived),
    [photos]
  );
  const favoritePhotos = useMemo(
    () => photos.filter((p) => !p.isTrashed && p.isFavorite),
    [photos]
  );
  const archivedPhotos = useMemo(
    () => photos.filter((p) => !p.isTrashed && p.isArchived),
    [photos]
  );
  const trashedPhotos = useMemo(() => photos.filter((p) => p.isTrashed), [photos]);

  // Compute Memories collections from real photo dates
  const memories = useMemo<MemoryCollection[]>(() => {
    const list: MemoryCollection[] = [];
    const now = new Date();
    const m = now.getMonth();
    const d = now.getDate();

    const onThisDay = activePhotos.filter((p) => {
      const dt = new Date(p.capturedAt);
      return dt.getMonth() === m && dt.getDate() === d && dt.getFullYear() < now.getFullYear();
    });
    if (onThisDay.length > 0) {
      list.push({
        id: 'mem_on_this_day',
        title: 'On this day',
        subtitle: `${onThisDay.length} moment${onThisDay.length === 1 ? '' : 's'} from years past`,
        badge: 'Today in history',
        coverUrl: onThisDay[0].thumbnailUrl,
        photos: onThisDay,
      });
    }

    const recentHighlights = activePhotos
      .filter((p) => p.isFavorite)
      .slice(0, 6);
    if (recentHighlights.length > 0) {
      list.push({
        id: 'mem_highlights',
        title: 'Recent highlights',
        subtitle: 'Your favorite frames gathered together',
        badge: 'Favorites reel',
        coverUrl: recentHighlights[0].thumbnailUrl,
        photos: recentHighlights,
      });
    }

    const byYear = new Map<number, PhotoItem[]>();
    for (const p of activePhotos) {
      const yr = new Date(p.capturedAt).getFullYear();
      if (!Number.isNaN(yr)) {
        if (!byYear.has(yr)) byYear.set(yr, []);
        byYear.get(yr)!.push(p);
      }
    }
    Array.from(byYear.entries())
      .sort((a, b) => b[0] - a[0])
      .forEach(([year, items]) => {
        if (items.length > 0 && year < now.getFullYear()) {
          list.push({
            id: `mem_year_${year}`,
            title: `Best of ${year}`,
            subtitle: `${items.length} photo${items.length === 1 ? '' : 's'} from ${year}`,
            badge: `${year} recap`,
            coverUrl: items[0].thumbnailUrl,
            photos: items,
          });
        }
      });

    const landscapes = activePhotos.filter((p) =>
      ['Landscapes', 'Beach', 'Nature'].includes(p.category)
    );
    if (landscapes.length >= 2) {
      list.push({
        id: 'mem_outdoors',
        title: 'Into the open',
        subtitle: 'Coastlines, peaks, and misty trails',
        badge: 'Curated story',
        coverUrl: landscapes[0].thumbnailUrl,
        photos: landscapes,
      });
    }

    return list;
  }, [activePhotos]);

  const storageQuotaBytes = profile?.storageQuotaBytes ?? DEFAULT_QUOTA_BYTES;
  const usedBytes = useMemo(
    () => photos.reduce((sum, p) => sum + (p.sizeBytes || 0), 0),
    [photos]
  );

  const invalidateAll = () => {
    if (!uid) return;
    queryClient.invalidateQueries({ queryKey: ['photos', uid] });
    queryClient.invalidateQueries({ queryKey: ['albums', uid] });
    queryClient.invalidateQueries({ queryKey: ['albumPhotos', uid] });
    queryClient.invalidateQueries({ queryKey: ['faceGroups', uid] });
    queryClient.invalidateQueries({ queryKey: ['sharedLinks', uid] });
  };

  return {
    isAuthenticated: enabled,
    demoMode,
    uid,
    loading: enabled && photosQuery.isLoading,
    photos,
    activePhotos,
    favoritePhotos,
    archivedPhotos,
    trashedPhotos,
    albums,
    albumLinks,
    faceGroups,
    sharedLinks,
    memories,
    storageQuotaBytes,
    usedBytes,
    invalidateAll,
    registerSignedUrl: (key: string, url: string) =>
      setSignedUrls((prev) => ({ ...prev, [key]: url })),
    // Local state mutators for interactive preview mode before signing in
    setDemoPhotos,
    setDemoAlbums,
    setDemoLinks,
    setDemoGroups,
    setDemoShares,
  };
}
