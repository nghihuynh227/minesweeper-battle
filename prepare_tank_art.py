import urllib.request, zipfile, io, pathlib, json, re
out=pathlib.Path('tank-art'); out.mkdir(exist_ok=True)
urls=['https://opengameart.org/sites/default/files/kenney_topdownTanksRedux.zip','https://kenney.nl/media/pages/assets/top-down-tanks-remastered/f24c234ed5-1774771973/kenney_top-down-tanks-remastered.zip','https://kenney.nl/media/pages/assets/top-down-tanks-remastered/bf8a4ac6dc-1774771973/kenney_top-down-tanks-remastered.zip']
files={}
for url in urls:
 try:
  req=urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0'})
  with urllib.request.urlopen(req,timeout=20) as res: z=zipfile.ZipFile(io.BytesIO(res.read()))
  for n in z.namelist():
   if not n.lower().endswith('.png') or 'sheet' in n.lower() or 'preview' in n.lower(): continue
   name=pathlib.PurePosixPath(n).stem
   if not re.fullmatch(r'[a-zA-Z0-9_-]+',name): continue
   (out/(name+'.png')).write_bytes(z.read(n)); files[name.lower()]=name
  if files: break
 except Exception as e: print('Asset download:',e)
def pick(*patterns):
 for p in patterns:
  for k,v in sorted(files.items()):
   if re.search(p,k): return v+'.png'
 return None
manifest={}
for key,patterns in {
 'blue':[r'tank.*blue',r'blue.*tank'], 'red':[r'tank.*red',r'red.*tank'],
 'bluegun':[r'barrel.*blue',r'blue.*barrel'], 'redgun':[r'barrel.*red',r'red.*barrel'],
 'brick':[r'brick',r'wall.*brown',r'wall.*red',r'sandbag'], 'steel':[r'wall.*metal',r'wall.*grey',r'wall.*gray',r'concrete',r'barrier.*metal',r'crate.*metal'],
 'grass':[r'grass.*center',r'grass.*tile',r'^grass'], 'sand':[r'sand.*center',r'^sand'],
 'tree':[r'^tree.*green',r'^tree'], 'water':[r'water.*center',r'^water'], 'base':[r'^building',r'^crate.*metal',r'^crate'],
 }.items():
  v=pick(*patterns)
  if v: manifest[key]=v
(out/'manifest.json').write_text(json.dumps(manifest))
print('Kenney asset manifest:',manifest,'total files:',len(files))
