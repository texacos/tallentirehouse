// Server-only product image plumbing: re-validates every uploaded buffer and
// writes it to the private `product-images` bucket under a UUID folder.
import type { SupabaseClient } from "@supabase/supabase-js";
import { decodeBase64, inspectImage } from "./hero.server";
import {
  MAX_PRODUCT_IMAGE_BYTES,
  PRODUCT_IMAGE_BUCKET,
  PRODUCT_IMAGE_SIZE,
  PRODUCT_IMAGE_WIDTHS,
} from "./product-images";

type Db = SupabaseClient<any, any, any>;

export class ProductImageError extends Error {}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"]);
const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export function assertImageId(id: string): string {
  if (!UUID_RE.test(id)) throw new ProductImageError("Invalid image reference.");
  return id.toLowerCase();
}

export type IncomingAsset = { w: number; h: number; mime: string; base64: string };
type CheckedAsset = { bytes: Uint8Array; mime: string; w: number; h: number };

/** Validates one buffer: real format, declared type, square geometry. */
function checkAsset(asset: IncomingAsset, expect: number, original = false): CheckedAsset {
  const bytes = decodeBase64(asset.base64);
  if (bytes.byteLength > MAX_PRODUCT_IMAGE_BYTES) {
    throw new ProductImageError("Upload rejected: file exceeds the 8 MB limit.");
  }
  const info = inspectImage(bytes);
  if (!info || !ALLOWED.has(info.mime)) {
    throw new ProductImageError("Upload rejected: only JPEG, PNG and WebP images are accepted.");
  }
  if (info.mime !== asset.mime) {
    throw new ProductImageError("Upload rejected: declared file type does not match its contents.");
  }
  if (original ? (info.width !== info.height || info.width < PRODUCT_IMAGE_SIZE || info.width !== asset.w || info.height !== asset.h) : (info.width !== expect || info.height !== expect)) {
    throw new ProductImageError(
      `Upload rejected: image must be exactly ${expect} × ${expect} pixels (received ${info.width} × ${info.height}).`,
    );
  }
  return { bytes, mime: info.mime, w: info.width, h: info.height };
}

/** Uploads master + derivatives; retains partial writes for later reconciliation. */
export async function storeProductImage(
  db: Db,
  imageId: string,
  master: IncomingAsset,
  derivatives: IncomingAsset[],
): Promise<{ basePath: string }> {
  if (derivatives.length === 0 || derivatives.length > 12) {
    throw new ProductImageError("Upload rejected: unexpected number of image variants.");
  }
  const checkedMaster = checkAsset(master, PRODUCT_IMAGE_SIZE, true);
  const checked = derivatives.map((d) => {
    if (!(PRODUCT_IMAGE_WIDTHS as readonly number[]).includes(d.w)) {
      throw new ProductImageError("Upload rejected: unexpected image size.");
    }
    return checkAsset(d, d.w);
  });

  const basePath = assertImageId(imageId);

  const put = async (path: string, file: CheckedAsset) => {
    const { error } = await db.storage.from(PRODUCT_IMAGE_BUCKET).upload(path, file.bytes, {
      contentType: file.mime,
      cacheControl: "31536000",
      upsert: false,
    });
    if (error) {
      throw new ProductImageError("Upload failed while saving the image. Please try again.");
    }
  };

  await put(`${basePath}/original/master.${EXT[checkedMaster.mime]}`, checkedMaster);
  for (const file of checked) {
    await put(`${basePath}/optimized/w${file.w}.${EXT[file.mime]}`, file);
  }
  return { basePath };
}

/** Compatibility endpoint: detachment never deletes physical media in Phase 1.
 * Callers remove their assignment separately; saved changes are snapshotted by
 * database triggers. Unassigned/partial uploads remain available to the dry-run.
 */
export async function removeProductImage(_db: Db, imageId: string): Promise<void> {
  assertImageId(imageId);
}

/** Legacy cleanup compatibility. Permanent cleanup awaits final acceptance. */
export async function purgeManagedImages(
  _db: Db,
  _urls: string[],
  _keepUrls: string[] = [],
): Promise<string[]> {
  return [];
}
