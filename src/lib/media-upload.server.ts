import type {SupabaseClient} from '@supabase/supabase-js';
import {expectedRepresentations,missingRepresentations,type UploadProfile,type Preflight} from './media-upload';
type Db=SupabaseClient<any,any,any>;
/** Two bounded directory listings for a managed family, never download image content for preflight. */
export async function verifyUploadFamily(db:Db,version:any,profile:UploadProfile){
 const d=await db.from('media_derivatives').select('*').eq('version_id',version.id).eq('role','rendition');if(d.error)throw new Error('Could not check image manifest.');
 const entries=[{...version,url:version.original_url},...(d.data??[])];
 const listings=new Map<string,any[]>();
 for(const e of entries){if(!e.bucket_id||!e.object_path)continue;const folder=e.object_path.slice(0,e.object_path.lastIndexOf('/')),key=e.bucket_id+':'+folder;if(listings.has(key))continue;
 const r=await db.storage.from(e.bucket_id).list(folder,{limit:100});if(r.error)throw new Error('Could not verify stored image availability. Retry safely.');listings.set(key,r.data??[]);}
 function present(e:any){if(!e.bucket_id||!e.object_path)return false;const folder=e.object_path.slice(0,e.object_path.lastIndexOf('/'));return (listings.get(e.bucket_id+':'+folder)??[]).some(f=>f.name===e.object_path.split('/').pop()&&Number(f.metadata?.size)===Number(e.bytes)&&Number(e.bytes)>0);}
 const originalStored=present(version);const valid=(d.data??[]).filter((e:any)=>present(e));const missing=missingRepresentations(profile,valid.map((e:any)=>({w:e.width,h:e.height,mime:e.mime_type})));
 return {originalStored,missing,derivatives:valid,complete:originalStored&&missing.length===0};
}
export async function preflightUpload(db:Db,actor:string,input:{hash:string;profile:UploadProfile;filename:string;relativePath?:string;versionId?:string;claim?:boolean;allowConflict?:boolean;lease?:string}):Promise<Preflight>{
 const bucket=input.profile==='hero'?'hero-slides':'product-images';
 if(!input.allowConflict){const a=await db.from('media_aliases').select('asset_id').eq('kind','filename').eq('value',input.filename).limit(101);if(a.error)throw new Error('Could not check filename conflicts.');if(a.data?.length){const v=await db.from('media_versions').select('sha256').in('asset_id',a.data.map((x:any)=>x.asset_id));if(v.error)throw new Error('Could not check filename content.');if(v.data?.some((x:any)=>x.sha256!==input.hash))throw new Error('Filename conflict: rename the file or explicitly allow conflicting names.');}}
 let q=db.from('media_versions').select('*').eq('sha256',input.hash).eq('bucket_id',bucket).order('id').limit(20);if(input.versionId)q=q.eq('id',input.versionId);
 const candidates=await q;if(candidates.error)throw new Error('Could not check existing content.');
 for(const v of candidates.data??[]){const result=await verifyUploadFamily(db,v,input.profile);if(result.complete&&v.upload_state==='ready')return {hash:input.hash,profile:input.profile,versionId:v.id,complete:true,originalStored:true,missing:[]};}
 if(input.claim===false)throw new Error('Reusable image is no longer complete. Retry the upload check.');
 const r=await db.rpc('media_reserve_upload',{p_hash:input.hash,p_profile:input.profile,p_filename:input.filename,p_relative:input.relativePath??'',p_actor:actor,p_kind:'image'});if(r.error)throw new Error('Could not reserve upload.');const v=r.data.version;
 if(v.delivery_manifest_version!=='step1-v1')throw new Error('Historical image family is incomplete. It was not altered; review it separately.');
 const claim=await db.rpc('media_claim_upload',{p_version:v.id,p_actor:actor,...(input.lease&&input.versionId===v.id?{p_token:input.lease}:{})});if(claim.error||!claim.data)throw new Error('This photograph is being uploaded in another window. Retry after it completes.');
 const family=await verifyUploadFamily(db,v,input.profile);
 return {hash:input.hash,profile:input.profile,versionId:v.id,lease:claim.data,complete:false,originalStored:family.originalStored,missing:family.missing};
}
export async function completeSharedUpload(db:Db,actor:string,input:any,profile:UploadProfile){
 const {decodeBase64,inspectImage}=await import('./hero.server');const {digestMedia,retrySafeStorage,recordMediaAssociation}=await import('./media-library.server');
 const bytes=input.master.base64?decodeBase64(input.master.base64):null;const info=bytes?inspectImage(bytes):{width:input.master.w,height:input.master.h,mime:input.master.mime};
 if(!info||info.mime!==input.master.mime||(bytes&&bytes.length>8*1024*1024))throw new Error('Invalid original photograph.');
 if(profile==='product'&&(info.width!==info.height||info.width<1200))throw new Error('Product photographs must be square and at least 1200 pixels.');
 if(profile==='hero'&&(info.width!==1920||info.height!==1080))throw new Error('Hero images must be 1920 × 1080 pixels.');
 const hash=bytes?await digestMedia(bytes):input.reuseHash;if(!hash)throw new Error('Original content is required.');if(input.reuseHash&&hash!==input.reuseHash)throw new Error('Original changed after preflight.');
 let flight=input.uploadVersion?{versionId:input.uploadVersion,lease:input.uploadLease,complete:!input.uploadLease}:await preflightUpload(db,actor,{hash,profile,filename:input.filename,relativePath:input.relativePath,claim:!!bytes,allowConflict:input.allowConflict});
 const vq=await db.from('media_versions').select('*').eq('id',flight.versionId).eq('sha256',hash).single();if(vq.error)throw new Error('Upload reservation changed.');const v=vq.data;
 if(profile==='hero'&&v.bucket_id!=='hero-slides'||profile!=='hero'&&v.bucket_id!=='product-images')throw new Error('Incompatible upload profile.');
 if(flight.lease){const c=await db.rpc('media_claim_upload',{p_version:v.id,p_actor:actor,p_token:flight.lease});if(c.error||c.data!==flight.lease)throw new Error('Upload ownership expired. Retry preflight.');}
 let family=await verifyUploadFamily(db,v,profile);
 if(family.originalStored&&(v.width!==info.width||v.height!==info.height||v.mime_type!==info.mime))throw new Error("Original geometry or format differs from the requested profile.");
 if(flight.complete&&!family.complete)throw new Error("Reusable image is no longer complete. Retry preflight.");
 if(!flight.complete){const safe=retrySafeStorage(db);const prefix=profile==='hero'?'/api/public/hero-images/':'/api/public/product-images/';const ext=(mime:string)=>mime==='image/jpeg'?'jpg':mime==='image/png'?'png':'webp';
 if(!family.originalStored){if(!bytes)throw new Error('Original needs to be reselected.');const path=`${v.asset_id}/original/master.${ext(info.mime)}`;const put=await safe.storage.from(v.bucket_id).upload(path,bytes,{upsert:false,contentType:info.mime,cacheControl:'31536000'});if(put.error)throw new Error('Original transfer failed. Retry to resume.');const u=await db.from('media_versions').update({object_path:path,original_url:prefix+path,bytes:bytes.length,mime_type:info.mime,width:info.width,height:info.height}).eq('id',v.id);if(u.error)throw new Error('Original stored; retry registration.');Object.assign(v,{object_path:path,original_url:prefix+path,bytes:bytes.length,mime_type:info.mime,width:info.width,height:info.height});}
 const allowed=expectedRepresentations(profile);
 for(const d of input.derivatives){if(!allowed.some(e=>e.w===d.w&&e.h===d.h&&e.mime===d.mime))throw new Error('Unexpected image representation.');if(!family.missing.some(e=>e.w===d.w&&e.h===d.h&&e.mime===d.mime))continue;const content=d.base64?decodeBase64(d.base64):bytes;if(!content)throw new Error("Missing representation content.");const actual=inspectImage(content);if(!actual||actual.width!==d.w||actual.height!==d.h||actual.mime!==d.mime||content.length>8*1024*1024)throw new Error('Invalid encoded image representation.');const path=`${v.asset_id}/optimized/w${d.w}.${ext(d.mime)}`;const put=await safe.storage.from(v.bucket_id).upload(path,content,{upsert:false,contentType:d.mime,cacheControl:'31536000'});if(put.error)throw new Error('Representation transfer failed. Retry missing files.');const reg=await db.from('media_derivatives').upsert({version_id:v.id,role:'rendition',url:prefix+path,bucket_id:v.bucket_id,object_path:path,bytes:content.length,width:d.w,height:d.h,mime_type:d.mime,sha256:await digestMedia(content)},{onConflict:'version_id,url'});if(reg.error)throw new Error('Representation stored; retry registration.');}
 family=await verifyUploadFamily(db,v,profile);if(!family.complete)throw new Error('Upload incomplete: required JPEG/WebP representations are missing. Retry in a browser with supported encoding.');
 const ready=await db.rpc('media_finish_upload',{p_version:v.id,p_actor:actor,p_token:flight.lease});if(ready.error||!ready.data)throw new Error('Upload ownership expired before completion. Retry safely.');
 }
 const aliases=[{asset_id:v.asset_id,kind:'filename',value:input.filename},...(input.relativePath?[{asset_id:v.asset_id,kind:'relative_path',value:input.relativePath}]:[])];const a=await db.from('media_aliases').upsert(aliases,{onConflict:'asset_id,kind,value'});if(a.error)throw new Error('Filename registration needs retry.');await recordMediaAssociation(db,v.asset_id,input.filename);
 if(flight.lease)await db.from('media_upload_leases').delete().eq('version_id',v.id).eq('token',flight.lease).eq('actor_id',actor);
 return {id:v.asset_id,url:profile==='product'?family.derivatives.find((d:any)=>d.width===1200&&d.mime_type==='image/jpeg').url:v.original_url,reused:flight.complete,masterPath:v.object_path,variants:family.derivatives.map((d:any)=>({w:d.width,h:d.height,path:d.object_path,mime:d.mime_type,bytes:d.bytes}))};
}
