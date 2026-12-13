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
  it("breadcrumbs include the group and every parent in order", () => {
    const clothing = buildCategoryTree([row("group-clothing", null), row("women", "group-clothing"), row("dresses", "women")]);
    expect(clothing.ancestry("dresses").map((c) => c.slug)).toEqual(["group-clothing", "women", "dresses"]);
  });
  it("breadcrumbs preserve non-clothing ancestry", () => expect(tree.ancestry("canvas").map((c) => c.slug)).toEqual(["home", "fabric", "canvas"]));
  it("unknown or missing categories have no breadcrumb path", () => {
    expect(tree.ancestry("missing")).toEqual([]);
    expect(tree.ancestry(undefined)).toEqual([]);
  });
});
