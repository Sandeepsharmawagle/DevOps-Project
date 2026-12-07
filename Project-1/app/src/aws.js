const {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  CreateBucketCommand,
  HeadBucketCommand
} = require('@aws-sdk/client-s3');
const {
  SQSClient,
  SendMessageCommand,
  ReceiveMessageCommand,
  DeleteMessageCommand,
  CreateQueueCommand,
  GetQueueUrlCommand
} = require('@aws-sdk/client-sqs');
const config = require('./config');

function buildClientConfig(awsCfg) {
  const clientCfg = { region: awsCfg.region };
  if (awsCfg.endpoint) {
    clientCfg.endpoint = awsCfg.endpoint;
    clientCfg.credentials = {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID || 'test',
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || 'test'
    };
  }
  return clientCfg;
}

function createAwsStorage(awsCfg = config.aws) {
  const baseCfg = buildClientConfig(awsCfg);
  const s3 = new S3Client({
    ...baseCfg,
    forcePathStyle: awsCfg.s3ForcePathStyle
  });
  const sqs = new SQSClient(baseCfg);

  let resolvedQueueUrl = awsCfg.sqsQueueUrl;

  async function resolveQueueUrl() {
    if (resolvedQueueUrl) return resolvedQueueUrl;
    const res = await sqs.send(new GetQueueUrlCommand({ QueueName: awsCfg.sqsQueueName }));
    resolvedQueueUrl = res.QueueUrl;
    return resolvedQueueUrl;
  }

  return {
    bucket: awsCfg.s3Bucket,

    async ensureLocalResources() {
      if (!awsCfg.endpoint) return;
      try {
        await s3.send(new HeadBucketCommand({ Bucket: awsCfg.s3Bucket }));
      } catch {
        await s3.send(new CreateBucketCommand({ Bucket: awsCfg.s3Bucket }));
      }

      if (!resolvedQueueUrl) {
        try {
          const existing = await sqs.send(new GetQueueUrlCommand({ QueueName: awsCfg.sqsQueueName }));
          resolvedQueueUrl = existing.QueueUrl;
        } catch {
          const created = await sqs.send(new CreateQueueCommand({ QueueName: awsCfg.sqsQueueName }));
          resolvedQueueUrl = created.QueueUrl;
        }
      }
    },

    async putObject({ key, body, contentType, metadata = {} }) {
      await s3.send(
        new PutObjectCommand({
          Bucket: awsCfg.s3Bucket,
          Key: key,
          Body: body,
          ContentType: contentType,
          Metadata: metadata
        })
      );
      return { bucket: awsCfg.s3Bucket, key };
    },

    async getObject({ bucket = awsCfg.s3Bucket, key }) {
      const response = await s3.send(
        new GetObjectCommand({
          Bucket: bucket,
          Key: key
        })
      );
      return response;
    },

    async deleteObject({ bucket = awsCfg.s3Bucket, key }) {
      await s3.send(
        new DeleteObjectCommand({
          Bucket: bucket,
          Key: key
        })
      );
    },

    async sendUploadJob(payload) {
      const queueUrl = await resolveQueueUrl();
      await sqs.send(
        new SendMessageCommand({
          QueueUrl: queueUrl,
          MessageBody: JSON.stringify(payload)
        })
      );
    },

    async receiveUploadJobs(maxMessages = 5, waitTimeSeconds = 10) {
      const queueUrl = await resolveQueueUrl();
      const response = await sqs.send(
        new ReceiveMessageCommand({
          QueueUrl: queueUrl,
          MaxNumberOfMessages: maxMessages,
          WaitTimeSeconds: waitTimeSeconds
        })
      );
      return response.Messages || [];
    },

    async deleteMessage(receiptHandle) {
      const queueUrl = await resolveQueueUrl();
      await sqs.send(
        new DeleteMessageCommand({
          QueueUrl: queueUrl,
          ReceiptHandle: receiptHandle
        })
      );
    }
  };
}

module.exports = {
  createAwsStorage
};
