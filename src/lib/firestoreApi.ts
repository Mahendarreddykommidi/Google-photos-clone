import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  limit,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase.ts';
import { buildSampleSeed } from './sampleData.ts';
import type {
  AlbumItem,
  AlbumPhotoLink,
  FaceGroup,
  PhotoItem,
  SharedLink,
  UserProfile,
  UserSettings,
} from '../types/index.ts';

export const DEFAULT_QUOTA_BYTES = 15 * 1024 * 1024 * 1024; // 15 GB

export const DEFAULT_SETTINGS = (ownerId: string): Omit<UserSettings, 'updatedAt'> => ({
  ownerId,
  theme: 'light',
  uploadQuality: 'original',
  autoAiTagging: true,
  defaultShareVisibility: 'public',
  notifyUploads: true,
  notifyShared: true,
  notifyStorage: true,
  recentSearches: ['mountains', 'golden hour beach', 'dog'],
});

export async function ensureUserProfileAndSeed(user: User): Promise<{
  profile: UserProfile;
  settings: UserSettings;
  justSeeded: boolean;
}> {
  const userRef = doc(db, 'users', user.uid);
  const settingsRef = doc(db, 'users', user.uid, 'settings', 'preferences');
  let profile: UserProfile | null = null;
  let justSeeded = false;

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      profile = snap.data() as UserProfile;
    } else {
      const newProfile: UserProfile = {
        uid: user.uid,
        displayName: (user.displayName || user.email?.split('@')[0] || 'Lumina User').slice(0, 120),
        email: (user.email || '').slice(0, 200),
        photoURL: (user.photoURL || '').slice(0, 500),
        storageQuotaBytes: DEFAULT_QUOTA_BYTES,
        demoSeeded: false,
      };
      await setDoc(userRef, {
        ...newProfile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      profile = newProfile;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
  }

  let settings: UserSettings = DEFAULT_SETTINGS(user.uid);
  try {
    const sSnap = await getDoc(settingsRef);
    if (sSnap.exists()) {
      settings = sSnap.data() as UserSettings;
    } else {
      await setDoc(settingsRef, {
        ...settings,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/settings/preferences`);
  }

  // Guarded one-time sample library seeding (<= 10 docs total per batch rule)
  if (!profile.demoSeeded) {
    try {
      const seed = buildSampleSeed(user.uid);
      const batch = writeBatch(db);
      const photoIdMap = new Map<string, string>();
      for (const photo of seed.photos) {
        const realId = `${user.uid.slice(0, 8)}_${photo.id}`;
        photoIdMap.set(photo.id, realId);
        const { id: _ignore, ...rest } = photo;
        void _ignore;
        batch.set(doc(db, 'photos', realId), {
          ...rest,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      const albumIdMap = new Map<string, string>();
      for (const album of seed.albums) {
        const realAlbumId = `${user.uid.slice(0, 8)}_${album.id}`;
        albumIdMap.set(album.id, realAlbumId);
        const { id: _ignore, ...rest } = album;
        void _ignore;
        batch.set(doc(db, 'albums', realAlbumId), {
          ...rest,
          coverPhotoId: photoIdMap.get(album.coverPhotoId) || album.coverPhotoId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();

      // Commit join records in a second batch after parent docs exist (rules check exists())
      const linkBatch = writeBatch(db);
      for (const link of seed.albumPhotos) {
        const realAlbumId = albumIdMap.get(link.albumId) || link.albumId;
        const realPhotoId = photoIdMap.get(link.photoId) || link.photoId;
        const linkId = `${realAlbumId}_${realPhotoId}`;
        linkBatch.set(doc(db, 'albumPhotos', linkId), {
          ownerId: user.uid,
          albumId: realAlbumId,
          photoId: realPhotoId,
          createdAt: serverTimestamp(),
        });
      }
      for (const grp of seed.faceGroups) {
        const realGroupId = `${user.uid.slice(0, 8)}_${grp.id}`;
        const { id: _ignore, ...rest } = grp;
        void _ignore;
        linkBatch.set(doc(db, 'faceGroups', realGroupId), {
          ...rest,
          photoIds: grp.photoIds.map((pid) => photoIdMap.get(pid) || pid),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      linkBatch.update(userRef, { demoSeeded: true, updatedAt: serverTimestamp() });
      await linkBatch.commit();

      profile = { ...profile, demoSeeded: true };
      justSeeded = true;
    } catch (err) {
      console.warn('Sample library seed skipped:', err);
    }
  }

  return { profile, settings, justSeeded };
}

export async function fetchPhotos(uid: string): Promise<PhotoItem[]> {
  try {
    const q = query(collection(db, 'photos'), where('ownerId', '==', uid), limit(250));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PhotoItem, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'photos');
  }
}

export async function createPhotoDoc(photo: Omit<PhotoItem, 'createdAt' | 'updatedAt'>): Promise<void> {
  const { id, ...data } = photo;
  try {
    await setDoc(doc(db, 'photos', id), {
      ...data,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `photos/${id}`);
  }
}

export async function updatePhotoFields(
  photoId: string,
  fields: Partial<
    Pick<
      PhotoItem,
      | 'isFavorite'
      | 'isArchived'
      | 'isTrashed'
      | 'trashedAt'
      | 'rotationDeg'
      | 'title'
      | 'location'
      | 'category'
      | 'caption'
      | 'tags'
    >
  >
): Promise<void> {
  try {
    await updateDoc(doc(db, 'photos', photoId), {
      ...fields,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `photos/${photoId}`);
  }
}

export async function deletePhotoDoc(photoId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'photos', photoId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `photos/${photoId}`);
  }
}

export async function fetchAlbums(uid: string): Promise<AlbumItem[]> {
  try {
    const q = query(collection(db, 'albums'), where('ownerId', '==', uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AlbumItem, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'albums');
  }
}

export async function createAlbumDoc(album: Omit<AlbumItem, 'createdAt' | 'updatedAt'>): Promise<void> {
  const { id, ...data } = album;
  try {
    await setDoc(doc(db, 'albums', id), {
      ...data,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `albums/${id}`);
  }
}

export async function updateAlbumFields(
  albumId: string,
  fields: Partial<Pick<AlbumItem, 'title' | 'description' | 'coverPhotoUrl' | 'coverPhotoId' | 'photoCount' | 'isPublic'>>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'albums', albumId), {
      ...fields,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `albums/${albumId}`);
  }
}

export async function deleteAlbumDoc(albumId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'albums', albumId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `albums/${albumId}`);
  }
}

export async function fetchAlbumPhotoLinks(uid: string): Promise<AlbumPhotoLink[]> {
  try {
    const q = query(collection(db, 'albumPhotos'), where('ownerId', '==', uid), limit(500));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AlbumPhotoLink, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'albumPhotos');
  }
}

export async function linkPhotoToAlbum(ownerId: string, albumId: string, photoId: string): Promise<void> {
  const linkId = `${albumId}_${photoId}`;
  try {
    await setDoc(doc(db, 'albumPhotos', linkId), {
      ownerId,
      albumId,
      photoId,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `albumPhotos/${linkId}`);
  }
}

export async function unlinkPhotoFromAlbum(albumId: string, photoId: string): Promise<void> {
  const linkId = `${albumId}_${photoId}`;
  try {
    await deleteDoc(doc(db, 'albumPhotos', linkId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `albumPhotos/${linkId}`);
  }
}

export async function fetchFaceGroups(uid: string): Promise<FaceGroup[]> {
  try {
    const q = query(collection(db, 'faceGroups'), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FaceGroup, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'faceGroups');
  }
}

export async function createFaceGroupDoc(group: Omit<FaceGroup, 'createdAt' | 'updatedAt'>): Promise<void> {
  const { id, ...data } = group;
  try {
    await setDoc(doc(db, 'faceGroups', id), {
      ...data,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `faceGroups/${id}`);
  }
}

export async function updateFaceGroupFields(
  groupId: string,
  fields: Partial<Pick<FaceGroup, 'name' | 'kind' | 'coverPhotoUrl' | 'photoIds'>>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'faceGroups', groupId), {
      ...fields,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `faceGroups/${groupId}`);
  }
}

export async function deleteFaceGroupDoc(groupId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'faceGroups', groupId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `faceGroups/${groupId}`);
  }
}

export async function fetchSharedLinks(uid: string): Promise<SharedLink[]> {
  try {
    const q = query(collection(db, 'sharedLinks'), where('ownerId', '==', uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as SharedLink);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'sharedLinks');
  }
}

export async function fetchPublicShareLink(token: string): Promise<SharedLink | null> {
  try {
    const snap = await getDoc(doc(db, 'sharedLinks', token));
    if (!snap.exists()) return null;
    return snap.data() as SharedLink;
  } catch {
    return null;
  }
}

export async function createSharedLinkDoc(link: Omit<SharedLink, 'createdAt' | 'updatedAt'>): Promise<void> {
  try {
    await setDoc(doc(db, 'sharedLinks', link.token), {
      ...link,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `sharedLinks/${link.token}`);
  }
}

export async function updateSharedLinkFields(
  token: string,
  fields: Partial<Pick<SharedLink, 'title' | 'accessMode' | 'expiresAt' | 'isRevoked' | 'previewUrls' | 'previewMeta'>>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'sharedLinks', token), {
      ...fields,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `sharedLinks/${token}`);
  }
}

export async function updateUserProfileFields(
  uid: string,
  fields: Partial<Pick<UserProfile, 'displayName' | 'photoURL'>>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...fields,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updateUserSettingsFields(
  uid: string,
  fields: Partial<Omit<UserSettings, 'ownerId' | 'updatedAt'>>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid, 'settings', 'preferences'), {
      ...fields,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/settings/preferences`);
  }
}
