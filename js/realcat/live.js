// The small interactive surface uses the connected arms, chest, head and
// nape as one indexed draw call. Pose corrections are stored only where
// the skin changes shape. The muzzle keeps the original rigid landmarks.
import * as T from '../vendor/three.module.min.js';
const {abs,sin,cos,min,max}=Math;
const smooth=T.MathUtils.smoothstep;
const V=T.Vector3,Q=T.Quaternion;

async function fetchCoatStream(url,onProgress){
 const expectedBytes=2718200;
 for(let attempt=0;attempt<2;attempt++){
  const ctrl=typeof AbortController!=='undefined'?new AbortController():null;
  const timer=ctrl?setTimeout(()=>ctrl.abort(),16000):null;
  try{
   const res=await fetch(url,ctrl?{signal:ctrl.signal}:undefined);
   if(!res.ok)throw Error('Missing the fitted surface HTTP '+res.status);
   if(!res.body||!onProgress){
    const ab=await res.arrayBuffer();
    if(timer)clearTimeout(timer);
    return ab;
   }
   const total=Number(res.headers.get('content-length'))||expectedBytes;
   const reader=res.body.getReader();
   const chunks=[];
   let loaded=0;
   while(true){
    const {done,value}=await reader.read();
    if(done)break;
    chunks.push(value);
    loaded+=value.byteLength;
    onProgress(0.14+0.58*Math.min(1,loaded/total),'加载胖胖一体化头颈皮肤…');
   }
   if(timer)clearTimeout(timer);
   const out=new Uint8Array(loaded);
   let offset=0;
   for(const ch of chunks){out.set(ch,offset);offset+=ch.byteLength}
   return out.buffer;
  }catch(err){
   if(timer)clearTimeout(timer);
   if(attempt===1)throw err;
  }
 }
}

export async function liveBody(root,base,onProgress=null){
 let buf=base;
 if(!(base instanceof ArrayBuffer)){
  buf=await fetchCoatStream(base+'coat.bin',onProgress);
 }
 const [magic,count,num,active]=new Uint32Array(buf,0,4);
 if(magic!==0x50414e47||buf.byteLength!==80+20*count+24*active+2*num)throw Error('Invalid coat data');
 const origin=new T.Matrix4().fromArray(new Float32Array(buf,16,16));
 const inverse=origin.clone().invert(),centre=new V(),rest=new Q(),scale=new V();
 origin.decompose(centre,rest,scale);rest.invert();
 const raw=new Float32Array(buf,80,count*3);
 const weight=new Float32Array(buf,80+12*count,count);
 const colors=new Uint8Array(buf,80+16*count,count*4);
 const poses=new Int16Array(buf,80+20*count,active*12);
 const ids=new Uint16Array(buf,80+20*count+24*active,num);
 const g=new T.BufferGeometry();
 const pos=new T.BufferAttribute(raw.slice(),3);
 const uv=new T.BufferAttribute(new Float32Array(2*count),2);
 const pigment=new T.BufferAttribute(new Float32Array(3*count),3);
 const motion=new Float32Array(6*count);
 const jaw=[],p=new V();
 for(let i=0;i<count;i++){
  const j=4*i,k=3*i,l=6*i;
  const x=raw[k],y=raw[k+1],z=raw[k+2];
  pigment.setXYZ(i,(colors[j]/255)**2,(colors[j+1]/255)**2,(colors[j+2]/255)**2);
  uv.setXY(i,colors[j+3]/255,weight[i]);
  const front=z>0,sign=x>0?1:-1;
  motion[l]=(front?1:-1)*sign;
  motion[l+1]=(1-smooth(y,.134,1.016))*smooth(abs(z),.139,.628)*smooth(abs(x),.011,.274);
  motion[l+2]=front&&sign>0?1:0;
  motion[l+3]=smooth(y,.083,.91)*(1-weight[i]);
  motion[l+4]=smooth(abs(x),0,.481)*motion[l+3]*(1-smooth(abs(z),.57,1.087));
  motion[l+5]=sign;
  p.set(x,y,z).applyMatrix4(inverse);
  if(p.y<-.37&&p.z>.19&&abs(p.x)<.39){
   const a=abs(p.x),v=-.463-.071*(1-Math.exp(-a/.113))+.016*Math.exp(-(((a-.254)/.081)**2))-p.y;
   const band=1-smooth(a,.063,.224);
   const w=smooth(v,-.019,.029)*(1-smooth(a,.162,.39))*smooth(p.z,.235,.481);
   const inner=band*(1-smooth(abs(v),.015,.039));
   if(w>0||inner>0)jaw.push([i,.742*w*(.066+.027*band+.086*Math.exp(-a/.091)),.75*(.036*w+.067*inner),inner,pigment.getX(i),pigment.getY(i),pigment.getZ(i)])
  }
 }
 g.setIndex(new T.BufferAttribute(ids,1));g.setAttribute('position',pos);g.setAttribute('color',pigment);g.setAttribute('uv',uv);g.computeVertexNormals();
 const skin=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.97}));
 skin.name='Body';skin.userData.fitted=true;skin.userData.reference=origin.toArray();
 skin.userData.poseVersion=1;
 skin.frustumCulled=false;root.add(skin);
 const q=new Q(),axis=new V(),change=new V(),D=new V();
 const qt=new Float32Array(2*1025);
 // A local relaxation around the underside of the mandible keeps the
 // compression smooth when the head lowers between the front paws.
 const neighbourhood=new Map(),relax=[];
 for(let i=0;i<count;i++){
  const j=3*i;
  const r=Math.hypot(raw[j]/.225,(raw[j+1]-1.525)/.089,(raw[j+2]-1.57)/.095);
  if(r<1){
   const v={at:j,adj:[],amount:.65*min(1,(1-r)/.48)};
   neighbourhood.set(i,v);relax.push(v);
  }
 }
 for(let i=0;i<ids.length;i+=3)for(let j=0;j<3;j++){
  neighbourhood.get(ids[i+j])?.adj.push(3*ids[i+(j+1)%3]);
 }
 const bufJaw=new Float32Array(relax.length*3);
 function throat(a){
  for(let pass=0;pass<3;pass++){
   for(let i=0;i<relax.length;i++){
    const {at,adj,amount}=relax[i];
    let x=0,y=0,z=0;
    for(const k of adj){x+=a[k];y+=a[k+1];z+=a[k+2]}
    const mix=amount/adj.length;
    bufJaw[i*3]=(1-amount)*a[at]+mix*x;
    bufJaw[i*3+1]=(1-amount)*a[at+1]+mix*y;
    bufJaw[i*3+2]=(1-amount)*a[at+2]+mix*z;
   }
   for(let i=0;i<relax.length;i++){
    const j=relax[i].at;
    a[j]=bufJaw[i*3];a[j+1]=bufJaw[i*3+1];a[j+2]=bufJaw[i*3+2];
   }
  }
 }
 let last=0,prev=null,frameCounter=0;
 const a=pos.array;
 function pose(head,{rest:seat,step,pace,reach,nap,bow,lounge,breathing,bob,meow}){
  frameCounter++;
  q.copy(head.quaternion).multiply(rest).normalize();
  if(q.w<0)q.set(-q.x,-q.y,-q.z,-q.w);
  const angle=2*Math.acos(min(1,q.w));
  axis.set(q.x,q.y,q.z).normalize();
  change.copy(head.position).sub(centre);
  const stroll=max(0,1-seat-nap-bow);
  const pitch=bow/.98;
  const sleeping=nap-lounge;
  const sn=sin(step),cs=cos(step);
  for(let j=0;j<=1024;j++){qt[2*j]=sin(angle*j/1024);qt[2*j+1]=1-cos(angle*j/1024)}
  const u=axis.x,v=axis.y,r=axis.z;
  for(let i=0;i<count;i++){
   const k=3*i,l=6*i;
   const w=weight[i];
   const x=raw[k]-centre.x,y=raw[k+1]-centre.y,z=raw[k+2]-centre.z;
   const j=w*1024,h=Math.min(1023,j|0),mix=j-h;
   const s=qt[2*h]*(1-mix)+qt[2*h+2]*mix,c=qt[2*h+1]*(1-mix)+qt[2*h+3]*mix;
   const dot=u*x+v*y+r*z;
   let X=raw[k]+w*change.x+c*(u*dot-x)+s*(v*z-r*y);
   let Y=raw[k+1]+w*change.y+c*(v*dot-y)+s*(r*x-u*z);
   let Z=raw[k+2]+w*change.z+c*(r*dot-z)+s*(u*y-v*x);
   if(i<active){
    for(let d=0;d<3;d++){
     const idx=12*i+d;
     const offset=(lounge*poses[idx]+seat*poses[idx+3]+pitch*poses[idx+6]+(nap-lounge)*poses[idx+9])*.00005714285714285714;
     if(!d)X+=offset;else if(d===1)Y+=offset;else Z+=offset;
    }
    const gait=motion[l],leg=motion[l+1],extension=reach*motion[l+2];
    Y+=motion[l+3]*(breathing+bob)+leg*(max(0,sn*gait)*pace*.157+.273*extension)*stroll;
    Z+=leg*(pace*cs*gait*.284+.266*extension)*stroll;
    X+=motion[l+4]*breathing*.49*motion[l+5];
   }
   if(sleeping>.001&&Z>1.29&&Y<.38){
    const side=smooth(X,-.147,.147);
    const toes=sleeping*smooth(Z,1.29,1.79)*(1-smooth(Y,.193,.38));
    const u0=Z+.202*(1-side);
    const sole=.062+(.03+.018*side)*Math.exp(-(((u0-2.04)/.27)**2));
    const from=Y-sole,v0=.5*(from+Math.sqrt(from*from+.00012));
    Y+=toes*(.005+.864*v0+.136*(1-Math.exp(-v0/.066))-Y);
    Z-=sleeping*.152*smooth(Z,1.416,2.31)*(1-smooth(Y,.24,.544));
   }
   if(lounge>.001&&Z>1.086&&Y<.22){
    const u0=Z+.228*(1-smooth(X,-.147,.147));
    const from=Y-.036*smooth(u0,1.491,1.681);
    const pad=.5*(from+Math.sqrt(from*from+.00018));
    Y+=lounge*(pad-Y)*(1-smooth(Y,.058,.204));
   }
   if(seat>0){
    const chest=smooth(Z,-.558,.587);
    Y+=seat*(.294*chest*smooth(Y,.115,1.306)-.18*(1-chest)*smooth(Y,.156,1.434));
    Z+=seat*(.522*(1-smooth(Z,-1.519,.29))-.126*chest*smooth(Y,.418,1.254));
   }
   Y+=.179*stroll*smooth(Y,.107,.716);
   if(Y<.098)Y*=.326+.674*smooth(Y,.004,.098);
   a[k]=X;a[k+1]=max(.0005,Y);a[k+2]=Z;
  }
  if(meow||last){
   const amt=smooth(meow,0,.355);
   for(const [id,drop,back,inner,red,green,blue] of jaw){
    D.set(0,-drop*meow,-back*meow).applyQuaternion(head.quaternion);
    a[id*3]+=D.x;a[id*3+1]+=D.y;a[id*3+2]+=D.z;
    const m=inner*amt;
    pigment.setXYZ(id,red*(1-m)+.165*m,green*(1-m)+.027*m,blue*(1-m)+.031*m);
   }
   pigment.needsUpdate=true;
  }
  throat(a);
  head.position.y+=.179*stroll+.294*seat;
  head.position.z-=.126*seat;
  last=meow;
  pos.needsUpdate=true;
  skin.userData.poseVersion=(skin.userData.poseVersion||0)+1;
  const state=[seat,nap,lounge,pace*sn,bow,reach,angle,u,v,r,meow];
  const majorJump=!prev||abs(seat-prev[0])+abs(nap-prev[1])+abs(lounge-prev[2])+abs(bow-prev[4])>.03;
  // 120fps 高刷优化：顶点位置每帧 120Hz 满速连续插值，连续奔跑时整网法线隔帧重算
  if(majorJump||((frameCounter&1)===0&&state.some((x,i)=>abs(x-prev[i])>.012))){
   g.computeVertexNormals();prev=state;
  }
 }
 return {pose,skin};
}
