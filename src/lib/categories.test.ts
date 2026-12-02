import { describe, expect, it } from "vitest";
import { buildCategoryTree, type CategoryRow } from "./categories";

const row = (id: string, parent: string | null, sort = 0): CategoryRow => ({
  id, slug: id, label: id, parent_id: parent, sort_order: sort, image_url: null, unit: "piece",
});

describe("three-level categories", () => {
  const tree = buildCategoryTree([row("home", null), row("fabric", "home"), row("canvas", "fabric"), row("cushions", "home", 1)]);
  it("a category's filter includes its sub-categories", () => expect(tree.resolve("fabric")).toEqual(["fabric", "canvas"]));
  it("a group's filter includes sub-categories", () => expect(tree.resolve("home")).toContain("canvas"));
  it("a sub-category filters only itself", () => expect(tree.resolve("canvas")).toEqual(["canvas"]));
});
