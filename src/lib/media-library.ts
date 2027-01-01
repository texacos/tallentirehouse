export type MediaVersion = { id: string; asset_id: string; version: number; original_url: string; original_filename: string | null; relative_path: string | null; object_path: string | null; bucket_id: string | null; bytes: number | null; width: number | null; height: number | null; original_available: boolean; upload_state: string; sha256: string | null; mime_type?: string | null };
export type MediaDerivative = { id: string; version_id: string; role: string; url: string; bytes: number | null; width: number | null; height: number | null; mime_type: string | null; object_path: string | null };
export type MediaAlias = { id: string; kind: string; value: string };
export type MediaUsage = { product_id?: string; context_type: string; context_id: string; slot: string; position: number; legacy_url: string };
export type MediaAsset = { id: string; kind: 'image' | 'video'; name: string; description: string; alt_text: string; tags: string[]; protected: boolean; protection_reason: string; provenance: string; created_at: string; versions: MediaVersion[] | null; derivatives: MediaDerivative[] | null; usages: MediaUsage[] | null; aliases: MediaAlias[] | null; folders: string[] | null; member_ids?:string[]; member_count?:number; group_kind?:string; grouping_reason?:string; logical_usages?:LogicalMediaUsage[]; category_ids?:string[]; usage_count?:number; automatically_named?:boolean; needs_review?:boolean; file_bytes?:number; name_source?:string };
export type MediaFolder = { id: string; name: string; parent_id: string | null };
export type MediaList = { items: MediaAsset[]; total: number };
export type MediaFilters = { q?: string; kind?: string; protected?: boolean; usage?: string; folder?: string; category?: string; collection?: string; format?: string; orientation?: string; source?: string; minWidth?: number; maxBytes?: number; from?: string; until?: string; sort?: string; page?: number; size?: number };
export type LogicalMediaUsage={logical_key:string;title:string;label:string;product_id:string|null;product_sku:string|null;variant_sku:string|null;variant_name:string|null;context_type:string;context_id:string;position:number};
export type MediaPreferences={view?:'grid'|'list';size?:number;sidebar?:boolean;expanded?:string[];filters?:MediaFilters;scroll?:number;detail?:string|null;selected?:string[]};
export type MediaNavigation={categories:{id:string;label:string;slug:string;parent_id:string|null;count:number}[];folders:(MediaFolder&{count:number})[];counts:Record<string,number>;sections:{title:string;count:number}[]};
export function mediaThumbnail(a:MediaAsset){const sources=[...(a.derivatives??[]).filter(d=>d.role!=='poster').map(d=>({url:d.url,width:d.width})),...(a.versions??[]).filter(v=>v.upload_state==='ready').map(v=>({url:v.original_url,width:v.width}))].filter(d=>d.width&&d.width>=300).sort((a,b)=>(a.width??0)-(b.width??0));return mediaPoster(a)||sources[0]?.url||mediaUrl(a);}
export function selectionRange(ids:readonly string[],selected:readonly string[],anchor:string,id:string){const x=ids.indexOf(anchor),y=ids.indexOf(id);return x<0||y<0?[...new Set([...selected,id])]:[...new Set([...selected,...ids.slice(Math.min(x,y),Math.max(x,y)+1)])];}
export function mediaBatches<T>(items:readonly T[],size=100):T[][]{if(size<1)throw new Error('Invalid batch size');const out:T[][]=[];for(let i=0;i<items.length;i+=size)out.push(items.slice(i,i+size));return out;}

export function mediaUrl(a: MediaAsset): string {
  const rendition = a.derivatives?.find(d => d.role === 'rendition' && d.object_path?.endsWith('/w1200.jpg'));
  return rendition?.url ?? a.versions?.find(v => v.upload_state === 'ready')?.original_url ?? '';
}
export function mediaPoster(a: MediaAsset): string { return a.derivatives?.find(d => d.role === 'poster')?.url ?? ''; }
export function formatMediaBytes(n: number): string { return `${(n / 1024 / 1024).toFixed(2)} MiB`; }
export function inheritedImage(main: readonly string[], explicit?: string | null): string { return explicit?.trim() || main[0] || ''; }
export function mayRemoveMedia(a: Pick<MediaAsset, 'protected' | 'usages'>): boolean { return !a.protected && !a.usages?.length; }
export type MediaMatch = { status: 'matched' | 'ambiguous' | 'missing' | 'inherited'; url: string; assetId?: string; candidates?: string[] };
/** Stable IDs first, then exact known URLs, relative paths, filenames/aliases. Never guess ambiguous references. */
export function matchMediaReference(value: string, assets: readonly MediaAsset[]): MediaMatch {
 const ref=value.trim(); if(!ref) return {status:'inherited',url:''};
 const tiers=[assets.filter(a=>a.id===ref.replace(/^media:/,'')||a.member_ids?.includes(ref.replace(/^media:/,''))),assets.filter(a=>a.versions?.some(v=>v.original_url===ref)||a.derivatives?.some(d=>d.role!=='poster'&&d.url===ref)||a.aliases?.some(x=>x.kind==='url'&&x.value===ref)),assets.filter(a=>a.versions?.some(v=>v.relative_path===ref)||a.aliases?.some(x=>x.kind==='relative_path'&&x.value===ref)),assets.filter(a=>a.versions?.some(v=>v.original_filename===ref)||a.aliases?.some(x=>x.kind==='filename'&&x.value===ref))];
 for(const [tier,matches] of tiers.entries()){ if(matches.length>1)return {status:'ambiguous',url:'',candidates:matches.map(a=>a.id)};const a=matches[0];if(a)return {status:'matched',url:tier===1?ref:mediaUrl(a),assetId:a.id}; }
 return {status:'missing',url:''};
}

export type MediaEditInput={ids:string[];name?:string;alt_text?:string;description?:string;tags?:string[];protected?:boolean;protection_reason?:string;folder?:string;removeFolder?:boolean;moveFromFolder?:string;addTag?:string;undoName?:boolean};

export function changedMediaDetails(a:MediaAsset,values:{name:string;alt_text:string;description:string;tags:string[];protected:boolean;protection_reason:string}):MediaEditInput{const patch:MediaEditInput={ids:[a.id]};for(const key of ['name','alt_text','description','protection_reason'] as const)if(values[key]!==a[key])patch[key]=values[key];if(values.protected!==a.protected)patch.protected=values.protected;if(JSON.stringify(values.tags)!==JSON.stringify(a.tags))patch.tags=values.tags;return patch;}
