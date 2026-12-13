import { describe, expect, it } from "vitest";
import { parseInline, parseRichText, stripRichText, toggleBullets } from "./rich-text";

describe("rich text", () => {
  it("bolds double-star pairs", () => {
    expect(parseInline("**Product details** here")).toEqual([
      { text: "Product details", bold: true }, { text: " here" },
    ]);
  });
  it("italicises single-star pairs", () => {
    expect(parseInline("a *soft* b")[1]).toEqual({ text: "soft", italic: true });
  });
  it("leaves unmatched stars as text", () => {
    expect(parseInline("5 * 3 and **open")).toEqual([{ text: "5 * 3 and **open" }]);
  });
  it("groups consecutive bullet lines into one list", () => {
    const b = parseRichText("Intro\n- one\n- two\nEnd");
    expect(b.map((x) => x.type)).toEqual(["para", "list", "para"]);
    expect(b[1]!.type === "list" && b[1]!.items.length).toBe(2);
  });
  it("strips markers", () => {
    expect(stripRichText("**A** *b*\n- c")).toBe("A b\nc");
  });
  it("toggles bullets on selected lines", () => {
    expect(toggleBullets("x\ny", 0, 3).value).toBe("- x\n- y");
    expect(toggleBullets("- x\n- y", 0, 7).value).toBe("x\ny");
  });
});
