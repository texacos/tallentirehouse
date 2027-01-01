"""Prepare repeatable registration staging CSV; never copies or changes media files.
Usage: python3 .lovable/media/register.py AUDIT_JSON OUTPUT_CSV
Registration is reversible by retiring this run's metadata, never physical files.
"""
import csv,json,re,sys,uuid
from collections import defaultdict
from pathlib import Path
NS=uuid.UUID('c70f489e-7d95-4203-b8ca-11a9ce19c858')
def group(url):
 m=re.match(r'/api/public/(product|hero)-images/([^/]+)/',url)
 if m:return ':'.join(m.groups())
 m=re.match(r'(/products/[^/]+/\d+)(?:-w\d+)?\.\w+$',url)
 return 'static:'+m[1] if m else url

def prepare(report):
 groups=defaultdict(list)
 counters=defaultdict(int)
 for r in report['assignments']:
  if r['context_type']=='code':
   k=(r['context_type'],r['context_id'],r['slot']);counters[k]+=1;r['position']=counters[k]
 for i in report['items']:
  if i['status']!='ok':raise ValueError('Unverified item: '+i['key'])
  groups[group(i['url'])].append(i)
 rows=[]
 for key,items in sorted(groups.items()):
  masters=[i for i in items if i['role']=='original']
  main=next(iter(masters),next((i for i in items if i['role']!='derivative'),items[0]))
  asset=str(uuid.uuid5(NS,key));version=str(uuid.uuid5(NS,key+':v1'))
  def locator(i):
   if i['source']=='cloud':return {'bucket_id':i['key'].split(':',1)[0],'object_path':i['key'].split(':',1)[1]}
   return {'bucket_id':None,'object_path':None}
  name=main.get('original_filename') or Path(main['url']).name
  # Legacy /original/master files were re-encoded; never claim original bytes.
  provenance='best available legacy master' if masters else 'unverified CDN rendition' if main['source']=='cdn' else 'legacy delivery file; original unavailable'
  v={'id':version,'asset_id':asset,'version':1,'original_url':main['url'],'original_filename':main.get('original_filename'),'relative_path':None,'sha256':main['sha256'],'bytes':main['bytes'],'original_available':False,**locator(main)}
  derivatives=[{'version_id':version,'role':'rendition','url':i['url'],'bytes':i['bytes'],'sha256':i['sha256'],**locator(i)} for i in items if i!=main]
  usages=[{'asset_id':asset,'version_id':version,'context_type':r['context_type'],'context_id':r['context_id'],'slot':r['slot'],'position':r['position'],'legacy_url':r['url']} for r in report['assignments'] if group(r['url'])==key]
  aliases=[{'asset_id':asset,'kind':'url','value':i['url']} for i in items]
  if main.get('original_filename'):aliases.append({'asset_id':asset,'kind':'filename','value':main['original_filename']})
  for r in report['assignments']:
   if group(r['url'])==key and r.get('sku'):aliases.append({'asset_id':asset,'kind':'sku','value':r['sku']})
  aliases=list({(a['kind'],a['value']):a for a in aliases}.values())
  rows.append((key,{'asset':{'id':asset,'kind':'video' if Path(main['url']).suffix.lower() in {'.mp4','.webm','.mov'} else 'image','name':name,'registration_key':key,'provenance':provenance,'search_text':' '.join([name,key]+[a['value'] for a in aliases])},'version':v,'derivatives':derivatives,'usages':usages,'aliases':aliases,'physical_files':len(items)}))
 return rows
if __name__=='__main__':
 report=json.loads(Path(sys.argv[1]).read_text());rows=prepare(report)
 with open(sys.argv[2],'w') as f:
  w=csv.writer(f);w.writerow(['source_key','payload']);w.writerows((k,json.dumps(v)) for k,v in rows)
 print(json.dumps({'groups':len(rows),'files':sum(v['physical_files'] for _,v in rows),'usages':sum(len(v['usages']) for _,v in rows),'unresolved_cdn':sum(v['asset']['provenance']=='unverified CDN rendition' for _,v in rows)}))
