import pathlib, urllib.request, zipfile, io, json, re, hashlib
out=pathlib.Path("tank-models");out.mkdir(exist_ok=True)
urls=["https://github.com/WaviestSun/atelier-packs/releases/download/packs-2/kenney_nature-kit.zip","https://kenney.nl/media/pages/assets/nature-kit/37ac38a37b-1677698939/kenney_nature-kit.zip","https://codeload.github.com/rubyrpg/game_template/zip/refs/heads/main"]
files={}
for url in urls:
    try:
        req=urllib.request.Request(url,headers={"User-Agent":"Mozilla/5.0"})
        with urllib.request.urlopen(req,timeout=25) as resp:
            data=resp.read(80_000_000)
            if "releases/download" in url and hashlib.sha256(data).hexdigest()!="fa7974a0d342bfe63c38664ba9f8ec1a4aab8ea25f099bdc56870e33588c4d9d":raise ValueError("Unexpected archive checksum")
            z=zipfile.ZipFile(io.BytesIO(data))
        for item in z.infolist():
            p=pathlib.PurePosixPath(item.filename)
            if p.suffix.lower()==".glb" and item.file_size<4_000_000:
                name=re.sub(r"[^a-zA-Z0-9_-]","_",p.stem)+".glb"
                data=z.read(item)
                if data[:4]==b"glTF":
                    (out/name).write_bytes(data);files[name.lower()]=name
        if any(n.startswith('tree_') for n in files) and any(n.startswith('rock_') for n in files):break
    except Exception as e: print("Nature kit download:",e)
def select(*prefixes):
    for p in prefixes:
        for n in sorted(files):
            if n.startswith(p):return files[n]
    return None
manifest={k:v for k,v in {
"pine":select("tree_pinetalla_detailed","tree_pinetall","tree_pine","treepine","tree_cone","tree_fat"),
"tree":select("tree_detailed","tree_oak","tree_default","treedefault","tree_small"),
"rock":select("rock_large","rocklarge","rock_tall","rock_a"),
"bush":select("plant_bushdetailed","plant_bushlarge","plant_bush","plantbush","bush","plant_flat"),
"grass":select("grass_large","grasslarge","grass"),
"flower":select("flower"),
"cliff":select("cliff","rock_tall"),
"pillar":select("statue_column"),
"ruin":select("statue_columndamaged","statue_obelisk"),
"cactus":select("cactus"),
"bridge":select("bridge"),
"pineSnow":select("tree_pine_snow","treepine_snow","tree_snow"),
}.items() if v}
(out/"manifest.json").write_text(json.dumps(manifest))
print("3D MODEL ASSETS:",len(files),manifest)

if not all(k in manifest for k in ("tree","pine","rock","bush")):raise SystemExit("Required nature models missing: refusing to deploy a fallback-only build")
