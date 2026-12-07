const { createPool, initSchema, createDbRepository } = require('./db');
const { createAwsStorage } = require('./aws');
const { processUploadJob } = require('./processor');

let running = true;

async function waitForDependencies(db, storage, retries = 20, delayMs = 2000) {
  for (let attempt = 1; attempt <= retries; attempt += 1) {
    try {
      await db.checkHealth();
      await storage.ensureLocalResources();
      return;
    } catch (err) {
      console.warn(`[Worker] Waiting for dependencies (${attempt}/${retries}): ${err.message}`);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw new Error('Worker timed out waiting for DB/SQS');
}

async function runWorker() {
  const pool = createPool();
  const db = createDbRepository(pool);
  const storage = createAwsStorage();

  await waitForDependencies(db, storage);
  await initSchema(pool);
  console.log('[Worker] Connected to RDS and polling SQS queue...');

  const stop = () => {
    console.log('[Worker] Shutdown signal received');
    running = false;
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);

  while (running) {
    try {
      const messages = await storage.receiveUploadJobs(5, 10);
      for (const msg of messages) {
        if (!running) break;
        try {
          const job = JSON.parse(msg.Body);
          const result = await processUploadJob(job, { db, storage });
          await storage.deleteMessage(msg.ReceiptHandle);
          console.log(`[Worker] Processed upload ${result.uploadId} (${result.checksum.slice(0, 12)}...)`);
        } catch (err) {
          console.error('[Worker] Failed processing SQS message:', err.message);
        }
      }
    } catch (err) {
      console.error('[Worker] Poll error:', err.message);
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
  }

  await pool.end();
  process.exit(0);
}

runWorker().catch((err) => {
  console.error('[Worker] Fatal error:', err);
  process.exit(1);
});
