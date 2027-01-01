import {describe,it,expect} from 'vitest';
import {mediaBatches,selectionRange,mediaThumbnail,matchMediaReference,type MediaAsset} from './media-library';
const photograph={id:'canonical',kind:'image',name:'Square cushion',description:'',alt_text:'',tags:[],protected:false,protection_reason:'',provenance:'uploaded',created_at:'2027-01-01',versions:[{id:'v',asset_id:'legacy-member',version:1,original_url:'/legacy-member/master.jpg',original_filename:null,relative_path:null,object_path:null,bucket_id:null,bytes:100,width:1200,height:1200,original_available:false,upload_state:'ready',sha256:'verified'}],derivatives:[{id:'thumb',version_id:'v',role:'rendition',url:'/legacy-member/w400.jpg',bytes:10,width:400,height:400,mime_type:'image/jpeg',object_path:'w400.jpg'},{id:'full',version_id:'v',role:'rendition',url:'/legacy-member/w1200.jpg',bytes:80,width:1200,height:1200,mime_type:'image/jpeg',object_path:'optimized/w1200.jpg'}],aliases:[],usages:[],folders:[],member_ids:['canonical','legacy-member']} satisfies MediaAsset;
describe('Phase 5B organisation safety',()=>{
 it('processes 250 photographs as one operation with safe internal batches',()=>{const ids=Array.from({length:250},(_,i)=>i);const batches=mediaBatches(ids);expect(batches.map(x=>x.length)).toEqual([100,100,50]);expect(batches.flat()).toEqual(ids);});
 it('never creates empty extra batches for exact multiples',()=>{expect(mediaBatches(Array.from({length:200},(_,i)=>i))).toHaveLength(2);});
 it('rejects an invalid internal batch size',()=>{expect(()=>mediaBatches([1],0)).toThrow();});
 it('supports forward shift selection without losing existing selections',()=>{expect(selectionRange(['a','b','c','d'],['d'],'a','c')).toEqual(['d','a','b','c']);});
 it('supports backward shift selection',()=>{expect(selectionRange(['a','b','c','d'],[],'d','b')).toEqual(['b','c','d']);});
 it('does not accidentally select every item when the anchor is outside the current page',()=>{expect(selectionRange(['a','b'],['old'],'missing','b')).toEqual(['old','b']);});
 it('browses using an efficient rendition without changing the assignment representation',()=>{expect(mediaThumbnail(photograph)).toBe('/legacy-member/w400.jpg');expect(matchMediaReference('/legacy-member/master.jpg',[photograph]).url).toBe('/legacy-member/master.jpg');});
 it('identifies the grouped photograph through a historical member URL',()=>{expect(matchMediaReference('/legacy-member/w1200.jpg',[photograph])).toMatchObject({status:'matched',assetId:'canonical',url:'/legacy-member/w1200.jpg'});});
 it('matches historical stable IDs through verified visual membership',()=>{expect(matchMediaReference('media:legacy-member',[photograph])).toMatchObject({status:'matched',assetId:'canonical'});});
 it('keeps unknown originals unknown even when the visual name is meaningful',()=>{expect(photograph.versions[0].original_filename).toBeNull();expect(matchMediaReference('Square cushion.jpg',[photograph]).status).toBe('missing');});
});
