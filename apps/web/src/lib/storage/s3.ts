import "server-only";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const UPLOAD_URL_TTL_SECONDS = 5 * 60;

function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set (see apps/web/.env.local)`);
  return value;
}

let client: S3Client | undefined;

/** Neon Object Storage over its S3 API (TECH-STACK §9). */
function s3(): S3Client {
  client ??= new S3Client({
    endpoint: env("AWS_ENDPOINT_URL_S3"),
    region: env("AWS_REGION"),
    credentials: {
      accessKeyId: env("AWS_ACCESS_KEY_ID"),
      secretAccessKey: env("AWS_SECRET_ACCESS_KEY"),
    },
    forcePathStyle: true,
    // Default checksums add headers a browser PUT can't reproduce.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  return client;
}

function bucket(): string {
  return env("STORAGE_BUCKET");
}

/**
 * A URL the browser can PUT one object to for 5 minutes. `Content-Type` is
 * signed, so the request must send exactly `contentType`.
 */
export async function presignUpload(
  key: string,
  contentType: string,
): Promise<string> {
  return getSignedUrl(
    s3(),
    new PutObjectCommand({
      Bucket: bucket(),
      Key: key,
      ContentType: contentType,
    }),
    {
      expiresIn: UPLOAD_URL_TTL_SECONDS,
      signableHeaders: new Set(["content-type"]),
    },
  );
}

export async function deleteObject(key: string): Promise<void> {
  await s3().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
}

/** Size and type of a stored object, or null when there is none. */
export async function headObject(
  key: string,
): Promise<{ size: number; contentType: string | null } | null> {
  try {
    const head = await s3().send(
      new HeadObjectCommand({ Bucket: bucket(), Key: key }),
    );
    return {
      size: head.ContentLength ?? 0,
      contentType: head.ContentType ?? null,
    };
  } catch (err) {
    if (isNotFound(err)) return null;
    throw err;
  }
}

/** The whole object's bytes, or null when there is none. */
export async function getObjectBytes(key: string): Promise<Uint8Array | null> {
  try {
    const object = await s3().send(
      new GetObjectCommand({ Bucket: bucket(), Key: key }),
    );
    return object.Body ? await object.Body.transformToByteArray() : null;
  } catch (err) {
    if (isNotFound(err)) return null;
    throw err;
  }
}

function isNotFound(err: unknown): boolean {
  return (
    err instanceof S3ServiceException &&
    (err.$metadata.httpStatusCode === 404 ||
      err.name === "NotFound" ||
      err.name === "NoSuchKey")
  );
}
