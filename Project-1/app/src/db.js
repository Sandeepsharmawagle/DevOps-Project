const { Pool } = require('pg');
const config = require('./config');

function createPool(dbConfig = config.db) {
  return new Pool({
    host: dbConfig.host,
    port: dbConfig.port,
    database: dbConfig.database,
    user: dbConfig.user,
    password: dbConfig.password,
    ssl: dbConfig.ssl,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000
  });
}

async function initSchema(pool) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id UUID PRIMARY KEY,
      full_name VARCHAR(120) NOT NULL,
      email VARCHAR(255) UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS uploads (
      id UUID PRIMARY KEY,
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title VARCHAR(200) NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      original_filename VARCHAR(255) NOT NULL,
      mime_type VARCHAR(120) NOT NULL,
      size_bytes BIGINT NOT NULL,
      s3_bucket VARCHAR(255) NOT NULL,
      s3_key TEXT NOT NULL,
      status VARCHAR(32) NOT NULL DEFAULT 'PROCESSING',
      checksum VARCHAR(64),
      preview_text TEXT,
      error_message TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      processed_at TIMESTAMPTZ
    );

    CREATE INDEX IF NOT EXISTS idx_uploads_user_created
      ON uploads (user_id, created_at DESC);
  `);
}

function createDbRepository(pool) {
  return {
    async checkHealth() {
      await pool.query('SELECT 1');
      return true;
    },

    async createUser({ id, fullName, email, passwordHash }) {
      const result = await pool.query(
        `INSERT INTO users (id, full_name, email, password_hash)
         VALUES ($1, $2, $3, $4)
         RETURNING id, full_name, email, created_at`,
        [id, fullName, email, passwordHash]
      );
      return result.rows[0];
    },

    async findUserByEmail(email) {
      const result = await pool.query(
        `SELECT id, full_name, email, password_hash, created_at
         FROM users WHERE email = $1`,
        [email]
      );
      return result.rows[0] || null;
    },

    async findUserById(id) {
      const result = await pool.query(
        `SELECT id, full_name, email, created_at
         FROM users WHERE id = $1`,
        [id]
      );
      return result.rows[0] || null;
    },

    async getUserUploadStats(userId) {
      const result = await pool.query(
        `SELECT
           COUNT(*)::int AS total_files,
           COALESCE(SUM(size_bytes), 0)::bigint AS total_bytes,
           COUNT(*) FILTER (WHERE status = 'READY')::int AS ready_files,
           COUNT(*) FILTER (WHERE status = 'PROCESSING')::int AS processing_files
         FROM uploads
         WHERE user_id = $1`,
        [userId]
      );
      const row = result.rows[0];
      return {
        totalFiles: Number(row.total_files),
        totalBytes: Number(row.total_bytes),
        readyFiles: Number(row.ready_files),
        processingFiles: Number(row.processing_files)
      };
    },

    async createUpload(record) {
      const result = await pool.query(
        `INSERT INTO uploads (
           id, user_id, title, description, original_filename,
           mime_type, size_bytes, s3_bucket, s3_key, status
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING *`,
        [
          record.id,
          record.userId,
          record.title,
          record.description,
          record.originalFilename,
          record.mimeType,
          record.sizeBytes,
          record.s3Bucket,
          record.s3Key,
          record.status
        ]
      );
      return result.rows[0];
    },

    async listUploadsByUser(userId) {
      const result = await pool.query(
        `SELECT id, user_id, title, description, original_filename,
                mime_type, size_bytes, s3_bucket, s3_key, status,
                checksum, preview_text, error_message, created_at, processed_at
         FROM uploads
         WHERE user_id = $1
         ORDER BY created_at DESC`,
        [userId]
      );
      return result.rows;
    },

    async findUploadByIdForUser(id, userId) {
      const result = await pool.query(
        `SELECT * FROM uploads WHERE id = $1 AND user_id = $2`,
        [id, userId]
      );
      return result.rows[0] || null;
    },

    async markUploadReady({ id, checksum, previewText }) {
      const result = await pool.query(
        `UPDATE uploads
         SET status = 'READY',
             checksum = $2,
             preview_text = $3,
             error_message = NULL,
             processed_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [id, checksum, previewText]
      );
      return result.rows[0] || null;
    },

    async markUploadFailed({ id, errorMessage }) {
      await pool.query(
        `UPDATE uploads
         SET status = 'FAILED',
             error_message = $2,
             processed_at = NOW()
         WHERE id = $1`,
        [id, errorMessage]
      );
    },

    async deleteUploadForUser(id, userId) {
      const result = await pool.query(
        `DELETE FROM uploads WHERE id = $1 AND user_id = $2 RETURNING *`,
        [id, userId]
      );
      return result.rows[0] || null;
    }
  };
}

module.exports = {
  createPool,
  initSchema,
  createDbRepository
};
