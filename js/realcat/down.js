// The same anatomical guides feed the skin shader and the strand renderer.
// Coordinates are in the bind pose. The roots therefore follow the coloured
// surface through the full motion, including the rolling shoulder.
import * as T from '../vendor/three.module.min.js';
const {abs,cos,sin,exp,sqrt,min,max,pow}=Math;
const V=T.Vector3,clamp=x=>min(1,max(0,x)),smooth=T.MathUtils.smoothstep;
const bell=(x,y,a,b)=>exp(-((x/a)**2+(y/b)**2));

function random(seed){
 return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
}

export function groomGuides(mesh,brighten=true){
 const g=mesh.geometry,{position,normal,color,uv}=g.attributes;
 const data=new Float32Array(position.count*4),amount=new Float32Array(position.count);
 const tail=mesh.name==='Tail',ear=mesh.name.startsWith('Pinna_'),body=mesh.name==='Body';
 const p=new V(),h=new V(),d=new V(),b=new V(),n=new V(),v=new V();
 const ref=body?new T.Matrix4().fromArray(mesh.userData.reference):new T.Matrix4();
 const inv=ref.clone().invert(),angle=new T.Matrix4().extractRotation(ref);
 for(let i=0;i<position.count;i++){
  p.fromBufferAttribute(position,i);n.fromBufferAttribute(normal,i).normalize();
  const {x,y,z}=p;
  let L=.07,w=1;
  if(tail){
   const k=40,j=i%k,r=i-j;
   const a=r>0?r-k:r,t=r+2*k>position.count?r:r+k;
   d.fromBufferAttribute(position,t+j).sub(v.fromBufferAttribute(position,a+j)).normalize();
   L=.079+.016*sin(x*13+3*y)+.02*smooth(r/position.count,.65,1);
   w=1.14;
  }else if(ear){
   const t=x-.409*(y-.151)-.013*sin(7*y);
   const inner=smooth(z,-.065,.051)*smooth(y,.057,.198)*(1-smooth(y,.367,.499));
   const fringe=smooth(abs(t),.036,.134);
   const tuft=inner*fringe*(.52+.41*sin(y*111+23*x+1.86*cos(y*57)));
   d.set(.27-2.67*inner*Math.sign(t),.85-1.36*inner+.31*sin(y*69+81*x),-.09+.481*inner);
   L=.022+.035*inner+.127*tuft;
   w=1.4+1.1*tuft;
   const light=.055*inner+.208*tuft;
   if(brighten)color.setXYZ(i,color.getX(i)+light,color.getY(i)+light*.884,color.getZ(i)+light*.77);
  }else{
   const head=uv.getX(i);
   const shoulder=smooth(z,.04,1.075);
   const bib=bell(z-.963,y-.683,.604,.49)*smooth(x,.49,.95);
   const fold=bell(z+.622,y-.914,.493,.461)*smooth(abs(x),.23,.854);
   const back=smooth(y,.611,1.238),foot=1-smooth(y,.11,.533);
   const leg=smooth(z,.83,1.64)*foot;
   d.set(.46*x+.51*shoulder-.66*bib+.53*bib*sin(17*y+3*z),-.72+.22*sin(z*4+x*3)-.49*shoulder+.49*fold+.314*cos(z*14+x*4)*fold+.494*back,
    -1.14+.943*shoulder-.653*fold-.77*back+2.08*leg+.481*bib*cos(17*y+5*z));
   L=(.07+.017*shoulder+.026*bib+.021*fold)*(1-.578*foot);
   w=.91+.24*bib;
   if(head>.00001){
    h.copy(p).applyMatrix4(inv);
    const a=abs(h.x),s=Math.sign(h.x),u=(a-.295)/.126;
    const v0=(h.y+.002-.043*u+.001*(1-u*u))/.079;
    const orbit=Math.hypot(u,v0);
    const visor=smooth(h.z,.135,.499);
    const pad=bell(h.x,h.y+.314,.318,.181);
    const muzzle=Math.hypot(h.x/.101,(h.y+.283)/.064);
    const mask=smooth(orbit,.983,1.32)*smooth(muzzle,.69,1.33);
    const cheek=bell(a-.364,h.y-.312*(a-.295)+.151,.293,.128);
    const brow=bell(a-.342,h.y-.302*(a-.295)-.124,.239,.105);
    const bridge=bell(h.x,h.y+.096,.097,.184);
    b.set(h.x*(.744+1.87*visor)+(.61*cheek+.49*brow)*s*visor+.089*sin(46*h.y+13*h.x),
     h.y*1.12-.163+visor*(smooth(h.y,-.12,.195)+bridge+.711*cheek-.226*brow)-.733*smooth(-h.y,.319,.54)+.087*sin(39*h.x+6*sin(11*h.y)),
     -.935+.901*visor);
    b.applyMatrix4(angle);
    d.lerp(b,head);
    const ruff=smooth(-h.y,.348,.738);
    const len=(.027+.028*ruff+.014*cheek+.009*brow)*(1-visor*(.238+.409*pad))*(1-visor*(1-mask));
    L+=(len-L)*head;
    w+=(1.93+7.1*visor+3.9*cheek+.91*ruff-w)*head;
   }
  }
  const whorl=sin(31*x+13*y+7.3*sin(11*z))+.51*sin(58*y+31*z+4*sin(x*29));
  d.x+=.127*whorl;d.y+=.068*sin(43*z+1.77*cos(17*x-21*y));d.z+=.13*cos(33*x+29*z+sin(17*y));
  d.addScaledVector(n,-n.dot(d)).normalize();
  if(d.lengthSq()<.001)d.set(0,-1,0);
  data[4*i]=d.x;data[4*i+1]=d.y;data[4*i+2]=d.z;data[4*i+3]=L;
  amount[i]=w;
 }
 color.needsUpdate=true;
 g.setAttribute('growth',new T.BufferAttribute(data,4));
 return amount;
}

const vertexShader=`
#ifdef LIVE
 uniform sampler2D changeMap;
 attribute vec3 sourceIds;
 attribute vec3 blend;
 vec3 readAt(float index,int off){
   int id=int(index+.5);
   return texelFetch(changeMap,ivec2((id%256)+off,id/256),0).xyz;
 }
 vec3 value(int offset){
  return readAt(sourceIds.x,offset)*blend.x+readAt(sourceIds.y,offset)*blend.y+readAt(sourceIds.z,offset)*blend.z;
 }
#endif
attribute vec3 follicle;
attribute vec3 lift;
attribute vec3 strandNormal;
attribute vec4 pigment;
#ifdef ARTICULATED
 attribute vec4 attachment;
 uniform mat4 frame[4];
#endif
uniform float imageHeight;
uniform float visibility;
uniform vec3 environment;
varying vec3 colour;
varying float alpha;
void main(){
 #ifdef ARTICULATED
  mat4 m=attachment.x*frame[0]+attachment.y*frame[1]+attachment.z*frame[2]+attachment.w*frame[3];
 #else
  mat4 m=modelMatrix;
 #endif
 vec3 spot=follicle;
 vec3 axisN=strandNormal;
 vec3 tangent=lift;
 #ifdef LIVE
  spot=value(0);
  axisN=normalize(value(256));
  vec3 v=cross(strandNormal,axisN);
  tangent=lift+cross(v,lift)+cross(v,cross(v,lift))/max(.11,1.+dot(strandNormal,axisN));
 #endif
 vec3 n=normalize(mat3(m)*axisN);
 vec3 d=mat3(m)*(tangent*.22);
 float L=length(d);
 float t=position.y;
 vec3 root=(m*vec4(spot,1.)).xyz;
 vec3 point=root+t*d+n*(L*(.46*t*(1.-t))-.000104);
 vec3 T=normalize(d+n*(L*.46*(1.-2.*t)));
 vec3 forward=normalize(cameraPosition-point);
 vec3 across=cross(forward,T);
 float axis=max(.00001,length(across));
 vec4 eye=viewMatrix*vec4(point,1.);
 float scale=.5*imageHeight*projectionMatrix[1][1]/(projectionMatrix[2].w==0.?1.:max(.015,-eye.z));
 float width=.000065*pigment.a*length(m[0].xyz)/.146;
 float projected=width*scale;
 float halfWidth=max(.51,projected);
 vec3 pos=point+across/axis*position.x*halfWidth/max(1.,scale);
 gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
 float coverage=clamp(projected/.51,.01,1.);
 float angle=max(0.,dot(n,forward));
 float rim=pow(1.-angle,3.);
 vec3 sun=normalize(vec3(-.73,1.26,.78));
 vec3 fill=normalize(vec3(.53,.69,-.83));
 float h=dot(n,sun),f=dot(n,fill);
 float diff=(max(h+.32,0.)/1.32);
 float sss=max(0.,.6*dot(forward,-sun)+.4)*rim;
 float rough=sqrt(max(.01,1.-pow(clamp(abs(dot(T,sun)),0.,1.),2.)));
 vec3 daylight=vec3(1.,.96,.91)*(.398*diff+.266*max(f,0.));
 vec3 sky=mix(vec3(.343,.312,.287),vec3(.65,.672,.698),.5+.5*n.y);
 vec3 hair=pigment.rgb*pigment.rgb;
 colour=hair*(daylight+sky)*(.812+.342*t+.081*rough);
 colour+=hair*(.156*rim+.143*sss)*vec3(1.,.882,.719);
 colour+=vec3(.034,.031,.026)*rim*(max(h,0.)+.37*max(f,0.));
 colour*=environment;
 alpha=visibility*pow(coverage,.78)*(.81-.147*t)*smoothstep(-.37,.045,dot(n,forward));
}
`;
const fragmentShader=`
varying vec3 colour;
varying float alpha;
void main(){
 gl_FragColor=vec4(colour,alpha);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}
`;
function layer(mesh,weights,count){
 const g=mesh.geometry,{position,normal,color,growth,skinWeight}=g.attributes;
 const index=g.index.array,skinned=mesh.isSkinnedMesh;
 const ear=mesh.name.startsWith('Pinna_'),tail=mesh.name==='Tail';
 const seed=random(77723+(ear?43:0)),cdf=new Float64Array(index.length/3);
 const a=new V(),b=new V(),c=new V(),v=new V(),p=new V(),d=new V(),n=new V(),rgb=new V(),side=new V();
 let sum=0;
 for(let j=0;j<index.length;j+=3){
  const A=index[j],B=index[j+1],C=index[j+2];
  a.fromBufferAttribute(position,A);
  b.fromBufferAttribute(position,B).sub(a);
  c.fromBufferAttribute(position,C).sub(a);
  let w=weights[A]+weights[B]+weights[C];
  if(growth.getW(A)+growth.getW(B)+growth.getW(C)<.004)w=0;
  cdf[j/3]=sum+=b.cross(c).length()*w;
 }
 const root=new Float32Array(count*3),tip=new Int16Array(count*3),ns=new Int8Array(count*3);
 const colours=new Uint8Array(count*4);
 const dynamic=mesh.userData.fitted;
 const sources=dynamic?new Uint16Array(3*count):null;
 const bary=dynamic?new Uint8Array(3*count):null;
 const joints=skinned?new Uint8Array(count*4):null;
 const wi=new T.Vector4(),tmp=new T.Vector4();
 let emitted=0;
 for(let i=0;i<count;i++){
  const goal=seed()*sum;
  let l=0,r=cdf.length-1;
  while(l<r){const m=(l+r)>>>1;if(cdf[m]<goal)l=m+1;else r=m}
  let u=seed(),v0=seed();if(u+v0>1){u=1-u;v0=1-v0}
  p.setScalar(0);n.setScalar(0);d.setScalar(0);rgb.setScalar(0);wi.set(0,0,0,0);
  let length=0;
  for(let j=0;j<3;j++){
   const w=j===0?u:j===1?v0:1-u-v0,id=index[3*l+j];
   p.addScaledVector(v.fromBufferAttribute(position,id),w);
   n.addScaledVector(v.fromBufferAttribute(normal,id),w);
   d.addScaledVector(v.fromBufferAttribute(growth,id),w);
   rgb.addScaledVector(v.fromBufferAttribute(color,id),w);
   length+=growth.getW(id)*w;
   if(joints)wi.addScaledVector(tmp.fromBufferAttribute(skinWeight,id),w);
  }
  if(length<.0025||p.y<.002&&!ear&&tail)continue;
  n.normalize();d.addScaledVector(n,-n.dot(d)).normalize();
  side.crossVectors(n,d).normalize();
  const randomAngle=(seed()+seed()+seed()-1.5);
  const bundle=sin(163*p.z+59*p.x+3.2*sin(78*p.y-114*p.x))+.7*sin(113*p.y+67*p.z+71*p.x);
  const guard=seed()<.106;
  const softness=ear?.38:tail?.23:.184;
  d.addScaledVector(side,.085*bundle+randomAngle*(guard?.292:softness)).normalize();
  d.addScaledVector(n,.236+.224*seed()+(guard?.209:0)).normalize();
  length*=.49+.577*seed()+.06*bundle+(guard?.48:0);
  d.multiplyScalar(min(length,.205));
  const shade=.566+.71*seed()+.092*bundle+.11*(seed()-.5);
  rgb.multiplyScalar(shade);
  if(guard&&seed()<.33)rgb.addScalar(.121);
  const at=3*emitted,j=4*emitted;
  p.toArray(root,at);n.multiplyScalar(127).toArray(ns,at);
  d.multiplyScalar(32767/.22).toArray(tip,at);
  colours[j]=255*sqrt(clamp(rgb.x));colours[j+1]=255*sqrt(clamp(rgb.y));colours[j+2]=255*sqrt(clamp(rgb.z));
  colours[j+3]=255*(.51+.34*seed()+.119*(guard?1:0));
  if(joints){
   let a0=Math.round(255*wi.x),b0=Math.round(255*wi.y),c0=Math.round(255*wi.z);
   c0=Math.max(0,Math.min(c0,255-a0-b0));
   joints[j]=a0;joints[j+1]=b0;joints[j+2]=c0;joints[j+3]=Math.max(0,255-a0-b0-c0);
  }
  if(dynamic){
   sources[at]=index[3*l];sources[at+1]=index[3*l+1];sources[at+2]=index[3*l+2];
   bary[at]=Math.floor(255*u);bary[at+1]=Math.floor(255*v0);bary[at+2]=255-bary[at]-bary[at+1];
  }
  emitted++;
 }
 const out=new T.InstancedBufferGeometry();
 out.setAttribute('position',new T.Float32BufferAttribute([-1,0,0, 1,0,0, -.64,.47,0, .64,.47,0, 0,1,0],3));
 out.setIndex([0,1,2,2,1,3,2,3,4]);
 out.setAttribute('follicle',new T.InstancedBufferAttribute(root,3));
 out.setAttribute('strandNormal',new T.InstancedBufferAttribute(ns,3,true));
 out.setAttribute('lift',new T.InstancedBufferAttribute(tip,3,true));
 out.setAttribute('pigment',new T.InstancedBufferAttribute(colours,4,true));
 if(joints)out.setAttribute('attachment',new T.InstancedBufferAttribute(joints,4,true));
 let change;
 if(dynamic){
  out.setAttribute('sourceIds',new T.InstancedBufferAttribute(sources,3));
  out.setAttribute('blend',new T.InstancedBufferAttribute(bary,3,true));
  change=new T.DataTexture(new Float32Array(512*4*Math.ceil(position.count/256)),512,Math.ceil(position.count/256),T.RGBAFormat,T.FloatType);
  change.minFilter=T.NearestFilter;
  change.magFilter=T.NearestFilter;
  change.generateMipmaps=false;
  change.needsUpdate=true;
 }
 out.instanceCount=emitted;
 out.userData={maxEmitted:emitted};
 const frame=Array.from({length:4},()=>new T.Matrix4());
 const mat=new T.ShaderMaterial({vertexShader,fragmentShader,defines:skinned?{ARTICULATED:1}:dynamic?{LIVE:1}:{},
  uniforms:{visibility:{value:1},environment:{value:new T.Color(1,1,1)},changeMap:{value:change},imageHeight:{value:1},frame:{value:frame}},side:T.DoubleSide,
  depthWrite:false,transparent:true,forceSinglePass:true});
 const fur=new T.Mesh(out,mat);fur.frustumCulled=false;fur.renderOrder=3;
 fur.name='Fur_Strands_'+mesh.name;
 fur.userData.resolved=emitted;
 const dims=new T.Vector2();
 let syncedVersion=-1;
 fur.onBeforeRender=r=>{
  mat.uniforms.imageHeight.value=r.getDrawingBufferSize(dims).y;
  if(dynamic){
   const ver=mesh.userData.poseVersion;
   if(ver===undefined||ver!==syncedVersion){
    syncedVersion=ver??-1;
    const data=change.image.data,pArr=position.array,nArr=normal.array,cnt=position.count;
    for(let j=0;j<cnt;j++){
     const i=j*3,k=((j>>>8)*512+(j&255))*4;
     data[k]=pArr[i];data[k+1]=pArr[i+1];data[k+2]=pArr[i+2];
     data[k+1024]=nArr[i];data[k+1025]=nArr[i+1];data[k+1026]=nArr[i+2];
    }
    change.needsUpdate=true;
   }
  }
  if(skinned){
   const {bones,boneInverses}=mesh.skeleton;
   for(let j=0;j<4;j++)frame[j].multiplyMatrices(bones[j].matrixWorld,boneInverses[j]);
  }
 };
 mesh.add(fur);
 return fur;
}

function velour(mesh,noise,driver){
 const active=mesh.name==='Body';
 mesh.geometry.setAttribute("referencePoint",mesh.geometry.attributes.position.clone());
 const mat=mesh.material=mesh.material.clone();
 const lid={value:0};
 mat.roughness=.98;
 mat.onBeforeRender=()=>{lid.value=driver?.morphTargetInfluences?.[0]??driver?.userData?.closure??0};
 mat.customProgramCacheKey=()=>active?'undercoat-body':'undercoat';
 const inHead=active?new T.Matrix4().fromArray(mesh.userData.reference).invert():new T.Matrix4();
 mat.onBeforeCompile=s=>{
  s.uniforms.hairSeed={value:noise};s.uniforms.localHead={value:inHead};
  s.uniforms.closure=lid;
  s.vertexShader='attribute vec3 referencePoint; attribute vec4 growth; varying vec3 ref; varying vec4 guide; varying vec3 anatomical; varying vec3 axis; uniform mat4 localHead;\n'+s.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   ref=referencePoint;guide=growth;anatomical=(localHead*vec4(referencePoint,1.)).xyz;axis=normal;
  `);
  s.fragmentShader=`
  varying vec3 ref; varying vec4 guide; varying vec3 anatomical; varying vec3 axis;
  uniform sampler2D hairSeed;
  uniform float closure;
  float strand(vec2 uv,vec2 dir){
    vec2 d=dir*.00139;
    return (texture2D(hairSeed,uv).r+.86*(texture2D(hairSeed,uv-d).r+texture2D(hairSeed,uv+d).r)+
     .61*(texture2D(hairSeed,uv-d*2.).r+texture2D(hairSeed,uv+d*2.).r)+.37*(texture2D(hairSeed,uv-d*3.).r+texture2D(hairSeed,uv+d*3.).r)-2.34)*.421;
  }
  float groom(vec3 p,vec3 d,vec3 w){
   return dot(w,vec3(strand(p.yz,d.yz),strand(p.zx,d.zx),strand(p.xy,d.xy)));
  }
  `+s.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   vec3 weight=pow(abs(axis),vec3(3.2));
   weight/=max(.0001,dot(weight,vec3(1.)));
   vec3 q=ref+.00134*sin(ref.yzx*79.+ref.zxy*33.);
   float g=groom(1.829*q,guide.xyz,weight);
   float fluff=groom(.636*q,guide.xyz*.963,weight);
   float w=smoothstep(.0002,.009,guide.w);
   diffuseColor.rgb*=1.+(.617*g+.317*fluff)*w;
   ${active?`
    vec3 p=anatomical;
    float u=(abs(p.x)-.295)/.126;
    float v=(p.y+.002-.043*u+.001*(1.-u*u))/.08;
    float peri=(1.-smoothstep(1.11,1.67,length(vec2(u,v))))*smoothstep(.23,.47,p.z);
    float hide=smoothstep(.04,.74,closure)*peri;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.333,.204,.120),hide*.982);
    diffuseColor.rgb*=1.-.084*exp(-pow(abs((p.y+.645+.33*p.x*p.x)*8.6),2.))*smoothstep(.06,.34,p.z);
   `:''}
  `).replace('#include <opaque_fragment>',`
    float edge=pow(1.-abs(dot(normalize(normal),normalize(vViewPosition))),3.);
    outgoingLight+=diffuseColor.rgb*(.064+.118*edge)+vec3(.02,.018,.013)*edge;
    #include <opaque_fragment>
  `);
 };
}

function blinkLayer(eye,count){
 const g=eye.geometry,base=g.attributes.position;
 const morph=g.morphAttributes.position?.[0];
 const shell=new T.Mesh(g.clone());
 shell.userData.fitted=true;
 const {position,normal,color}=shell.geometry.attributes;
 const pts=position.array;
 if(morph)for(let i=0;i<pts.length;i++)pts[i]=g.morphTargetsRelative?base.array[i]+morph.array[i]:morph.array[i];
 const weights=new Float32Array(base.count),growth=new Float32Array(4*base.count);
 for(let i=0;i<base.count;i++){
  const j=Math.floor(i/108),angle=(i%108)*2*Math.PI/108;
  const s=Math.sign(position.getX(i)),u=s*cos(angle),upper=sin(angle)>0;
  const margin=smooth(j,.49,2.7)*(1-smooth(j,8,14));
  const dir=new V(s*.89+.27*cos(angle),upper?-.73:.492,-.029).normalize();
  dir.toArray(growth,i*4);
  growth[i*4+3]=margin*(.022+.013*abs(sin(angle)));
  weights[i]=margin;
  const r=upper?.379:.285,shade=(.88+.083*sin(79*angle+4*j)+.09*u)*smooth(j,.096,1.71);
  color.setXYZ(i,r*shade,.626*r*shade,.376*r*shade);
 }
 shell.geometry.setAttribute('growth',new T.BufferAttribute(growth,4));
 shell.geometry.computeVertexNormals();
 const hair=layer(shell,weights,count);hair.name='Fur_Lid_'+eye.name;
 eye.add(hair);
 const render=hair.onBeforeRender;
 let last=-1;
 hair.onBeforeRender=r=>{
  const value=eye.morphTargetInfluences?.[0]??eye.userData.closure??0;
  hair.material.uniforms.environment.value.setScalar(.934);
  hair.material.uniforms.visibility.value=smooth(value,.037,.563);
  if(value!==last){
   if(!morph){position.copyArray(base.array);normal.copyArray(g.attributes.normal.array)}
   else{
    for(let i=0;i<pts.length;i++)pts[i]=base.array[i]+value*(morph.array[i]-(g.morphTargetsRelative?0:base.array[i]));
    shell.geometry.computeVertexNormals();
   }
   shell.userData.poseVersion=(shell.userData.poseVersion||0)+1;
   last=value;
  }
  render(r);
 };
 return hair;
}

export function layCoat(root,seed,level='room'){
 const opts=
  level==='low'?[42000,5200,3000]:
  level==='phone'?[68500,7500,4300]:
  level==='room'?[151000,18000,6850]:
  level==='ultra'?[225000,24000,9600]:
  level==='fine'?[884000,88600,32700]:
  level==='mid'?[434000,43300,18100]:[151000,18000,6850];
 const eyes=root.getObjectByName('Eyelids_L');
 const result=[];
 for(const [name,count] of [['Body',opts[0]],['Tail',opts[1]],['Pinna_L',opts[2]],['Pinna_R',opts[2]]]){
  const o=root.getObjectByName(name);
  if(!o)continue;
  const weights=groomGuides(o);
  velour(o,seed,eyes);
  result.push(layer(o,weights,count));
 }
 for(const name of ['Eyelids_L','Eyelids_R']){
  const eye=root.getObjectByName(name);
  if(eye)result.push(blinkLayer(eye,level==='fine'?20700:level==='ultra'?4500:2500));
 }
 return result;
}
