const {sin,cos,abs,atan2,min,max,random,PI}=Math;
const clamp=(x,a,b)=>min(b,max(a,x));
const angle=a=>atan2(sin(a),cos(a));
const damp=(x,y,k,dt)=>x+(y-x)*(1-Math.exp(-k*dt));
export class Mind {
 constructor(onChange){
  this.onChange=onChange;
  this.x=this.z=this.time=this.step=this.pace=this.tilt=this.pet=this.nap=this.bow=0;
  this.sit=1;this.lounge=1;this.yaw=-1.266;this.look=1.162;
  this.energy=.83;this.hunger=.21;this.trust=.23;
  this.state='rest';this.until=8;this.since=0;
  this.limit=1;this.lastLook=-10;this.gazeX=this.gazeY=0;
 }
 change(state,seconds){
  this.state=state;this.since=this.time;this.until=this.time+seconds;
  this.onChange?.(state);
 }
 watch(x,y){this.gazeX=x;this.gazeY=y;this.lastLook=this.time}
 go(x,z,play=false){
  this.target={x:clamp(x,-this.limit,this.limit),z:clamp(z,-.48,.5)};
  this.change(play?'ball':'walk',6);
 }
 act(action){
  if(action==='ball'||action==='walk')this.go(this.x>0?-this.limit:this.limit,.13-random()*.45,action==='ball');
  if(action==='touch'){this.trust=min(1,this.trust+.09);this.change('touch',2.25)}
  if(action==='nap')this.change(this.state==='nap'?'call':'nap',this.state==='nap'?1.9:34);
  if(action==='feed')this.change('feed',4.6);
  if(action==='call')this.change('call',2.65);
 }
 choose(){
  if(this.state==='ball'){this.change('bat',1.25);return}
  if(this.state==='walk'||this.state==='bat'){this.change('rest',3+random()*4);return}
  if(this.energy<.23){this.change('nap',13+random()*11);return}
  if(this.hunger>.75){this.change('feed',4.6);return}
  if(this.time-this.lastLook<2&&this.trust>.55&&random()<.42){
   this.go(this.gazeX*this.limit,.32);return;
  }
  const roll=random();
  if(roll<.18)this.change('sniff',2.85);
  else if(roll<.37)this.change('look',3.6);
  else if(roll<.45)this.change('call',2.35);
  else if(roll<.6)this.change('rest',4.5+random()*4);
  else this.act(roll<.87?'walk':'ball');
 }
 tick(dt,auto=true){
  this.time+=dt;
  if(this.time>=this.until){
   if(auto)this.choose();
   else if(this.state!=='rest')this.change('rest',5);
  }
  let t=this.time-this.since,s=this.state;
  const walking=s==='walk'||s==='ball';
  const feeding=s==='feed'||s==='sniff';
  this.energy=clamp(this.energy+dt*(s==='nap'?.046:walking?-.021:-.005),0,1);
  this.hunger=clamp(this.hunger+dt*(s==='feed'?-.186:.008),0,1);
  let speed=0,turn=-1.254,progress=0;
  if(walking){
   const dx=this.target.x-this.x,dz=this.target.z-this.z,d=Math.hypot(dx,dz);
   turn=atan2(dx,dz);
   if(d<.055){this.change(s==='ball'?'bat':'rest',s==='ball'?1.2:4.7)}
   else if(abs(angle(turn-this.yaw))<.58){
    speed=min(s==='ball'?2.64:1.36,d*5);
    progress=min(dt*speed,d);
    this.x+=progress*dx/d;this.z+=progress*dz/d;
   }
  }else if(s==='bat')turn=this.yaw;
  else if(s==='feed')turn=-.42;
  else if(s==='call')turn=-.25;
  else if(s==='nap')turn=-.84;
  const delta=angle(turn-this.yaw);
  const spin=clamp(delta*min(1,dt*6),-dt*4,dt*4);
  this.yaw=angle(this.yaw+spin);
  this.step+=(progress+.334*abs(spin))*5.27;
  this.pace=damp(this.pace,min(1,speed*.68+abs(spin)*9),12,dt);
  const down=walking||feeding||abs(delta)>.42||s==='bat'?0:1;
  this.sit=damp(this.sit,down,4.5,dt);
  this.lounge=damp(this.lounge,s==='rest'||s==='look'||s==='touch'?1:0,4.4,dt);
  this.nap=damp(this.nap,s==='nap'?1:0,3.8,dt);
  this.pet=damp(this.pet,s==='touch'?.91+.08*sin(6*t):0,7,dt);
  this.bow=damp(this.bow,feeding&&t>.62&&t<4?.913+.075*sin(9*t):0,5.8,dt);
  this.reach=s==='bat'?max(0,sin(t*5.2)):0;
  this.meow=s==='call'?max(0,sin((t-.13)*4.6))*(t<.86?1:0):0;
  const watching=this.time-this.lastLook<2.9;
  const focus=s==='look'?-.63:watching?.54*this.gazeX:.098*sin(this.time*1.07)-.107;
  const neck=walking?delta*.28:feeding||s==='nap'||s==='bat'?.05:angle(focus-this.yaw);
  this.look=damp(this.look,clamp(neck,-1.225,1.225),6.1,dt);
  this.tilt=damp(this.tilt,s==='nap'?.29:walking?.19:feeding?.12:s==='look'?-.3:watching?this.gazeY*.21:.025,5,dt);
 }
}
