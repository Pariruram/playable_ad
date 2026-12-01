import * as T from 'three';
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const key=(a)=>a.map(x=>Math.round(x*1e6)).join(',');
const edgeKey=(a,b)=>[a,b].sort().join('|');
const xyz=(a,i)=>[a.getX(i),a.getY(i),a.getZ(i)];

// Independent charts for the demo. Integer cells make the sample count per equal triangle identical.
export function packCar(parts,size=512){
 const ps=[],ns=[],uv=[];
 for(const [mesh,keep] of parts){const g=mesh.geometry,p=g.attributes.position,n=g.attributes.normal,idx=g.index;
  for(let k=0;k<idx.count;k+=3){const ids=[idx.getX(k),idx.getX(k+1),idx.getX(k+2)];const v=ids.map(i=>xyz(p,i));
   if(keep&&!keep(v))continue;
   const a=new T.Vector3().fromArray(v[1]).sub(new T.Vector3().fromArray(v[0])),b=new T.Vector3().fromArray(v[2]).sub(new T.Vector3().fromArray(v[0]));if(a.cross(b).lengthSq()<1e-12)continue;
   for(let j=0;j<3;j++){ps.push(...v[j]);ns.push(...xyz(n,ids[j]));}
  }
 }
 const count=ps.length/9,cols=Math.ceil(Math.sqrt(count)),cell=Math.floor(size/cols),gap=7;
 if(cell<gap*2+8)throw Error('Atlas too small for an independent chart per triangle.');
 for(let i=0;i<count;i++){const x=i%cols*cell+gap,y=Math.floor(i/cols)*cell+gap,w=cell-gap*2;
  uv.push(x/size,y/size,(x+w)/size,y/size,x/size,(y+w)/size);}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(ps,3));g.setAttribute('normal',new T.Float32BufferAttribute(ns,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.computeBoundingSphere();return g;
}

// Raster coverage represents actual local-space surface area, not area in the UV image.
export function buildAtlas(g,channel,size,pad=2,allowSubtexel=false){
 const p=g.getAttribute('position'),uv=g.getAttribute(channel),ind=g.index;
 if(!p||!uv||uv.count!==p.count||uv.itemSize!==2)throw Error(`Missing or invalid ${channel} atlas.`);
 const n=ind?.count??p.count;if(n%3)throw Error('Expected triangles.');
 const faces=[],uvEdges=new Map(),physicalEdges=new Map();
 const add=(m,k,value)=>{if(!m.has(k))m.set(k,[]);m.get(k).push(value);};
 for(let i=0;i<n;i+=3){
  const ix=[0,1,2].map(j=>ind?ind.getX(i+j):i+j), a=ix.map(j=>[uv.getX(j)*size,uv.getY(j)*size]), v=ix.map(j=>xyz(p,j));
  const det=cross(...a),area=new T.Triangle(...v.map(x=>new T.Vector3(...x))).getArea();
  if(area<1e-12)continue;
  if(!a.flat().every(x=>Number.isFinite(x)&&x>=0&&x<=size))throw Error('Invalid UV bounds.');
  if(Math.abs(det)<1e-9){if(allowSubtexel)continue;throw Error('Degenerate UV triangle.');}
  const face={a,v,det,area,pad:[pad,pad,pad],pixels:0};const id=faces.push(face)-1;
  for(let j=0;j<3;j++){const k=(j+1)%3;
   add(uvEdges,edgeKey(key([...a[j],...v[j]]),key([...a[k],...v[k]])),[id,j]);
   add(physicalEdges,edgeKey(key(v[j]),key(v[k])),[id,j]);}
 }
 for(const e of uvEdges.values())if(e.length===2)for(const [id,j] of e)faces[id].pad[j]=0;
 const claims=new Int32Array(size*size);claims.fill(-1);const strict=new Uint8Array(claims.length),positions=[],drawUV=[];
 for(const [id,f] of faces.entries()){
  const {a,v,det}=f, sign=Math.sign(det);
  const min=(c)=>Math.max(0,Math.floor(Math.min(...a.map(q=>q[c]))));const max=(c)=>Math.min(size-1,Math.ceil(Math.max(...a.map(q=>q[c]))));
  for(let y=min(1);y<=max(1);y++)for(let x=min(0);x<=max(0);x++){
   const q=[x+.5,y+.5],d=a.map((u,j)=>sign*cross(u,a[(j+1)%3],q));if(d.some(t=>t< -1e-7))continue;
   const loc=y*size+x,inner=d.every(t=>t>1e-7);
   if(claims[loc]>=0){if(strict[loc]&&inner)throw Error(`Overlapping UV triangles at texel ${x},${y}.`);if(!inner||strict[loc])continue;faces[claims[loc]].pixels--;}
   claims[loc]=id;strict[loc]=inner?1:0;f.pixels++;
  }
  // Offset only chart borders. Extrapolated barycentrics keep the 3D field continuous up to each border.
  const lines=a.map((q,j)=>{const r=a[(j+1)%3],dx=r[0]-q[0],dy=r[1]-q[1],l=Math.hypot(dx,dy),nx=-sign*dy/l,ny=sign*dx/l;return [nx,ny,nx*q[0]+ny*q[1]-f.pad[j]];});
  for(let j=0;j<3;j++){
   const [ax,ay,ac]=lines[(j+2)%3],[bx,by,bc]=lines[j],D=ax*by-ay*bx;
   let q=[(ac*by-ay*bc)/D,(ax*bc-ac*bx)/D];
   let dx=q[0]-a[j][0],dy=q[1]-a[j][1],l=Math.hypot(dx,dy);
   if(!Number.isFinite(l))q=a[j];else if(l>pad*3.2)q=[a[j][0]+dx*pad*3.2/l,a[j][1]+dy*pad*3.2/l];
   const u=cross(q,a[1],a[2])/det,w=cross(a[0],q,a[2])/det,z=1-u-w;
   for(let k=0;k<3;k++)positions.push(v[0][k]*u+v[1][k]*w+v[2][k]*z);drawUV.push(q[0]/size,q[1]/size);
  }
 }
 if(!faces.length||!claims.some(x=>x>=0))throw Error('Empty UV coverage.');
 if(!allowSubtexel&&faces.some(f=>!f.pixels))throw Error('Some UV triangles have no covered texels; repack or increase atlas resolution.');
 const maxDensity=faces.reduce((m,f)=>f.pixels?Math.max(m,f.area/f.pixels):m,0), bytes=new Uint8Array(size*size*4);
 for(let i=0;i<claims.length;i++){if(claims[i]<0)continue;const f=faces[claims[i]],w=Math.round(65535*(f.area/f.pixels)/maxDensity);bytes[i*4]=w>>8;bytes[i*4+1]=w&255;bytes[i*4+3]=255;}
 const coverage=new T.DataTexture(bytes,size,size,T.RGBAFormat);coverage.needsUpdate=true;
 const unwrap=new T.BufferGeometry();unwrap.setAttribute('position',new T.Float32BufferAttribute(positions,3));unwrap.setAttribute('uv',new T.Float32BufferAttribute(drawUV,2));
 const seams=[];
 for(const refs of physicalEdges.values())if(refs.length===2){const [[i,j],[k,l]]=refs;const mid=(f,e)=>f.a[e].map((x,c)=>(x+f.a[(e+1)%3][c])*.5/size);const a=mid(faces[i],j),b=mid(faces[k],l);if(Math.hypot(a[0]-b[0],a[1]-b[1])<1e-6)continue;
  const f=faces[i],point=f.v[j].map((x,c)=>(x+f.v[(j+1)%3][c])*.5);
  seams.push({point,a,b});}
 return {unwrap,coverage,seams,triangles:faces.length,occupied:claims.reduce((n,i)=>n+(i>=0),0)};
}
