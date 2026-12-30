import { useCallback } from 'react';
import { toast } from 'sonner';
import { authFetch } from '../lib/firebase.ts';
import {
  createAlbumDoc,
  createFaceGroupDoc,
  createSharedLinkDoc,
  deleteAlbumDoc,
  deleteFaceGroupDoc,
  deletePhotoDoc,
  linkPhotoToAlbum,
  unlinkPhotoFromAlbum,
  updateAlbumFields,
  updateFaceGroupFields,
  updatePhotoFields,
  updateSharedLinkFields,
  updateUserProfileFields,
  updateUserSettingsFields,
} from '../lib/firestoreApi.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useAppStore } from '../store/useAppStore.ts';
import { generateId, generateShareToken } from '../lib/utils.ts';
import type {
  AlbumItem,
  FaceGroup,
  PhotoItem,
  ShareTarget,
  SharedLink,
  UserSettings,
} from '../types/index.ts';
import type { useLibraryData } from './useLibraryData.ts';

export function useLibraryActions(library: ReturnType<typeof useLibraryData>) {
  const { user, profile, settings, setProfileState, setSettingsState } = useAuth();
  const clearSelection = useAppStore((s) => s.clearSelection);
  const setTheme = useAppStore((s) => s.setTheme);

  const toggleFavorite = useCallback(
    async (photo: PhotoItem) => {
      const next = !photo.isFavorite;
      if (library.isAuthenticated) {
        try {
          await updatePhotoFields(photo.id, { isFavorite: next });
          library.invalidateAll();
          toast.success(next ? 'Added to Favorites' : 'Removed from Favorites');
        } catch {
          toast.error('Could not update favorite status.');
        }
      } else {
        library.setDemoPhotos((prev) =>
          prev.map((p) => (p.id === photo.id ? { ...p, isFavorite: next } : p))
        );
        toast.success(next ? 'Added to Favorites' : 'Removed from Favorites');
      }
    },
    [library]
  );

  const bulkFavorite = useCallback(
    async (photos: PhotoItem[], value: boolean) => {
      if (library.isAuthenticated) {
        try {
          await Promise.all(photos.map((p) => updatePhotoFields(p.id, { isFavorite: value })));
          library.invalidateAll();
        } catch {
          toast.error('Some favorites could not be updated.');
        }
      } else {
        const ids = new Set(photos.map((p) => p.id));
        library.setDemoPhotos((prev) =>
          prev.map((p) => (ids.has(p.id) ? { ...p, isFavorite: value } : p))
        );
      }
      clearSelection();
      toast.success(value ? `Favorited ${photos.length} item${photos.length === 1 ? '' : 's'}` : 'Removed from Favorites');
    },
    [library, clearSelection]
  );

  const bulkArchive = useCallback(
    async (photos: PhotoItem[], archive: boolean) => {
      if (library.isAuthenticated) {
        try {
          await Promise.all(photos.map((p) => updatePhotoFields(p.id, { isArchived: archive })));
          library.invalidateAll();
        } catch {
          toast.error('Could not update archive state.');
        }
      } else {
        const ids = new Set(photos.map((p) => p.id));
        library.setDemoPhotos((prev) =>
          prev.map((p) => (ids.has(p.id) ? { ...p, isArchived: archive } : p))
        );
      }
      clearSelection();
      toast.success(archive ? `Archived ${photos.length} item${photos.length === 1 ? '' : 's'}` : 'Restored from Archive');
    },
    [library, clearSelection]
  );

  const moveToTrash = useCallback(
    async (photos: PhotoItem[]) => {
      const trashedAt = new Date().toISOString();
      if (library.isAuthenticated) {
        try {
          await Promise.all(
            photos.map((p) =>
              updatePhotoFields(p.id, { isTrashed: true, isArchived: false, trashedAt })
            )
          );
          library.invalidateAll();
        } catch {
          toast.error('Failed to move items to Trash.');
        }
      } else {
        const ids = new Set(photos.map((p) => p.id));
        library.setDemoPhotos((prev) =>
          prev.map((p) =>
            ids.has(p.id) ? { ...p, isTrashed: true, isArchived: false, trashedAt } : p
          )
        );
      }
      clearSelection();
      toast.success(`Moved ${photos.length} item${photos.length === 1 ? '' : 's'} to Trash`);
    },
    [library, clearSelection]
  );

  const restoreFromTrash = useCallback(
    async (photos: PhotoItem[]) => {
      if (library.isAuthenticated) {
        try {
          await Promise.all(
            photos.map((p) => updatePhotoFields(p.id, { isTrashed: false, trashedAt: '' }))
          );
          library.invalidateAll();
        } catch {
          toast.error('Failed to restore items.');
        }
      } else {
        const ids = new Set(photos.map((p) => p.id));
        library.setDemoPhotos((prev) =>
          prev.map((p) => (ids.has(p.id) ? { ...p, isTrashed: false, trashedAt: '' } : p))
        );
      }
      clearSelection();
      toast.success(`Restored ${photos.length} item${photos.length === 1 ? '' : 's'}`);
    },
    [library, clearSelection]
  );

  const permanentlyDelete = useCallback(
    async (photos: PhotoItem[]) => {
      if (library.isAuthenticated) {
        try {
          await Promise.all(
            photos.map(async (p) => {
              if (p.storageKey) {
                await authFetch(`/api/media/${encodeURIComponent(p.storageKey)}`, {
                  method: 'DELETE',
                }).catch(() => undefined);
              }
              await deletePhotoDoc(p.id);
            })
          );
          library.invalidateAll();
        } catch {
          toast.error('Failed to permanently delete some items.');
        }
      } else {
        const ids = new Set(photos.map((p) => p.id));
        library.setDemoPhotos((prev) => prev.filter((p) => !ids.has(p.id)));
      }
      clearSelection();
      toast.success(`Permanently deleted ${photos.length} item${photos.length === 1 ? '' : 's'}`);
    },
    [library, clearSelection]
  );

  const rotatePhoto = useCallback(
    async (photo: PhotoItem) => {
      const nextDeg = (((photo.rotationDeg || 0) + 90) % 360) as 0 | 90 | 180 | 270;
      if (library.isAuthenticated) {
        try {
          await updatePhotoFields(photo.id, { rotationDeg: nextDeg });
          library.invalidateAll();
        } catch {
          toast.error('Could not rotate photo.');
        }
      } else {
        library.setDemoPhotos((prev) =>
          prev.map((p) => (p.id === photo.id ? { ...p, rotationDeg: nextDeg } : p))
        );
      }
    },
    [library]
  );

  const updatePhotoDetails = useCallback(
    async (
      photoId: string,
      fields: Partial<Pick<PhotoItem, 'title' | 'location' | 'category' | 'caption' | 'tags'>>
    ) => {
      if (library.isAuthenticated) {
        try {
          await updatePhotoFields(photoId, fields);
          library.invalidateAll();
          toast.success('Photo details saved.');
        } catch {
          toast.error('Could not save photo details.');
        }
      } else {
        library.setDemoPhotos((prev) =>
          prev.map((p) => (p.id === photoId ? { ...p, ...fields } : p))
        );
        toast.success('Photo details saved.');
      }
    },
    [library]
  );

  const createAlbum = useCallback(
    async (title: string, description: string, isPublic = false): Promise<AlbumItem | null> => {
      const ownerId = library.uid || 'demo_preview_user';
      const newAlbum: AlbumItem = {
        id: generateId('album'),
        ownerId,
        title: title.trim().slice(0, 120),
        description: description.trim().slice(0, 500),
        coverPhotoUrl: '',
        coverPhotoId: '',
        photoCount: 0,
        isPublic,
      };
      if (library.isAuthenticated) {
        try {
          await createAlbumDoc(newAlbum);
          library.invalidateAll();
          toast.success(`Created album "${newAlbum.title}"`);
          return newAlbum;
        } catch {
          toast.error('Failed to create album.');
          return null;
        }
      } else {
        library.setDemoAlbums((prev) => [newAlbum, ...prev]);
        toast.success(`Created album "${newAlbum.title}"`);
        return newAlbum;
      }
    },
    [library]
  );

  const updateAlbum = useCallback(
    async (
      albumId: string,
      fields: Partial<Pick<AlbumItem, 'title' | 'description' | 'coverPhotoUrl' | 'coverPhotoId' | 'photoCount' | 'isPublic'>>
    ) => {
      if (library.isAuthenticated) {
        try {
          await updateAlbumFields(albumId, fields);
          library.invalidateAll();
          toast.success('Album updated.');
        } catch {
          toast.error('Failed to update album.');
        }
      } else {
        library.setDemoAlbums((prev) =>
          prev.map((a) => (a.id === albumId ? { ...a, ...fields } : a))
        );
        toast.success('Album updated.');
      }
    },
    [library]
  );

  const deleteAlbum = useCallback(
    async (albumId: string) => {
      if (library.isAuthenticated) {
        try {
          const matchingLinks = library.albumLinks.filter((l) => l.albumId === albumId);
          await Promise.all(matchingLinks.map((l) => unlinkPhotoFromAlbum(albumId, l.photoId)));
          await deleteAlbumDoc(albumId);
          library.invalidateAll();
          toast.success('Album deleted.');
        } catch {
          toast.error('Failed to delete album.');
        }
      } else {
        library.setDemoAlbums((prev) => prev.filter((a) => a.id !== albumId));
        library.setDemoLinks((prev) => prev.filter((l) => l.albumId !== albumId));
        toast.success('Album deleted.');
      }
    },
    [library]
  );

  const addPhotosToAlbum = useCallback(
    async (album: AlbumItem, photoIds: string[]) => {
      const existingSet = new Set(
        library.albumLinks.filter((l) => l.albumId === album.id).map((l) => l.photoId)
      );
      const toAdd = photoIds.filter((pid) => !existingSet.has(pid));
      if (toAdd.length === 0) {
        toast.info('Selected photos are already in this album.');
        return;
      }
      const firstPhoto = library.photos.find((p) => p.id === toAdd[0]);
      const nextCount = existingSet.size + toAdd.length;
      const coverPatch =
        !album.coverPhotoUrl && firstPhoto
          ? { coverPhotoUrl: firstPhoto.thumbnailUrl, coverPhotoId: firstPhoto.id }
          : {};

      if (library.isAuthenticated) {
        try {
          await Promise.all(toAdd.map((pid) => linkPhotoToAlbum(library.uid, album.id, pid)));
          await updateAlbumFields(album.id, { photoCount: nextCount, ...coverPatch });
          library.invalidateAll();
          toast.success(`Added ${toAdd.length} photo${toAdd.length === 1 ? '' : 's'} to "${album.title}"`);
        } catch {
          toast.error('Could not add photos to album.');
        }
      } else {
        library.setDemoLinks((prev) => [
          ...prev,
          ...toAdd.map((pid) => ({
            id: `${album.id}_${pid}`,
            ownerId: 'demo_preview_user',
            albumId: album.id,
            photoId: pid,
          })),
        ]);
        library.setDemoAlbums((prev) =>
          prev.map((a) => (a.id === album.id ? { ...a, photoCount: nextCount, ...coverPatch } : a))
        );
        toast.success(`Added ${toAdd.length} photo${toAdd.length === 1 ? '' : 's'} to "${album.title}"`);
      }
      clearSelection();
    },
    [library, clearSelection]
  );

  const removePhotoFromAlbum = useCallback(
    async (album: AlbumItem, photoId: string) => {
      const remaining = library.albumLinks.filter(
        (l) => l.albumId === album.id && l.photoId !== photoId
      );
      if (library.isAuthenticated) {
        try {
          await unlinkPhotoFromAlbum(album.id, photoId);
          await updateAlbumFields(album.id, { photoCount: remaining.length });
          library.invalidateAll();
          toast.success('Removed from album.');
        } catch {
          toast.error('Could not remove photo.');
        }
      } else {
        library.setDemoLinks((prev) =>
          prev.filter((l) => !(l.albumId === album.id && l.photoId === photoId))
        );
        library.setDemoAlbums((prev) =>
          prev.map((a) => (a.id === album.id ? { ...a, photoCount: remaining.length } : a))
        );
        toast.success('Removed from album.');
      }
    },
    [library]
  );

  const createFaceGroup = useCallback(
    async (name: string, kind: 'person' | 'pet', photoIds: string[]) => {
      const cover = library.photos.find((p) => photoIds.includes(p.id))?.thumbnailUrl || '';
      const group: FaceGroup = {
        id: generateId('grp'),
        ownerId: library.uid || 'demo_preview_user',
        name: name.trim().slice(0, 100),
        kind,
        coverPhotoUrl: cover,
        photoIds: photoIds.slice(0, 100),
      };
      if (library.isAuthenticated) {
        try {
          await createFaceGroupDoc(group);
          library.invalidateAll();
          toast.success(`Created group "${group.name}"`);
        } catch {
          toast.error('Could not create group.');
        }
      } else {
        library.setDemoGroups((prev) => [group, ...prev]);
        toast.success(`Created group "${group.name}"`);
      }
    },
    [library]
  );

  const updateFaceGroup = useCallback(
    async (groupId: string, fields: Partial<Pick<FaceGroup, 'name' | 'kind' | 'coverPhotoUrl' | 'photoIds'>>) => {
      if (library.isAuthenticated) {
        try {
          await updateFaceGroupFields(groupId, fields);
          library.invalidateAll();
          toast.success('Group updated.');
        } catch {
          toast.error('Could not update group.');
        }
      } else {
        library.setDemoGroups((prev) =>
          prev.map((g) => (g.id === groupId ? { ...g, ...fields } : g))
        );
        toast.success('Group updated.');
      }
    },
    [library]
  );

  const deleteFaceGroup = useCallback(
    async (groupId: string) => {
      if (library.isAuthenticated) {
        try {
          await deleteFaceGroupDoc(groupId);
          library.invalidateAll();
          toast.success('Group removed.');
        } catch {
          toast.error('Could not remove group.');
        }
      } else {
        library.setDemoGroups((prev) => prev.filter((g) => g.id !== groupId));
        toast.success('Group removed.');
      }
    },
    [library]
  );

  const createShareLink = useCallback(
    async (
      target: ShareTarget,
      accessMode: 'public' | 'private',
      expiresDays: number | null
    ): Promise<SharedLink | null> => {
      const token = generateShareToken();
      const expiresAt = expiresDays
        ? new Date(Date.now() + expiresDays * 86400_000).toISOString()
        : '';

      let previewUrls = target.previewUrls.slice(0, 24);
      if (library.isAuthenticated && target.storageKeys.length > 0 && accessMode === 'public') {
        try {
          const res = await authFetch('/api/media/share-grant', {
            method: 'POST',
            body: JSON.stringify({
              token,
              storageKeys: target.storageKeys.slice(0, 24),
              expiresAt: expiresAt || null,
            }),
          });
          if (res.ok) {
            const data = (await res.json()) as { publicUrls?: Record<string, string> };
            if (data.publicUrls) {
              const mapped = Object.values(data.publicUrls);
              const staticPreviews = target.previewUrls.filter((u) => !u.startsWith('/api/media/'));
              previewUrls = [...staticPreviews, ...mapped].slice(0, 24);
            }
          }
        } catch (err) {
          console.warn('Share media grant warning:', err);
        }
      }

      const link: SharedLink = {
        token,
        ownerId: library.uid || 'demo_preview_user',
        targetType: target.type,
        targetId: target.id,
        title: target.title.slice(0, 200),
        accessMode,
        expiresAt,
        isRevoked: false,
        previewUrls,
        previewMeta: target.previewMeta.slice(0, 240),
        viewCount: 0,
      };

      if (library.isAuthenticated) {
        try {
          await createSharedLinkDoc(link);
          library.invalidateAll();
          toast.success('Share link created.');
          return link;
        } catch {
          toast.error('Could not create share link.');
          return null;
        }
      } else {
        library.setDemoShares((prev) => [link, ...prev]);
        toast.success('Preview share link created (sign in to share publicly).');
        return link;
      }
    },
    [library]
  );

  const revokeShareLink = useCallback(
    async (link: SharedLink) => {
      if (library.isAuthenticated) {
        try {
          await authFetch(`/api/media/share-grant/${encodeURIComponent(link.token)}`, {
            method: 'DELETE',
          }).catch(() => undefined);
          await updateSharedLinkFields(link.token, { isRevoked: true, accessMode: 'private' });
          library.invalidateAll();
          toast.success('Share link revoked.');
        } catch {
          toast.error('Could not revoke link.');
        }
      } else {
        library.setDemoShares((prev) =>
          prev.map((l) => (l.token === link.token ? { ...l, isRevoked: true, accessMode: 'private' } : l))
        );
        toast.success('Share link revoked.');
      }
    },
    [library]
  );

  const saveSettings = useCallback(
    async (partial: Partial<Omit<UserSettings, 'ownerId' | 'updatedAt'>>) => {
      if (partial.theme) setTheme(partial.theme);
      if (library.isAuthenticated && user && settings) {
        try {
          await updateUserSettingsFields(user.uid, partial);
          setSettingsState({ ...settings, ...partial });
        } catch {
          toast.error('Could not save preferences.');
        }
      }
    },
    [library.isAuthenticated, user, settings, setSettingsState, setTheme]
  );

  const saveDisplayName = useCallback(
    async (displayName: string) => {
      const trimmed = displayName.trim().slice(0, 120);
      if (!trimmed) return;
      if (library.isAuthenticated && user && profile) {
        try {
          await updateUserProfileFields(user.uid, { displayName: trimmed });
          setProfileState({ ...profile, displayName: trimmed });
          toast.success('Profile updated.');
        } catch {
          toast.error('Could not update profile name.');
        }
      } else {
        toast.success('Display name saved in preview.');
      }
    },
    [library.isAuthenticated, user, profile, setProfileState]
  );

  const recordRecentSearch = useCallback(
    async (queryText: string) => {
      const cleaned = queryText.trim();
      if (!cleaned || !settings || !library.isAuthenticated || !user) return;
      const next = [cleaned, ...settings.recentSearches.filter((x) => x !== cleaned)].slice(0, 10);
      await saveSettings({ recentSearches: next });
    },
    [settings, library.isAuthenticated, user, saveSettings]
  );

  const downloadPhoto = useCallback((photo: PhotoItem) => {
    const a = document.createElement('a');
    a.href = photo.storageKey
      ? `${photo.storageUrl}${photo.storageUrl.includes('?') ? '&' : '?'}download=1`
      : photo.storageUrl;
    a.download = photo.filename || 'lumina-photo.jpg';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    toast.success(`Downloading ${photo.filename}`);
  }, []);

  return {
    toggleFavorite,
    bulkFavorite,
    bulkArchive,
    moveToTrash,
    restoreFromTrash,
    permanentlyDelete,
    rotatePhoto,
    updatePhotoDetails,
    createAlbum,
    updateAlbum,
    deleteAlbum,
    addPhotosToAlbum,
    removePhotoFromAlbum,
    createFaceGroup,
    updateFaceGroup,
    deleteFaceGroup,
    createShareLink,
    revokeShareLink,
    saveSettings,
    saveDisplayName,
    recordRecentSearch,
    downloadPhoto,
  };
}
