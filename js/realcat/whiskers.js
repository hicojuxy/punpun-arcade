import * as T from '../vendor/three.module.min.js';

// Keep the taper of the original tubes but integrate coverage in screen
// space so a fine whisker remains visible against the fur as it recedes.
export function whiskerRibbon(head){
 const guides=head.children.filter(o=>/^(Whisker|BrowHair)/.test(o.name));
 const xyz=[],direction=[],ends=[],ids=[],tmp=new T.Vector3();
 for(const tube of guides){
  const p=tube.geometry.attributes.position;
  if(p.count!==70)continue;
  const pts=Array.from({length:14},(_,j)=>{
   const v=new T.Vector3();
   for(let k=0;k<4;k++)v.add(tmp.fromBufferAttribute(p,5*j+k));
   return v.multiplyScalar(.25);
  });
  const brow=tube.name.startsWith('BrowHair'),curve=new T.CatmullRomCurve3(pts);
  const width=tmp.fromBufferAttribute(p,0).distanceTo(pts[0]);
  for(let j=0;j<=36;j++){
   const i=xyz.length/3,t=j/36;
   const centre=curve.getPoint(t),tangent=curve.getTangent(t);
   for(const sign of [-1,1]){
    xyz.push(...centre.toArray());direction.push(...tangent.toArray());
    ends.push(sign,width*(1-.938*Math.pow(t,.859)),t,brow?.58:1);
   }
   if(j<36)ids.push(i,i+1,i+2,i+2,i+1,i+3);
  }
  tube.removeFromParent();tube.geometry.dispose();
 }
 if(!ids.length)return null;
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));geo.setIndex(ids);
 geo.setAttribute('direction',new T.Float32BufferAttribute(direction,3));
 geo.setAttribute('tip',new T.Float32BufferAttribute(ends,4));
 const material=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
  uniforms:{heightPx:{value:0}},
  vertexShader:`
    uniform float heightPx;
    attribute vec3 direction;
    attribute vec4 tip;
    varying vec3 fade;
    void main(){
      vec4 base=modelViewMatrix*vec4(position,1.);
      vec3 tangent=normalize(mat3(modelViewMatrix)*direction);
      bool ortho=projectionMatrix[2].w==0.;
      vec3 eye=ortho?vec3(0.,0.,1.):normalize(-base.xyz);
      float scale=.5*heightPx*projectionMatrix[1][1]/(ortho?1.:max(-base.z,.01));
      float px=tip.y*length(modelViewMatrix[0].xyz)*scale;
      vec3 axis=normalize(cross(tangent,eye));
      float r=max(.74,px);
      base.xyz+=axis*r*tip.x/scale;
      gl_Position=projectionMatrix*base;
      fade=vec3(tip.x,tip.z,min(1.,pow(px/r,.77))*tip.w);
    }`,
  fragmentShader:`
    varying vec3 fade;
    void main(){
     float edge=1.-.77*smoothstep(.31,1.,abs(fade.x));
     float density=fade.z*edge*smoothstep(.004,.125,fade.y);
     float sheen=.92+.08*sin(fade.y*15.);
     gl_FragColor=vec4(vec3(1.,.951,.855)*sheen,.72*density);
     #include <colorspace_fragment>
    }`
 });
 const hair=new T.Mesh(geo,material),size=new T.Vector2();
 hair.name='Vibrissae';hair.renderOrder=4;
 hair.onBeforeRender=r=>material.uniforms.heightPx.value=r.getDrawingBufferSize(size).y;
 head.add(hair);
 return hair;
}
