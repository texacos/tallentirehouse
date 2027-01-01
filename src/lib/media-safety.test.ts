import { describe, expect, it, vi } from "vitest";
import { removeProductImage, purgeManagedImages, storeProductImage } from "./product-images.server";
import { removeSlideAssets, storeSlideAssets } from "./hero.server";

const id = "aabbccdd-1234-4123-8123-112233445566";
const client = () => ({ storage: { from: vi.fn(() => { throw new Error("Physical storage must not be touched"); }) } });

describe("Phase 1 media safety", () => {
  it("retains product and variant files when the legacy removal endpoint is called", async () => {
    const db = client();
    await removeProductImage(db as never, id);
    expect(db.storage.from).not.toHaveBeenCalled();
  });
  it("retains previous Hero files after slide detachment or replacement", async () => {
    const db = client();
    await removeSlideAssets(db as never, id);
    expect(db.storage.from).not.toHaveBeenCalled();
  });
  it("never purges files when products are deleted, even with no surviving gallery reference", async () => {
    const db = client();
    expect(await purgeManagedImages(db as never, [`/api/public/product-images/${id}/optimized/w1200.jpg`])).toEqual([]);
    expect(db.storage.from).not.toHaveBeenCalled();
  });
  it("still rejects malformed product and Hero image IDs", async () => {
    await expect(removeProductImage(client() as never, "../other")).rejects.toThrow("Invalid image reference");
    await expect(removeSlideAssets(client() as never, "../other")).rejects.toThrow("Invalid slide reference");
  });
  it.each(["product", "hero"])("retains partial %s uploads after a network failure", async (kind) => {
    // A minimal PNG header is sufficient for the existing server signature/dimension validator.
    const asset = (w: number, h: number) => {
      const bytes = new Uint8Array(32);
      bytes.set([0x89, 0x50, 0x4e, 0x47], 0);
      bytes.set([0x49, 0x48, 0x44, 0x52], 12);
      const view = new DataView(bytes.buffer);
      view.setUint32(16, w); view.setUint32(20, h);
      return { w, h, mime: "image/png", base64: btoa(String.fromCharCode(...bytes)) };
    };
    const upload = vi.fn().mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: { message: "Network interrupted" } });
    const remove = vi.fn();
    const db = { storage: { from: vi.fn(() => ({ upload, remove })) } };
    const pending = kind === "product"
      ? storeProductImage(db as never, id, asset(1200, 1200), [asset(400, 400)])
      : storeSlideAssets(db as never, id, asset(1920, 1080), [asset(640, 360)]);
    await expect(pending).rejects.toThrow("Upload failed");
    expect(upload).toHaveBeenCalledTimes(2);
    expect(remove).not.toHaveBeenCalled();
  });
});