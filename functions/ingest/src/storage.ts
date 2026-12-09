import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  S3Client,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import { MAX_FILE_BYTES, storageBucket } from "./config";
import { IngestFailure } from "./failure";

let client: S3Client | undefined;

function s3(): S3Client {
  // Endpoint, region and credentials come from the injected AWS_* env.
  client ??= new S3Client({ forcePathStyle: true });
  return client;
}

function isNotFound(error: unknown): boolean {
  return (
    error instanceof S3ServiceException &&
    (error.name === "NotFound" ||
      error.name === "NoSuchKey" ||
      error.$metadata.httpStatusCode === 404)
  );
}

/** Downloads a Document's file after checking it exists and is within the size limit. */
export async function readDocumentObject(key: string): Promise<Uint8Array> {
  const Bucket = storageBucket();
  try {
    const head = await s3().send(new HeadObjectCommand({ Bucket, Key: key }));
    if ((head.ContentLength ?? 0) > MAX_FILE_BYTES)
      throw new IngestFailure("too_large");
    const object = await s3().send(new GetObjectCommand({ Bucket, Key: key }));
    if (!object.Body) throw new IngestFailure("missing_object");
    const bytes = await object.Body.transformToByteArray();
    if (bytes.byteLength > MAX_FILE_BYTES) throw new IngestFailure("too_large");
    return bytes;
  } catch (error) {
    if (error instanceof IngestFailure) throw error;
    if (isNotFound(error)) throw new IngestFailure("missing_object");
    throw new IngestFailure("unavailable", { cause: error });
  }
}

/** Best-effort delete of replaced Documents' files; failures are logged, not thrown. */
export async function deleteObjects(keys: string[]): Promise<void> {
  const Bucket = storageBucket();
  await Promise.all(
    keys.map(async (Key) => {
      try {
        await s3().send(new DeleteObjectCommand({ Bucket, Key }));
      } catch (error) {
        console.error(
          JSON.stringify({
            event: "ingest.storage_delete_failed",
            key: Key,
            error: errorName(error),
          }),
        );
      }
    }),
  );
}

export function errorName(error: unknown): string {
  if (error instanceof Error)
    return `${error.name}: ${error.message}`.slice(0, 300);
  return String(error).slice(0, 300);
}
