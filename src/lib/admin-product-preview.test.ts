import { describe, expect, it } from "vitest";
import { loose, readProductPreview } from "./admin-products.server";

function database(admin: boolean) {
  const tables: string[] = [];
  const db = {
    from: (table: string) => {
      tables.push(table);
      const query = {
        select: () => query,
        eq: () => query,
        maybeSingle: async () => ({ error: null, data: table === "user_roles"
          ? (admin ? { role: "admin" } : null)
          : { slug: "draft-cushion", name: "Draft cushion", status: "draft", sell_online: false,
              stock: 1, cost_price: 15, supplier: "Private supplier", description: "**Details**", images: ["/cushion.jpg"],
              variants: [{ size: "50 x 50 cm", sku: "C-1-50", price: 39, stock: 1, weight_kg: 0.17, image: "/variant.jpg" }] } }),
      };
      return query;
    },
  };
  return { db, tables };
}

describe("private product preview", () => {
  it("refuses non-admins before reading a draft", async () => {
    const { db, tables } = database(false);
    await expect(readProductPreview(loose(db), "staff", "draft-cushion"))
      .rejects.toThrow("Not authorised");
    expect(tables).toEqual(["user_roles"]);
  });

  it("lets admins preview an unpublished product without returning private business fields", async () => {
    const { db } = database(true);
    const result = await readProductPreview(loose(db), "owner", "draft-cushion");
    expect(result?.name).toBe("Draft cushion");
    expect(result?.description).toBe("**Details**");
    expect(result?.images).toEqual(["/cushion.jpg"]);
    expect(result?.variants[0]).toMatchObject({ weight_kg: 0.17, image: "/variant.jpg" });
    expect(result).not.toHaveProperty("cost_price");
    expect(result).not.toHaveProperty("supplier");
  });
});