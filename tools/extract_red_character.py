from pathlib import Path
import json
from PIL import Image, ImageDraw, ImageChops

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "assets/characters/characters_concept.webp"
OUT = ROOT / "assets/characters/red"
OUT.mkdir(parents=True, exist_ok=True)
im = Image.open(SRC).convert("RGBA")
assert im.size == (1448, 1086), f"Unexpected source size: {im.size}"

# Coordinates in the original approved art, not redrawn shapes.
# A small sleeve base remains on the body so the joint has overlap when rotated.
BODY_BOX = (38, 10, 480, 564)
ARMS = [
    {"name":"left", "box":(105,350,260,470),
     "outline":[(109,413),(186,376),(196,376),(229,351),(244,356),(261,384),(230,413),(218,416),(139,466),(108,430)],
     "erase":[(106,410),(190,373),(208,377),(223,397),(216,421),(137,467),(105,431)],
     "pivot":(230,382), "grip":(145,433)},
    {"name":"right", "box":(350,367,451,480),
     "outline":[(354,369),(371,375),(452,416),(426,477),(365,445),(352,414)],
     "erase":[(373,379),(454,414),(429,480),(363,446),(370,421)],
     "pivot":(369,393), "grip":(416,442)}
]
def polygon_mask(size, points, offset=(0,0), aa=3):
    x0,y0=offset
    m=Image.new("L",(size[0]*aa,size[1]*aa),0)
    ImageDraw.Draw(m).polygon([((x-x0)*aa,(y-y0)*aa) for x,y in points],fill=255)
    return m.resize(size,Image.Resampling.LANCZOS)
def clipped(box, outline):
    part=im.crop(box)
    a=ImageChops.multiply(part.getchannel("A"),polygon_mask(part.size,outline,box[:2]))
    part.putalpha(a)
    return part

body=im.crop(BODY_BOX)
for arm in ARMS:
    mask=polygon_mask(body.size,arm["erase"],BODY_BOX[:2])
    body.putalpha(ImageChops.multiply(body.getchannel("A"),ImageChops.invert(mask)))
# Remove the adjacent second-row art at the far bottom left of the crop if present.
# The original red survivor's left boot ends above y=552.
m=Image.new("L",body.size,255)
ImageDraw.Draw(m).rectangle((0,552-BODY_BOX[1],270-BODY_BOX[0],body.height),fill=0)
body.putalpha(ImageChops.multiply(body.getchannel("A"),m))
parts=[("body",body,BODY_BOX,None,None)]+[(a["name"],clipped(a["box"],a["outline"]),a["box"],a["pivot"],a["grip"]) for a in ARMS]
cell=256
scale=min((cell-8)/body.width,(cell-8)/body.height)
sheet=Image.new("RGBA",(cell*3,cell),(0,0,0,0))
meta={"source":"../characters_concept.webp","cellSize":cell,"columns":3,"rows":1,"scale":scale,"parts":{}}
for i,(name,part,box,pivot,grip) in enumerate(parts):
    w,h=max(1,round(part.width*scale)),max(1,round(part.height*scale))
    part=part.resize((w,h),Image.Resampling.LANCZOS)
    x,y=(cell-w)//2,(cell-h)//2
    sheet.alpha_composite(part,(i*cell+x,y))
    def p(pt): return [round(x+(pt[0]-box[0])*w/(box[2]-box[0]),3),round(y+(pt[1]-box[1])*h/(box[3]-box[1]),3)]
    v={"cell":i,"sourceBox":box,"placement":[x,y,w,h]}
    if pivot: v.update(pivot=p(pivot),grip=p(grip))
    if name=="body": v["shoulders"]={a["name"]:p(a["pivot"]) for a in ARMS}
    meta["parts"][name]=v
assert sheet.mode=="RGBA" and sheet.size==(768,256)
for i in range(3):
    a=sheet.crop((i*cell,0,(i+1)*cell,cell)).getchannel("A")
    assert a.getbbox() is not None
    assert not any(a.crop(b).getbbox() for b in [(0,0,2,cell),(cell-2,0,cell,cell),(0,0,cell,2),(0,cell-2,cell,cell)])
sheet.save(OUT/"red_survivor_parts_1x3.png",optimize=True)
(OUT/"rig.json").write_text(json.dumps(meta,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
print("Saved 768x256 RGBA atlas; all cell borders alpha=0")

# Render neutral, front, and outward poses for visual inspection.
import math
preview=Image.new("RGBA",(768,256),(77,69,84,255))
bodycell=sheet.crop((0,0,256,256))
for idx,angles in enumerate([(0,0),(105,-105),(35,-35)]):
    pose=Image.new("RGBA",(256,256),(0,0,0,0))
    pose.alpha_composite(bodycell)
    for name,angle in zip(("left","right"),angles):
        p=meta["parts"][name]
        sx,sy=meta["parts"]["body"]["shoulders"][name]
        px,py=p["pivot"]
        a=math.radians(angle);c=math.cos(a);s=math.sin(a)
        cellim=sheet.crop((p["cell"]*256,0,(p["cell"]+1)*256,256))
        rot=cellim.transform((256,256),Image.Transform.AFFINE,(c,s,px-c*sx-s*sy,-s,c,py+s*sx-c*sy),resample=Image.Resampling.BICUBIC)
        pose.alpha_composite(rot)
    preview.alpha_composite(pose,(idx*256,0))
preview.convert("RGB").save(OUT/"rig_preview.jpg",quality=92)
