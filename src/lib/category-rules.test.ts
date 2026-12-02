import { describe, expect, it } from "vitest";
import { deleteBlocker, slugify } from "./category-rules";

describe("category rules", () => {
  it("makes web-safe slugs", () => expect(slugify("Bags & Travel")).toBe("bags-and-travel"));
  it("blocks deleting a group that has categories", () => expect(deleteBlocker(2, 0)).not.toBeNull());
  it("blocks deleting a category that has products", () => expect(deleteBlocker(0, 1)).not.toBeNull());
  it("allows deleting an empty category", () => expect(deleteBlocker(0, 0)).toBeNull());
});
