const config = require('./config');
const { createPool, initSchema, createDbRepository } = require('./db');
const { createAwsStorage } = require('./aws');
const { createApp } = require('./app');

async function waitForDependencies(db, storage, retries = 15, delayMs = 2000) {
  for (let attempt = 1; attempt <= retries; attempt += 1) {
    try {
      await db.checkHealth();
      await storage.ensureLocalResources();
      return;
    } catch (err) {
      console.warn(`[Startup] Waiting for dependencies (${attempt}/${retries}): ${err.message}`);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw new Error('Timed out waiting for RDS/PostgreSQL or AWS storage dependencies');
}

async function main() {
  const pool = createPool();
  const db = createDbRepository(pool);
  const storage = createAwsStorage();

  await waitForDependencies(db, storage);
  await initSchema(pool);

  const app = createApp({ db, storage });
  const server = app.listen(config.port, '0.0.0.0', () => {
    console.log(`[Server] Tier-3 app listening on port ${config.port}`);
  });

  const shutdown = async () => {
    console.log('[Server] Shutting down...');
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[Server] Fatal startup error:', err);
  process.exit(1);
});
