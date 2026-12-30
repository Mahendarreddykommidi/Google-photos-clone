import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export interface MediaRecord {
  storageKey: string;
  ownerId: string;
  mimeType: string;
  originalFilename: string;
  sizeBytes: number;
  sha256Hash: string;
  createdAt: string;
  shareTokens: Record<string, { expiresAt: string | null; revoked: boolean }>;
}

export interface EmbeddingEntry {
  ownerId: string;
  photoId: string;
  vector: number[];
  summaryText: string;
  updatedAt: string;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOAD_DIR = path.resolve(DATA_DIR, 'uploads');
const MEDIA_INDEX_PATH = path.resolve(DATA_DIR, 'media_index.json');
const EMBEDDINGS_PATH = path.resolve(DATA_DIR, 'embeddings.json');

// Use env signing key or ephemeral CSPRNG secret in memory (never hardcoded, never in .env.example)
const SIGNING_SECRET =
  process.env.MEDIA_SIGNING_SECRET && process.env.MEDIA_SIGNING_SECRET.length >= 16
    ? process.env.MEDIA_SIGNING_SECRET
    : crypto.randomBytes(32).toString('hex');

function ensureDirs(): void {
  if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  }
}

function safeReadJson<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function atomicWriteJson(filePath: string, data: unknown): void {
  ensureDirs();
  const tmp = `${filePath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data), 'utf-8');
  fs.renameSync(tmp, filePath);
}

export function loadMediaIndex(): Record<string, MediaRecord> {
  return safeReadJson<Record<string, MediaRecord>>(MEDIA_INDEX_PATH, {});
}

export function saveMediaIndex(index: Record<string, MediaRecord>): void {
  atomicWriteJson(MEDIA_INDEX_PATH, index);
}

export function resolveConfinedUploadPath(storageKey: string): string | null {
  if (!/^[a-zA-Z0-9_\-]+\.[a-zA-Z0-9]+$/.test(storageKey)) {
    return null;
  }
  const resolved = path.resolve(UPLOAD_DIR, storageKey);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

export function signMediaUrl(storageKey: string, ttlSeconds = 3600): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `${storageKey}:${exp}`;
  const sig = crypto.createHmac('sha256', SIGNING_SECRET).update(payload).digest('base64url');
  return `/api/media/${encodeURIComponent(storageKey)}?exp=${exp}&sig=${encodeURIComponent(sig)}`;
}

export function verifyMediaSignature(storageKey: string, expRaw: string, sigRaw: string): boolean {
  const exp = Number(expRaw);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) {
    return false;
  }
  if (!sigRaw || typeof sigRaw !== 'string') {
    return false;
  }
  const payload = `${storageKey}:${exp}`;
  const expected = crypto.createHmac('sha256', SIGNING_SECRET).update(payload).digest('base64url');
  const a = Buffer.from(sigRaw);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function loadEmbeddings(): Record<string, EmbeddingEntry> {
  return safeReadJson<Record<string, EmbeddingEntry>>(EMBEDDINGS_PATH, {});
}

export function saveEmbeddings(store: Record<string, EmbeddingEntry>): void {
  atomicWriteJson(EMBEDDINGS_PATH, store);
}

export function embeddingKey(ownerId: string, photoId: string): string {
  return `${ownerId}::${photoId}`;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

ensureDirs();
