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
export async function storeSharedImage(db: Db, actorId: string, input: {filename:string; relativePath?:string; master:IncomingAsset; derivatives:IncomingAsset[]}, profile: 'product'|'hero') {
 const bytes=decodeBase64(input.master.base64); const info=inspectImage(bytes);
 if(!info||info.mime!==input.master.mime||bytes.length>8*1024*1024)throw new Error('Invalid image or image exceeds 8 MB.');
 if(profile==='product'&&(info.width!==info.height||info.width<1200))throw new Error('Product photographs must be square and at least 1200 pixels.');
 if(profile==='hero'&&(info.width!==1920||info.height!==1080))throw new Error('Hero images must be 1920 × 1080 pixels.');
 const hash=await digestMedia(bytes);
 const legacy=await db.from('media_versions').select('*').eq('sha256',hash).eq('upload_state','ready').eq('bucket_id',profile==='hero'?'hero-slides':'product-images').order('id').limit(100);
 if(legacy.error)throw new Error('Could not check existing originals.');
 for(const v of legacy.data??[]){const ds=await db.from('media_derivatives').select('*').eq('version_id',v.id).eq('role','rendition');if(ds.error)throw new Error('Could not check reusable representations.');const required=profile==='hero'?1920:1200;
 if(ds.data?.some((d:any)=>d.width===required&&d.mime_type==='image/jpeg')){const aliases=[{asset_id:v.asset_id,kind:'filename',value:input.filename},...(input.relativePath?[{asset_id:v.asset_id,kind:'relative_path',value:input.relativePath}]:[])];const a=await db.from('media_aliases').upsert(aliases,{onConflict:'asset_id,kind,value'});if(a.error)throw new Error('Could not register reused filename.');await recordMediaAssociation(db,v.asset_id,input.filename);return {id:v.asset_id,url:profile==='product'?ds.data.find((d:any)=>d.width===1200&&d.mime_type==='image/jpeg')!.url:v.original_url,reused:true,masterPath:v.object_path??'',variants:ds.data.map((d:any)=>({w:d.width,h:d.height,path:d.object_path,mime:d.mime_type,bytes:d.bytes})) as HeroVariant[]};}}
 const reservation=await db.rpc('media_reserve_upload',{p_hash:hash,p_profile:profile,p_filename:input.filename,p_relative:input.relativePath??'',p_actor:actorId,p_kind:'image'});
 if(reservation.error)throw new Error('Could not reserve media upload.');
 const {asset,version,reused}=reservation.data as {asset:MediaAsset;version:{id:string;original_url:string};reused:boolean};
 const id=asset.id;
 await recordMediaAssociation(db,id,input.filename);
 if(reused){const v=await db.from('media_derivatives').select('url,width,height,mime_type,bytes,object_path').eq('version_id',version.id);if(v.error)throw new Error('Could not read reusable image representations.');return {id,url:profile==='product'?primaryImageUrl(id):version.original_url,reused:true,masterPath:version.original_url.split('/hero-images/')[1]??'',variants:(v.data??[]).filter((d:any)=>d.object_path).map((d:any)=>({w:d.width,h:d.height,path:d.object_path,mime:d.mime_type,bytes:d.bytes}))};}
 const safe=retrySafeStorage(db);
 const stored=profile==='product'?await storeProductImage(safe,id,input.master,input.derivatives):await storeSlideAssets(safe,id,input.master,input.derivatives);
 const bucket=profile==='hero'?'hero-slides':'product-images';const prefix=profile==='hero'?'/api/public/hero-images/':'/api/public/product-images/';const ext=info.mime==='image/jpeg'?'jpg':info.mime==='image/png'?'png':'webp';const path=`${id}/original/master.${ext}`;
 const update=await db.from('media_versions').update({original_url:prefix+path,object_path:path,bytes:bytes.length,mime_type:info.mime,width:info.width,height:info.height}).eq('id',version.id);if(update.error)throw new Error('Image stored; registration needs retry.');
 for(const d of input.derivatives){const e=d.mime==='image/jpeg'?'jpg':d.mime==='image/png'?'png':'webp';const p=`${id}/optimized/w${d.w}.${e}`;const r=await db.from('media_derivatives').upsert({version_id:version.id,role:'rendition',url:prefix+p,bucket_id:bucket,object_path:p,bytes:decodeBase64(d.base64).length,width:d.w,height:d.h,mime_type:d.mime,sha256:await digestMedia(decodeBase64(d.base64))},{onConflict:'version_id,url'});if(r.error)throw new Error('Image stored; rendition registration needs retry.');}
 const ready=await db.from('media_versions').update({upload_state:'ready'}).eq('id',version.id);if(ready.error)throw new Error('Image stored; completion needs retry.');
 return {id,url:profile==='product'?primaryImageUrl(id):prefix+path,reused:false,masterPath:path,variants:'variants' in stored?stored.variants as HeroVariant[]:[]};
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
