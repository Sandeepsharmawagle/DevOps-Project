require('dotenv').config();

function toBool(value, fallback = false) {
  if (value === undefined) return fallback;
  return String(value).toLowerCase() === 'true';
}

const config = {
  port: Number(process.env.PORT || 3000),
  nodeEnv: process.env.NODE_ENV || 'development',
  sessionSecret: process.env.SESSION_SECRET || 'dev-only-change-me-in-production-secret',
  cookieSecure: toBool(process.env.COOKIE_SECURE, false),
  maxUploadBytes: Number(process.env.MAX_UPLOAD_BYTES || 15 * 1024 * 1024),
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 5432),
    database: process.env.DB_NAME || 'tier3app',
    user: process.env.DB_USER || 'appadmin',
    password: process.env.DB_PASSWORD || 'appadmin123',
    ssl: toBool(process.env.DB_SSL, false) ? { rejectUnauthorized: false } : false
  },
  aws: {
    region: process.env.AWS_REGION || 'us-east-1',
    endpoint: process.env.AWS_ENDPOINT_URL || undefined,
    s3Bucket: process.env.S3_BUCKET || 'tier3-devops-uploads-local',
    s3ForcePathStyle: toBool(process.env.S3_FORCE_PATH_STYLE, Boolean(process.env.AWS_ENDPOINT_URL)),
    sqsQueueUrl: process.env.SQS_QUEUE_URL || '',
    sqsQueueName: process.env.SQS_QUEUE_NAME || 'tier3-uploads-queue'
  }
};

module.exports = config;
