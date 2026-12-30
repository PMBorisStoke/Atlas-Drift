import rasterio,numpy as np,glob,shapefile,json,os,warnings
warnings.filterwarnings('ignore')
from PIL import Image
from shapely.geometry import LineString
from rasterio.windows import from_bounds
out='/home/user/atlas-drift/public/data/map';os.makedirs(out,exist_ok=True)
f=glob.glob('/tmp/ne/x_NE1*/*.tif')[0];s=rasterio.open(f)
def tone(a):
    a=a.astype(np.float32)/255; m=a.mean(2,keepdims=True)
    return Image.fromarray((np.clip((m+(a**1.0-m)*1.12),0,1)**1.55*255).astype(np.uint8))
w=np.array(Image.open('/tmp/ne/world.png'));tone(w).resize((3072,1536),Image.LANCZOS).save(out+'/world.webp',quality=72,method=6)
u=s.read(window=from_bounds(-128,23,-64,51,s.transform)).transpose(1,2,0);print(u.shape);tone(u).save(out+'/usa.webp',quality=72,method=6)
def lines(p,keep):
    r=shapefile.Reader(p,encoding='latin1');o=[];names=[x[0] for x in r.fields[1:]]
    for q in r.iterShapeRecords():
        d=dict(zip(names,q.record))
        if keep(d):
            pa=list(q.shape.parts)+[len(q.shape.points)]
            o+=[(d,q.shape.points[a:b]) for a,b in zip(pa,pa[1:])]
    return o
def pack(ls,t,k):
    o=[]
    for _,p in ls:
        c=list(LineString([q[:2] for q in p]).simplify(t).coords);o.append([round(v*k) for q in c for v in q])
    return o
st=lines('/tmp/ne/x_ne_50m_admin_1_states_provinces_lines/ne_50m_admin_1_states_provinces_lines.shp',lambda d:d['ADM0_A3'] in('USA',))
co=lines('/tmp/ne/x_ne_50m_admin_0_boundary_lines_land/ne_50m_admin_0_boundary_lines_land.shp',lambda d:True)
json.dump({'states':pack(st,.01,200),'lands':pack(co,.03,200)},open(out+'/lines.json','w'),separators=(',',':'))
rd=lines('/tmp/ne/x_ne_10m_roads_north_america/ne_10m_roads_north_america.shp',lambda d:d['country']=='United States' and(d['class'] in('Interstate','Federal') or d['type']=='Freeway'))
json.dump([[1 if d['class']=='Interstate' else 0]+[round(v,3) for q in p for v in q[:2]] for d,p in rd],open('/home/user/atlas-drift/_roads.json','w'))
