import { describe, expect, it } from "vitest";
import { parsePhotoFilename, validatePhotoBatch, photoReportCsv, type PhotoTarget, type PhotoCandidate, type PhotoHistory } from "./bulk-photos";
import { attachBulkPhotos } from "./bulk-photos.server";

const product: PhotoTarget = { kind: "product", id: "p", productId: "p", sku: "SC-K-B-38", name: "Cushion", images: ["existing-1", "existing-2"], expected: ["existing-1", "existing-2"] };
const variant: PhotoTarget = { kind: "variant", id: "v", productId: "p", sku: "SC-K-B-38-S", name: "Cushion", images: [], expected: "" };
const candidate = (sku = product.sku, sequence = 1, hash = "a".repeat(64)): PhotoCandidate => ({ sku, sequence, hash, filename: `${sku}_${String(sequence).padStart(2, "0")}.jpg`, error: "" });
const record: PhotoHistory = { id: "record", target_id: product.id, kind: "product", filename: candidate().filename, source_hash: candidate().hash, image_url: "existing-1", state: "linked" };

describe("Bulk Photos validation rules", () => {
  it("parses exact product and variant SKUs without splitting their hyphens", () => {
    expect(parsePhotoFilename("SC-K-B-38_02.jpg")).toEqual({ sku: "SC-K-B-38", sequence: 2 });
    expect(parsePhotoFilename("SC-K-B-38-S_01.jpg")).toEqual({ sku: "SC-K-B-38-S", sequence: 1 });
  });
  it("sorts incoming numbers numerically rather than lexically", () => {
    const names = ["SC-K-B-38_10.jpg", "SC-K-B-38_02.jpg", "SC-K-B-38_01.jpg"];
    expect(names.sort((a, b) => parsePhotoFilename(a)!.sequence - parsePhotoFilename(b)!.sequence)).toEqual(["SC-K-B-38_01.jpg", "SC-K-B-38_02.jpg", "SC-K-B-38_10.jpg"]);
  });
  it.each(["SC-K-B-38.jpg", "SC-K-B-38_00.jpg", "SC-K-B-38_1.jpg", "SC-K-B-38_01.png", "../SC-K-B-38_01.jpg"]) ("rejects invalid filename %s", (name) => expect(parsePhotoFilename(name)).toBeNull());
  it("preserves SKU case for exact matching", () => {
    expect(validatePhotoBatch([candidate("sc-k-b-38")], [product], [], false)[0].status).toBe("unmatched");
  });
  it("distinguishes product and variant targets", () => {
    const result = validatePhotoBatch([candidate(), candidate(variant.sku)], [product, variant], [], false);
    expect(result.map((r) => r.target?.kind)).toEqual(["product", "variant"]);
  });
  it("does not mutate existing photographs when validating ADD", () => {
    const before = structuredClone(product);
    expect(validatePhotoBatch([candidate()], [product], [], false)[0].status).toBe("ready");
    expect(product).toEqual(before);
  });
  it("reports unmatched SKUs", () => expect(validatePhotoBatch([candidate("UNKNOWN")], [product], [], false)[0].status).toBe("unmatched"));
  it("reports ambiguous exact SKUs rather than guessing", () => expect(validatePhotoBatch([candidate()], [product, { ...variant, sku: product.sku }], [], false)[0].status).toBe("conflict"));
  it("reports invalid dimensions without matching or uploading", () => expect(validatePhotoBatch([{ ...candidate(), error: "Expected square 1200+ px" }], [product], [], false)[0].status).toBe("invalid"));
  it("skips repeated uploads with identical content", () => expect(validatePhotoBatch([candidate()], [product], [record], false)[0].status).toBe("duplicate"));
  it("detects duplicate content even under a different filename", () => expect(validatePhotoBatch([candidate(product.sku, 2)], [product], [record], false)[0].status).toBe("duplicate"));
  it("reports same filename with changed image content", () => expect(validatePhotoBatch([candidate(product.sku, 1, "b".repeat(64))], [product], [record], false)[0].status).toBe("conflict"));
  it("detects identical content within a batch", () => expect(validatePhotoBatch([candidate(), candidate(product.sku, 2)], [product], [], false).map((r) => r.status)).toEqual(["ready", "duplicate"]));
  it("reports conflicting numeric positions", () => expect(validatePhotoBatch([candidate(), { ...candidate(), filename: `${product.sku}_001.jpg` }], [product], [], false).map((r) => r.status)).toEqual(["conflict", "conflict"]));
  it("resumes stored but unlinked photographs", () => {
    const result = validatePhotoBatch([candidate()], [product], [{ ...record, state: "staged" }], false)[0];
    expect(result.status).toBe("ready"); expect(result.resume?.id).toBe("record");
  });
  it("allows reattaching a previously imported photograph removed from the product", () => {
    const result = validatePhotoBatch([candidate()], [{ ...product, images: [] }], [record], false)[0];
    expect(result.status).toBe("ready"); expect(result.resume?.id).toBe(record.id);
  });
  it("includes previously imported photographs in an explicitly selected REPLACE batch", () => {
    const result = validatePhotoBatch([candidate()], [product], [record], true)[0];
    expect(result.status).toBe("ready"); expect(result.resume?.id).toBe(record.id);
  });
  it("skips an existing variant photograph in ADD mode", () => expect(validatePhotoBatch([candidate(variant.sku)], [{ ...variant, images: ["existing"] }], [], false)[0].status).toBe("conflict"));
  it("allows explicit REPLACE of a variant photograph", () => expect(validatePhotoBatch([candidate(variant.sku)], [{ ...variant, images: ["existing"] }], [], true)[0].status).toBe("ready"));
  it("requires exactly one incoming photograph per variant", () => expect(validatePhotoBatch([candidate(variant.sku), candidate(variant.sku, 2, "b".repeat(64))], [variant], [], false).every((r) => r.status === "conflict")).toBe(true));
  it("rejects exceeding the product photograph limit", () => expect(validatePhotoBatch([candidate()], [{ ...product, images: Array(30).fill("existing") }], [], false)[0].status).toBe("conflict"));
  it("requires replacement confirmation before any attachment", async () => {
    let called = false;
    const db = { rpc: async () => { called = true; return { data: {}, error: null }; } } as never;
    await expect(attachBulkPhotos(db, { ids: ["id"], replace: true, confirmed: false, expected: [] })).rejects.toThrow("Confirm replacement");
    expect(called).toBe(false);
  });
  it("only sends photo identifiers, mode, and prior image references to the attachment operation", async () => {
    let captured: unknown;
    const db = { rpc: async (name: string, args: unknown) => { expect(name).toBe("attach_product_photos"); captured = args; return { data: { status: "linked", count: 1 }, error: null }; } } as never;
    await attachBulkPhotos(db, { ids: ["id"], replace: false, confirmed: false, expected: ["existing"] });
    expect(captured).toEqual({ p_ids: ["id"], p_replace: false, p_expected: ["existing"] });
  });
  it("produces escaped CSV with every requested result field and blocks spreadsheet formulas", () => {
    const csv = photoReportCsv([{ filename: "a.jpg", sku: "SKU", name: 'Name, "quoted"', status: "uploaded", url: "/stored", message: "=danger" }]);
    expect(csv).toContain("Original filename,Matched SKU,Product name,Upload status,Stored image path,Error or note");
    expect(csv).toContain('"Name, ""quoted"""'); expect(csv).toContain('"\'=danger"');
  });
});