import * as T from '../vendor/three.module.min.js';
const V=T.Vector3,Q=T.Quaternion;
const TAU=Math.PI*2;

export function readSkin(blob){
 const [n,m]=new Uint32Array(blob,0,2);
 if(blob.byteLength!==8+32*n+4*m)throw Error('Unexpected skin stream length');
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.BufferAttribute(new Float32Array(blob,8,3*n),3));
 g.setAttribute('color',new T.BufferAttribute(new Float32Array(blob,8+12*n,3*n),3));
 // Anatomical region and continuous weight from chest to head.
 g.setAttribute('uv',new T.BufferAttribute(new Float32Array(blob,8+24*n,2*n),2));
 g.setIndex(new T.BufferAttribute(new Uint32Array(blob,8+32*n,m),1));
 g.computeVertexNormals();return g;
}

// The spine, shoulder girdle, cervical segment, and atlas support one
// unbroken skin. The face, eyes and ear cups follow the atlas exactly.
export function bindSkin(root,head,geometry){
 const {uv}=geometry.attributes;
 const index=new Uint16Array(4*uv.count),weights=new Float32Array(index.length);
 for(let i=0;i<uv.count;i++){
  const v=Math.min(1,Math.max(0,uv.getY(i))),a=1-v;
  const w=[a*a*a,3*v*a*a,3*v*v*a,v*v*v];
  index.set([0,1,2,3],4*i);weights.set(w,4*i);
 }
 geometry.setAttribute('skinIndex',new T.BufferAttribute(index,4));
 geometry.setAttribute('skinWeight',new T.BufferAttribute(weights,4));
 const coat=new T.SkinnedMesh(geometry,new T.MeshStandardMaterial({vertexColors:true,roughness:.951}));
 coat.name='Body';coat.frustumCulled=false;
 const h=head.position.clone(),q=head.quaternion.clone();
 const pivots=[new V(),new V(.166*h.x,h.y-.635,h.z-.625),new V(.51*h.x,h.y-.326,h.z-.289),new V(0,-.123,-.168).applyQuaternion(q).add(h)];
 const bones=['Spine','Shoulders','Cervical','Atlas'].map((name,j)=>{
  const bone=new T.Bone();bone.name=name;bone.position.copy(pivots[j]);return bone;
 });
 root.add(coat,bones[0]);bones[0].add(...bones.slice(1));
 root.updateMatrixWorld(true);
 coat.bind(new T.Skeleton(bones));
 coat.userData.reference=head.matrix.clone().toArray();
 coat.userData.groom='continuous';
 return {coat,bones,pivots,h,q};
}

export function articulate(head,rig,yaw,pitch,roll,breath=0){
 const {bones,pivots,h,q}=rig;
 const target=new Q().setFromAxisAngle(new V(0,1,0),yaw).multiply(q)
  .multiply(new Q().setFromEuler(new T.Euler(pitch,0,roll,'YXZ')))
  .multiply(q.clone().invert());
 for(let j=1;j<=3;j++){
  const bone=bones[j],orig=pivots[j];
  bone.quaternion.identity().slerp(target,[0,.105,.456,1][j]);
  if(j===1)bone.position.copy(orig).add(new V(.147*breath,breath,-.106*breath));
  else bone.position.copy(orig).sub(pivots[j-1]).applyQuaternion(bones[j-1].quaternion).add(bones[j-1].position);
 }
 const atlas=bones[3];
 head.position.copy(h).sub(pivots[3]).applyQuaternion(atlas.quaternion).add(atlas.position);
 head.quaternion.copy(atlas.quaternion).multiply(q);
}

export function motionTracks(head,rig){
 const keys=[
  [0,0,0,0],[.9,.033,-.016,-.019],[1.45,.004,-.006,-.008],
  [2.12,-.434,.053,.041],[2.68,-.492,.136,.035],
  [3.42,-.532,.242,.012],[4.16,-.506,.202,.009],[4.94,-.118,.055,-.042],
  [5.48,.005,-.028,-.071],[6.18,.033,-.016,-.043],[7.14,.025,.006,.004],[8,0,0,0]
 ];
 const times=[],items=[head,...rig.bones.slice(1)].map(o=>({o,pos:[],q:[]}));
 for(let k=0;k<=96;k++){
  const t=k/12;
  const j=keys.findIndex((v,i)=>i>0&&v[0]>=t);
  const b=keys[j-1],c=keys[j],a=keys[j-2]||b,d=keys[j+1]||c;
  const l=c[0]-b[0],u=(t-b[0])/l;
  const interp=i=>b[i]+(c[i]-b[i])*u*u*(3-2*u)+l*u*(1-u)*((1-u)*(c[i]-a[i])/(c[0]-a[0])-u*(d[i]-b[i])/(d[0]-b[0]));
  articulate(head,rig,interp(1),interp(2),interp(3),.0105*Math.sin(TAU*t/4));
  times.push(t);
  for(const x of items){x.pos.push(...x.o.position.toArray());x.q.push(...x.o.quaternion.toArray())}
 }
 articulate(head,rig,0,0,0);
 return items.flatMap(x=>[
  new T.VectorKeyframeTrack(x.o.name+'.position',times,x.pos),
  new T.QuaternionKeyframeTrack(x.o.name+'.quaternion',times,x.q)
 ]);
}
