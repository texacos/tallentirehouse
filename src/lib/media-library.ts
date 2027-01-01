export type MediaVersion = { id: string; asset_id: string; version: number; original_url: string; original_filename: string | null; relative_path: string | null; object_path: string | null; bucket_id: string | null; bytes: number | null; width: number | null; height: number | null; original_available: boolean; upload_state: string; sha256: string | null };
export type MediaDerivative = { id: string; version_id: string; role: string; url: string; bytes: number | null; width: number | null; height: number | null; mime_type: string | null; object_path: string | null };
export type MediaAlias = { id: string; kind: string; value: string };
export type MediaUsage = { product_id?: string; context_type: string; context_id: string; slot: string; position: number; legacy_url: string };
export type MediaAsset = { id: string; kind: 'image' | 'video'; name: string; description: string; alt_text: string; tags: string[]; protected: boolean; protection_reason: string; provenance: string; created_at: string; versions: MediaVersion[] | null; derivatives: MediaDerivative[] | null; usages: MediaUsage[] | null; aliases: MediaAlias[] | null; folders: string[] | null };
export type MediaFolder = { id: string; name: string; parent_id: string | null };
export type MediaList = { items: MediaAsset[]; total: number };
export type MediaFilters = { q?: string; kind?: string; protected?: boolean; usage?: string; folder?: string; sort?: string; page?: number; size?: number };
export function mediaUrl(a: MediaAsset): string {
  const rendition = a.derivatives?.find(d => d.role === 'rendition' && d.object_path?.endsWith('/w1200.jpg'));
  return rendition?.url ?? a.versions?.find(v => v.upload_state === 'ready')?.original_url ?? '';
}
export function mediaPoster(a: MediaAsset): string { return a.derivatives?.find(d => d.role === 'poster')?.url ?? ''; }
export function formatMediaBytes(n: number): string { return `${(n / 1024 / 1024).toFixed(2)} MB`; }
export function inheritedImage(main: readonly string[], explicit?: string | null): string { return explicit?.trim() || main[0] || ''; }
export function mayRemoveMedia(a: Pick<MediaAsset, 'protected' | 'usages'>): boolean { return !a.protected && !a.usages?.length; }
export type MediaMatch = { status: 'matched' | 'ambiguous' | 'missing' | 'inherited'; url: string; assetId?: string; candidates?: string[] };
/** Stable IDs first, then exact known URLs, relative paths, filenames/aliases. Never guess ambiguous references. */
export function matchMediaReference(value: string, assets: readonly MediaAsset[]): MediaMatch {
 const ref=value.trim(); if(!ref) return {status:'inherited',url:''};
 const tiers=[assets.filter(a=>a.id===ref.replace(/^media:/,'')),assets.filter(a=>a.versions?.some(v=>v.original_url===ref)||a.derivatives?.some(d=>d.role!=='poster'&&d.url===ref)||a.aliases?.some(x=>x.kind==='url'&&x.value===ref)),assets.filter(a=>a.versions?.some(v=>v.relative_path===ref)||a.aliases?.some(x=>x.kind==='relative_path'&&x.value===ref)),assets.filter(a=>a.versions?.some(v=>v.original_filename===ref)||a.aliases?.some(x=>x.kind==='filename'&&x.value===ref))];
 for(const [tier,matches] of tiers.entries()){ if(matches.length>1)return {status:'ambiguous',url:'',candidates:matches.map(a=>a.id)};const a=matches[0];if(a)return {status:'matched',url:tier===1?ref:mediaUrl(a),assetId:a.id}; }
 return {status:'missing',url:''};
}
