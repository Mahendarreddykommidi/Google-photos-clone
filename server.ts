import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import express, { type Request, type Response, type NextFunction } from 'express';
import multer from 'multer';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };
import {
  UPLOAD_DIR,
  loadMediaIndex,
  saveMediaIndex,
  resolveConfinedUploadPath,
  signMediaUrl,
  verifyMediaSignature,
  loadEmbeddings,
  saveEmbeddings,
  embeddingKey,
  cosineSimilarity,
} from './server/mediaStore.ts';
import {
  isGeminiConfigured,
  analyzePhotoWithGemini,
  embedTextWithGemini,
  embedImageAndTextWithGemini,
} from './server/gemini.ts';

// Initialize Firebase Admin ONLY for verifyIdToken() (requires zero IAM)
const adminApp = getApps().length
  ? getApp()
  : initializeApp({
      projectId: firebaseConfig.projectId,
    });
const adminAuth = getAuth(adminApp);

interface AuthRequest extends Request {
  user?: DecodedIdToken;
}

const ALLOWED_MIME_MAP: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
};

const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB
const SAMPLE_IMAGES_DIR = path.resolve(process.cwd(), 'src', 'assets', 'images');

async function requireAuth(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication token is empty.' });
    return;
  }
  try {
    req.user = await adminAuth.verifyIdToken(token);
    next();
  } catch (err) {
    console.error('Token verification failed:', err);
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    cb(null, UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = ALLOWED_MIME_MAP[file.mimetype.toLowerCase()] || '.bin';
    cb(null, `${crypto.randomUUID()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_UPLOAD_BYTES },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME_MAP[file.mimetype.toLowerCase()]) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported file type. Allowed: JPG, PNG, WEBP, GIF, MP4, WEBM.'));
    }
  },
});

function computeFileSha256(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}

function readSafeSampleImage(sampleUrl: string): { base64: string; mimeType: string } | null {
  if (!sampleUrl.startsWith('/src/assets/images/')) return null;
  const filename = path.basename(sampleUrl);
  if (!/^[a-zA-Z0-9_\-]+\.(jpg|jpeg|png|webp)$/i.test(filename)) return null;
  const resolved = path.resolve(SAMPLE_IMAGES_DIR, filename);
  if (!resolved.startsWith(SAMPLE_IMAGES_DIR + path.sep)) return null;
  if (!fs.existsSync(resolved)) return null;
  const ext = path.extname(resolved).toLowerCase();
  const mimeType =
    ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  const base64 = fs.readFileSync(resolved).toString('base64');
  return { base64, mimeType };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));

  // AI health status (never leaks key material)
  app.get('/api/ai/status', (_req, res) => {
    res.json({ configured: isGeminiConfigured() });
  });

  // Upload media file (authenticated)
  app.post('/api/media/upload', requireAuth, (req: AuthRequest, res: Response) => {
    upload.single('file')(req, res, async (err: unknown) => {
      if (err) {
        const message = err instanceof Error ? err.message : 'Upload failed.';
        res.status(400).json({ error: message });
        return;
      }
      if (!req.file) {
        res.status(400).json({ error: 'No file provided.' });
        return;
      }

      try {
        const uid = req.user!.uid;
        const storageKey = req.file.filename;
        const filePath = resolveConfinedUploadPath(storageKey);
        if (!filePath) {
          res.status(400).json({ error: 'Invalid upload destination.' });
          return;
        }
        const sha256Hash = await computeFileSha256(filePath);
        const index = loadMediaIndex();
        index[storageKey] = {
          storageKey,
          ownerId: uid,
          mimeType: req.file.mimetype.toLowerCase(),
          originalFilename: req.file.originalname.slice(0, 255),
          sizeBytes: req.file.size,
          sha256Hash,
          createdAt: new Date().toISOString(),
          shareTokens: {},
        };
        saveMediaIndex(index);

        const signedUrl = signMediaUrl(storageKey, 60 * 60 * 24);
        res.status(201).json({
          storageKey,
          storageUrl: signedUrl,
          mimeType: req.file.mimetype.toLowerCase(),
          sizeBytes: req.file.size,
          sha256Hash,
          originalFilename: req.file.originalname.slice(0, 255),
        });
      } catch (e) {
        console.error('Upload post-processing failed:', e);
        res.status(500).json({ error: 'Failed to finalize uploaded file.' });
      }
    });
  });

  // Batch sign owned media storage keys (authenticated)
  const SignSchema = z.object({
    keys: z.array(z.string().min(1).max(200)).max(200),
  });
  app.post('/api/media/sign', requireAuth, (req: AuthRequest, res: Response) => {
    const parsed = SignSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid sign request.' });
      return;
    }
    const uid = req.user!.uid;
    const index = loadMediaIndex();
    const urls: Record<string, string> = {};
    for (const key of parsed.data.keys) {
      const rec = index[key];
      if (rec && rec.ownerId === uid) {
        urls[key] = signMediaUrl(key, 60 * 60 * 6);
      }
    }
    res.json({ urls });
  });

  // Delete owned uploaded file (authenticated)
  app.delete('/api/media/:storageKey', requireAuth, (req: AuthRequest, res: Response) => {
    const storageKey = String(req.params.storageKey || '');
    const index = loadMediaIndex();
    const rec = index[storageKey];
    if (!rec) {
      res.status(404).json({ error: 'Media file not found.' });
      return;
    }
    if (rec.ownerId !== req.user!.uid) {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }
    const resolved = resolveConfinedUploadPath(storageKey);
    if (resolved && fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
    }
    delete index[storageKey];
    saveMediaIndex(index);
    res.json({ ok: true });
  });

  // Grant or revoke public share token access to uploaded media files (authenticated)
  const ShareGrantSchema = z.object({
    token: z.string().regex(/^[a-zA-Z0-9_\-]+$/).min(8).max(128),
    storageKeys: z.array(z.string().min(1).max(200)).max(24),
    expiresAt: z.string().max(64).nullable().optional(),
  });
  app.post('/api/media/share-grant', requireAuth, (req: AuthRequest, res: Response) => {
    const parsed = ShareGrantSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid share grant payload.' });
      return;
    }
    const uid = req.user!.uid;
    const index = loadMediaIndex();
    const publicUrls: Record<string, string> = {};
    for (const key of parsed.data.storageKeys) {
      const rec = index[key];
      if (!rec || rec.ownerId !== uid) continue;
      rec.shareTokens = rec.shareTokens || {};
      rec.shareTokens[parsed.data.token] = {
        expiresAt: parsed.data.expiresAt ?? null,
        revoked: false,
      };
      publicUrls[key] = `/api/media/shared/${encodeURIComponent(parsed.data.token)}/${encodeURIComponent(key)}`;
    }
    saveMediaIndex(index);
    res.json({ publicUrls });
  });

  app.delete('/api/media/share-grant/:token', requireAuth, (req: AuthRequest, res: Response) => {
    const token = String(req.params.token || '');
    const uid = req.user!.uid;
    const index = loadMediaIndex();
    let modified = false;
    for (const rec of Object.values(index)) {
      if (rec.ownerId === uid && rec.shareTokens && rec.shareTokens[token]) {
        rec.shareTokens[token].revoked = true;
        modified = true;
      }
    }
    if (modified) saveMediaIndex(index);
    res.json({ ok: true });
  });

  // Serve public shared media file (token-gated, checks revocation & expiry)
  app.get('/api/media/shared/:token/:storageKey', (req: Request, res: Response) => {
    const token = String(req.params.token || '');
    const storageKey = String(req.params.storageKey || '');
    const index = loadMediaIndex();
    const rec = index[storageKey];
    const grant = rec?.shareTokens?.[token];
    if (!rec || !grant || grant.revoked) {
      res.status(404).json({ error: 'Shared media not found or revoked.' });
      return;
    }
    if (grant.expiresAt && new Date(grant.expiresAt).getTime() < Date.now()) {
      res.status(410).json({ error: 'Share link has expired.' });
      return;
    }
    const resolved = resolveConfinedUploadPath(storageKey);
    if (!resolved || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'File missing.' });
      return;
    }
    res.setHeader('Content-Type', rec.mimeType);
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.sendFile(resolved);
  });

  // Serve private owned media file (HMAC signature verified)
  app.get('/api/media/:storageKey', (req: Request, res: Response) => {
    const storageKey = String(req.params.storageKey || '');
    const exp = typeof req.query.exp === 'string' ? req.query.exp : '';
    const sig = typeof req.query.sig === 'string' ? req.query.sig : '';
    if (!verifyMediaSignature(storageKey, exp, sig)) {
      res.status(403).json({ error: 'Invalid or expired media signature.' });
      return;
    }
    const index = loadMediaIndex();
    const rec = index[storageKey];
    const resolved = resolveConfinedUploadPath(storageKey);
    if (!rec || !resolved || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    res.setHeader('Content-Type', rec.mimeType);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    if (req.query.download === '1') {
      const safeName = rec.originalFilename.replace(/[^a-zA-Z0-9._\- ]/g, '_');
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    }
    res.sendFile(resolved);
  });

  // Gemini AI Photo Analysis & Auto-Tagging + Embedding storage (authenticated)
  const AnalyzeSchema = z.object({
    photoId: z.string().min(1).max(128),
    filename: z.string().min(1).max(255),
    storageKey: z.string().max(200).optional(),
    sampleUrl: z.string().max(500).optional(),
  });
  app.post('/api/ai/analyze', requireAuth, async (req: AuthRequest, res: Response) => {
    if (!isGeminiConfigured()) {
      res.status(503).json({ error: 'Gemini AI is not configured on the server.' });
      return;
    }
    const parsed = AnalyzeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid analysis request.' });
      return;
    }

    const uid = req.user!.uid;
    let base64 = '';
    let mimeType = 'image/jpeg';

    try {
      if (parsed.data.storageKey) {
        const index = loadMediaIndex();
        const rec = index[parsed.data.storageKey];
        if (!rec || rec.ownerId !== uid) {
          res.status(403).json({ error: 'Forbidden media reference.' });
          return;
        }
        if (rec.mimeType.startsWith('video/')) {
          res.json({
            skipped: true,
            reason: 'Video auto-tagging uses filename metadata.',
          });
          return;
        }
        const resolved = resolveConfinedUploadPath(parsed.data.storageKey);
        if (!resolved || !fs.existsSync(resolved)) {
          res.status(404).json({ error: 'Media file not found.' });
          return;
        }
        base64 = fs.readFileSync(resolved).toString('base64');
        mimeType = rec.mimeType;
      } else if (parsed.data.sampleUrl) {
        const sample = readSafeSampleImage(parsed.data.sampleUrl);
        if (!sample) {
          res.status(400).json({ error: 'Invalid sample asset reference.' });
          return;
        }
        base64 = sample.base64;
        mimeType = sample.mimeType;
      } else {
        res.status(400).json({ error: 'Provide storageKey or sampleUrl.' });
        return;
      }

      const metadata = await analyzePhotoWithGemini(base64, mimeType, parsed.data.filename);

      // Generate multimodal embedding for semantic search
      try {
        const summaryText = `${metadata.title}. ${metadata.caption}. Category: ${metadata.category}. Tags: ${metadata.tags.join(', ')}. ${metadata.suggestedLocation}`.trim();
        const vector = await embedImageAndTextWithGemini(base64, mimeType, summaryText);
        const embeddings = loadEmbeddings();
        embeddings[embeddingKey(uid, parsed.data.photoId)] = {
          ownerId: uid,
          photoId: parsed.data.photoId,
          vector,
          summaryText,
          updatedAt: new Date().toISOString(),
        };
        saveEmbeddings(embeddings);
      } catch (embedErr) {
        console.warn('Embedding generation skipped:', embedErr);
      }

      res.json({ metadata });
    } catch (error) {
      console.error('Gemini photo analysis error:', error);
      res.status(500).json({ error: 'Unable to analyze photo right now.' });
    }
  });

  // Index text metadata embedding for an existing photo (authenticated)
  const IndexSchema = z.object({
    items: z
      .array(
        z.object({
          photoId: z.string().min(1).max(128),
          summaryText: z.string().min(1).max(1500),
        })
      )
      .max(25),
  });
  app.post('/api/ai/index-batch', requireAuth, async (req: AuthRequest, res: Response) => {
    if (!isGeminiConfigured()) {
      res.status(503).json({ error: 'Gemini AI is not configured.' });
      return;
    }
    const parsed = IndexSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid index batch request.' });
      return;
    }
    const uid = req.user!.uid;
    try {
      const store = loadEmbeddings();
      let indexed = 0;
      for (const item of parsed.data.items) {
        const key = embeddingKey(uid, item.photoId);
        if (store[key]) continue;
        const vector = await embedTextWithGemini(item.summaryText);
        store[key] = {
          ownerId: uid,
          photoId: item.photoId,
          vector,
          summaryText: item.summaryText,
          updatedAt: new Date().toISOString(),
        };
        indexed++;
      }
      if (indexed > 0) saveEmbeddings(store);
      res.json({ indexed });
    } catch (err) {
      console.error('Batch embedding error:', err);
      res.status(500).json({ error: 'Failed to index photos for semantic search.' });
    }
  });

  // Semantic search against user's embeddings (authenticated)
  const SearchSchema = z.object({
    query: z.string().min(1).max(300),
    topK: z.number().int().min(1).max(100).optional(),
  });
  app.post('/api/ai/search', requireAuth, async (req: AuthRequest, res: Response) => {
    if (!isGeminiConfigured()) {
      res.json({ mode: 'fallback', matches: [] });
      return;
    }
    const parsed = SearchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid search query.' });
      return;
    }
    const uid = req.user!.uid;
    try {
      const store = loadEmbeddings();
      const userEntries = Object.values(store).filter((e) => e.ownerId === uid);
      if (userEntries.length === 0) {
        res.json({ mode: 'fallback', matches: [] });
        return;
      }
      const queryVec = await embedTextWithGemini(parsed.data.query);
      const matches = userEntries
        .map((entry) => ({
          photoId: entry.photoId,
          score: cosineSimilarity(queryVec, entry.vector),
        }))
        .filter((m) => m.score >= 0.42)
        .sort((a, b) => b.score - a.score)
        .slice(0, parsed.data.topK ?? 30);

      res.json({ mode: 'semantic', matches });
    } catch (err) {
      console.error('Semantic search error:', err);
      res.json({ mode: 'fallback', matches: [] });
    }
  });

  // --- Google Photos Picker API Proxy Routes (authenticated + strict SSRF allowlist) ---
  function extractGooglePhotosToken(req: Request, res: Response): string | null {
    const token = req.headers['x-google-photos-token'];
    if (typeof token !== 'string' || token.trim().length < 10) {
      res.status(401).json({ error: 'Google Photos connection required. Please reconnect.' });
      return null;
    }
    return token.trim();
  }

  function isSafeGoogleMediaUrl(rawUrl: string): boolean {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'https:') return false;
      const host = parsed.hostname.toLowerCase();
      return (
        host === 'lh3.googleusercontent.com' ||
        host.endsWith('.googleusercontent.com') ||
        host.endsWith('.ggpht.com')
      );
    } catch {
      return false;
    }
  }

  // Create Picker session
  app.post('/api/google-photos/session', requireAuth, async (req: AuthRequest, res: Response) => {
    const gToken = extractGooglePhotosToken(req, res);
    if (!gToken) return;
    try {
      const apiRes = await fetch('https://photospicker.googleapis.com/v1/sessions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${gToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({}),
      });
      const data = await apiRes.json().catch(() => ({}));
      if (!apiRes.ok) {
        res.status(apiRes.status).json({
          error: (data as { error?: { message?: string } })?.error?.message || 'Unable to start Google Photos picker session.',
        });
        return;
      }
      res.json(data);
    } catch (err) {
      console.error('Google Photos session create error:', err);
      res.status(500).json({ error: 'Failed to contact Google Photos.' });
    }
  });

  // Poll Picker session status
  app.get('/api/google-photos/session/:sessionId', requireAuth, async (req: AuthRequest, res: Response) => {
    const gToken = extractGooglePhotosToken(req, res);
    if (!gToken) return;
    const sessionId = String(req.params.sessionId || '');
    if (!/^[a-zA-Z0-9_\-]+$/.test(sessionId)) {
      res.status(400).json({ error: 'Invalid session ID.' });
      return;
    }
    try {
      const apiRes = await fetch(
        `https://photospicker.googleapis.com/v1/sessions/${encodeURIComponent(sessionId)}`,
        { headers: { Authorization: `Bearer ${gToken}` } }
      );
      const data = await apiRes.json().catch(() => ({}));
      if (!apiRes.ok) {
        res.status(apiRes.status).json({
          error: (data as { error?: { message?: string } })?.error?.message || 'Failed to check session status.',
        });
        return;
      }
      res.json(data);
    } catch (err) {
      console.error('Google Photos poll error:', err);
      res.status(500).json({ error: 'Failed to check Google Photos session.' });
    }
  });

  // List picked media items
  app.get('/api/google-photos/session/:sessionId/items', requireAuth, async (req: AuthRequest, res: Response) => {
    const gToken = extractGooglePhotosToken(req, res);
    if (!gToken) return;
    const sessionId = String(req.params.sessionId || '');
    if (!/^[a-zA-Z0-9_\-]+$/.test(sessionId)) {
      res.status(400).json({ error: 'Invalid session ID.' });
      return;
    }
    try {
      const apiRes = await fetch(
        `https://photospicker.googleapis.com/v1/mediaItems?sessionId=${encodeURIComponent(sessionId)}&pageSize=100`,
        { headers: { Authorization: `Bearer ${gToken}` } }
      );
      const data = await apiRes.json().catch(() => ({}));
      if (!apiRes.ok) {
        res.status(apiRes.status).json({
          error: (data as { error?: { message?: string } })?.error?.message || 'Failed to fetch picked items.',
        });
        return;
      }
      res.json(data);
    } catch (err) {
      console.error('Google Photos list items error:', err);
      res.status(500).json({ error: 'Failed to load picked Google Photos.' });
    }
  });

  // Download a picked photo/video into confined server storage (SSRF-guarded)
  const ImportGooglePhotoSchema = z.object({
    baseUrl: z.string().url().max(2000),
    mimeType: z.string().min(1).max(100),
    filename: z.string().min(1).max(255),
    isVideo: z.boolean().optional(),
  });
  app.post('/api/google-photos/import', requireAuth, async (req: AuthRequest, res: Response) => {
    const gToken = extractGooglePhotosToken(req, res);
    if (!gToken) return;
    const parsed = ImportGooglePhotoSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid import request.' });
      return;
    }
    if (!isSafeGoogleMediaUrl(parsed.data.baseUrl)) {
      res.status(400).json({ error: 'Media URL is not from an allowed Google Photos host.' });
      return;
    }

    const mimeLower = parsed.data.mimeType.toLowerCase();
    const mappedExt = ALLOWED_MIME_MAP[mimeLower] || (parsed.data.isVideo ? '.mp4' : '.jpg');
    const normalizedMime = ALLOWED_MIME_MAP[mimeLower]
      ? mimeLower
      : parsed.data.isVideo
        ? 'video/mp4'
        : 'image/jpeg';

    try {
      const suffix = parsed.data.isVideo ? '=dv' : '=d';
      let currentUrl = `${parsed.data.baseUrl}${suffix}`;
      let downloadRes: globalThis.Response | null = null;
      for (let hop = 0; hop < 4; hop++) {
        if (!isSafeGoogleMediaUrl(currentUrl)) {
          res.status(400).json({ error: 'Media URL is not from an allowed Google Photos host.' });
          return;
        }
        downloadRes = await fetch(currentUrl, {
          headers: { Authorization: `Bearer ${gToken}` },
          redirect: 'manual',
        });
        if (downloadRes.status >= 300 && downloadRes.status < 400) {
          const location = downloadRes.headers.get('location');
          if (!location) break;
          currentUrl = new URL(location, currentUrl).toString();
          continue;
        }
        break;
      }
      if (!downloadRes || !downloadRes.ok) {
        res.status(downloadRes?.status || 502).json({ error: 'Could not download media from Google Photos.' });
        return;
      }
      const contentLen = Number(downloadRes.headers.get('content-length') || 0);
      if (contentLen > MAX_UPLOAD_BYTES) {
        res.status(400).json({ error: 'Imported file exceeds 50 MB limit.' });
        return;
      }
      const arrayBuf = await downloadRes.arrayBuffer();
      const buffer = Buffer.from(arrayBuf);
      if (buffer.length > MAX_UPLOAD_BYTES) {
        res.status(400).json({ error: 'Imported file exceeds 50 MB limit.' });
        return;
      }

      const storageKey = `${crypto.randomUUID()}${mappedExt}`;
      const filePath = resolveConfinedUploadPath(storageKey);
      if (!filePath) {
        res.status(400).json({ error: 'Invalid storage path.' });
        return;
      }
      fs.writeFileSync(filePath, buffer);
      const sha256Hash = crypto.createHash('sha256').update(buffer).digest('hex');

      const index = loadMediaIndex();
      index[storageKey] = {
        storageKey,
        ownerId: req.user!.uid,
        mimeType: normalizedMime,
        originalFilename: parsed.data.filename.slice(0, 255),
        sizeBytes: buffer.length,
        sha256Hash,
        createdAt: new Date().toISOString(),
        shareTokens: {},
      };
      saveMediaIndex(index);

      const signedUrl = signMediaUrl(storageKey, 60 * 60 * 24);
      res.status(201).json({
        storageKey,
        storageUrl: signedUrl,
        mimeType: normalizedMime,
        sizeBytes: buffer.length,
        sha256Hash,
        originalFilename: parsed.data.filename.slice(0, 255),
      });
    } catch (err) {
      console.error('Google Photos import error:', err);
      res.status(500).json({ error: 'Failed to save imported photo.' });
    }
  });

  // Clean up Picker session
  app.delete('/api/google-photos/session/:sessionId', requireAuth, async (req: AuthRequest, res: Response) => {
    const gToken = extractGooglePhotosToken(req, res);
    if (!gToken) return;
    const sessionId = String(req.params.sessionId || '');
    if (!/^[a-zA-Z0-9_\-]+$/.test(sessionId)) {
      res.status(400).json({ error: 'Invalid session ID.' });
      return;
    }
    try {
      await fetch(
        `https://photospicker.googleapis.com/v1/sessions/${encodeURIComponent(sessionId)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${gToken}` },
        }
      );
      res.json({ ok: true });
    } catch {
      res.json({ ok: false });
    }
  });

  // Vite middleware in dev / static build in prod
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found.' });
        return;
      }
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Lumina Photos server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
