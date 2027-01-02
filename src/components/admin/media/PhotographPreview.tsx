import { cn } from "@/lib/utils";

/** The Media Library's photograph preview, also used for expanded variant photographs. */
export function PhotographPreview({ src, alt, width = 700, height = 700, className }: {
  src: string; alt: string; width?: number; height?: number; className?: string;
}) {
  return <img src={src} alt={alt} width={width} height={height} className={cn("w-full max-h-[56dvh] object-contain", className)} />;
}