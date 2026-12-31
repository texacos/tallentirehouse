export const MAX_BULK_PHOTOS = 100;
export type PhotoTarget = {
  kind: "product" | "variant"; id: string; productId: string; sku: string;
  name: string; images: string[]; expected: string[] | string;
};
export type PhotoHistory = {
  id: string; target_id: string; kind: string; filename: string;
  source_hash: string; image_url: string; state: "staged" | "linked";
};
export type PhotoCandidate = { filename: string; hash: string; sku: string; sequence: number; error: string };
export type PhotoValidation = {
  status: "ready" | "invalid" | "unmatched" | "duplicate" | "conflict";
  message: string; target?: PhotoTarget; resume?: PhotoHistory;
};

export function parsePhotoFilename(filename: string): { sku: string; sequence: number } | null {
  const match = /^([A-Za-z0-9-]+)_([0-9]{2,})\.jpe?g$/i.exec(filename);
  if (!match) return null;
  const sequence = Number(match[2]);
  if (!Number.isSafeInteger(sequence) || sequence < 1 || sequence > 999999) return null;
  return { sku: match[1], sequence };
}

export function validatePhotoBatch(candidates: PhotoCandidate[], targets: PhotoTarget[], history: PhotoHistory[], replace: boolean): PhotoValidation[] {
  const seenHashes = new Set<string>();
  return candidates.map((candidate) => {
    const { filename, hash, sku, sequence, error } = candidate;
    if (error) return { status: "invalid", message: error };
    const matches = targets.filter((t) => t.sku === sku);
    if (!matches.length) return { status: "unmatched", message: "No existing product or variant has this exact SKU." };
    if (matches.length !== 1) return { status: "conflict", message: "SKU matches more than one product or variant." };
    const target = matches[0];
    const scoped = history.filter((h) => h.target_id === target.id && h.kind === target.kind);
    const sameName = scoped.find((h) => h.filename === filename);
    if (sameName && sameName.source_hash !== hash) return { target, status: "conflict", message: "Filename previously uploaded with different content." };
    const sameContent = scoped.find((h) => h.source_hash === hash);
    if (sameContent?.state === "linked" && target.images.includes(sameContent.image_url) && !replace) return { target, status: "duplicate", message: "Identical content already uploaded to this product or variant." };
    const samePosition = candidates.filter((c) => !c.error && c.sku === sku && c.sequence === sequence);
    if (samePosition.length > 1) return { target, status: "conflict", message: "Multiple filenames use the same SKU and photo number. Exclude one, then validate again." };
    const hashKey = `${target.kind}:${target.id}:${hash}`;
    if (seenHashes.has(hashKey)) return { target, status: "duplicate", message: "Identical content occurs more than once for this SKU in the batch." };
    seenHashes.add(hashKey);
    if (target.kind === "variant") {
      if (target.images.length && !replace) return { target, status: "conflict", message: "Variant already has one photograph. Skipped in ADD mode." };
      if (candidates.filter((c) => !c.error && c.sku === sku).length > 1) return { target, status: "conflict", message: "A variant supports only one photograph. Exclude extras, then validate again." };
    }
    const incoming = candidates.filter((c) => !c.error && c.sku === sku).length;
    if (target.kind === "product" && (replace ? incoming : target.images.length + incoming) > 30) return { target, status: "conflict", message: "A product supports at most 30 photographs. Exclude extras, then validate again." };
    return { target, status: "ready", message: sameContent ? "Ready to resume — photograph already stored." : "Ready to upload", ...(sameContent ? { resume: sameContent } : {}) };
  });
}

export function photoReportCsv(rows: { filename: string; sku: string; name: string; status: string; url: string; message: string }[]): string {
  const cell = (value: string) => `"${(/^[=+\-@\t\r]/.test(value) ? "'" + value : value).replace(/"/g, '""')}"`;
  return "\uFEFF" + ["Original filename,Matched SKU,Product name,Upload status,Stored image path,Error or note", ...rows.map((r) => [r.filename, r.sku, r.name, r.status, r.url, r.message].map(cell).join(","))].join("\r\n");
}