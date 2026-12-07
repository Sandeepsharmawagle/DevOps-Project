const crypto = require('node:crypto');

const TEXT_MIME_PREFIXES = ['text/'];
const TEXT_MIME_EXACT = new Set([
  'application/json',
  'application/xml',
  'application/javascript',
  'application/x-yaml'
]);

function isTextMime(mimeType = '') {
  return (
    TEXT_MIME_PREFIXES.some((prefix) => mimeType.startsWith(prefix)) ||
    TEXT_MIME_EXACT.has(mimeType)
  );
}

async function streamToBuffer(body) {
  if (Buffer.isBuffer(body)) return body;
  if (body instanceof Uint8Array) return Buffer.from(body);
  if (body && typeof body.transformToByteArray === 'function') {
    const bytes = await body.transformToByteArray();
    return Buffer.from(bytes);
  }
  if (body && typeof body.on === 'function') {
    const chunks = [];
    for await (const chunk of body) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }
  throw new Error('Unable to read S3 object body');
}

async function processUploadJob(job, { db, storage }) {
  const { uploadId, s3Bucket, s3Key, mimeType } = job;
  try {
    const obj = await storage.getObject({ bucket: s3Bucket, key: s3Key });
    const buffer = await streamToBuffer(obj.Body);
    const checksum = crypto.createHash('sha256').update(buffer).digest('hex');

    let previewText = null;
    if (isTextMime(mimeType)) {
      previewText = buffer.toString('utf8').slice(0, 600);
    }

    await db.markUploadReady({
      id: uploadId,
      checksum,
      previewText
    });

    return { uploadId, checksum, status: 'READY' };
  } catch (err) {
    await db.markUploadFailed({
      id: uploadId,
      errorMessage: err.message
    });
    throw err;
  }
}

module.exports = {
  isTextMime,
  streamToBuffer,
  processUploadJob
};
