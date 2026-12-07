const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { createApp } = require('../src/app');
const { processUploadJob } = require('../src/processor');
const { hashPassword, verifyPassword, signSessionToken, verifySessionToken } = require('../src/auth');

function createInMemoryDeps() {
  const users = new Map();
  const uploads = new Map();
  const s3Objects = new Map();
  const sqsQueue = [];

  const db = {
    async checkHealth() {
      return true;
    },
    async createUser({ id, fullName, email, passwordHash }) {
      const user = {
        id,
        full_name: fullName,
        email,
        password_hash: passwordHash,
        created_at: new Date().toISOString()
      };
      users.set(id, user);
      return user;
    },
    async findUserByEmail(email) {
      for (const u of users.values()) {
        if (u.email === email) return u;
      }
      return null;
    },
    async findUserById(id) {
      return users.get(id) || null;
    },
    async getUserUploadStats(userId) {
      const userUploads = [...uploads.values()].filter((u) => u.user_id === userId);
      return {
        totalFiles: userUploads.length,
        totalBytes: userUploads.reduce((acc, u) => acc + Number(u.size_bytes), 0),
        readyFiles: userUploads.filter((u) => u.status === 'READY').length,
        processingFiles: userUploads.filter((u) => u.status === 'PROCESSING').length
      };
    },
    async createUpload(record) {
      const row = {
        id: record.id,
        user_id: record.userId,
        title: record.title,
        description: record.description,
        original_filename: record.originalFilename,
        mime_type: record.mimeType,
        size_bytes: record.sizeBytes,
        s3_bucket: record.s3Bucket,
        s3_key: record.s3Key,
        status: record.status,
        checksum: null,
        preview_text: null,
        error_message: null,
        created_at: new Date().toISOString(),
        processed_at: null
      };
      uploads.set(record.id, row);
      return row;
    },
    async listUploadsByUser(userId) {
      return [...uploads.values()].filter((u) => u.user_id === userId);
    },
    async findUploadByIdForUser(id, userId) {
      const row = uploads.get(id);
      if (!row || row.user_id !== userId) return null;
      return row;
    },
    async markUploadReady({ id, checksum, previewText }) {
      const row = uploads.get(id);
      if (!row) return null;
      row.status = 'READY';
      row.checksum = checksum;
      row.preview_text = previewText;
      row.processed_at = new Date().toISOString();
      return row;
    },
    async markUploadFailed({ id, errorMessage }) {
      const row = uploads.get(id);
      if (row) {
        row.status = 'FAILED';
        row.error_message = errorMessage;
      }
    },
    async deleteUploadForUser(id, userId) {
      const row = uploads.get(id);
      if (!row || row.user_id !== userId) return null;
      uploads.delete(id);
      return row;
    }
  };

  const storage = {
    bucket: 'test-bucket',
    async putObject({ key, body, contentType }) {
      s3Objects.set(key, { Body: Buffer.from(body), ContentType: contentType });
      return { bucket: 'test-bucket', key };
    },
    async getObject({ key }) {
      const obj = s3Objects.get(key);
      if (!obj) throw new Error('NoSuchKey');
      return obj;
    },
    async deleteObject({ key }) {
      s3Objects.delete(key);
    },
    async sendUploadJob(payload) {
      sqsQueue.push(payload);
    }
  };

  return { db, storage, sqsQueue };
}

test('auth hashing and session tokens verify properly', () => {
  const hash = hashPassword('supersecret123');
  assert.equal(verifyPassword('supersecret123', hash), true);
  assert.equal(verifyPassword('wrongpass', hash), false);

  const token = signSessionToken({ userId: 'u-1', email: 'a@b.com' }, 'test-secret');
  const decoded = verifySessionToken(token, 'test-secret');
  assert.equal(decoded.sub, 'u-1');
  assert.equal(verifySessionToken(token, 'wrong-secret'), null);
});

test('end-to-end flow: signup -> account -> S3 upload -> SQS worker -> render back', async () => {
  const { db, storage, sqsQueue } = createInMemoryDeps();
  const app = createApp({ db, storage, sessionSecret: 'unit-test-secret' });

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 0. Built React UI is served at /
    const uiRes = await fetch(`${baseUrl}/`);
    assert.equal(uiRes.status, 200);
    const uiHtml = await uiRes.text();
    assert.ok(uiHtml.includes('<div id="root"></div>'));

    // 1. Health check
    const healthRes = await fetch(`${baseUrl}/health`);
    assert.equal(healthRes.status, 200);
    const healthBody = await healthRes.json();
    assert.equal(healthBody.status, 'ok');

    // 2. Signup
    const signupRes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'DevOps Tester',
        email: 'devops@example.com',
        password: 'password123'
      })
    });
    assert.equal(signupRes.status, 201);
    const cookie = signupRes.headers.get('set-cookie').split(';')[0];
    assert.ok(cookie.startsWith('tier3_session='));

    // 3. Account endpoint
    const meRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: cookie }
    });
    assert.equal(meRes.status, 200);
    const meBody = await meRes.json();
    assert.equal(meBody.user.email, 'devops@example.com');
    assert.equal(meBody.stats.totalFiles, 0);

    // 4. Upload file to S3 + enqueue SQS
    const form = new FormData();
    form.append('title', 'VPC Config Note');
    form.append('description', 'Testing S3 upload');
    form.append('file', new Blob(['vpc_cidr=10.0.0.0/16'], { type: 'text/plain' }), 'vpc.txt');

    const uploadRes = await fetch(`${baseUrl}/api/uploads`, {
      method: 'POST',
      headers: { Cookie: cookie },
      body: form
    });
    assert.equal(uploadRes.status, 201);
    const uploadBody = await uploadRes.json();
    assert.equal(uploadBody.upload.status, 'PROCESSING');
    assert.equal(sqsQueue.length, 1);

    // 5. Simulate SQS Worker processing the job
    const workerResult = await processUploadJob(sqsQueue[0], { db, storage });
    assert.equal(workerResult.status, 'READY');
    assert.equal(workerResult.checksum.length, 64);

    // 6. List uploads shows READY + previewText
    const listRes = await fetch(`${baseUrl}/api/uploads`, {
      headers: { Cookie: cookie }
    });
    assert.equal(listRes.status, 200);
    const listBody = await listRes.json();
    assert.equal(listBody.uploads.length, 1);
    assert.equal(listBody.uploads[0].status, 'READY');
    assert.equal(listBody.uploads[0].previewText, 'vpc_cidr=10.0.0.0/16');

    // 7. Render back content from S3
    const contentRes = await fetch(`${baseUrl}${listBody.uploads[0].contentUrl}`, {
      headers: { Cookie: cookie }
    });
    assert.equal(contentRes.status, 200);
    const textContent = await contentRes.text();
    assert.equal(textContent, 'vpc_cidr=10.0.0.0/16');

    // 8. Isolation: unauthenticated request cannot fetch content
    const unauthRes = await fetch(`${baseUrl}${listBody.uploads[0].contentUrl}`);
    assert.equal(unauthRes.status, 401);

    // 9. Delete upload
    const delRes = await fetch(`${baseUrl}/api/uploads/${listBody.uploads[0].id}`, {
      method: 'DELETE',
      headers: { Cookie: cookie }
    });
    assert.equal(delRes.status, 200);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
