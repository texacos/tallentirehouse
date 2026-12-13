import { Fragment } from "react";
import { parseRichText, type Inline } from "@/lib/rich-text";

function Line({ parts }: { parts: Inline[] }) {
  return (
    <>
      {parts.map((p, i) =>
        p.bold ? <strong key={i} className="font-semibold text-foreground">{p.text}</strong>
        : p.italic ? <em key={i}>{p.text}</em>
        : <Fragment key={i}>{p.text}</Fragment>,
      )}
    </>
  );
}

export function RichText({ text }: { text: string | null | undefined }) {
  if (!text) return null;
  return (
    <>
      {parseRichText(text).map((b, i) =>
        b.type === "list" ? (
          <ul key={i} className="my-1 list-disc space-y-0.5 pl-5 whitespace-normal">
            {b.items.map((it, j) => <li key={j}><Line parts={it} /></li>)}
          </ul>
        ) : (
          <div key={i}>
            {b.lines.map((l, j) => (
              <Fragment key={j}>{j > 0 && "\n"}<Line parts={l} /></Fragment>
            ))}
          </div>
        ),
      )}
    </>
  );
}
