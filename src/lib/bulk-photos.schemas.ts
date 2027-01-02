import { z } from "zod";
import { productImageUploadSchema } from "./product-images.schemas";
import { MAX_BULK_PHOTOS } from "./bulk-photos";

const candidate = z.object({ filename: z.string().max(255), hash: z.string().regex(/^[a-f0-9]{64}$/), sku: z.string().max(200), sequence: z.number().int().min(1).max(999999), error: z.string().max(500) });
export const bulkPhotoCheckSchema = z.object({ candidates: z.array(candidate).max(MAX_BULK_PHOTOS), replace: z.boolean() });
export const bulkPhotoStageSchema = z.object({
  target: z.object({ kind: z.enum(["product", "variant"]), id: z.string().uuid(), productId: z.string().uuid(), sku: z.string().min(1).max(200) }),
  hash: z.string().regex(/^[a-f0-9]{64}$/), source: z.string().max(12_000_000).default(""),
  prepared: productImageUploadSchema,
});
export const bulkPhotoAttachSchema = z.object({ ids: z.array(z.string().uuid()).min(1).max(30), replace: z.boolean(), confirmed: z.boolean(), operationKey:z.string().max(300).optional(), expected: z.union([z.array(z.string().max(2000)).max(30), z.string().max(2000)]) });