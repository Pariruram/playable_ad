"""Prepare the generated coupe for this ad: split disconnected pieces, resize embedded maps.
Run at project root with Python, numpy, trimesh and Pillow. Source GLB is never modified.
"""
import io, json, struct, sys
from pathlib import Path
import numpy as np
import trimesh
import shapely as geo
from PIL import Image
sys.path.insert(0,str(Path('.pydeps').resolve()))
import xatlas

source=Path('car-tuning/public/models/coupe.glb')
output=Path('car-tuning/public/models/coupe-game.glb')
b=source.read_bytes(); jlen=struct.unpack_from('<I',b,12)[0]; j=json.loads(b[20:20+jlen]); raw=b[28+jlen:]
def buffer(i):
    v=j['bufferViews'][i]; s=v.get('byteOffset',0); return raw[s:s+v['byteLength']]
def read(i,kind,shape):
    a=j['accessors'][i]; return np.frombuffer(buffer(a['bufferView']),dtype=kind,count=a['count']*shape,offset=a.get('byteOffset',0)).reshape(-1,shape)
p=j['meshes'][0]['primitives'][0]; at=p['attributes']
pos=read(at['POSITION'],'<f4',3); nor=read(at['NORMAL'],'<f4',3); uv=read(at['TEXCOORD_0'],'<f4',2); ind=read(p['indices'],'<u4',1).reshape(-1,3)
weld=trimesh.Trimesh(pos,ind,process=False);weld.merge_vertices(merge_tex=True,merge_norm=True)
cs=trimesh.graph.connected_components(weld.face_adjacency,nodes=np.arange(len(ind)),min_len=1)
clusters={'body':[]}; metadata={}
for k in ['front_l','rear_l','front_r','rear_r']:
    clusters['tire_'+k]=[]; clusters['rim_'+k]=[]
for c in cs:
    v=pos[ind[c].ravel()]; lo=v.min(0);hi=v.max(0); center=(lo+hi)/2
    axle='front' if lo[0]>-.38 and hi[0]<-.105 else 'rear' if lo[0]>.12 and hi[0]<.39 else None
    side='l' if lo[2]>.123 else 'r' if hi[2]<-.123 else None
    if axle and side and hi[1]<.026:
        key=axle+'_'+side; tire=len(c)>290 and hi[0]-lo[0]>.20 and lo[1]<-.18
        clusters[('tire_' if tire else 'rim_')+key].extend(c)
        if tire: metadata[key]={'center':center.tolist(),'lo':lo.tolist(),'hi':hi.tolist()}
    else: clusters['body'].extend(c)
assert sum(len(c) for c in clusters.values())==len(ind) and len(metadata)==4 and all(len(c)>0 for c in clusters.values())
scale=4.38/float(np.ptp(pos[:,0])); x0=float((pos[:,0].min()+pos[:,0].max())/2);y0=float(pos[:,1].min())
def convert(a):
    return np.column_stack((-a[:,2]*scale,(a[:,1]-y0)*scale,(a[:,0]-x0)*scale)).astype('<f4')
world=convert(pos); normal=np.column_stack((-nor[:,2],nor[:,1],nor[:,0])).astype('<f4')
views=[];acc=[]; images=[]; payload=bytearray(); meshes=[];nodes=[]
def add(data,target=None):
    payload.extend(bytes((-len(payload))%4)); off=len(payload);payload.extend(data); item={'buffer':0,'byteOffset':off,'byteLength':len(data)}
    if target:item['target']=target
    views.append(item);return len(views)-1
for k,img in enumerate(j['images']):
    image=Image.open(io.BytesIO(buffer(img['bufferView']))).convert('RGB'); n=1280 if k==0 else 768
    image.thumbnail((n,n),Image.Resampling.LANCZOS); out=io.BytesIO()
    if k<2:image.save(out,'JPEG',quality=88 if k==0 else 87,subsampling=0,optimize=True);mime='image/jpeg'
    else:image.save(out,'PNG',optimize=True);mime='image/png'
    images.append({'bufferView':add(out.getvalue()),'mimeType':mime})
def accessor(a,kind,typ,gpu,bounds=False):
    n=len(a); item={'bufferView':add(a.tobytes(),gpu),'componentType':kind,'type':typ,'count':n}
    if bounds:item.update(min=a.min(0).tolist(),max=a.max(0).tolist())
    acc.append(item);return len(acc)-1
def collisions(coords):
    polys=geo.polygons(coords); x,y=geo.STRtree(polys).query(polys,predicate='intersects'); k=x<y;x,y=x[k],y[k]
    good=geo.area(geo.intersection(polys[x],polys[y]))>1.e-11
    return list(zip(x[good],y[good]))

for name,group in clusters.items():
    take=ind[group]; uv1=None
    if name=='body':
        faces=weld.faces[group].astype(np.uint32); atlas=xatlas.Atlas(); atlas.add_mesh(weld.vertices.astype(np.float32),faces)
        pack=xatlas.PackOptions();pack.resolution=512;pack.padding=4;pack.bilinear=True
        atlas.generate(pack_options=pack); remap, compact, coords=atlas[0]
        if not np.array_equal(remap[compact],faces):raise ValueError('UV parametrizer changed triangle correspondence')
        chart=np.asarray(coords[compact],dtype='<f4');chart=chart*np.array([.84,.966],dtype='<f4')+np.array([.009,.017],dtype='<f4')
        overlaps=collisions(chart);moved=[]
        while overlaps:
            counts=np.bincount(np.asarray(overlaps).ravel());chosen=int(np.argmax(counts));moved.append(chosen);overlaps=[(a,b) for a,b in overlaps if a!=chosen and b!=chosen]
        if len(moved)>92:raise ValueError('Excess UV overlap')
        for i,k in enumerate(moved):
            x=448+(i%4)*14;y=6+(i//4)*20
            chart[k]=np.array([[x,y],[x+8,y],[x,y+12]])/512
        assert not collisions(chart),'UV1 still overlaps'
        pairs,re=np.unique(np.column_stack((take.ravel(),chart.reshape(-1,2).view('<u4'))),return_inverse=True,axis=0)
        ids=pairs[:,0];uv1=np.ascontiguousarray(pairs[:,1:].astype('<u4')).view('<f4');print('dirt atlas',atlas.width,atlas.height,len(uv1),'isolated charts',len(moved))
    else: ids,re=np.unique(take,return_inverse=True)
    vs=world[ids]; ir=re.reshape(-1).astype('<u2')
    props={'POSITION':accessor(vs,5126,'VEC3',34962,True),'NORMAL':accessor(normal[ids],5126,'VEC3',34962),'TEXCOORD_0':accessor(uv[ids],5126,'VEC2',34962)}
    if uv1 is not None: props['TEXCOORD_1']=accessor(uv1,5126,'VEC2',34962)
    n={'name':name,'mesh':len(meshes)}
    if name.startswith('tire_'):
        m=metadata[name[5:]]; ctr=convert(np.array([m['center']]))[0];lo,hi=m['lo'],m['hi']
        n['extras']={'center':ctr.tolist(),'radius':.5*(hi[1]-lo[1])*scale,'outerX':-float(lo[2] if ctr[0]>0 else hi[2])*scale}
    meshes.append({'name':name,'primitives':[{'attributes':props,'indices':accessor(ir,5123,'SCALAR',34963),'material':0}]});nodes.append(n)
metadata={'asset':{'version':'2.0'},'scene':0,'scenes':[{'nodes':list(range(len(nodes)))}],'nodes':nodes,'meshes':meshes,'materials':j['materials'],'textures':j['textures'],'samplers':j.get('samplers',[{}]),'images':images,'accessors':acc,'bufferViews':views,'buffers':[{'byteLength':len(payload)}]}
txt=json.dumps(metadata,separators=(',',':')).encode();txt+=b' '*((-len(txt))%4); payload.extend(bytes((-len(payload))%4))
output.write_bytes(struct.pack('<4sII',b'glTF',2,28+len(txt)+len(payload))+struct.pack('<I4s',len(txt),b'JSON')+txt+struct.pack('<I4s',len(payload),b'BIN\x00')+payload)
print(output,output.stat().st_size,[(k,len(v)) for k,v in clusters.items()])
