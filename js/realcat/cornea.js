// Corneal reflections follow the view and light direction. The concentric
// fibre bundles are evaluated on the curved iris in object coordinates.
export function cornea(mesh){
 const pupil=mesh.name.startsWith('Pupil');
 const mat=mesh.material=mesh.material.clone();
 mat.roughness=.48;
 mat.customProgramCacheKey=()=>pupil?'cornea-pupil':'cornea-iris';
 mat.onBeforeCompile=s=>{
  s.vertexShader='varying vec3 eyePoint;varying vec3 eyeNormal;\n'+s.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   eyePoint=position;
   eyeNormal=normalMatrix*normalize(position);
  `);
  s.fragmentShader=`
   varying vec3 eyePoint;varying vec3 eyeNormal;
   float rid(float x){return exp(-x*x);}
   float hash11(float p){return fract(sin(p*243.42)*2527.13);}
   float fiberNoise(float x){
    float f=fract(x);return mix(hash11(floor(x)),hash11(floor(x)+1.),f*f*(3.-2.*f));
   }
  `+s.fragmentShader.replace('#include <opaque_fragment>',`
   vec3 N=inverseTransformDirection(normalize(eyeNormal),viewMatrix);
   vec3 V=inverseTransformDirection(normalize(vViewPosition),viewMatrix);
   vec3 R=reflect(-V,N);
   vec2 st=eyePoint.xy;
   float a=atan(st.y,st.x);
   float pupilR=length(st/vec2(.061,.069));
   float irisR=length(st)/.129;
   float t=clamp((pupilR-1.)/.84,0.,1.);
   float shading=clamp(.78-4.3*st.y-1.56*st.x,.16,1.26);
   ${pupil?`
   vec3 tissue=vec3(.0013,.00184,.00228)+.182*diffuseColor.rgb;
   tissue=mix(tissue,vec3(.024,.014,.005),.68*smoothstep(.947,1.,pupilR));
   `:`
   float angle=a*50.+.34*sin(a*37.-t*4.)+.18*sin(t*9.1+13.*a);
   float granule=sin(631.*st.y+37.*a)*cos(803.*st.x-3.4*a);
   float fibre=.43*fiberNoise(angle*2.6)+.32*fiberNoise(angle+.4*sin(angle*.71))+.25*fiberNoise(.42*angle+.6*sin(t*7.));
   vec3 tissue=mix(vec3(.089,.066,.028),vec3(.205,.124,.037),.56*fibre+.44*t);
   tissue=mix(tissue,diffuseColor.rgb,.37);
   tissue*=vec3(.813,.752,.716)*shading*(.642+.583*fibre+.11*granule);
   tissue+=vec3(.041,.024,.005)*rid((t-.256-.072*sin(a*17.))/.094)*shading;
   tissue*=.34+.66*smoothstep(.969,1.164,pupilR);
   tissue=mix(tissue,vec3(.018,.009,.005),.884*smoothstep(.738,.995,irisR));
   `}
   vec3 box=normalize(vec3(-.466,.449,.787));
   vec3 crossBar=normalize(cross(vec3(0,1,0),box));
   vec2 q=vec2(dot(R,crossBar),dot(R,cross(box,crossBar)));
   float windowPane=(1.-smoothstep(.11,.191,abs(q.x)))*(1.-smoothstep(.151,.283,abs(q.y)));
   windowPane*=smoothstep(-.25,.52,dot(R,box))*(.36+.64*smoothstep(.007,.025,abs(q.x+.016)));
   float catchlight=rid(length((q-vec2(.062,.06))/vec2(.023,.031)))*smoothstep(.85,1.,dot(R,box));
   float gloss=.035+.835*pow(1.-max(0.,dot(N,V)),5.);
   vec3 sky=vec3(.146,.214,.318)*smoothstep(-.37,.79,R.y)+vec3(.041,.029,.012);
   sky+=vec3(.915,1.165,1.299)*windowPane*(.58+.42*sin(q.y*12.));
   sky+=vec3(.39,.32,.23)*rid((R.y+.23)*27.)*smoothstep(.45,.98,R.x);
   outgoingLight=tissue+gloss*sky+vec3(.624,.632,.669)*catchlight;
   #include <opaque_fragment>
  `);
 };
}
