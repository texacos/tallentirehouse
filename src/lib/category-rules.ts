export function slugify(label: string): string {
  return label
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Why a category cannot be deleted, or null when it can. */
export function deleteBlocker(childCount: number, productCount: number): string | null {
  if (childCount > 0) return `It still contains ${childCount} categor${childCount === 1 ? "y" : "ies"}. Move or delete them first.`;
  if (productCount > 0) return `${productCount} product${productCount === 1 ? " is" : "s are"} still in it. Move them or hide the category instead.`;
  return null;
}
