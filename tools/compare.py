"""What a rebake changed, tile by tile. Run it before shipping: python3 tools/compare.py <old public/data> <new public/data>"""
import sys,glob,os,zlib,struct,json,numpy as np
def load(p):
    b=zlib.decompress(open(p,'rb').read(),-15);n=struct.unpack('<I',b[:4])[0];h=json.loads(b[4:4+n]);body=b[4+n:];out={}
    for k,a in h['arrays'].items():
        r=body[a['off']:a['off']+a['len']]
        if a['enc']=='raw': out[k]=np.frombuffer(r,{'Float32Array':'f4','Uint32Array':'u4','Int16Array':'i2','Uint16Array':'u2','Uint8Array':'u1','Int8Array':'i1','Int32Array':'i4'}[a['type']]).reshape(a['shape']);continue
        m=len(r)//2;v=(np.frombuffer(r[:m],'u1').astype(np.uint16)|(np.frombuffer(r[m:],'u1').astype(np.uint16)<<8)).view(np.int16)
        s=a['shape'];v=v.reshape(-1) if a['enc']=='index' else v.reshape(s if len(s)==2 else (1,-1))
        if a['enc']=='grid': v=np.cumsum(np.cumsum(v.astype(np.int64),0),1)
        elif a['enc']=='delta': v=np.cumsum(v.astype(np.int64),1)
        out[k]=v
    return h['meta'],out
A,B=sys.argv[1:3];worst=[];tri=[0,0];cnt={k:[0,0] for k in('buildings','fences','markers')};rock=[0,0];kinds=[]
fs=sorted(os.path.basename(p) for p in glob.glob(A+'/t/*.bin'));gs=sorted(os.path.basename(p) for p in glob.glob(B+'/t/*.bin'));print(len(fs),len(gs),'tiles; same names',fs==gs)
for f in fs:
    (m,a),(n,b)=load(f'{A}/t/{f}'),load(f'{B}/t/{f}')
    d=np.abs(a['h']-b['h'])/50;worst.append((d.mean(),d.max(),f));c=(a['cover']!=b['cover']).mean() if 'cover' in a else 0;kinds.append((c,f))
    for i,q in enumerate((a,b)): tri[i]+=q['i'].size//3 if 'i' in q else 0; rock[i]+=q['rf'].size if 'rf' in q else 0
    for k in cnt: cnt[k][0]+=len(m[k]);cnt[k][1]+=len(n[k])
worst.sort(reverse=True);print('height mean,max m',[(round(float(x),3),round(float(y),2),f) for x,y,f in worst[:6]]);kinds.sort(reverse=True);print('cover changed',[(round(float(x),4),f) for x,f in kinds[:6]])
print('triangles',tri,'boulder faces',rock,cnt)
t=[sum(load(p)[1]['v'].shape[1] for p in glob.glob(d+'/w/*.bin')) for d in (A,B)];print('trees',t)
(m,a),(n,b)=load(A+'/base.bin'),load(B+'/base.bin');print('base heights max diff m',float(np.abs(a['h']-b['h']).max())*.1,'woods same',m['woods']==n['woods'])
