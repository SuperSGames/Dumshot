from pathlib import Path
import json, math
from PIL import Image, ImageDraw, ImageChops, ImageFilter
ROOT=Path(__file__).resolve().parents[1]
im=Image.open(ROOT/"assets/characters/characters_concept.webp").convert("RGBA")
assert im.size==(1448,1086), im.size
# Manually traced from the approved source. Screen-left / screen-right.
# Each arm includes the sleeve or shoulder cap where present; body keeps a small overlap.
RIGS=[
 ("blond", (482,10,935,572), [(489,140),(565,21),(706,10),(754,32),(754,75),(803,80),(906,104),(932,268),(910,349),(877,378),(900,408),(899,474),(860,478),(846,502),(782,575),(621,554),(639,498),(581,462),(498,428),(495,405),(550,354),(518,332),(508,306),(492,286)],
  [("left",[(580,416),(650,387),(670,379),(686,362),(707,367),(722,389),(709,413),(674,438),(599,463)],(694,385),(606,437)),("right",[(805,385),(820,389),(896,426),(878,470),(816,443),(800,417)],(814,405),(870,445))]),
 ("nurse",(950,20,1410,563), [(968,122),(1044,90),(1093,96),(1097,70),(1163,35),(1253,24),(1330,56),(1367,145),(1399,228),(1406,326),(1373,381),(1342,390),(1376,426),(1361,469),(1310,458),(1322,515),(1273,560),(1231,502),(1180,510),(1173,531),(1077,522),(1080,479),(1042,465),(1018,415),(1050,393),(974,366),(949,325),(951,230)],
  [("left",[(1022,413),(1082,390),(1106,378),(1115,364),(1134,371),(1159,389),(1141,408),(1124,424),(1044,466)],(1130,388),(1050,437)),("right",[(1282,386),(1302,380),(1377,424),(1355,471),(1291,442),(1278,414)],(1292,405),(1342,443))]),
 ("mohawk",(72,555,461,1069), [(151,580),(237,556),(325,559),(389,596),(347,660),(378,695),(426,772),(432,828),(400,862),(452,918),(451,962),(402,973),(399,1007),(335,1067),(290,1003),(163,1064),(149,1013),(79,961),(72,909),(136,861),(112,816),(110,724),(136,683),(184,656)],
  [("left",[(78,905),(156,859),(178,845),(200,849),(228,883),(223,904),(187,929),(104,961)],(196,878),(106,933)),("right",[(354,872),(370,875),(451,915),(432,964),(372,945),(350,916)],(362,894),(420,940))]),
 ("hood",(465,563,937,1075), [(463,744),(530,664),(679,570),(788,576),(859,645),(919,789),(932,820),(879,874),(890,902),(903,930),(866,958),(836,957),(843,997),(785,1067),(698,1051),(548,1066),(480,1000),(507,956),(532,919),(535,900),(519,846),(466,800)],
  [("left",[(526,901),(595,878),(635,869),(657,879),(671,894),(649,913),(602,931),(549,952)],(640,890),(557,925)),("right",[(789,882),(811,874),(891,911),(872,961),(807,939),(782,910)],(804,895),(857,934))]),
 ("cowgirl",(934,568,1410,1072), [(938,695),(1067,623),(1095,582),(1155,568),(1272,590),(1322,659),(1371,637),(1406,677),(1395,751),(1369,779),(1382,825),(1326,877),(1367,916),(1359,966),(1304,960),(1312,1000),(1245,1068),(1188,1052),(1072,1065),(1059,1017),(960,997),(938,945),(940,888),(977,845),(1021,810),(944,793)],
  [("left",[(1026,904),(1090,880),(1122,863),(1141,878),(1151,899),(1134,917),(1101,935),(1048,953)],(1126,886),(1055,927)),("right",[(1260,878),(1278,872),(1368,919),(1348,966),(1280,944),(1252,915)],(1274,898),(1336,940))])
]
def mask(size,pts,origin):
    x,y=origin; n=3
    m=Image.new("L",(size[0]*n,size[1]*n))
    ImageDraw.Draw(m).polygon([((a-x)*n,(b-y)*n) for a,b in pts], fill=255)
    return m.resize(size,Image.Resampling.LANCZOS)
def masked(box,pts):
    p=im.crop(box);p.putalpha(ImageChops.multiply(p.getchannel("A"),mask(p.size,pts,box[:2])));return p
def isolate(box,pts):
    p=masked(box,pts)
    return p
def validate(sheet):
    assert sheet.mode=="RGBA" and sheet.size==(768,256)
    for i in range(3):
        a=sheet.crop((i*256,0,(i+1)*256,256)).getchannel("A")
        assert a.getbbox()
        assert not any(a.crop(b).getbbox() for b in [(0,0,2,256),(254,0,256,256),(0,0,256,2),(0,254,256,256)])
def pose(sheet,meta,angles):
    dst=sheet.crop((0,0,256,256))
    for name,angle in zip(("left","right"),angles):
        p=meta["parts"][name];sx,sy=meta["parts"]["body"]["shoulders"][name];px,py=p["pivot"]
        a=math.radians(angle);c=math.cos(a);s=math.sin(a)
        cell=sheet.crop((p["cell"]*256,0,(p["cell"]+1)*256,256))
        dst.alpha_composite(cell.transform((256,256),Image.Transform.AFFINE,(c,s,px-c*sx-s*sy,-s,c,py+s*sx-c*sy),resample=Image.Resampling.BICUBIC))
    return dst
overview=Image.new("RGBA",(768,256*len(RIGS)),(77,69,84,255))
for row,(name,bodybox,outline,arms) in enumerate(RIGS):
    body=masked(bodybox,outline)
    parts=[("body",body,bodybox,None,None)]
    for side,pts,pivot,grip in arms:
        ab=(min(x for x,y in pts)-2,min(y for x,y in pts)-2,max(x for x,y in pts)+3,max(y for x,y in pts)+3)
        arm=masked(ab,pts)
        # Remove the outer arm, retaining the shoulder joint inside the original body.
        cut=mask(body.size,pts,bodybox[:2]).filter(ImageFilter.MaxFilter(15))
        retain=Image.new("L",body.size,255);x,y=pivot[0]-bodybox[0],pivot[1]-bodybox[1]
        ImageDraw.Draw(retain).ellipse((x-12,y-12,x+12,y+12),fill=0)
        body.putalpha(ImageChops.multiply(body.getchannel("A"),ImageChops.invert(ImageChops.multiply(cut,retain))))
        parts.append((side,arm,ab,pivot,grip))
    # Keep the main silhouette; reject disconnected fragments from the old arm outlines.
    a=body.getchannel("A")
    hard=a.point(lambda p:255 if p>=24 else 0)
    w0,h0=hard.size; pix=hard.load(); seen=set(); largest=[]
    for yy in range(h0):
        for xx in range(w0):
            if not pix[xx,yy] or (xx,yy) in seen: continue
            stack=[(xx,yy)]; seen.add((xx,yy)); component=[]
            while stack:
                x1,y1=stack.pop();component.append((x1,y1))
                for x2,y2 in ((x1-1,y1),(x1+1,y1),(x1,y1-1),(x1,y1+1)):
                    if 0<=x2<w0 and 0<=y2<h0 and pix[x2,y2] and (x2,y2) not in seen:
                        seen.add((x2,y2));stack.append((x2,y2))
            if len(component)>len(largest):largest=component
    keep=Image.new("L",a.size);ImageDraw.Draw(keep).point(largest,fill=255)
    keep=keep.filter(ImageFilter.MaxFilter(5))
    body.putalpha(ImageChops.multiply(a,keep))
    scale=min(248/body.width,248/body.height)
    sheet=Image.new("RGBA",(768,256))
    meta={"source":"../characters_concept.webp","cellSize":256,"columns":3,"rows":1,"scale":scale,"parts":{}}
    for i,(part,p,box,pivot,grip) in enumerate(parts):
        w,h=max(1,round(p.width*scale)),max(1,round(p.height*scale));p=p.resize((w,h),Image.Resampling.LANCZOS)
        x,y=(256-w)//2,(256-h)//2
        sheet.alpha_composite(p,(i*256+x,y))
        def pt(t):return [round(x+(t[0]-box[0])*w/(box[2]-box[0]),3),round(y+(t[1]-box[1])*h/(box[3]-box[1]),3)]
        d={"cell":i,"sourceBox":box,"placement":[x,y,w,h]}
        if pivot:d.update(pivot=pt(pivot),grip=pt(grip))
        if part=="body":d["shoulders"]={a[0]:pt(a[2]) for a in arms}
        meta["parts"][part]=d
    validate(sheet)
    out=ROOT/"assets/characters"/name;out.mkdir(parents=True,exist_ok=True)
    sheet.save(out/(name+"_survivor_parts_1x3.png"),optimize=True)
    (out/"rig.json").write_text(json.dumps(meta,ensure_ascii=False,indent=2)+"\n")
    for col,angles in enumerate([(0,0),(35,-35),(80,-80)]):
        overview.alpha_composite(pose(sheet,meta,angles),(col*256,row*256))
    print(name,"PASS: three RGBA parts, 2px alpha borders, shoulder/grip coordinates")
overview.convert("RGB").save(ROOT/"assets/characters/rig_preview_5.jpg",quality=93)
