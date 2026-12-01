import pathlib, urllib.request, zipfile, io, json, re
out=pathlib.Path("tank-models");out.mkdir(exist_ok=True)
urls=["https://kenney.nl/media/pages/assets/nature-kit/37ac38a37b-1677698939/kenney_nature-kit.zip","https://github.com/WaviestSun/atelier-packs/raw/refs/heads/main/kenney_nature-kit.zip"]
files={}
for url in urls:
    try:
        req=urllib.request.Request(url,headers={"User-Agent":"Mozilla/5.0"})
        with urllib.request.urlopen(req,timeout=25) as resp:
            z=zipfile.ZipFile(io.BytesIO(resp.read(40_000_000)))
        for item in z.infolist():
            p=pathlib.PurePosixPath(item.filename)
            if p.suffix.lower()==".glb" and item.file_size<4_000_000:
                name=re.sub(r"[^a-zA-Z0-9_-]","_",p.stem)+".glb"
                data=z.read(item)
                if data[:4]==b"glTF":
                    (out/name).write_bytes(data);files[name.lower()]=name
        if files:break
    except Exception as e: print("Nature kit download:",e)
def select(*prefixes):
    for p in prefixes:
        for n in sorted(files):
            if n.startswith(p):return files[n]
    return None
manifest={k:v for k,v in {
"pine":select("tree_pine","treepine","tree_cone","tree_fat"),
"tree":select("tree_default","treedefault","tree_oak","tree_small"),
"rock":select("rock_large","rocklarge","rock_tall","rock_a"),
"bush":select("plant_bush","plantbush","bush","plant_flat"),
"grass":select("grass_large","grasslarge","grass"),
"flower":select("flower"),
"cliff":select("cliff"),
"cactus":select("cactus"),
"bridge":select("bridge"),
"pineSnow":select("tree_pine_snow","treepine_snow","tree_snow"),
}.items() if v}
(out/"manifest.json").write_text(json.dumps(manifest))
print("3D MODEL ASSETS:",len(files),manifest)
