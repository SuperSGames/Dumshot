"""Generate collision silhouettes from the exact artwork cells used by the game."""
from pathlib import Path
from PIL import Image
import json
SHEETS=[
 ("assets/obstacles/obstacles_1x1_3x3.png",3,256,["spiked_barricade","concrete_barrier","barrel","crate","rock","medical_cart","road_barrier","sandbags","generator"]),
 ("assets/obstacles/obstacles_2x1_3x2.png",2,512,["wrecked_car","broken_wall","concrete_barrier_wide","barrel_group","crate_wide","sandbags_wide"]),
 ("assets/obstacles/attack_turrets_3x3.png",3,256,["gun_turret","toxic_turret","dual_gun_turret","flame_turret","electric_coil","rocket_turret","saw_turret","flail_turret","fortified_gun_turret"])]
masks={}
for file,cols,w,names in SHEETS:
    im=Image.open(file).convert("RGBA")
    assert im.size==(cols*w,768), (file,im.size)
    for i,name in enumerate(names):
        a=im.crop((i%cols*w,i//cols*256,(i%cols+1)*w,(i//cols+1)*256)).getchannel("A")
        # Solid artwork, including the outline. Faint antialiasing/shadows are not walls.
        a=a.point(lambda v:255 if v>=128 else 0)
        bbox=a.getbbox()
        assert bbox and bbox!=(0,0,w,256), (file,name,"empty/full mask")
        rows=[]
        for y in range(256):
            runs=[]; inside=False
            for x in range(w+1):
                on=x<w and a.getpixel((x,y))!=0
                if on!=inside:runs.append(x);inside=on
            assert len(runs)%2==0
            rows.append(runs)
        count=sum(row[j+1]-row[j] for row in rows for j in range(0,len(row),2))
        assert 0<count<w*256,(name,count)
        masks[name]=[w,*bbox,rows]
        print(name,"solid pixels",count,"of",w*256,"bounds",bbox)
Path("tools/stage-lab/obstacle-masks.json").write_text(json.dumps(masks,separators=(",",":"))+"\n")
