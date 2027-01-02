import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod";
import { parsePhotoFilename, validatePhotoBatch, type PhotoHistory, type PhotoTarget } from "./bulk-photos";
import { bulkPhotoCheckSchema, bulkPhotoStageSchema, bulkPhotoAttachSchema } from "./bulk-photos.schemas";
import { decodeBase64, inspectImage } from "./hero.server";
import { MAX_PRODUCT_IMAGE_BYTES, primaryImageUrl } from "./product-images";
import { removeProductImage } from "./product-images.server";
type Db = SupabaseClient<any, any, any>;

export async function checkBulkPhotos(db: Db, data: z.infer<typeof bulkPhotoCheckSchema>) {
  const skus = [...new Set(data.candidates.filter((c) => !c.error && parsePhotoFilename(c.filename)?.sku === c.sku).map((c) => c.sku))];
  if (!skus.length) return validatePhotoBatch(data.candidates, [], [], data.replace);
  const products = await db.from("products").select("id,sku,name,images").in("sku", skus);
  const variants = await db.from("product_variants").select("id,product_id,sku,image,products(name)").in("sku", skus).eq("is_active", true).eq("is_default", false);
  if (products.error || variants.error) throw new Error("Could not match photographs. Please validate again.");
  const targets: PhotoTarget[] = [
    ...(products.data ?? []).map((p: any) => ({ kind: "product" as const, id: p.id, productId: p.id, sku: p.sku, name: p.name, images: p.images ?? [], expected: p.images ?? [] })),
    ...(variants.data ?? []).map((v: any) => ({ kind: "variant" as const, id: v.id, productId: v.product_id, sku: v.sku, name: v.products?.name ?? v.sku, images: v.image ? [v.image] : [], expected: v.image ?? "" })),
  ];
  if (!targets.length) return validatePhotoBatch(data.candidates, targets, [], data.replace);
  const names = [...new Set(data.candidates.filter((c) => parsePhotoFilename(c.filename)).map((c) => c.filename))];
  const hashes = [...new Set(data.candidates.map((c) => c.hash))];
  const history: PhotoHistory[] = [];
  let cursor = "";
  for (;;) {
    let query = db.from("product_photo_imports").select("id,target_id,kind,filename,source_hash,image_url,state").in("product_id", [...new Set(targets.map((t) => t.productId))])
      .or(`filename.in.(${names.join(",")}),source_hash.in.(${hashes.join(",")})`).order("id").limit(500);
    if (cursor) query = query.gt("id", cursor);
    const result = await query;
    if (result.error) throw new Error("Could not check previous photo uploads.");
    if (!result.data?.length) break;
    history.push(...result.data as PhotoHistory[]);
    cursor = result.data[result.data.length - 1].id;
  }
  return validatePhotoBatch(data.candidates, targets, history, data.replace);
}

export async function stageBulkPhoto(db: Db, data: z.infer<typeof bulkPhotoStageSchema>, actorId: string) {
  const parsed = parsePhotoFilename(data.prepared.filename);
  if (!parsed || parsed.sku !== data.target.sku) throw new Error("Filename must match the exact SKU.");
  const source=data.prepared.master.base64 || data.source;
  const bytes=source?decodeBase64(source):null;
  const info=bytes?inspectImage(bytes):{mime:data.prepared.master.mime,width:data.prepared.master.w,height:data.prepared.master.h};
  if ((bytes&&bytes.byteLength>MAX_PRODUCT_IMAGE_BYTES)||!info||info.mime!=="image/jpeg"||info.width!==info.height||info.width<1200)throw new Error("Photographs must be square JPEGs, at least 1200 pixels.");
  const {digestMedia}=await import('./media-library.server');const hash=bytes?await digestMedia(bytes):data.prepared.reuseHash;
  if(hash!==data.hash)throw new Error("Photo content changed since validation. Validate again.");
  // Recheck the target using current rows, not client display information.
  const target = data.target.kind === "product"
    ? await db.from("products").select("id").eq("id", data.target.id).eq("sku", parsed.sku).maybeSingle()
    : await db.from("product_variants").select("id").eq("id", data.target.id).eq("product_id", data.target.productId).eq("sku", parsed.sku).eq("is_active", true).eq("is_default", false).maybeSingle();
  if (target.error || !target.data || (data.target.kind === "product" && data.target.id !== data.target.productId)) throw new Error("Product or variant changed. Validate again.");
  const previous = await db.from("product_photo_imports").select("id,source_hash,filename,image_id,image_url,state").eq("target_id", data.target.id).eq("kind", data.target.kind).or(`filename.eq.${data.prepared.filename},source_hash.eq.${hash}`);
  if (previous.error) throw new Error("Could not check earlier uploads.");
  if (previous.data?.some((r: any) => r.filename === data.prepared.filename && r.source_hash !== hash)) throw new Error("Filename previously uploaded with different content.");
  const existing = previous.data?.find((r: any) => r.source_hash === hash);
  if (existing) return { status: existing.state as "staged" | "linked", id: existing.id as string, url: existing.image_url as string, imageId: existing.image_id as string };
  if(data.source&&data.prepared.master.base64!==data.source)throw new Error("Original photograph bytes must be preserved.");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { storeSharedImage } = await import("./media-library.server");
  const stored = await storeSharedImage(supabaseAdmin, actorId, data.prepared, "product");
  const id = stored.id;
  // Registration locks the product, preventing concurrent uploads from creating duplicate references.
  const result = await db.rpc("register_product_photo", { p_data: { product_id: data.target.productId, target_id: data.target.id, kind: data.target.kind, sku: parsed.sku, filename: data.prepared.filename, sequence: parsed.sequence, source_hash: hash, image_id: id, image_url: stored.url, actor_id: actorId } });
  if (result.error) {
    // A lost response could follow a successful commit: leave the stored file for a safe retry.
    throw new Error("Could not register the photograph. Retry to check whether it was saved.");
  }
  const value = result.data as { status: "staged" | "linked" | "conflict"; id: string; url: string; imageId: string; message?: string };
  if (value.imageId !== id) await removeProductImage(db, id);
  if (value.status === "conflict") throw new Error(value.message ?? "Filename conflict.");
  return value;
}

export async function attachBulkPhotos(db: Db, data: z.infer<typeof bulkPhotoAttachSchema>, actorId?:string) {
  if (data.replace && !data.confirmed) throw new Error("Confirm replacement before uploading.");
  const result = data.operationKey&&actorId ? await db.rpc("media_attach_upload_once",{p_actor:actorId,p_key:data.operationKey,p_ids:data.ids,p_replace:data.replace,p_expected:data.expected}) : await db.rpc("attach_product_photos", { p_ids: data.ids, p_replace: data.replace, p_expected: data.expected });
  if (result.error) throw new Error(result.error.message ?? "Could not attach photographs. Retry to resume safely.");
  // Naming is repeatable and never blocks an attachment that has already succeeded.
  try { await nameAttachedPhotos(db, data.ids); } catch (e) { console.error("Photograph naming skipped", e); }
  return result.data as { status: "linked"; count: number };
}

/** Gives attached SKU-named photographs a descriptive name once; the database refuses manual, existing or undone names. */
export async function nameAttachedPhotos(db: Db, ids: string[]) {
  const imports = await db.from("product_photo_imports").select("product_id,target_id,kind,image_id,image_url,sequence").in("id", ids).eq("state", "linked").order("sequence");
  if (imports.error) throw new Error("Could not read attached photographs.");
  const rows = (imports.data ?? []) as Array<{ product_id: string; target_id: string; kind: string; image_id: string; image_url: string; sequence: number }>;
  const first = rows[0];
  if (!first) return [];
  const product = await db.from("products").select("name,images").eq("id", first.product_id).maybeSingle();
  if (product.error || !product.data) throw new Error("Could not read the product for naming.");
  const { associationBaseName } = await import("./media-association-name");
  const gallery = (product.data.images ?? []) as string[];
  const items: Array<{ asset: string; base: string; start: number }> = [];
  for (const row of rows) {
    if (row.kind === "product") {
      const place = gallery.indexOf(row.image_url);
      if (place >= 0) items.push({ asset: row.image_id, base: associationBaseName(product.data.name), start: place + 1 });
    } else {
      const variant = await db.from("product_variants").select("size,colour,image").eq("id", row.target_id).maybeSingle();
      if (variant.error) throw new Error("Could not read the variant for naming.");
      if (variant.data?.image === row.image_url) items.push({ asset: row.image_id, base: associationBaseName(product.data.name, variant.data), start: 1 });
    }
  }
  if (!items.length) return [];
  const named = await db.rpc("media_apply_association_names", { p_items: items });
  if (named.error) throw new Error("Could not name attached photographs.");
  return named.data as Array<{ asset: string; name: string }>;
}