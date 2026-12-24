import {scan} from './markings.js?v=10';
import * as T from '../vendor/three.module.min.js';

const V=T.Vector3, pi=Math.PI, {sin,cos,abs,pow,max,min}=Math;
const clamp=x=>min(1,max(0,x));
const ramp=(x,a,b)=>T.MathUtils.smoothstep(x,a,b);
// Coordinates are in model units. X runs from cheek to cheek, Y is up, Z towards the nose.
// The frontal landmarks use the eye centres as a horizontal baseline. Head width 1.55,
// centre distance .59, nose offset .29. Measured relief is blended around the eyelids and applied to the cheeks.
const gauss=(x,y,w,h)=>Math.exp(-((x/w)**2+(y/h)**2));
const milk=()=>new T.Color(0xfff9ef);
const gold=()=>new T.Color(0xba8d66);
const ridge=(x,w)=>Math.exp(-(x*x)/(w*w));
const amber=new T.Color(0x512d1b);
// Sections through the occiput, temples, cheekbone, jowl and lower jaw.
// [height, half width, front, back, offset toward muzzle]. Measurements
// are relative to the eye line. The eye socket and muzzle sit on this loft.
const sections=[
 [-.682,0,.061,.061,.061],
 [-.665,.217,.292,-.19,.074],
 [-.621,.353,.441,-.347,.072],
 [-.565,.482,.537,-.47,.04],
 [-.488,.582,.593,-.524,.005],
 [-.389,.665,.61,-.602,-.008],
 [-.282,.724,.611,-.65,-.017],
 [-.184,.744,.607,-.671,-.018],
 [-.094,.745,.61,-.674,-.022],
 [-.008,.731,.6,-.677,-.018],
 [.109,.694,.585,-.661,-.014],
 [.237,.651,.537,-.61,-.025],
 [.345,.589,.469,-.533,-.031],
 [.421,.497,.398,-.457,-.04],
 [.482,.402,.302,-.38,-.058],
 [.539,.268,.176,-.271,-.062],
 [.564,.155,.059,-.164,-.068],
 [.575,0,-.06,-.06,-.06]
];
function section(y) {
 let j=1;
 while(j<sections.length-1&&sections[j][0]<y)j++;
 const b=sections[j-1],c=sections[j],a=sections[max(j-2,0)],d=sections[min(j+1,sections.length-1)];
 const step=c[0]-b[0],u=clamp((y-b[0])/step),i=u*u*(3-2*u);
 const h=k=>b[k]+(c[k]-b[k])*i+step*u*(1-u)*((1-u)*(c[k]-a[k])/(c[0]-a[0])-u*(d[k]-b[k])/(d[0]-b[0]));
 return [h(1),h(2),h(3),h(4)];
}
const lipY=a=>-.463-.071*(1-Math.exp(-a/.113))+.016*ridge(a-.254,.081);
const eyeX=.295, eyeY=-.002, eyeW=.126;
function eyeLine(u) {return eyeY+.043*u-.001*(1-u*u)}
function lidHeight(u,top,s){
 return top?(.075-.003*s)*(1-.043*u-.035*u*u):(.082-.003*s)*(1+.121*u-.146*u*u);
}
function orbit(x,y){
 const u=(abs(x)-eyeX)/eyeW,v=max(-1,min(1,u));
 const h=y-eyeLine(v);
 return Math.hypot(u,h/lidHeight(v,h>0,Math.sign(x)));
}
// Smooth union of two curved surfaces, with an adjustable transition.
function join(a,b,w){
 const d=max(0,w-abs(a-b));
 return max(a,b)+d*d/(4*w);
}
function volume(x,y,axis,w,h,depth){
 const t=1-(x/w)**2-(y/h)**2;
 // The continuation below the equator is buried inside the cranium.
 return axis+depth*(t>.09?Math.sqrt(t):.15+t/.6);
}
// Coordinates of the nose leather, the lateral fold, and the two recessed nares.
// The whole nasal plane shares the cheek surface. Only the surface response varies.
function nasal(x,y){
 const a=abs(x),s=Math.sign(x),dx=a-.052;
 const line=-.286+.041*dx-29.4*min(0,dx)**2+.026*ramp(dx,.013,.067)+.0015*s;
 const h=y-line;
 const depth=Math.hypot(dx/.0228,(h-.002)/(.0097-.0054*ramp(dx,-.004,.028)));
 const wing=ridge(h,.0047)*(1-ramp(dx,.041,.064))*ramp(dx,.003,.026);
 const bottom=-.363+.074*(1-Math.exp(-a/.039))+.021*ramp(a,.04,.12);
 const bare=(1-ramp(a,.085,.122))*ramp(y-bottom,-.006,.012)*(1-ramp(y+.18*a,-.242,-.166));
 return [depth,wing,bare];
}
// Local relative depth guides the broad planes. A small stencil removes
// measurement noise and leaves the lip crease and the mobile lids unconstrained.
function relief(x,y,base){
 const a=abs(x);
 const weight=.41*(1-ramp(a,.426,.599))*(1-ramp(y,.245,.414))*ramp(y,-.564,-.411)
  *ramp(orbit(x,y),1.24,1.82)*ramp(Math.hypot(x/.241,(y+.311)/.236),.54,1.41);
 if(weight<.001)return 0;
 let sum=0,mass=0;
 for(let k=0;k<9;k++){
  const px=x+(k%3-1)*.021,py=y+((k/3|0)-1)*.021;
  const [,,,depth,ok]=scan(px,py);
  const w=ok*(k===4?4:k%2?2:1);
  sum+=depth*w;mass+=w;
 }
 return mass<.01?0:ramp(mass,5,16)*weight*.123*Math.tanh((sum/mass-base)/.123);
}
function frontZ(x,y,ring=section(y)){
 const [width,front,,ctr]=ring,u=x/max(.00001,width);
 const a=abs(x),s=Math.sign(x),arc=Math.sqrt(max(0,1-u*u));
 let surface=ctr+(front-ctr)*arc;
 const v=y+.006-.322*(a-eyeX);
 const cheek=.108*gauss(a-.452,y+.178+.021*s,.249,.24)+.045*gauss(a-.36,y+.124,.237,.138);
 const temple=-.017*gauss(a-.49,y-.197,.166,.147);
 const orbitCut=.156*gauss(a-eyeX,v,.15,.102);
 const eyeD=(a-eyeX)**2+(y-eyeY)**2;
 const globe=.39+Math.sqrt(max(0,.173**2-eyeD));
 const brow=.031*gauss(a-.264,v-.113,.256,.101)+.023*gauss(a-.456,v-.108,.14,.107);
 const bridge=.051*gauss(a,y+.078,.117,.241)+.076*gauss(a,y+.235,.14,.148);
 surface+=(cheek+temple+brow-orbitCut+bridge)*ramp(arc,0,.644);
 if(eyeD<.0361){
  const d=orbit(x,y),rim=globe+.008+.011*ridge(d-1.3,.253);
  const seal=ramp(d,.96,1.193)*(1-ramp(eyeD,.022,.034));
  const lower=.012*ridge(d-1.35,.39)*ramp(-v,.008,.072);
  surface+=(join(surface,rim+lower,.028)-surface)*seal;
 }
 // Roll the whisker pads back underneath the cheek. Bring the chin forward to
 // meet the pads so the mouth is a shallow furrow instead of a dark cut-out.
 const chin=volume(x,y+.55,.464,.349,.143,.224);
 const pad=volume(a-.145,y+.355-.109*(a-.139)+.005*s,.484,.263,.178,.299);
 surface+=(join(surface,chin,.138)-surface)*ramp(y,-.669,-.56);
 surface=join(surface,pad,.114);
 const crease=.016*ridge(y-lipY(a),.023)*ridge(a,.194);
 const cleft=.018*gauss(x,y+.405,.026,.068);
 const bridgeTip=volume(x,y+.24,.655,.129,.161,.151);
 const nose=.014*gauss(a,y+.252,.127,.063)+.013*gauss(a-.075,y+.261,.028,.031)+.012*gauss(a,y+.304,.03,.047);
 const row=.0027*gauss(a-.175,y+.341,.123,.074)*cos(y*153-a*33);
 let tip=join(surface,bridgeTip,.092)+nose-.007*gauss(x,y+.326,.0047,.033);
 if(a<.14&&y>-.38&&y<-.184){
  const [d,w]=nasal(x,y);
  tip+=.004*ridge(d-1.33,.46)-.0235*ridge(d,.83)-.005*w;
 }
 return surface+(tip-surface-cleft-crease+row)*ramp(y,-.67,-.57)+relief(x,y,tip);
}
function skullShape(p){
 const h=Math.sqrt(max(0,1-p.y*p.y)),theta=Math.atan2(p.z,-p.x);
 const phi=theta+.501*cos(theta);
 let y=p.y>0?.575*p.y:.682*p.y;
 const front=ramp(sin(phi),.72,.98);
 // Concentrate loops over the soft triangular nose, where the openings
 // are only a few millimetres across. All loops remain continuous.
 const q=y+.274;
 y-=.52*q*ridge(q,.1)*front;
 const band=y+.484;
 const x0=abs(cos(phi)*section(y)[0]);
 y+=(lipY(x0)+.484)*(1-ramp(abs(band),.028,.128))*(1-ramp(x0,.18,.329))*front;
 const ring=section(y),t=sin(phi);
 let x=h<.000001?0:-cos(phi)*ring[0];
 x*=1-.592*gauss(x,y+.277,.144,.095)*front;
 const [width,f,b,ctr]=ring;
 const arc=Math.sqrt(max(0,1-(x/max(.000001,width))**2));
 const base=ctr+(f-ctr)*arc;
 const z=t>=0?base+(frontZ(x,y,ring)-base)*ramp(t,0,.565):ctr+(ctr-b)*t;
 p.set(x,y,z);
}

function face(x,y,z){
 const a=abs(x),s=Math.sign(x),front=ramp(z,.14,.483);
 const grain=.44*sin(x*142+1.82*sin(y*27))+.34*sin(y*197-x*39)+.22*cos(x*269-y*45);
 const d=orbit(x,y),v=y-.314*(a-eyeX);
 const edge=y+.265-.108*ridge(a-.226,.112)+.024*sin(19*x+y*4)+grain*.019+.026*ramp(a,.45,.664);
 const white=max(1-ramp(y+.032*cos(x*8),-.476,-.262),front*max(1-ramp(edge,-.064,.089),
  (1-ramp(abs(x-.03-.08*y)+.327*(y+.132)+.012*grain,.015,.057))*(1-ramp(y,-.09,.095))));
 const c=gold().lerp(milk(),white);
 const root=a+.011*grain+.017*sin(y*22+7*x);
 const bars=ridge(root-.057-.047*y+.011*s,.021)+ridge(root-.08-.235*y,.027)+ridge(root-.198-.255*y,.026);
 c.lerp(amber,.466*bars*ramp(y,.011,.193)*(1-ramp(y,.415,.573))*front);
 const [r,g,b,,weight]=scan(x,y);
 const veil=front*weight*(1-ramp(a,.503,.713))
  *(1-ramp(x*x/.569+y*y/(y>0?.312:.401),.68,.935))*(1-ramp(a,.421,.592)*ramp(y,.097,.29))
  *ramp(y,-.61,-.505)*(1-ramp(y,.384,.528));
 const eye=1-ramp(d,.946,1.47);
 const lip=ridge(y-lipY(a),.016)*(1-ramp(a,.024,.216));
 const jaw=gauss(a,y+.496,.181,.063);
 c.lerp(new T.Color(0x48261b),eye*front);
 c.lerp(new T.Color(0x875952),(.23*lip+.254*jaw)*front);
 if(veil>.0001){
  const tint=new T.Color().setRGB(r,g,b,T.SRGBColorSpace);
  c.lerp(tint,.986*veil);
  const flanks=gauss(a-.435,y+.16,.235,.18);
  c.multiplyScalar(1-.094*flanks-.063*gauss(x,y-.22,.47,.283));
  c.lerp(new T.Color(0x86624a),.12*gauss(a-.17,y+.082,.052,.048));
  c.lerp(new T.Color(0xe5d9c9),.21*gauss(a-.175,y+.36,.182,.107));
  c.lerp(new T.Color(0xb89d87),.107*gauss(a,y+.49,.135,.052));
 }
 if(a<.15&&y>-.404&&y<-.145&&front>.6){
  const [depth,wing,bare]=nasal(x,y);
  const tip=new T.Color(0x9b6669).lerp(new T.Color(0x7e383d),.37*ridge(y+.324,.033)+.073*grain);
  c.lerp(tip,bare*.53);
  c.lerp(new T.Color(0x542c29),.92*(1-ramp(depth,.342,1.37))+.52*wing);
  c.lerp(new T.Color(0x753c3d),.33*gauss(x,y+.329,.006,.049));
 }
 return c.multiplyScalar(1+.051*grain);
}

function coatColor(x,y,z){
 const grain=.042*sin(16*z+7*x+11*y)+.024*cos(22*x-23*y-9*z)+.014*sin(51*z+x*17);
 const v=y-1.347;
 const flank=ramp(v+.068*cos(z*4.87-x*1.6)+.044*x+grain-.084*gauss(z+1.143,abs(x)-.673,.617,.297),-.01,.19);
 const saddle=flank*(1-ramp(z+.105*sin(x*2.86)+grain,-.129,.032));
 const shoulder=1-ramp(Math.hypot((z-.387+.143*x+grain)/.274,(x-.115)/.691)+.873*(1-ramp(v,-.187,.228)),.902,1.213);
 // 后颈背脊暖橘色从肩胛平滑延伸至头骨底座，彻底消除跑酷正背面后颈白环；前胸与两侧保持蓬松雪白大围脖
 const dorsalNeck=ramp(y,1.18,1.46)*(1-ramp(abs(x),.28,.56))*ramp(z,.28,.72)*(1-ramp(z,1.24,1.48));
 const band=cos(26*z-3.2*cos(y*4.16+x)+x*6+grain*2.86);
 const g=gold().multiplyScalar(1+.028*band+.037*cos(31*x-14*y+.9*sin(12*z))-.052*ramp(-band,.42,1));
 const orangeMask=max(max(saddle,shoulder)*(1-ramp(z,.68,.88)),dorsalNeck*.96);
 const c=milk().lerp(g,orangeMask);
 const neck=ramp(z,.46,1.32)*ramp(y,.868,1.51)*(1-.75*dorsalNeck);
 // 用温暖奶油杏色微阴影替代原本的 -0.34 死灰乘子，让胖胖胸前白围脖干净蓬松
 c.lerp(new T.Color(0xf3e4cd),.16*neck);
 const foot=1-ramp(y,.02,.37);
 const inner=(1-ramp(abs(x),.06,.47))*(1-ramp(y,.67,1.05));
 return c.multiplyScalar((1-.045*neck-.22*foot-.36*inner)*(.989+.023*sin(y*26+.39*sin(x*6)+z*5)));
}

function localRandom(){
 let seed=1082;
 return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
}
const furMat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:1});
furMat.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal *= faceDirection;')};
const skinMat=new T.MeshStandardMaterial({vertexColors:true,roughness:1});
const materials=new Map();
function put(owner,obj,x=0,y=0,z=0){owner.add(obj);obj.position.set(x,y,z);return obj}
function oval(parent,color,x,y,z,w,h,d){
 if(!materials.has(color))materials.set(color,new T.MeshStandardMaterial({color,roughness:.77}));
 const mesh=put(parent,new T.Mesh(new T.SphereGeometry(1,22,16),materials.get(color)),x,y,z);
 mesh.scale.set(w,h,d);return mesh;
}
function curve(owner,pts,r,color){
 const path=new T.CatmullRomCurve3(pts.map(a=>new V(...a)));
 return put(owner,new T.Mesh(new T.TubeGeometry(path,12,r,5,false),new T.MeshStandardMaterial({color})));
}
// Sample the same surface and markings for the short tapered guard hairs and undercoat.
function coat(parent,offset,radii,paint,count=0,groom=.056,shape=null,cols=0,rows=0){
 const geo=new T.SphereGeometry(1,cols||(paint===face?216:36),rows||(paint===face?144:24));
 const pos=geo.attributes.position;
 const colors=[];
 for(let i=0;i<pos.count;i++){
  const v=new V().fromBufferAttribute(pos,i).multiply(new V(...radii));
  if(shape)shape(v);
  pos.setXYZ(i,v.x,v.y,v.z);
  colors.push(...paint(v.x,v.y,v.z).toArray());
 }
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 geo.computeVertexNormals();
 const mesh=put(parent,new T.Mesh(geo,skinMat),...offset);mesh.userData.painted=true;
 mesh.userData.paint=paint;

 if(count){
  const rand=localRandom(), n=geo.attributes.normal, ids=geo.index.array;
  const verts=[],rgb=[],norms=[];
  const p=new V(),normal=new V(),a=new V(),t=new V(),dir=new V(),side=new V();
  for(let i=0;i<count;i++){
   const j=Math.floor(rand()*ids.length/3)*3;
   let u=rand(),v=rand();if(u+v>1){u=1-u;v=1-v}
   p.setScalar(0);normal.setScalar(0);
   for(let k=0;k<3;k++){
    const w=k===0?u:k===1?v:1-u-v;
    p.addScaledVector(a.fromBufferAttribute(pos,ids[j+k]),w);
    normal.addScaledVector(a.fromBufferAttribute(n,ids[j+k]),w);
   }
   normal.normalize();
   const isFace=paint===face;
   const front=isFace?ramp(p.z,.23,.53):0;
   const rim=orbit(p.x,p.y);
   const pad=gauss(p.x,p.y+.309,.341,.179);
   const lengthMask=1-front*(1-min(ramp(rim,1.065,1.424),.94-.483*pad,ramp(Math.hypot(p.x/.112,(p.y+.282)/.078),.84,1.43)));
   if(lengthMask<.07)continue;
   if(isFace&&front>.62&&abs(p.x)<.16&&abs(p.y-lipY(abs(p.x)))<.018)continue;
   const color=paint(p.x,p.y,p.z).multiplyScalar(.885+rand()*.206);
   const len=groom*(.46+.728*rand())*lengthMask*(1-.32*front);
   const visor=front*ramp(p.y,-.125,.18);
   dir.set(p.x*(.68+.96*front)+.36*(rand()-.5),-.53+.32*(rand()-.5)+max(0,p.y*1.39)+1.09*visor,-.61+rand()*.21);
   dir.addScaledVector(normal,.51-dir.dot(normal)).normalize();
   side.crossVectors(dir,normal).normalize().multiplyScalar((.00059+rand()*.00114)*Math.sqrt(lengthMask));
   for(const k of [-1,1,0]){
    t.copy(p).addScaledVector(normal,-.002);
    if(k)t.addScaledVector(side,k);else t.addScaledVector(dir,len);
    verts.push(t.x,t.y,t.z);
    norms.push(normal.x,normal.y,normal.z);
    rgb.push(color.r,color.g,color.b);
   }
  }
  const hair=new T.BufferGeometry();
  for(const [key,arr] of Object.entries({position:verts,normal:norms,color:rgb}))hair.setAttribute(key,new T.Float32BufferAttribute(arr,3));
  const tufts=put(mesh,new T.Mesh(hair,furMat));
  tufts.userData.fur=true;
 }
 return mesh;
}
function ear(parent,s){
 const joint=put(parent,new T.Group(),s*.464,.258,.048);
 joint.rotation.y=s*.443;
 joint.scale.set(1.109,1.118,1.073);
 const centre=y=>.409*(y-.151)+.013*sin(7*y);
 const width=y=>.268*(1.118-1.211*y)*Math.sqrt(max(.0001,1-((y-.174)/.357)**2));
 const paint=(x,y,z)=>{
  const u=(x-centre(y))/width(y);
  const edge=ramp(abs(u),.64,.987);
  const inner=ramp(z+.119*y,-.094,-.021)*ramp(y-.048*u,.059,.175)*(1-edge);
  const pink=new T.Color(0xae806d).lerp(new T.Color(0x502820),.88*gauss(u+.21,y-.175,.656,.123));
  const band=.5+.5*sin(y*119-12*u+.65*sin(6*u));
  return gold().lerp(milk(),.18*edge).lerp(pink,inner).multiplyScalar(.81+.22*ramp(y,.11,.37)+.135*inner*band);
 };
 // Roll both edges forward, recess the concha, and flare the ear base smoothly into the skull temples.
 const shell=coat(joint,[0,0,0],[1,.357,1],paint,5480,.029,p=>{
  const y=p.y+.174, r=Math.sqrt(max(.00001,1-(p.y/.357)**2)), u=p.x/r;
  const baseFlare=1+.21*(1-ramp(y,-.01,.145));
  p.x=centre(y)+width(y)*u*baseFlare;
  p.z=p.z*(.179-.147*y)*baseFlare-.119*y;
  if(p.z>-.119*y){
   p.z+=r*(.051*ridge(abs(u)-.784,.146)-.169*gauss(u+.034,y-.237,.611,.213)+.033*gauss(u-.22,y-.162-.058*u,.48,.046));
  }
  p.y=y-.018*(1-ramp(y,0,.12));
 },70,46);
 shell.name=s<0?'Pinna_L':'Pinna_R';shell.scale.x=s;
 const rnd=localRandom();if(s<0)rnd();
 for(let i=0;i<68;i++){
  const y=.105+rnd()*.27,u=rnd()<.78?1:-1;
  const x=centre(y)+u*width(y)*.79;
  const dx=-u*(.046+rnd()*.139),h=.016+rnd()*.072,z=Math.sqrt(1-((y-.174)/.357)**2)*(.112-.094*y)-.119*y-.011;
  const strand=fiber(joint,[[s*x,y,z],[s*(x+.43*dx),y+.6*h,z+.024],[s*(x+dx),y+h,z+.012]],.00083,i%3?0xc4a986:0xffecd6);
  strand.name='EarFluff'+(s<0?'L':'R')+i;
 }
 return joint;
}
// A closed surface of revolution, or an open ring with explicitly indexed edges.
function patch(parent,cols,rows,point,material=skinMat){
 const vertices=[],colors=[],ids=[];
 for(let j=0;j<=rows;j++)for(let i=0;i<cols;i++){
  const [p,c]=point(i/cols*2*pi,j/rows);
  vertices.push(...p);colors.push(c.r,c.g,c.b);
  const a=j*cols+i,b=j*cols+(i+1)%cols;
  if(j<rows)ids.push(a,a+cols,b,b,a+cols,b+cols);
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 g.setIndex(ids);g.computeVertexNormals();
 const part=put(parent,new T.Mesh(g,material));part.userData.painted=true;
 return part;
}
// Convert a point on the optical shell to its measured iris pigmentation.
// Keep the limbus, pupil geometry and both specular lobes independent.
function irisPigment(s,x,y,base,pupil){
 const [r,g,b]=scan(s*.295+x*.943-.007*s,y-.004);
 const lum=.24*r+.65*g+.11*b;
 const wet=1-ramp(lum,.296,.437);
 const tint=new T.Color().setRGB(r*.786,g*.814,b*.84,T.SRGBColorSpace);
 base.lerp(tint,wet*(pupil ? .426 : .468));
 return base;
}
function optics(head,s){
 const cy=eyeY,cx=s*eyeX,cz=.39,r=.173;
 const eye=put(head,new T.Group(),cx,cy,cz);
 eye.name=s<0?'Eye_L':'Eye_R';
 const globe=oval(eye,0x291a19,0,0,0,r,r,r);
 globe.name='Sclera';
 const iris=patch(eye,156,43,(a,v)=>{
  const rad=.139*v,ca=cos(a),sa=sin(a);
  const fibers=.12*sin(74*a+v*2.6)+.13*cos(a*47+.8*sin(17*a))+.09*sin(103*a+v*8);
  // 浓郁温暖的琥珀铜绿虹膜：上缘眼睑深邃阴影，中下部晶状体聚焦透亮蜜金琥珀焦散月牙 (Caustic Crescent)
  const c=new T.Color(0x28170a).lerp(new T.Color(0xb88435),.64-.26*sa+.1*cos(7*a));
  c.lerp(new T.Color(0x1f1108),ramp(v,.76,.96));
  c.multiplyScalar((.95+fibers)*(.74-.3*sa)*(1-.24*ridge(v-.52,.066)));
  const caustic=gauss(ca*rad-.016*s,sa*rad+.052,.08,.042)*(1-ramp(v,.82,.98));
  c.lerp(new T.Color(0xffcf68),.66*caustic);
  const [sr,sg,sb]=scan(s*.295+ca*rad*.943-.007*s,sa*rad-.004);
  const scanTint=new T.Color().setRGB(sr*.75,sg*.72,sb*.62,T.SRGBColorSpace);
  c.lerp(scanTint,.14);
  return [[ca*rad,sa*rad,Math.sqrt(r*r-rad*rad)+.0009],c];
 },new T.MeshStandardMaterial({vertexColors:true,roughness:.18}));
 iris.name='Iris';
 const pupil=patch(eye,108,29,(a,v)=>{
  const x=.059*v*cos(a),y=.069*v*sin(a);
  // 纯粹深邃的曜石黑瞳孔（零灰白雾混色），呈现真猫玻璃体清澈深邃对比度
  const c=new T.Color(0x030202).lerp(new T.Color(0x1a120b),.08*gauss(x-.01,y+.022,.048,.025));
  return [[x,y,Math.sqrt(r*r-x*x-y*y)+.00165],c];
 },new T.MeshStandardMaterial({vertexColors:true,roughness:.05}));
 pupil.name='Pupil';
 // 高对比纯白晶莹双星眼神光（不受环境漫反射灰雾影响的 MeshBasicMaterial，赋予眼睛水汪汪的鲜活灵气）
 for(const [x,y,w,h,color] of [[-.044,.027,.0145,.0165,0xffffff],[-.027,.034,.0068,.0062,0xeaf5ff],[.034,-.027,.0056,.0048,0xfff2d6]]){
  const spotMat=new T.MeshBasicMaterial({color});
  const spot=put(eye,new T.Mesh(new T.SphereGeometry(1,16,12),spotMat),x,y,Math.sqrt(r*r-x*x-y*y)+.0026);
  spot.scale.set(w,h,.0012);
  spot.quaternion.setFromUnitVectors(new V(0,0,1),spot.position.clone().normalize());
  spot.name='Catchlight';
 }
 const steps=108,depth=18;
 const lid=patch(head,steps,depth,(a,v)=>[[cos(a)*v,sin(a)*v,0],amber],
   new T.MeshStandardMaterial({vertexColors:true,roughness:.83,side:T.DoubleSide}));
 lid.name=s<0?'Eyelids_L':'Eyelids_R';
 const pos=lid.geometry.attributes.position,c=lid.geometry.attributes.color;
 const wet=new T.Color(0x503027),lash=new T.Color(0x201211);
 let last=-1;
 return (open,look,tilt)=>{
  eye.rotation.set(-.018+.05*tilt,-.015+.011*look+s*.002,0);
  if(last===open)return;
  lid.userData.closure=1-open;
  last=open;
  for(let j=0;j<=depth;j++)for(let i=0;i<steps;i++){
   const a=2*pi*i/steps,u=cos(a),v=sin(a),t=j/depth;
   const k=j*steps+i;
   const aperture=eyeLine(s*u)+v*lidHeight(s*u,v>0,s)*open-.019*(1-open)*(1-u*u);
   const x=cx+(eyeW+.079*t)*u,y=aperture*(1-t)+(cy+.189*v+.052*s*u)*t;
   const surface=frontZ(x,y),d=(x-cx)**2+(y-cy)**2;
   const cap=cz+Math.sqrt(max(0,r*r-d));
   const z=join(surface-.004-.038*t+(1-open)*(.004-.009*t),cap+.0055+.005*(1-open),.016+.039*(1-open))+.0014*ridge(t-.053,.062)-.079*ramp(d,.026,.0361);
   pos.setXYZ(k,x,y,z);
   const fur=clamp(ramp(t,.023,.184)*(1-ramp(t,.289,.682)));
   const pigment=face(x,y,z).lerp(gold(),(.029+.932*(1-open))*fur);
   pigment.multiplyScalar(1+.089*fur*sin(211*x+44*y+sin(186*y))+.071*fur*sin(407*y-246*x));
   pigment.lerp(lash,1-ramp(t,.021+.032*open,.112+.074*open)).lerp(wet,(1-ramp(t,0,.043))*(.33-.19*v+.166*(1-s*u)));
   pigment.multiplyScalar(1-(.08+.184*open)*ramp(v,.0,.61)*(1-ramp(t,.125,.58)));
   c.setXYZ(k,pigment.r,pigment.g,pigment.b);
  }
  pos.needsUpdate=c.needsUpdate=true;lid.geometry.computeVertexNormals();
 };
}
// Radius varies along each whisker, including the fine guard hairs of the ear.
function fiber(owner,pts,r,color){
 const path=new T.CatmullRomCurve3(pts.map(v=>new V(...v)));
 const geo=new T.TubeGeometry(path,13,r,4,false),p=geo.attributes.position;
 const h=new V();
 for(let k=0;k<p.count;k++){
  const u=Math.floor(k/5)/13;
  const v=path.getPointAt(u);
  h.fromBufferAttribute(p,k).sub(v).multiplyScalar(.044+.956*pow(1-u,.791)).add(v);
  p.setXYZ(k,h.x,h.y,h.z);
 }
 if(!materials.has(color))materials.set(color,new T.MeshStandardMaterial({color,roughness:.61}));
 return put(owner,new T.Mesh(geo,materials.get(color)));
}
function whiskers(head){
 const rnd=localRandom();
 for(const s of [-1,1]){
  // The follicle rows run obliquely. Their fan curves back alongside
  // the cheeks at successively different depths.
  for(let j=0;j<4;j++)for(let i=0;i<4;i++){
   const x=.121+.047*i+.019*(j%2)+.011*rnd(),y=-.274-.039*j+.175*(x-.179);
   const d=.097-.112*j+.133*(rnd()-.5)-.01*i;
   const span=.563+.103*i+.196*rnd();
   const z=frontZ(s*x,y);
   const w=fiber(head,[[s*x,y,z-.004],[s*(x+.119),y+.021+d*.182,z+.038],
    [s*(span*.65),y+.033+.59*d,.735+.151*rnd()],[s*span,y+d-.051*rnd(),.612+.277*rnd()]],.00073+.00062*rnd(),i%3?0xfff8e8:0xf2e3cc);
   w.material.transparent=true;w.material.opacity=.49;w.name='Whisker';
  }
  for(let i=0;i<3;i++){
   const x=.265+.032*i,y=.125+.035*rnd();
   fiber(head,[[x*s,y,frontZ(s*x,y)-.004],[s*(x+.074+.022*rnd()),y+.083,.573],[s*(x+.159+.12*rnd()),y+.122+.118*rnd(),.459]],.00082,0xcbb99f).name='BrowHair';
  }
 }
}
// Six loops follow the lip seam. The lower jaw moves with the chin and
// coat; the exposed inside of the fold is shaded down to the tongue.
function jawRig(skull){
 const targets=[skull,...skull.children].map(mesh=>{
  const g=mesh.geometry,p=g.attributes.position,c=g.attributes.color,weights=[];
  const skin=mesh===skull;
  for(let i=0;i<p.count;i++){
   const j=skin?i:i-i%3;
   const a=abs(p.getX(j)),y=p.getY(j),z=p.getZ(j);
   if(y>-.38||a>.42||z<.09)continue;
   const along=lipY(a)-y;
   const band=1-ramp(a,.057,.199);
   const hinge=(1-ramp(a,.159,.42))*ramp(z,.09,.319);
   const lower=ramp(along,-.025,.026)*hinge;
   const inner=band*(1-ramp(abs(along),.014,.027));
   const tongue=gauss(a,along-.012,.083,.006)*band;
   const tone=new T.Color().fromBufferAttribute(c,i);
   const shaded=tone.clone().lerp(new T.Color(0x290d0e).lerp(new T.Color(0xae544f),tongue),inner);
   weights.push([i,p.getY(i),p.getZ(i),lower*(.066+.026*band+.077*Math.exp(-a/.092)),
    .035*lower+.071*inner-.011*tongue,tone.r,tone.g,tone.b,
    shaded.r-tone.r,shaded.g-tone.g,shaded.b-tone.b]);
  }
  return open=>{
   const tint=ramp(open,.0,.38);
   for(const [i,y,z,dy,dz,r,g,b,dr,dg,db] of weights){
    p.setY(i,y-dy*open);p.setZ(i,z-dz*open);
    c.setXYZ(i,r+tint*dr,g+tint*dg,b+tint*db);
   }
   p.needsUpdate=c.needsUpdate=true;
   if(skin)mesh.geometry.computeVertexNormals();
  };
 });
 let last=0;
 return open=>{
  if(open===last)return;last=open;
  for(const target of targets)target(open);
 };
}

function makeHead(root,cfg){
 const head=put(root,new T.Group());head.name='Head';
 const skull=coat(head,[0,0,0],[1,1,1],face,cfg.headFur,.052,skullShape,cfg.skullCols,cfg.skullRows);
 skull.name='Skull';
 const ears=[ear(head,-1),ear(head,1)];
 const eyes=[optics(head,-1),optics(head,1)];
 whiskers(head);
 const jaw=jawRig(skull);
 return {head,ears,eyes,jaw};
}

function shadow(root,w,h,opacity){
 const c=document.createElement('canvas');c.width=c.height=96;
 const ctx=c.getContext('2d'),g=ctx.createRadialGradient(48,48,0,48,48,48);
 g.addColorStop(0,'#fff');g.addColorStop(.42,'#fffb');g.addColorStop(1,'#fff0');ctx.fillStyle=g;ctx.fillRect(0,0,96,96);
 const m=new T.MeshBasicMaterial({color:0x411e0d,map:new T.CanvasTexture(c),transparent:true,depthWrite:false,opacity});
 const shade=put(root,new T.Mesh(new T.PlaneGeometry(w,h),m),0,.008,-.19);
 shade.rotation.x=-pi/2;shade.userData.shade=true;
 return shade;
}
async function fetchBodyBuffer(url){
 for(let attempt=0;attempt<2;attempt++){
  const ctrl=typeof AbortController!=='undefined'?new AbortController():null;
  const timer=ctrl?setTimeout(()=>ctrl.abort(),8500):null;
  try{
   const res=await fetch(url,ctrl?{signal:ctrl.signal}:undefined);
   if(timer)clearTimeout(timer);
   if(!res.ok)throw Error('HTTP '+res.status);
   return await res.arrayBuffer();
  }catch(e){
   if(timer)clearTimeout(timer);
   if(attempt===1)throw e;
  }
 }
}
async function makeBody(root,cfg,base){
 const data=await fetchBodyBuffer(base+'body.bin'),[count,num]=new Uint32Array(data,0,2);
 const raw=new Int16Array(data,8,count*3);
 const ids=new Uint16Array(data,8+6*count,num);
 const vertices=Float32Array.from(raw,x=>x*.0001);
 const color=new Float32Array(vertices.length);
 const geo=new T.BufferGeometry();
 const pos=new T.BufferAttribute(vertices.slice(),3);
 geo.setAttribute('position',pos);geo.setIndex(new T.BufferAttribute(ids,1));
 geo.setAttribute('color',new T.BufferAttribute(color,3));
 geo.computeVertexNormals();
 const body=put(root,new T.Mesh(geo,skinMat));
 body.userData.continuous=true;body.frustumCulled=false;
 const n=geo.attributes.normal;
 // Blend weights vary continuously from the shoulder and rump to the toes.
 const weights=new Float32Array(9*count);
 const curl=new Float32Array(3*count),bend=new Float32Array(3*count);
 for(let i=0;i<count;i++){
  const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i),j=i*9;
  const toeX=abs(x)-(z>0?.348:.421);
  const folds=gauss(abs(toeX)-.052,y-.139,.014,.123)*ramp(z,z>0?1.025:-1.102,z>0?1.174:-.999);
  coatColor(x,y,z).multiplyScalar(1-.46*folds).toArray(color,3*i);
  const heel=1-ramp(y,.16,1.22),front=ramp(z,-.43,.47),rump=1-ramp(z,-.859,.51);
  const body=ramp(y,.125,1.16),neck=ramp(z,.38,1.12)*ramp(y,1.03,1.88);
  const side=x>0?1:0;
  // Rotate the forearm from vertical to horizontal around the carpus.
  // Compressing the whole leg with the chest produces a razor-thin wrist.
  const carpus=.801-.21*(y-.477);
  // 拓宽前胸腹折叠蒙皮权重过渡带，消除空中滑翔或半蹲时侧面胸腹白色网格自交折痕
  const fore=ramp(z,.12,.58)*(1-ramp(z,1.074,1.335))*(1-ramp(abs(abs(x)-.348),.18,.32));
  const flex=fore*ramp(y,.105,.328)*(1-ramp(y,.626,.931));
  const pads=1-ramp(y,.206,.578);
  const ribFloor=.012+.866*max(0,y-.642);
  const planted=ribFloor*(1-pads)+y*pads;
  // Keep the hock above the paw during compression. Reversing the order
  // of these rings leaves the underside facing out around the folded thigh.
  const hock=.008+.198*y+.668*join(0,y-.826,.155);
  const contactHeight=hock+(planted-hock)*ramp(z,.14,.56);
  const low=contactHeight+flex*(.151+(z-carpus)*.839-contactHeight);
  const advance=((1.033+.108*Math.sign(x))*front+.396*rump)*(1-ramp(y,.211,1.073));
  const slide=advance+flex*(1.828+.108*Math.sign(x)-(y-.269)*1.31+.095*ridge(y-.326,.153)*(1-ramp(z,.677,.823))-z-advance);
  // The hind legs tuck under the pelvis, with a lateral shift in weight.
  // These are offsets from the standing shape and fade out during a stride.
  const hip=1-ramp(z,-1.42,-.19);
  const legFold=gauss(z+1.245,y-.952,.563,.546);
  const flank=gauss(z+.382,y-1.48,.48,.624);
  const radial=ramp(abs(x),.15,.62);
  // The back folds slightly in front of the tucked rear thigh.
  const furFold=.015*(.69*sin(22.1*z+1.1*sin(12*y+3*x)-5.7*x+4*sin(2.53*y))+.31*sin(39*z-x*11-y*9))*gauss(z+.774,y-1.812,.592,.462)*radial;
  curl[i*3]=-.08*hip+Math.sign(x)*radial*(.197*legFold-.069*flank+furFold)+.069*front*heel;
  curl[i*3+1]=(.041*hip-.034*flank+furFold-.012*Math.sin(z*9))*body;
  curl[i*3+2]=hip*(.153-.159*body+.21*legFold*radial)+.048*front*heel;
  // Feed by turning the neck about the withers. Translating it straight
  // down folds the front of the chest over the lower neck.
  const pivot=ramp(z,-.405,1.097)*ramp(y,.342,1.443);
  bend[3*i]=(1.255-y)*.264*pivot-(z-.018)*.677*pivot;
  bend[3*i+1]=((y-1.255)*.677-(z-.018)*.264)*pivot;
  bend[3*i+2]=gauss(z-1.012,y-1.578,.384,.402);
  weights.set([
   Math.sign(x)*(.078*rump*heel+.027*ramp(y,.52,1.08)),
   -(.098+.399*rump)*body+.022*neck-.094*rump*ramp(y,.29,.79),
   (.414*rump-.041*front)*heel-.079*neck,
   low-y-.098*neck,
   slide,
   neck,body,heel,front>.5?side:side+2
  ],j);
 }
 const total=cfg.bodyFur,rnd=localRandom(),strand=new T.BufferGeometry();
 const rest=new Float32Array(total*9),rgb=new Float32Array(total*9),norms=new Float32Array(total*9);
 const anchor=new Uint16Array(total),p=new V(),v=new V(),normal=new V(),dir=new V(),side=new V(),tip=new V();
 for(let i=0;i<total;i++){
  const j=3*Math.floor(rnd()*ids.length/3);
  let a=rnd(),b=rnd();if(a+b>1){a=1-a;b=1-b}
  p.setScalar(0);normal.setScalar(0);
  let best=-1;
  for(let k=0;k<3;k++){
   const weight=k===0?a:k===1?b:1-a-b,idx=ids[j+k];
   p.addScaledVector(v.fromBufferAttribute(pos,idx),weight);
   normal.addScaledVector(v.fromBufferAttribute(n,idx),weight);
   if(weight>best){best=weight;anchor[i]=idx}
  }
  normal.normalize();
  const length=(.011+.048*ramp(p.y,.13,.96))*(.57+.63*rnd());
  const tint=coatColor(p.x,p.y,p.z).multiplyScalar(.855+.26*rnd());
  const breast=ramp(p.z,.25,1.21);
  dir.set(.09*(rnd()-.5)+p.x*.21,-.31-.76*breast-.55*(1-ramp(p.y,.14,.64))+.18*rnd(),-.88+.76*breast);
  dir.addScaledVector(normal,.47-dir.dot(normal)).normalize();
  side.crossVectors(dir,normal).normalize().multiplyScalar(.00076+.00143*rnd());
  for(let k=0;k<3;k++){
   const id=i*9+k*3;
   tip.copy(p).addScaledVector(normal,-.003);
   if(k<2)tip.addScaledVector(side,k===0?-1:1);else tip.addScaledVector(dir,length);
   tip.toArray(rest,id);normal.toArray(norms,id);tint.toArray(rgb,id);
  }
 }
 const fibers=rest.slice();
 strand.setAttribute('position',new T.BufferAttribute(fibers,3));
 strand.setAttribute('normal',new T.BufferAttribute(norms,3));strand.setAttribute('color',new T.BufferAttribute(rgb,3));
 const tufts=put(body,new T.Mesh(strand,furMat));tufts.userData.fur=true;tufts.frustumCulled=false;
 const contact=Array.from({length:4},()=>shadow(root,.588,.794,.93));
 const stride=new Float32Array(4),lift=new Float32Array(4);
 const delta=new Float32Array(count*3);
 let lastSit=-1,lastNap=-1,lastBow=-1,bodyFrame=0;
 return ({rest:sit,step,pace,reach,nap,look,bob,breathing,bow,lounge})=>{
  bodyFrame++;
  for(let k=0;k<4;k++){
   const front=k<2,s=k%2?1:-1;
   const phase=step+(s>0?pi:0)+(front?0:pi*.86);
   const up=front&&s===1?reach:0;
   lift[k]=pace*.193*max(0,sin(phase))+.32*up;
   stride[k]=pace*.301*cos(phase)+.308*up+(front?.24*bow:0);
   const spot=contact[k];
   spot.position.x=s*(front?.348:.421+.062*sit);
   spot.position.z=(front?1.041-.041*sit+(1.033+.108*s)*nap:-1.114+.414*sit+.396*nap)+stride[k];
   spot.material.opacity=1-1.86*lift[k];
  }
  const yaw=sin(look)*.155;
  for(let i=0;i<count;i++){
   const j=9*i,k=3*i,w=weights,bone=w[j+8],neck=w[j+5],body=w[j+6],leg=w[j+7];
   const dy=nap*curl[k+1]+sit*w[j+1]+nap*w[j+3]+lounge*(.052*neck-.068*body)+body*(breathing+bob)+leg*lift[bone]+bow*bend[k]-.362*(nap-lounge)*neck;
   const tuck=lounge*leg*ramp(vertices[k+2],.043,.495);
   const dz=nap*curl[k+2]+sit*w[j+2]+nap*w[j+4]+leg*stride[bone]+bow*bend[k+1]-(bone===0?.378:.309)*tuck-.032*lounge*body+.109*lounge*body*neck+.242*lounge*(1-ramp(vertices[k+2],-1.7,.06))-.081*lounge*neck+.05*abs(yaw)*bend[k+2];
   const dx=nap*curl[k]-.069*tuck-.027*lounge*neck+.026*lounge*body+.15*lounge*gauss(vertices[k+2]-1.27,vertices[k+1]-1.604,.48,.467)+w[j]*(sit+.85*nap)+yaw*(neck*(1-.859*lounge)+bend[k+2]*1.047*lounge);
   pos.setXYZ(i,vertices[k]+dx,max(.001,vertices[k+1]+dy),vertices[k+2]+dz);
   delta[k]=dx;delta[k+1]=pos.getY(i)-vertices[k+1];delta[k+2]=dz;
  }
  pos.needsUpdate=true;
  const poseJump=abs(sit-lastSit)+abs(nap-lastNap)+abs(bow-lastBow)>.036;
  // 120fps 高刷优化：顶点坐标每帧 120Hz 满速平滑插值，高开销整网法线重算在连续奔跑时隔帧执行，省下 50% CPU 耗时
  const recalc=poseJump||((pace>.12||reach>.09)&&(bodyFrame&1)===0);
  if(recalc){geo.computeVertexNormals();lastSit=sit;lastNap=nap;lastBow=bow}
  for(let i=0;i<total;i++){
   const id=anchor[i]*3;
   for(let j=9*i;j<9*i+9;j+=3){
    fibers[j]=rest[j]+delta[id];
    fibers[j+1]=rest[j+1]+delta[id+1];
    fibers[j+2]=rest[j+2]+delta[id+2];
    if(recalc){norms[j]=n.array[id];norms[j+1]=n.array[id+1];norms[j+2]=n.array[id+2]}
   }
  }
  strand.attributes.position.needsUpdate=true;
  if(recalc)strand.attributes.normal.needsUpdate=true;
 };
}

// A continuous tapered tube along a moving spine, with a round tip.
function makeTail(root,tailFurCount=4900){
 const N=68,S=28,geo=new T.BufferGeometry(),pts=new Float32Array((N+1)*S*3),colors=[],ids=[];
 for(let i=0;i<=N;i++)for(let j=0;j<S;j++){
  const a=i*S+j,b=i*S+(j+1)%S;
  if(i<N)ids.push(a,b,a+S,b,b+S,a+S);
  const ringBand=.5+.5*sin(i*.62+.45*sin(j*.43));
  const tailCol=gold().multiplyScalar(.94+.22*ringBand)
   .lerp(amber,.25*(1-ringBand)*ramp(i,6,56))
   .lerp(milk(),ramp(i,54,68)*.52);
  colors.push(...tailCol.toArray());
 }
 geo.setAttribute('position',new T.BufferAttribute(pts,3));geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(ids);
 const tail=put(root,new T.Mesh(geo,furMat));tail.userData.painted=true;tail.name="Tail";
 const trailShadow=shadow(root,.604,1.887,.72);trailShadow.rotation.z=.205;
 trailShadow.position.set(.316,.003,-2.33);
 const hair=new T.BufferGeometry(),n=tailFurCount,filaments=new Float32Array(n*9),tones=[],anchors=new Uint32Array(n),rnd=localRandom();
 const uArr=new Float32Array(n),vArr=new Float32Array(n),lenArr=new Float32Array(n);
 const initRand=localRandom();
 for(let i=0;i<n;i++){
  const k=Math.floor(rnd()*N*S);
  anchors[i]=k;
  uArr[i]=initRand();
  vArr[i]=initRand();
  lenArr[i]=.017+.022*initRand();
  const c=new T.Color().fromBufferAttribute(geo.attributes.color,k).multiplyScalar(.84+rnd()*.32);
  for(let j=0;j<3;j++)tones.push(...c.toArray());
 }
 hair.setAttribute('position',new T.BufferAttribute(filaments,3));
 hair.setAttribute('color',new T.Float32BufferAttribute(tones,3));
 hair.setAttribute('normal',new T.BufferAttribute(new Float32Array(n*9),3));
 const tufts=put(tail,new T.Mesh(hair,furMat));tufts.frustumCulled=false;tufts.userData.fur=true;tail.frustumCulled=false;
 const axis=new V(1,0,0),normal=new V(),side=new V(),vertex=new V();
 const control=Array.from({length:7},()=>new V()),path=new T.CatmullRomCurve3(control);
 let tailFrame=0;
 return (t,sit,nap,rush)=>{
  tailFrame++;
  const curl=sin(t*(1.55+rush*1.6))*(.086+.155*rush),rise=(1-sit)*(1-nap),restSide=1-rise;
  // 站立与奔跑 (rise -> 1) 时 x 严格归中并从脊柱优雅昂起轻摆；趴卧休息 (restSide -> 1) 时自然盘绕身侧
  control[0].set(.018*restSide,.615+.68*rise,-1.622);
  control[1].set(.448*restSide+curl*.04*rise,.227+rise*1.02,-1.819-.08*rise);
  control[2].set(.841*restSide+curl*.11*rise,.161+rise*1.34,-1.582-.48*rise);
  control[3].set(1.152*restSide+curl*.19*rise,.188+rise*1.68,-1.158-1.02*rise);
  control[4].set(1.206*restSide+curl*.27,.171+1.94*rise,-.549-1.66*rise);
  control[5].set(1.111*restSide+curl*.36,.267+rise*2.02,.035-2.38*rise);
  control[6].set(1.025*restSide+curl*.42,.466+.024*sin(t*2.7)+rise*1.58,-.491-2.06*rise+curl*.28*(1-.5*rise));
  for(let j=0;j<=6;j++)control[j].z+=nap*.235*(1-ramp(j,1,4));
  for(let j=1;j<=6;j++){
   control[j].lerp(vertex.set(.06+.067*j,.152+.012*max(0,j-4)+curl*.14,-1.621-j*.224+.058*curl*j),max(0,sit-nap));
  }
  axis.set(1,0,0);
  for(let i=0;i<=N;i++){
   const p=path.getPoint(i/N),tangent=path.getTangent(i/N);
   normal.crossVectors(tangent,axis).normalize();side.crossVectors(normal,tangent).normalize();axis.copy(side);
   const r=(.165+.023*nap-.019*i/N)*Math.sqrt(1-pow(clamp((i-N+5)/5),2));
   for(let j=0;j<S;j++){
    const a=j*2*pi/S;
    vertex.copy(p).addScaledVector(side,r*cos(a)).addScaledVector(normal,r*sin(a)).toArray(pts,(i*S+j)*3);
   }
  }
  geo.attributes.position.needsUpdate=true;
  const recalcTail=(tailFrame&1)===1;
  if(recalcTail||!geo.attributes.normal)geo.computeVertexNormals();
  trailShadow.visible=sit-nap>.7;
  const f=hair.attributes;
  const posArr=geo.attributes.position.array,normArr=geo.attributes.normal.array,fNorm=f.normal.array;
  // 零对象分配纯标量快速尾毛蒙皮，助力 120fps 满血帧率
  for(let i=0;i<n;i++){
   const k=anchors[i],next=k%S===S-1?k-S+1:k+1;
   const k3=k*3,n3=next*3,ks3=(k+S)*3;
   const u=uArr[i],v=vArr[i],hl=lenArr[i];
   const nx=normArr[k3],ny=normArr[k3+1],nz=normArr[k3+2];
   const px=posArr[k3],py=posArr[k3+1],pz=posArr[k3+2];
   const sx=posArr[n3]-px,sy=posArr[n3+1]-py,sz=posArr[n3+2]-pz;
   const ax=posArr[ks3]-px,ay=posArr[ks3+1]-py,az=posArr[ks3+2]-pz;
   let vx=px+ax*v+sx*u,vy=py+ay*v+sy*u,vz=pz+az*v+sz*u;
   const b0=i*9;
   filaments[b0]=vx;filaments[b0+1]=vy;filaments[b0+2]=vz;
   vx+=sx*.21;vy+=sy*.21;vz+=sz*.21;
   filaments[b0+3]=vx;filaments[b0+4]=vy;filaments[b0+5]=vz;
   filaments[b0+6]=vx+nx*hl+ax;filaments[b0+7]=vy+ny*hl+ay;filaments[b0+8]=vz+nz*hl+az;
   if(recalcTail){
    fNorm[b0]=fNorm[b0+3]=fNorm[b0+6]=nx;
    fNorm[b0+1]=fNorm[b0+4]=fNorm[b0+7]=ny;
    fNorm[b0+2]=fNorm[b0+5]=fNorm[b0+8]=nz;
   }
  }
  f.position.needsUpdate=true;
  if(recalcTail)f.normal.needsUpdate=true;
 };
}
const nextFrame=()=>new Promise(r=>setTimeout(r,0));
function resolveProfile(dense){
 if(typeof dense==='object'&&dense)return dense;
 return dense
  ?{skullCols:480,skullRows:292,headFur:99700,bodyFur:101000,tailFur:4900}
  :{skullCols:420,skullRows:256,headFur:46200,bodyFur:46200,tailFur:4900};
}
export async function createCat(dense=true,base='room/',onProgress=null){
 const cfg=resolveProfile(dense);
 const root=new T.Group();
 if(onProgress)onProgress(0.18,'加载胖胖身体骨架…');
 const poseBody=await makeBody(root,cfg,base);
 await nextFrame();
 if(onProgress)onProgress(0.56,'雕刻胖胖面部与眼眸…');
 const {head,ears,eyes,jaw}=makeHead(root,cfg);
 head.scale.set(.747,.752,.749);
 // 蓬松肩颈融合毛领 (NeckRuff)：半跟随头颈旋转与俯仰，无缝衔接 Skull 与躯干颈口，彻底消除头身接缝
 const neckRuff=coat(
  root,
  [0,1.62,1.12],
  [.49,.40,.51],
  (x,y,z)=>{
   const dorsal=ramp(y,-.08,.20)*(1-ramp(z,.22,.48))*(1-ramp(abs(x),.24,.46));
   const band=.5+.5*sin(22*z+9*x);
   const g=gold().multiplyScalar(.97+.05*band);
   return milk().lerp(g,dorsal*.96).lerp(new T.Color(0xf5e8d3),.08*(1-dorsal));
  },
  Math.max(1200,Math.round((cfg.headFur||26000)*.085)),
  .062,
  p=>{
   const taper=1-.18*ramp(p.y,-.25,.42);
   p.x*=taper*(1+.12*ramp(-p.y,-.1,.38));
   p.z*=.94+.14*ramp(-p.y,-.1,.38);
  },
  42,
  26
 );
 neckRuff.name='NeckRuff';
 await nextFrame();
 if(onProgress)onProgress(0.86,'梳理蓬松大尾巴…');
 const tail=makeTail(root,cfg.tailFur??4900),shade=shadow(root,2.75,4.73,.69);
 put(root,shadow(root,2.41,4.36,.325),-.39,.005,.14);
 let blinkAt=2.95;
 function update(t,{sit=1,nap=0,lounge=0,step=0,pace=0,look=0,tilt=0,pet=0,bow=0,meow=0,reach=0}={}){
  const breathing=sin(t*2.54)*.014,bob=pace*.047*cos(2*step);
  lounge=min(lounge,max(0,sit-nap));
  const rest=max(0,sit-nap-lounge);
  poseBody({rest,step,pace,reach,nap:nap+lounge,look,bob,breathing,bow,lounge});
  // Lower jaw rests in the white ruff. Shoulder and skull rotate around
  // separate centres so looking towards a flank does not push the head out.
  head.position.set((.212+.262*lounge)*sin(look)+.035*sin(step)*pace,
   2.051-.17*rest-1.359*nap-.72*lounge+bob+breathing-1.297*bow,
   1.41-.09*rest+.118*nap-.198*lounge+.193*bow);
  head.rotation.order='YXZ';
  head.rotation.set(-.097+tilt+.595*bow-.24*pet+.017*sin(t*2),look,.043*sin(t*.86)+.013*lounge+.178*pet+.163*nap);
  // 肩颈蓬松毛领动态桥接头骨底座与前胸肩胛
  neckRuff.position.set(
   head.position.x*.64,
   head.position.y-.33+.06*(nap+lounge)+.11*bow,
   head.position.z-.27-.05*(nap+lounge)
  );
  neckRuff.rotation.set(head.rotation.x*.42-.18,head.rotation.y*.52,head.rotation.z*.35);
  if(t>blinkAt+.23)blinkAt=t+1.87+Math.random()*4.24;
  const blink=clamp(1-abs(t-blinkAt-.104)*9.6);
  const open=clamp((1-max(nap,blink,pet*.98)) * 1.12-.12);eyes.forEach(eye=>eye(open,look,tilt));
  for(let i=0;i<2;i++){
   const s=i*2-1;
   ears[i].rotation.z=-s*(.071+.228*pet+.037*(1-s)+.20*nap+.21*pow(max(0,sin(t*2.1+i*1.5)),18));
  }
  jaw(meow);

  shade.material.opacity=.46+.27*(nap+lounge);
  tail(t,sit,nap+lounge,pace);
 }
 update(0);
 return {root,head,update};
}
