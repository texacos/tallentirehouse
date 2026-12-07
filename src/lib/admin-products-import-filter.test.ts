import { describe, expect, it, vi } from "vitest";
import { computeMeta, queryProducts } from "./admin-products.server";
import { listFiltersSchema } from "./admin-products.types";

const BATCH_ID = "6f4a1ee8-9775-4ae9-b94c-d7f6f79cc3d1";

describe("Products CSV import filters", () => {
  it("filters the product query by the exact selected import batch", async () => {
    const eq = vi.fn().mockReturnThis();
    const order = vi.fn().mockReturnThis();
    const range = vi.fn().mockResolvedValue({ data: [], error: null, count: 0 });
    const builder = { eq, order, range };
    const select = vi.fn().mockReturnValue(builder);
    const db = {
      from: vi.fn().mockReturnValue({ select }),
      rpc: vi.fn().mockResolvedValue({ data: [], error: null }),
    };
    const filters = listFiltersSchema.parse({ importBatchId: BATCH_ID });

    await queryProducts(db as never, filters);

    expect(eq).toHaveBeenCalledWith("import_batch_id", BATCH_ID);
  });

  it("loads only the three newest import batches for the filter", async () => {
    const productSelect = vi.fn().mockResolvedValue({ data: [], error: null });
    const limit = vi.fn().mockResolvedValue({
      data: [
        { id: BATCH_ID, created_at: "2026-12-07T09:00:00Z" },
        { id: "7d8a6ef2-591e-4f4f-a57f-e63c4dc5d731", created_at: "2026-12-06T09:00:00Z" },
        { id: "9bc53ef5-97a2-46dc-bbc4-1ce0f42f6c11", created_at: "2026-12-05T09:00:00Z" },
      ],
      error: null,
    });
    const order = vi.fn().mockReturnValue({ limit });
    const batchSelect = vi.fn().mockReturnValue({ order });
    const db = {
      from: vi.fn((table: string) => ({
        select: table === "products" ? productSelect : batchSelect,
      })),
    };

    const meta = await computeMeta(db as never);

    expect(order).toHaveBeenCalledWith("created_at", { ascending: false });
    expect(limit).toHaveBeenCalledWith(3);
    expect(meta.importBatches.map((batch) => batch.createdAt)).toEqual([
      "2026-12-07T09:00:00Z",
      "2026-12-06T09:00:00Z",
      "2026-12-05T09:00:00Z",
    ]);
  });
});
