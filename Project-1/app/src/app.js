const path = require('node:path');
const express = require('express');
const cookieParser = require('cookie-parser');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');
const config = require('./config');
const {
  SESSION_COOKIE_NAME,
  TOKEN_TTL_MS,
  hashPassword,
  verifyPassword,
  signSessionToken,
  createAuthMiddleware
} = require('./auth');

const INLINE_SAFE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'text/plain',
  'text/csv',
  'application/json',
  'application/pdf'
]);

function sanitizeFilename(name) {
  const base = path.basename(name || 'file').replace(/[^a-zA-Z0-9._-]/g, '_');
  return base.slice(0, 120) || 'upload.bin';
}

function formatUser(user) {
  return {
    id: user.id,
    fullName: user.full_name,
    email: user.email,
    createdAt: user.created_at
  };
}

function formatUpload(row) {
  return {
    id: row.id,
    userId: row.user_id,
    title: row.title,
    description: row.description,
    originalFilename: row.original_filename,
    mimeType: row.mime_type,
    sizeBytes: Number(row.size_bytes),
    s3Bucket: row.s3_bucket,
    s3Key: row.s3_key,
    status: row.status,
    checksum: row.checksum,
    previewText: row.preview_text,
    errorMessage: row.error_message,
    createdAt: row.created_at,
    processedAt: row.processed_at,
    contentUrl: `/api/uploads/${row.id}/content`
  };
}

function createApp({
  db,
  storage,
  sessionSecret = config.sessionSecret,
  cookieSecure = config.cookieSecure,
  maxUploadBytes = config.maxUploadBytes
}) {
  const app = express();
  const requireAuth = createAuthMiddleware(sessionSecret);
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxUploadBytes }
  });

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(express.static(path.join(__dirname, '..', 'public')));

  function setSessionCookie(res, user) {
    const token = signSessionToken({ userId: user.id, email: user.email }, sessionSecret);
    res.cookie(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: cookieSecure,
      maxAge: TOKEN_TTL_MS
    });
  }

  app.get('/health', async (_req, res) => {
    try {
      await db.checkHealth();
      return res.json({ status: 'ok', db: 'connected', tier: 'private-app' });
    } catch (err) {
      return res.status(503).json({ status: 'degraded', db: 'disconnected', error: err.message });
    }
  });

  app.post('/api/auth/signup', async (req, res, next) => {
    try {
      const fullName = String(req.body?.fullName || '').trim();
      const email = String(req.body?.email || '').trim().toLowerCase();
      const password = String(req.body?.password || '');

      if (fullName.length < 2) {
        return res.status(400).json({ error: 'Full name must be at least 2 characters' });
      }
      if (!email.includes('@') || email.length < 5) {
        return res.status(400).json({ error: 'Valid email is required' });
      }
      if (password.length < 8) {
        return res.status(400).json({ error: 'Password must be at least 8 characters' });
      }

      const existing = await db.findUserByEmail(email);
      if (existing) {
        return res.status(409).json({ error: 'An account with this email already exists' });
      }

      const user = await db.createUser({
        id: uuidv4(),
        fullName,
        email,
        passwordHash: hashPassword(password)
      });

      setSessionCookie(res, user);
      return res.status(201).json({ user: formatUser(user) });
    } catch (err) {
      return next(err);
    }
  });

  app.post('/api/auth/login', async (req, res, next) => {
    try {
      const email = String(req.body?.email || '').trim().toLowerCase();
      const password = String(req.body?.password || '');

      const user = await db.findUserByEmail(email);
      if (!user || !verifyPassword(password, user.password_hash)) {
        return res.status(401).json({ error: 'Invalid email or password' });
      }

      setSessionCookie(res, user);
      return res.json({ user: formatUser(user) });
    } catch (err) {
      return next(err);
    }
  });

  app.post('/api/auth/logout', (_req, res) => {
    res.clearCookie(SESSION_COOKIE_NAME);
    return res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, async (req, res, next) => {
    try {
      const user = await db.findUserById(req.user.id);
      if (!user) {
        return res.status(401).json({ error: 'Account not found' });
      }
      const stats = await db.getUserUploadStats(user.id);
      return res.json({ user: formatUser(user), stats });
    } catch (err) {
      return next(err);
    }
  });

  app.post('/api/uploads', requireAuth, upload.single('file'), async (req, res, next) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'Please select a file to upload' });
      }

      const uploadId = uuidv4();
      const safeName = sanitizeFilename(req.file.originalname);
      const title = String(req.body?.title || safeName).trim().slice(0, 200) || safeName;
      const description = String(req.body?.description || '').trim().slice(0, 1000);
      const mimeType = req.file.mimetype || 'application/octet-stream';
      const s3Key = `users/${req.user.id}/${uploadId}-${safeName}`;

      const { bucket } = await storage.putObject({
        key: s3Key,
        body: req.file.buffer,
        contentType: mimeType,
        metadata: {
          userid: req.user.id,
          uploadid: uploadId
        }
      });

      const created = await db.createUpload({
        id: uploadId,
        userId: req.user.id,
        title,
        description,
        originalFilename: safeName,
        mimeType,
        sizeBytes: req.file.size,
        s3Bucket: bucket,
        s3Key,
        status: 'PROCESSING'
      });

      await storage.sendUploadJob({
        uploadId,
        userId: req.user.id,
        s3Bucket: bucket,
        s3Key,
        mimeType,
        sizeBytes: req.file.size
      });

      return res.status(201).json({ upload: formatUpload(created) });
    } catch (err) {
      return next(err);
    }
  });

  app.get('/api/uploads', requireAuth, async (req, res, next) => {
    try {
      const rows = await db.listUploadsByUser(req.user.id);
      return res.json({ uploads: rows.map(formatUpload) });
    } catch (err) {
      return next(err);
    }
  });

  app.get('/api/uploads/:id/content', requireAuth, async (req, res, next) => {
    try {
      const record = await db.findUploadByIdForUser(req.params.id, req.user.id);
      if (!record) {
        return res.status(404).json({ error: 'Upload not found' });
      }

      const obj = await storage.getObject({
        bucket: record.s3_bucket,
        key: record.s3_key
      });

      const forceDownload = req.query.download === '1';
      const canInline = !forceDownload && INLINE_SAFE_MIME_TYPES.has(record.mime_type);
      const disposition = canInline ? 'inline' : 'attachment';

      res.setHeader('Content-Type', record.mime_type || 'application/octet-stream');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader(
        'Content-Disposition',
        `${disposition}; filename="${sanitizeFilename(record.original_filename)}"`
      );

      if (Buffer.isBuffer(obj.Body) || obj.Body instanceof Uint8Array) {
        return res.send(Buffer.from(obj.Body));
      }
      if (obj.Body && typeof obj.Body.pipe === 'function') {
        return obj.Body.pipe(res);
      }
      if (obj.Body && typeof obj.Body.transformToByteArray === 'function') {
        const bytes = await obj.Body.transformToByteArray();
        return res.send(Buffer.from(bytes));
      }
      return res.status(502).json({ error: 'Unsupported S3 stream body' });
    } catch (err) {
      return next(err);
    }
  });

  app.delete('/api/uploads/:id', requireAuth, async (req, res, next) => {
    try {
      const record = await db.findUploadByIdForUser(req.params.id, req.user.id);
      if (!record) {
        return res.status(404).json({ error: 'Upload not found' });
      }
      await storage.deleteObject({ bucket: record.s3_bucket, key: record.s3_key });
      await db.deleteUploadForUser(req.params.id, req.user.id);
      return res.json({ ok: true });
    } catch (err) {
      return next(err);
    }
  });

  app.use((err, _req, res, _next) => {
    if (err?.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'File exceeds maximum upload limit' });
    }
    console.error('[AppError]', err);
    return res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}

module.exports = {
  createApp,
  sanitizeFilename
};
