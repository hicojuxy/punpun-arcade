import * as T from '../vendor/three.module.min.js';

// Fine coat under the guard hairs. Noise lives in undeformed coordinates,
// so the markings stay attached when the cat walks or closes its eyes.
let noise;
export function seed(){
 if(noise)return noise;
 let key=1931;
 // 采用四通道 RGBAFormat（R=G=B=v），与 RedFormat 的 .r 采样数值 100% 等价且完美兼容所有 iOS/Android WebGL Mipmap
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
 float fade=smoothstep(.0,.645,closure)*smoothstep(.023,.153,ring)*(1.-smoothstep(.59,.86,ring));
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.262,.153,.088),.94*fade);
 `:''}
 ${skull?`
 float underJaw=smoothstep(.435,.649,-p.y+.081*abs(p.x)+.023*clump);
 diffuseColor.rgb*=1.-.239*underJaw;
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

export function groomSurfaces(root){
 const driver=root.getObjectByName('Eyelids_L');
 root.traverse(o=>{
  if(!o.isMesh)return;
  if(o.name.startsWith('EarFluff'))o.visible=false;
  if(o.userData.fur||o.name.startsWith('Fur_')){
   const mat=o.material.clone();
   mat.transparent=true;mat.opacity=o.userData.down ? .574 : .413;mat.depthWrite=false;mat.forceSinglePass=true;
   mat.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\n normal *= faceDirection;')};
   o.material=mat;o.receiveShadow=true;
  }
  if(o.name==='Iris'||o.name==='Pupil'){
   o.material=o.material.clone();
   o.material.roughness=o.name==='Iris'?.52:.271;
  }
  if(o.name==='Body'||o.name==='Tail'||o.userData.continuous)fleece(o,false);
  if(o.name==='Skull'||o.name.startsWith('Eyelids_')||o.name.startsWith('Pinna_'))fleece(o,true,driver);
 });
}
