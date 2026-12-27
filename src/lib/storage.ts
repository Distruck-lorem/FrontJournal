import { Files } from "files-sdk";
import { neon } from "files-sdk/neon";

const BUCKET_NAME = "screenshots";

let filesInstance: Files | null = null;

function getFilesClient(): Files {
  if (!filesInstance) {
    filesInstance = new Files({
      adapter: neon({ bucket: BUCKET_NAME }),
    });
  }
  return filesInstance;
}

export function isObjectStorageConfigured(): boolean {
  return Boolean(
    process.env.AWS_ENDPOINT_URL_S3 &&
      process.env.AWS_ACCESS_KEY_ID &&
      process.env.AWS_SECRET_ACCESS_KEY
  );
}

export function downloadScreenshotObject(storageKey: string) {
  return getFilesClient().download(storageKey, { as: "stream" });
}

export async function uploadScreenshotObject(
  storageKey: string,
  buffer: Buffer | Uint8Array,
  contentType: string
): Promise<void> {
  const client = getFilesClient();
  await client.upload(storageKey, buffer, { contentType });
}

export async function getScreenshotPresignedUrl(
  storageKey: string,
  expiresIn = 3600
): Promise<string | null> {
  if (!isObjectStorageConfigured()) return null;
  try {
    const client = getFilesClient();
    return await client.url(storageKey, { expiresIn });
  } catch {
    return null;
  }
}

export async function deleteScreenshotObject(storageKey: string): Promise<void> {
  if (!isObjectStorageConfigured()) return;
  try {
    const client = getFilesClient();
    await client.delete(storageKey);
  } catch {
    // Ignore delete failure if already removed
  }
}
