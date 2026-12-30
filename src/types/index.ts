export type MediaType = 'photo' | 'video';

export type NavSection =
  | 'photos'
  | 'memories'
  | 'favorites'
  | 'albums'
  | 'people'
  | 'shared'
  | 'archive'
  | 'trash'
  | 'storage'
  | 'settings';

export type GroupMode = 'day' | 'month' | 'year';

export type ThemePreference = 'light' | 'dark' | 'system';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  storageQuotaBytes: number;
  demoSeeded: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserSettings {
  ownerId: string;
  theme: ThemePreference;
  uploadQuality: 'original' | 'storage_saver';
  autoAiTagging: boolean;
  defaultShareVisibility: 'public' | 'private';
  notifyUploads: boolean;
  notifyShared: boolean;
  notifyStorage: boolean;
  recentSearches: string[];
  updatedAt?: unknown;
}

export interface PhotoItem {
  id: string;
  ownerId: string;
  filename: string;
  title: string;
  mediaType: MediaType;
  mimeType: string;
  storageUrl: string;
  thumbnailUrl: string;
  storageKey: string;
  sizeBytes: number;
  width: number;
  height: number;
  sha256Hash: string;
  capturedAt: string; // ISO string
  location: string;
  category: string;
  caption: string;
  tags: string[];
  cameraInfo: string;
  exifSummary: string;
  isFavorite: boolean;
  isArchived: boolean;
  isTrashed: boolean;
  trashedAt: string;
  rotationDeg: 0 | 90 | 180 | 270;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AlbumItem {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  coverPhotoUrl: string;
  coverPhotoId: string;
  photoCount: number;
  isPublic: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AlbumPhotoLink {
  id: string;
  ownerId: string;
  albumId: string;
  photoId: string;
  createdAt?: unknown;
}

export interface FaceGroup {
  id: string;
  ownerId: string;
  name: string;
  kind: 'person' | 'pet';
  coverPhotoUrl: string;
  photoIds: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SharedLink {
  token: string;
  ownerId: string;
  targetType: 'photo' | 'album';
  targetId: string;
  title: string;
  accessMode: 'public' | 'private';
  expiresAt: string;
  isRevoked: boolean;
  previewUrls: string[];
  previewMeta: string;
  viewCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SearchFilters {
  mediaType: 'all' | 'photo' | 'video';
  favoritesOnly: boolean;
  albumId: string;
  category: string;
  dateYear: string;
}

export interface ShareTarget {
  type: 'photo' | 'album';
  id: string;
  title: string;
  previewUrls: string[];
  storageKeys: string[];
  previewMeta: string;
}

export interface MemoryCollection {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  coverUrl: string;
  photos: PhotoItem[];
}
