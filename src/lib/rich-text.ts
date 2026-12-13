// Tiny, safe formatter for product text: **bold**, *italics*, "- " bullet lines.
export type Inline = { text: string; bold?: boolean; italic?: boolean };
export type Block = { type: "para"; lines: Inline[][] } | { type: "list"; items: Inline[][] };

export function parseInline(line: string): Inline[] {
  const out: Inline[] = [];
  const re = /\*\*(.+?)\*\*|\*([^*\s](?:[^*]*[^*\s])?)\*/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) {
    if (m.index > last) out.push({ text: line.slice(last, m.index) });
    if (m[1] !== undefined) out.push({ text: m[1], bold: true });
    else out.push({ text: m[2]!, italic: true });
    last = m.index + m[0].length;
  }
  if (last < line.length) out.push({ text: line.slice(last) });
  return out;
}

export function parseRichText(src: string): Block[] {
  const blocks: Block[] = [];
  for (const raw of src.replace(/\r\n/g, "\n").split("\n")) {
    const bullet = /^\s*[-•]\s+(.*)$/.exec(raw);
    const prev = blocks[blocks.length - 1];
    if (bullet) {
      const item = parseInline(bullet[1]!);
      if (prev?.type === "list") prev.items.push(item);
      else blocks.push({ type: "list", items: [item] });
    } else {
      const line = parseInline(raw);
      if (prev?.type === "para") prev.lines.push(line);
      else blocks.push({ type: "para", lines: [line] });
    }
  }
  return blocks;
}

export function stripRichText(src: string): string {
  return src
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/\*([^*\s](?:[^*]*[^*\s])?)\*/g, "$1")
    .replace(/^\s*[-•]\s+/gm, "");
}

/** Wrap selection [start,end) of value with a marker; returns new value and selection. */
export function wrapSelection(value: string, start: number, end: number, marker: string) {
  const sel = value.slice(start, end) || "text";
  const next = value.slice(0, start) + marker + sel + marker + value.slice(end);
  return { value: next, start: start + marker.length, end: start + marker.length + sel.length };
}

/** Toggle "- " bullets on every line touched by the selection. */
export function toggleBullets(value: string, start: number, end: number) {
  const ls = value.lastIndexOf("\n", start - 1) + 1;
  let le = value.indexOf("\n", end);
  if (le === -1) le = value.length;
  const lines = value.slice(ls, le).split("\n");
  const allBullets = lines.every((l) => /^\s*[-•]\s+/.test(l));
  const changed = lines
    .map((l) => (allBullets ? l.replace(/^\s*[-•]\s+/, "") : `- ${l}`))
    .join("\n");
  return { value: value.slice(0, ls) + changed + value.slice(le), start: ls, end: ls + changed.length };
}
