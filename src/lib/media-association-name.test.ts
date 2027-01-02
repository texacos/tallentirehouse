import { describe, expect, it } from "vitest";
import { associationBaseName, associationName, tidySize } from "./media-association-name";

describe("descriptive photograph names", () => {
  it("names a product photograph with the saved product name and sequence", () => {
    expect(associationName(associationBaseName("Small Tree Silk Cushion – Black/Blue"), 1)).toBe("Small Tree Silk Cushion – Black/Blue – 01");
    expect(associationName(associationBaseName("Double Sided Ikat Cushion – Zip – Black/Pink"), 2)).toBe("Double Sided Ikat Cushion – Zip – Black/Pink – 02");
  });
  it("adds variant size without repeating the colour already in the product name", () => {
    expect(associationName(associationBaseName("Feather Cotton Cushion – Fuchsia Red", { colour: "Fuchsia Red", size: '60 x 40cm / 24" x 16"' }), 1)).toBe("Feather Cotton Cushion – Fuchsia Red – 60 × 40 cm – 01");
  });
  it("adds variant colour then size when neither is in the product name", () => {
    expect(associationBaseName("Travel Purse", { colour: "Vetiver", size: "Small (18x11x2cm)" })).toBe("Travel Purse – Vetiver – Small (18x11x2cm)");
  });
  it("never appends Various as a colour but keeps it in the saved name", () => {
    expect(associationBaseName("Silk Scarf", { colour: "Various", size: "" })).toBe("Silk Scarf");
    expect(associationBaseName("Ikat Offcuts – Various", { colour: "various" })).toBe("Ikat Offcuts – Various");
  });
  it("tidies metric sizes and leaves others as written", () => {
    expect(tidySize('50 x 50cm / 20" x 20"')).toBe("50 × 50 cm");
    expect(tidySize("S/M")).toBe("S/M");
  });
});
