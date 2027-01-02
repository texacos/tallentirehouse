/** Preserve context-specific text by photograph identity, never by a changed position. */
export function alignImageAlts(previousImages: readonly string[], previousAlts: readonly string[], nextImages: readonly string[]): string[] {
  return nextImages.map(image => {
    const index = previousImages.indexOf(image);
    return index < 0 ? "" : previousAlts[index] ?? "";
  });
}
export function positionalImageAlts(images: readonly string[], alts: readonly string[]): string[] {
  return images.map((_, index) => alts[index] ?? "");
}
