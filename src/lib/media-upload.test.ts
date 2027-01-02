import {describe,it,expect,vi} from 'vitest';
import {expectedRepresentations,missingRepresentations,shouldRestoreCheckpoint} from './media-upload';
import {verifyUploadFamily,preflightUpload,completeSharedUpload} from './media-upload.server';
import {responsiveSources,imageDeliveryPath} from './product-images';
const id='aabbccdd-1234-4123-8123-112233445566';
function fixture(profile:'product'|'hero'='product'){
 const bucket=profile==='hero'?'hero-slides':'product-images',w=profile==='hero'?1920:1200,h=profile==='hero'?1080:1200;
 const version={id,asset_id:id,sha256:'a'.repeat(64),bucket_id:bucket,object_path:id+'/original/master.png',original_url:'/api/public/product-images/'+id+'/original/master.png',width:w,height:h,mime_type:'image/png',bytes:80,upload_state:'ready',delivery_manifest_version:'step1-v1'};
 const derivatives=expectedRepresentations(profile).map(d=>({version_id:id,role:'rendition',width:d.w,height:d.h,mime_type:d.mime,bytes:100,sha256:'b'.repeat(64),bucket_id:bucket,object_path:`${id}/optimized/w${d.w}.${d.mime==='image/jpeg'?'jpg':'webp'}`,url:`/api/public/product-images/${id}/optimized/w${d.w}.${d.mime==='image/jpeg'?'jpg':'webp'}`}));
 const files=new Map<string,number>([[version.object_path,80],...derivatives.map(d=>[d.object_path,100] as [string,number])]);
 const aliases=vi.fn(),uploads=vi.fn(),downloads=vi.fn();
 const db:any={from:(table:string)=>{let records:any[]=table==='media_versions'?[version]:table==='media_derivatives'?derivatives:[];const q:any={select:()=>q,eq:(key:string,value:unknown)=>{records=records.filter(r=>r[key]===value);return q;},in:()=>q,order:()=>q,limit:()=>q,upsert:(values:unknown)=>{aliases(values);return Promise.resolve({error:null});},update:()=>q,delete:()=>q,single:()=>Promise.resolve({data:records[0],error:records[0]?null:{message:'missing'}}),then:(fn:any)=>Promise.resolve({data:records,error:null}).then(fn)};return q;},storage:{from:()=>({list:async(folder:string)=>({data:[...files].filter(([p])=>p.slice(0,p.lastIndexOf('/'))===folder).map(([p,size])=>({name:p.split('/').pop(),metadata:{size}})),error:null}),upload:uploads,download:downloads})},rpc:vi.fn()};
 return {db,version,derivatives,files,aliases,uploads,downloads};
}
describe('complete upload manifests',()=>{
 it('requires every product JPEG and WebP size, not just the largest JPEG',()=>{expect(expectedRepresentations('product')).toHaveLength(6);expect(missingRepresentations('product',[{w:1200,h:1200,mime:'image/jpeg'}])).toHaveLength(5);});
 it('preserves all eight Hero representations and 16:9 geometry',()=>{expect(expectedRepresentations('hero')).toHaveLength(8);expect(expectedRepresentations('hero').map(d=>d.h)).toEqual([360,360,540,540,720,720,1080,1080]);});
 it('verifies physical objects without downloading existing complete images',async()=>{const f=fixture();expect((await verifyUploadFamily(f.db,f.version,'product')).complete).toBe(true);expect(f.downloads).not.toHaveBeenCalled();});
 it('detects a missing registered storage object and reports only that representation',async()=>{const f=fixture();f.files.delete(f.derivatives[2]!.object_path);const r=await verifyUploadFamily(f.db,f.version,'product');expect(r.complete).toBe(false);expect(r.missing).toEqual([{w:700,h:700,mime:'image/jpeg'}]);});
 it('detects incomplete registration even when its physical object exists',async()=>{const f=fixture();f.derivatives.pop();expect((await verifyUploadFamily(f.db,f.version,'product')).missing).toEqual([{w:1200,h:1200,mime:'image/webp'}]);});
 it('rejects wrong byte sizes instead of declaring ready',async()=>{const f=fixture();f.files.set(f.version.object_path,81);expect((await verifyUploadFamily(f.db,f.version,'product')).originalStored).toBe(false);});
 it('preflights complete content with no encoding, physical writes or downloads',async()=>{const f=fixture();const result=await preflightUpload(f.db,'actor',{hash:f.version.sha256,profile:'product',filename:'fixture.png'});expect(result.complete).toBe(true);expect(f.db.rpc).not.toHaveBeenCalled();expect(f.downloads).not.toHaveBeenCalled();expect(f.uploads).not.toHaveBeenCalled();});
 it('reuses across compatible filenames without another physical family',async()=>{const f=fixture();for(const filename of ['main.png','variant50.png','variant60.png','other.png']){const r=await completeSharedUpload(f.db,'actor',{filename,reuseHash:f.version.sha256,uploadVersion:id,master:{w:1200,h:1200,mime:'image/png',base64:''},derivatives:[]},'product');expect(r.id).toBe(id);expect(r.variants).toHaveLength(6);}expect(f.uploads).not.toHaveBeenCalled();expect(f.aliases).toHaveBeenCalledTimes(4);});
 it('refuses stale complete reuse after an object disappears',async()=>{const f=fixture();f.files.delete(f.derivatives[0]!.object_path);await expect(completeSharedUpload(f.db,'actor',{filename:'main.png',reuseHash:f.version.sha256,uploadVersion:id,master:{w:1200,h:1200,mime:'image/png',base64:''},derivatives:[]},'product')).rejects.toThrow('no longer complete');});
 it('rejects incompatible Hero geometry before storage access',async()=>{await expect(completeSharedUpload({} as never,'actor',{master:{w:1200,h:1200,mime:'image/png',base64:''}},'hero')).rejects.toThrow('1920 × 1080');});
 it('does not reuse a missing original just because all renditions exist',async()=>{const f=fixture();f.files.delete(f.version.object_path);expect((await verifyUploadFamily(f.db,f.version,'product')).complete).toBe(false);});
});
describe('durable resume and responsive URL rules',()=>{
 it('restores only completed files whose original content matches',()=>{expect(shouldRestoreCheckpoint({hash:'x',status:'uploaded'},'x')).toBe(true);expect(shouldRestoreCheckpoint({hash:'x',status:'reused'},'x')).toBe(true);expect(shouldRestoreCheckpoint({hash:'x',status:'failed'},'x')).toBe(false);expect(shouldRestoreCheckpoint({hash:'x',status:'uploaded'},'y')).toBe(false);});
 it('supports relative and approved absolute managed basket photographs',()=>{const path=`/api/public/product-images/${id}/optimized/w1200.jpg`;expect(responsiveSources('https://tallentirehouse.com'+path)).toEqual(responsiveSources(path));expect(responsiveSources(path+'?v=1')?.webp).toContain('w400.webp 400w');});
 it('does not invent responsive representations on external hosts',()=>{expect(responsiveSources(`https://evil.example/api/public/product-images/${id}/optimized/w1200.jpg`)).toBeNull();expect(imageDeliveryPath('//evil.example/image.jpg')).toBe('//evil.example/image.jpg');});
});

describe('simulated durable reservation behaviour',()=>{
 it('rejects a concurrent contender and lets the owning checkpoint resume immediately',async()=>{
  const f=fixture();f.version.upload_state='pending';f.files.clear();let held=false;const token='4e15b99d-a9c2-4f78-9a5f-f33e7aac3650';
  f.db.rpc=vi.fn(async(name:string,p:any)=>name==='media_reserve_upload'?{data:{version:f.version},error:null}:{data:held&&p.p_token!==token?null:(held=true,token),error:null});
  const request={hash:f.version.sha256,profile:'product' as const,filename:'pending.png'};
  const first=await preflightUpload(f.db,'actor',request);expect(first.lease).toBe(token);expect(first.missing).toHaveLength(6);
  await expect(preflightUpload(f.db,'actor',request)).rejects.toThrow('another window');
  const resume=await preflightUpload(f.db,'actor',{...request,versionId:first.versionId,lease:first.lease});expect(resume.lease).toBe(token);expect(f.downloads).not.toHaveBeenCalled();expect(f.uploads).not.toHaveBeenCalled();
 });
 it('retains a valid original while reporting only missing renditions for repair',async()=>{
  const f=fixture();f.version.upload_state='pending';f.files.delete(f.derivatives[0]!.object_path);f.db.rpc=vi.fn(async(name:string)=>({data:name==='media_reserve_upload'?{version:f.version}:'4e15b99d-a9c2-4f78-9a5f-f33e7aac3650',error:null}));
  const r=await preflightUpload(f.db,'actor',{hash:f.version.sha256,profile:'product',filename:'repair.png'});expect(r.originalStored).toBe(true);expect(r.missing).toEqual([{w:400,h:400,mime:'image/jpeg'}]);expect(f.uploads).not.toHaveBeenCalled();
 });
 it('can skip global filename checks for independently validated product and Hero entry points',async()=>{
  const f=fixture();const original=f.db.from;const aliasRead=vi.fn();f.db.from=(table:string)=>{if(table==='media_aliases'){aliasRead();throw new Error('Global check invoked');}return original(table);};
  expect((await preflightUpload(f.db,'actor',{hash:f.version.sha256,profile:'product',filename:'image.png',allowConflict:true})).complete).toBe(true);expect(aliasRead).not.toHaveBeenCalled();
 });
});

describe('historical file boundary',()=>{
 it('reports an incomplete historical reservation without repairing or claiming it',async()=>{const f=fixture();f.files.delete(f.derivatives[0]!.object_path);f.version.delivery_manifest_version='';f.db.rpc=vi.fn(async()=>({data:{version:f.version},error:null}));await expect(preflightUpload(f.db,'actor',{hash:f.version.sha256,profile:'product',filename:'legacy.png'})).rejects.toThrow('Historical image family is incomplete');expect(f.db.rpc).toHaveBeenCalledTimes(1);expect(f.uploads).not.toHaveBeenCalled();});
});
