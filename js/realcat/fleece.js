import * as T from '../vendor/three.module.min.js';

// Fine coat under the guard hairs. Noise lives in undeformed coordinates,
// so the markings stay attached when the cat walks or closes its eyes.
let noise;
function seed(){
 if(noise)return noise;
 let key=1931;
 // 采用四通道 RGBAFormat 替代单通道 RedFormat，100% 兼容 iOS Safari / Android WebGL1 & WebGL2 Mipmap 生成
 const size=512*512;
 const bytes=new Uint8Array(size*4);
 for(let i=0;i<size;i++){
  const v=(key=Math.imul(key,1664525)+1013904223)>>>24;
  const o=i*4;
  bytes[o]=v;bytes[o+1]=v;bytes[o+2]=v;bytes[o+3]=255;
 }
 noise=new T.DataTexture(bytes,512,512,T.RGBAFormat);
 noise.wrapS=noise.wrapT=T.RepeatWrapping;
 noise.generateMipmaps=true;
 noise.magFilter=T.LinearFilter;
 noise.minFilter=T.LinearMipmapLinearFilter;
 noise.needsUpdate=true;
 return noise;
}

export function fleece(mesh,head=false,driver=null){
 const g=mesh.geometry,material=mesh.material.clone();
 g.setAttribute('stubble',g.attributes.position.clone());
 const eyelid=mesh.name.startsWith('Eyelids_');
 const closure={value:0};
 const skull=mesh.name==='Skull';
 if(skull&&driver)material.onBeforeRender=()=>{closure.value=driver.morphTargetInfluences?.[0]??driver.userData.closure??0};
 if(eyelid){
  // 108 samples around each of 19 lid rings. We keep the coloured wet edge
  // narrow even when a blink spreads the adjacent skin across the cornea.
  const edge=Float32Array.from({length:g.attributes.position.count},(_,i)=>Math.floor(i/108)/18);
  g.setAttribute('lidRing',new T.BufferAttribute(edge,1));
  material.onBeforeRender=()=>{closure.value=mesh.morphTargetInfluences?.[0]??mesh.userData.closure??0};
 }
 material.customProgramCacheKey=()=>eyelid?'coat-lid':skull?'coat-skull':head?'coat-face':'coat-body';
 material.onBeforeCompile=shader=>{
  shader.uniforms.coatSeed={value:seed()};
  shader.uniforms.closure=closure;
  const vdecl=eyelid?'attribute float lidRing; varying float ring;':'';
  const vassign=eyelid?'ring=lidRing;':'';
  shader.vertexShader=vdecl+'attribute vec3 stubble; varying vec3 furPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n furPoint=stubble;'+vassign);
  shader.fragmentShader=`
 varying vec3 furPoint;
 uniform sampler2D coatSeed;
 uniform float closure;
 ${eyelid?'varying float ring;':''}
 float sq(float x){return x*x;}
 float thread(vec2 p){
  return texture2D(coatSeed,p).r-.5;
 }
 // Integrate the noise in the direction of the local coat. The fine pass
 // resolves the undercoat; the second pass shares direction across tufts.
 float flow(vec2 p,vec2 d){
  vec2 stepUV=d*.00168;
  return (thread(p)+.86*(thread(p-stepUV)+thread(p+stepUV))+
   .63*(thread(p-2.*stepUV)+thread(p+2.*stepUV))+
   .4*(thread(p-3.*stepUV)+thread(p+3.*stepUV)))*.368;
 }
 `+shader.fragmentShader.replace('#include <color_fragment>',`
 #include <color_fragment>
 vec3 p=furPoint;
 float swirl=.115*sin(43.*p.y+5.*sin(17.*p.z)+33.*p.x);
 vec3 dir=${head?`vec3(2.27*p.x+swirl,1.37*p.y-.17+smoothstep(-.115,.19,p.y)+.087*sin(24.*p.x+13.*p.y),-.48)`:`vec3(.27*p.x+swirl,-.39-.51*smoothstep(.32,1.,p.z)+.21*sin(14.*p.z+7.*p.x),-.95+.72*smoothstep(.48,1.34,p.z))`};
 ${head?`float visor=exp(-sq((abs(p.x)-.357)*3.5)-sq((p.y-.3*(abs(p.x)-.299)+.157)*9.));
 dir.y+=.73*visor+.46*exp(-sq(11.*p.x)-sq(4.*(p.y+.12)));
 dir.x+=.58*sign(p.x)*visor;`:''}
 vec3 w=abs(cross(dFdx(p),dFdy(p)));
 w=w/max(dot(w,vec3(1.)),.000000001);
 vec3 q=1.27*p+.00087*sin(39.*p.yzx+14.*p.zxy);
 float grain=dot(w,vec3(flow(q.yz,dir.yz),flow(q.zx,dir.zx),flow(q.xy,dir.xy)));
 float clump=flow(vec2(q.x+.44*q.z,q.y+.21*q.z)*.241,dir.xy);
 float pale=smoothstep(.45,.89,diffuseColor.g);
 float f=(.438*grain+.074*clump)*(1.-.35*pale);
 ${head?'f*=.42+.58*smoothstep(.053,.149,length(vec2(p.x,p.y+.276)));':''}
 ${eyelid?`
 float fade=closure*smoothstep(.012,.127,ring)*(1.-smoothstep(.35,.566,ring));
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.333,.204,.12),.982*fade);
 `:''}
 ${skull?`
 // 柔和提亮下颌与白围脖的柔和阴影（从 -0.239 调轻至 -0.105，告别下巴发灰发黑）
 float underJaw=smoothstep(.455,.665,-p.y+.081*abs(p.x)+.023*clump);
 diffuseColor.rgb*=1.-.105*underJaw;
 float u=(abs(p.x)-.295)/.126;
 float v=(p.y+.002-.043*u+.001*(1.-u*u))/.08;
 float region=1.-smoothstep(1.11,1.67,length(vec2(u,v)));
 float hide=smoothstep(.04,.74,closure)*region*smoothstep(.23,.47,p.z);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.333,.204,.12),hide*.982);
 `:''}
 diffuseColor.rgb*=1.+f;
 `);
  if(skull){
   shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',`
    #include <normal_fragment_begin>
    normal=normalize(mix(normal,normalize(vSoftNormal),.946*hide));
   `);
   shader.vertexShader='varying vec3 vSoftNormal;\n'+shader.vertexShader.replace('furPoint=stubble;', 'furPoint=stubble; vSoftNormal=normalMatrix*normalize(vec3(stubble.x,stubble.y*.75,.757));');
   shader.fragmentShader='varying vec3 vSoftNormal;\n'+shader.fragmentShader;
  }
  if(eyelid){
   shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',`
    #include <normal_fragment_begin>
    vec3 facing=normalize(vSoftNormal);
    normal=normalize(mix(normal,facing,.965*closure*smoothstep(.017,.081,ring)));
   `);
   shader.vertexShader='varying vec3 vSoftNormal;\n'+shader.vertexShader.replace('ring=lidRing;', 'ring=lidRing; vSoftNormal=normalMatrix*normalize(vec3(stubble.x,stubble.y*.75,.757));');
   shader.fragmentShader='varying vec3 vSoftNormal;\n'+shader.fragmentShader;
  }
 };
 mesh.material=material;
}

// A second layer for the static head in the inspection viewer. Sample by
// surface area so the dense loops around the nose do not dominate the coat.
function down(mesh,count,ear){
 const {position,normal,color}=mesh.geometry.attributes;
 const index=mesh.geometry.index.array;
 let seed=18237;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
 const smooth=T.MathUtils.smoothstep;
 const out=new Float32Array(count*9),norm=new Float32Array(count*9),pigment=new Uint8Array(count*9);
 const a=new T.Vector3(),b=a.clone(),c=a.clone(),p=a.clone(),n=a.clone(),d=a.clone(),side=a.clone(),rgb=a.clone();
 const cdf=new Float64Array(index.length/3);
 let total=0,offset=0;
 for(let k=0;k<index.length;k+=3){
  a.fromBufferAttribute(position,index[k]);
  b.fromBufferAttribute(position,index[k+1]).sub(a);
  c.fromBufferAttribute(position,index[k+2]).sub(a);
  cdf[k/3]=total+=b.cross(c).length();
 }
 for(let i=0;i<count;i++){
  let l=0,r=cdf.length-1,target=total*rand();
  while(l<r){const mid=(l+r)>>1;if(cdf[mid]<target)l=mid+1;else r=mid}
  let u=rand(),v=rand();if(u+v>1){u=1-u;v=1-v}
  p.setScalar(0);n.setScalar(0);rgb.setScalar(0);
  for(let k=0;k<3;k++){
   const id=index[l*3+k],w=k===0?u:k===1?v:1-u-v;
   p.addScaledVector(a.fromBufferAttribute(position,id),w);
   n.addScaledVector(a.fromBufferAttribute(normal,id),w);
   rgb.addScaledVector(a.fromBufferAttribute(color,id),w);
  }
  n.normalize();
  const {x,y,z}=p,ax=Math.abs(x),sg=Math.sign(x);
  let length;
  if(ear){
   const t=x-.409*(y-.151)-.013*Math.sin(7*y);
   const inner=smooth(z,-.06,.06)*smooth(y,.07,.2)*(1-smooth(y,.39,.47));
   const tuft=inner*smooth(Math.abs(t),.034,.119)*(.51+.46*Math.sin(y*111+23*x+2*Math.cos(y*57)));
   length=.013+.033*inner+.069*tuft;
   d.set(.27-2.75*inner*Math.sign(t),.9-1.52*inner+.29*Math.sin(y*69+81*x),-.04+.37*inner);
   rgb.addScalar(.126*inner+.227*tuft);
  }else{
   const front=smooth(z,.22,.505),u=(ax-.295)/.126;
   const orbit=Math.hypot(u,(y+.002-.043*u+.001*(1-u*u))/.083);
   const muzzle=Math.hypot(x/.102,(y+.284)/.062);
   const pad=Math.exp(-((x/.32)**2+((y+.29)/.21)**2));
   length=.043*(1-front*(.28+.34*pad))*(1-front*(1-smooth(orbit,1.02,1.35)*smooth(muzzle,.81,1.19)));
   const underJaw=smooth(-y,.417,.64);
   length*=1+1.24*underJaw+.22*front*smooth(ax,.38,.54);
   rgb.multiplyScalar(1-.22*underJaw);
   if(length<.003)continue;
   const cheek=front*Math.exp(-(((ax-.36)/.29)**2+((y-.29*(ax-.29)+.15)/.125)**2));
   d.set(x*(.75+1.9*front)+.083*Math.sin(46*y+13*x)+.63*sg*cheek,
    1.19*y-.17-.62*underJaw+front*smooth(y,-.11,.19)+.66*cheek+.091*Math.sin(39*x+6*Math.sin(11*y)),-.91+.85*front);
  }
  d.x+=.16*Math.sin(36*x+7*Math.sin(13*y)-21*z)+.29*(rand()-.5);
  d.y+=.27*(rand()-.5);
  d.addScaledVector(n,.395-d.dot(n)).normalize();
  side.crossVectors(d,n).normalize().multiplyScalar(.00056+.00061*rand());
  length*=.46+.57*rand()+(rand()<.13 ? .46 : 0);
  rgb.multiplyScalar(.69+.62*rand()).clampScalar(0,1).multiplyScalar(255);
  p.addScaledVector(n,-.00072);
  for(const j of [-1,1,0]){
   a.copy(p).addScaledVector(j?side:d,j||length).toArray(out,offset);
   n.toArray(norm,offset);rgb.toArray(pigment,offset);
   offset+=3;
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.BufferAttribute(out,3));
 g.setAttribute('normal',new T.BufferAttribute(norm,3));
 g.setAttribute('color',new T.BufferAttribute(pigment,3,true));
 g.setDrawRange(0,offset/3);
 const hairs=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:1}));
 hairs.name='Fur_Down_'+mesh.name;hairs.userData.down=true;mesh.add(hairs);
}
export function groomSurfaces(root,inspect=false,opts={}){
 const earDownCount=opts.earDown??(inspect?12400:4600);
 const skullDownCount=opts.skullDown??(inspect?32000:0);
 if(earDownCount>0){
  for(const name of ['Pinna_L','Pinna_R']){
   const ear=root.getObjectByName(name);
   if(ear)down(ear,earDownCount,true);
  }
 }
 if(skullDownCount>0){
  const sk=root.getObjectByName('Skull');
  if(sk)down(sk,skullDownCount,false);
 }
 const driver=root.getObjectByName('Eyelids_L');
 root.traverse(o=>{
  if(!o.isMesh)return;
  if(o.name.startsWith('EarFluff')){
   o.visible=true;
   o.material=o.material.clone();
   o.material.transparent=true;
   o.material.opacity=.38;
   o.material.depthWrite=false;
   return;
  }
  if(o.userData.fur||o.name.startsWith('Fur_')){
   // The tapered guard hairs carry normals from the skin on both sides.
   const mat=o.material.clone();
   mat.transparent=true;mat.opacity=o.userData.down ? .574 : .413;mat.depthWrite=false;mat.forceSinglePass=true;
   mat.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\n normal *= faceDirection;')};
   o.material=mat;o.receiveShadow=true;
  }
  if(o.name==='Iris'||o.name==='Pupil'){
   o.material=o.material.clone();
   o.material.roughness=o.name==='Iris'?.22:.08;
  }
  if(o.name==='Body'||o.name==='Tail'||o.name==='NeckRuff'||o.userData.continuous)fleece(o,false);
  if(o.name==='Skull'||o.name.startsWith('Eyelids_')||o.name.startsWith('Pinna_'))fleece(o,true,driver);
 });
}
