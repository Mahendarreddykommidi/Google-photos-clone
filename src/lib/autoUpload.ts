import { auth, authFetch } from './firebase.ts';
import { createPhotoDoc } from './firestoreApi.ts';
import {
  computeFileSha256,
  generateId,
  measureImageDimensions,
} from './utils.ts';
import type { PhotoItem } from '../types/index.ts';

export const AUTO_UPLOAD_ALLOWED_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'video/mp4',
  'video/webm',
]);

export const AUTO_UPLOAD_MAX_BYTES = 50 * 1024 * 1024; // 50 MB

export type AutoUploadResult =
  | {
      status: 'uploaded';
      photo: PhotoItem;
      signedUrl: string;
    }
  | {
      status: 'skipped';
      reason: 'duplicate' | 'unsupported' | 'too_large' | 'unauthenticated';
      message: string;
    };

export function inferMimeTypeFromFile(file: File): string {
  const lower = (file.type || '').toLowerCase();
  if (lower) return lower;
  const name = file.name.toLowerCase();
  if (name.endsWith('.jpg') || name.endsWith('.jpeg')) return 'image/jpeg';
  if (name.endsWith('.png')) return 'image/png';
  if (name.endsWith('.webp')) return 'image/webp';
  if (name.endsWith('.gif')) return 'image/gif';
  if (name.endsWith('.mp4')) return 'video/mp4';
  if (name.endsWith('.webm')) return 'video/webm';
  return '';
}

export async function uploadFileDirectly(params: {
  file: File;
  existingHashes: Set<string>;
  autoAiTagging: boolean;
  sourceLabel?: string;
  defaultTag?: string;
  onProgress?: (percent: number, stage: 'uploading' | 'analyzing') => void;
}): Promise<AutoUploadResult> {
  const { file, existingHashes, autoAiTagging, sourceLabel, defaultTag, onProgress } = params;

  if (!auth.currentUser) {
    return {
      status: 'skipped',
      reason: 'unauthenticated',
      message: 'Please sign in with Google to auto-sync photos.',
    };
  }

  const mime = inferMimeTypeFromFile(file);
  if (!AUTO_UPLOAD_ALLOWED_TYPES.has(mime)) {
    return {
      status: 'skipped',
      reason: 'unsupported',
      message: `${file.name}: unsupported format.`,
    };
  }

  if (file.size > AUTO_UPLOAD_MAX_BYTES) {
    return {
      status: 'skipped',
      reason: 'too_large',
      message: `${file.name}: exceeds 50 MB limit.`,
    };
  }

  const sha = await computeFileSha256(file);
  if (sha && existingHashes.has(sha)) {
    return {
      status: 'skipped',
      reason: 'duplicate',
      message: `${file.name}: already in your library.`,
    };
  }

  const normalizedFile =
    file.type && AUTO_UPLOAD_ALLOWED_TYPES.has(file.type.toLowerCase())
      ? file
      : new File([file], file.name, { type: mime, lastModified: file.lastModified });

  onProgress?.(10, 'uploading');
  const dims = await measureImageDimensions(normalizedFile);
  const idToken = await auth.currentUser.getIdToken();

  const uploadResult = await new Promise<{
    storageKey: string;
    storageUrl: string;
    mimeType: string;
    sizeBytes: number;
    sha256Hash: string;
    originalFilename: string;
  }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/media/upload');
    xhr.setRequestHeader('Authorization', `Bearer ${idToken}`);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) {
        onProgress?.(Math.max(10, Math.round((e.loaded / e.total) * 85)), 'uploading');
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(JSON.parse(xhr.responseText));
      } else {
        try {
          const parsed = JSON.parse(xhr.responseText) as { error?: string };
          reject(new Error(parsed.error || 'Upload failed.'));
        } catch {
          reject(new Error('Upload failed.'));
        }
      }
    };
    xhr.onerror = () => reject(new Error('Network error while uploading.'));
    const form = new FormData();
    form.append('file', normalizedFile);
    xhr.send(form);
  });

  if (existingHashes.has(uploadResult.sha256Hash)) {
    await authFetch(`/api/media/${encodeURIComponent(uploadResult.storageKey)}`, {
      method: 'DELETE',
    }).catch(() => undefined);
    return {
      status: 'skipped',
      reason: 'duplicate',
      message: `${file.name}: already in your library.`,
    };
  }
  existingHashes.add(uploadResult.sha256Hash);

  const photoId = generateId('photo');
  const isVideo = mime.startsWith('video/');
  let title = normalizedFile.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
  let caption = '';
  let category = isVideo ? 'Videos' : 'Everyday';
  let tags: string[] = defaultTag ? [defaultTag] : [];
  let location = '';

  if (autoAiTagging && !isVideo) {
    onProgress?.(92, 'analyzing');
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
          const merged = defaultTag
            ? [...(data.metadata.tags || []), defaultTag]
            : data.metadata.tags || [];
          tags = Array.from(new Set(merged)).slice(0, 25);
          location = data.metadata.suggestedLocation || '';
        }
      }
    } catch {
      // Fallback cleanly to filename metadata if AI service isn't available
    }
  }

  const photoDoc: Omit<PhotoItem, 'createdAt' | 'updatedAt'> = {
    id: photoId,
    ownerId: auth.currentUser.uid,
    filename: uploadResult.originalFilename,
    title: title.slice(0, 200),
    mediaType: isVideo ? 'video' : 'photo',
    mimeType: uploadResult.mimeType,
    storageUrl: `/api/media/${uploadResult.storageKey}`,
    thumbnailUrl: `/api/media/${uploadResult.storageKey}`,
    storageKey: uploadResult.storageKey,
    sizeBytes: uploadResult.sizeBytes,
    width: dims.width,
    height: dims.height,
    sha256Hash: uploadResult.sha256Hash,
    capturedAt: new Date(normalizedFile.lastModified || Date.now()).toISOString(),
    location: location.slice(0, 200),
    category: category.slice(0, 60),
    caption: caption.slice(0, 600),
    tags: tags.slice(0, 25),
    cameraInfo: (sourceLabel || '').slice(0, 160),
    exifSummary: '',
    isFavorite: false,
    isArchived: false,
    isTrashed: false,
    trashedAt: '',
    rotationDeg: 0,
  };

  await createPhotoDoc(photoDoc);
  onProgress?.(100, 'uploading');

  return {
    status: 'uploaded',
    photo: photoDoc,
    signedUrl: uploadResult.storageUrl,
  };
}
