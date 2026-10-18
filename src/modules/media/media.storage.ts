import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';

export type MediaStorage = ReturnType<typeof createMediaStorage>;

export function createMediaStorage(config: {
  endpoint: string;
  region: string;
  bucket: string;
  accessKey: string;
  secretKey: string;
  publicUrl: string;
  forcePathStyle: boolean;
}) {
  const client = new S3Client({
    endpoint: config.endpoint,
    region: config.region,
    forcePathStyle: config.forcePathStyle,
    credentials: { accessKeyId: config.accessKey, secretAccessKey: config.secretKey },
  });
  const publicUrl = config.publicUrl.replace(/\/$/, '');

  return {
    async put(key: string, body: Buffer, contentType: string): Promise<string> {
      await client.send(new PutObjectCommand({
        Bucket: config.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
      }));
      return `${publicUrl}/${key}`;
    },
    async remove(key: string): Promise<void> {
      await client.send(new DeleteObjectCommand({ Bucket: config.bucket, Key: key }));
    },
    async get(key: string): Promise<{ body: Buffer; contentType: string | undefined }> {
      const object = await client.send(new GetObjectCommand({ Bucket: config.bucket, Key: key }));
      if (!object.Body) {
        throw new Error('Media object has no body');
      }
      return {
        body: Buffer.from(await object.Body.transformToByteArray()),
        contentType: object.ContentType,
      };
    },
    destroy(): void {
      client.destroy();
    },
  };
}
