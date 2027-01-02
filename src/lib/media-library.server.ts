import type { SupabaseClient } from '@supabase/supabase-js';
import { decodeBase64, inspectImage, storeSlideAssets } from './hero.server';
import { storeProductImage } from './product-images.server';
import type { HeroVariant } from './hero';
import type { IncomingAsset } from './product-images.server';
import { primaryImageUrl } from './product-images';
import type { MediaAsset, MediaMatch } from './media-library';
type Db = SupabaseClient<any, any, any>;
export async function digestMedia(bytes: Uint8Array): Promise<string> { return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes as Uint8Array<ArrayBuffer>))].map(b=>b.toString(16).padStart(2,'0')).join(''); }
/** Partial/repeated uploads only reuse a path after checking its exact bytes; never overwrite. */
export function retrySafeStorage(db: Db): Db {
 return { storage: { from: (bucket: string) => ({ upload: async (path: string,bytes: Uint8Array,options: object) => {
  const result=await db.storage.from(bucket).upload(path,bytes,options); if(!result.error)return result;
  if(!/already exists|duplicate/i.test(result.error.message))return result;
  const prior=await db.storage.from(bucket).download(path); if(prior.error||!prior.data)return result;
  if(await digestMedia(new Uint8Array(await prior.data.arrayBuffer()))!==await digestMedia(bytes))throw new Error('Stored file conflicts with this upload. No file was overwritten.');
  return {data:{path},error:null};
 }}) } } as unknown as Db;
}
export async function storeSharedImage(db: Db, actorId: string, input: {filename:string; relativePath?:string; master:IncomingAsset; derivatives:IncomingAsset[];reuseHash?:string;uploadLease?:string;uploadVersion?:string}, profile: 'product'|'hero'|'raw') {
 const {completeSharedUpload}=await import('./media-upload.server');
 try{return await completeSharedUpload(db,actorId,input,profile);}catch(e){if(input.uploadLease&&input.uploadVersion)await db.from("media_upload_leases").delete().eq("version_id",input.uploadVersion).eq("token",input.uploadLease).eq("actor_id",actorId);throw e;}
}
export async function resolveMedia(db: Db, ref:string):Promise<MediaMatch> {
 const r=await db.rpc('media_resolve_reference',{p_reference:ref.trim()});
 if(r.error)throw new Error('Could not match the media reference.');
 return r.data as MediaMatch;
}

/** Resolve only media-bearing cells. Blank cells and every unrelated CSV field are untouched. */
export async function resolveCsvMedia(db:Db, fields:Record<string,unknown>) {
 const report:Array<{reference:string;status:string;assetId?:string}>=[];
 async function resolve(value:string){if(!value.trim())return value;const match=await resolveMedia(db,value);report.push({reference:value,status:match.status,...(match.assetId?{assetId:match.assetId}:{})});
 if(match.status==='ambiguous')throw new Error(`Media reference "${value}" is ambiguous. Use media:<asset ID> or resolve its filename aliases.`);
 if(match.status==='matched')return match.url;
 // Preserve URL compatibility for existing historical/externally served images; never fetch them.
 if(value.startsWith('/')||/^https?:\/\//i.test(value))return value;
 throw new Error(`Media reference "${value}" was not found in the Media Library.`);
 }
 if(Array.isArray(fields['images'])){const images:string[]=[];for(const v of fields['images'])images.push(await resolve(String(v)));fields['images']=images;}
 if(Array.isArray(fields['variants'])){const variants:Array<Record<string,unknown>>=[];for(const raw of fields['variants']){const v={...raw as Record<string,unknown>};if(typeof v['image']==='string'&&v['image'].trim())v['image']=await resolve(v['image']);variants.push(v);}fields['variants']=variants;}
 return report;
}

/** Discover exact SKU/category associations, never assign a product photograph automatically. */
export async function recordMediaAssociation(db:Db,assetId:string,filename:string){
 const {parsePhotoFilename}=await import('./bulk-photos');const sku=parsePhotoFilename(filename)?.sku;if(!sku)return;
 const p=await db.from('products').select('id,sku,categories').eq('sku',sku).limit(2);
 const v=await db.from('product_variants').select('id,sku,products(categories)').eq('sku',sku).eq('is_active',true).eq('is_default',false).limit(2);
 if(p.error||v.error)throw new Error('Image stored; SKU associations need retry.');
 if((p.data?.length??0)+(v.data?.length??0)!==1)return;
 const categories=(p.data?.[0]?.categories??(v.data?.[0]?.products as any)?.categories??[]) as string[];
 const a=await db.from('media_aliases').upsert([{asset_id:assetId,kind:'sku',value:sku},...categories.map(c=>({asset_id:assetId,kind:'sku',value:'category:'+c}))],{onConflict:'asset_id,kind,value'});if(a.error)throw new Error('Image stored; association metadata needs retry.');
}
