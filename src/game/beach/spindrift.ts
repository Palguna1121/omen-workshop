import { BufferGeometry, DataTexture, Float32BufferAttribute, LinearFilter, LinearMipmapLinearFilter, MathUtils, RepeatWrapping } from "three";
import { seaAir, seaShape } from "./ocean";
import { seaLevel } from "./coastline";

const seedAt = (x:number, z:number) => {
  let n = Math.imul(x,0x1f1f1f1f)^Math.imul(z,0x7feb352d);
  n = Math.imul(n^(n>>>16),0x45d9f3b);
  return ((n^(n>>>16))>>>0)/4294967296;
};

// Tileable field shared by water, billowing cloud edges and windblown spray.
// R: bubble rims, G: bubble core, B: suspended salt, A: soft billows.
export function foamAtlas(high: boolean) {
  const size=high ? 256 : 128, cells=16, mask=cells-1;
  const dots=new Float32Array(cells*cells*2), pixels=new Uint8Array(size*size*4);
  for (let i=0;i<dots.length;i++) dots[i]=.14+.72*seedAt(i,1549);
  for (let j=0;j<size;j++) for (let i=0;i<size;i++) {
    const u=i*cells/size, v=j*cells/size;
    const cx=Math.floor(u), cz=Math.floor(v);
    let front=4, second=4;
    for (let z=cz-1;z<=cz+1;z++) for (let x=cx-1;x<=cx+1;x++) {
      const key=((x&mask)+(z&mask)*cells)*2;
      const dx=x+dots[key]-u, dz=z+dots[key+1]-v;
      const d=dx*dx+dz*dz;
      if (d<front) {second=front;front=d;}
      else if (d<second) second=d;
    }
    const id=(j*size+i)*4;
    const r=Math.sqrt(front);
    pixels[id]=255*(1-MathUtils.smoothstep(Math.sqrt(second)-r,.01,.175));
    pixels[id+1]=255*(1-MathUtils.smoothstep(r,.02,.49));
    pixels[id+2]=255*seedAt(i+12,j+73);
    pixels[id+3]=255*(1-MathUtils.smoothstep(r,.105,.95));
  }
  const texture=new DataTexture(pixels,size,size);
  texture.generateMipmaps=true;
  texture.wrapS=texture.wrapT=RepeatWrapping;
  texture.minFilter=LinearMipmapLinearFilter;
  texture.magFilter=LinearFilter;
  texture.needsUpdate=true;
  return texture;
}

// One indexed, immutable batch. No texture fetches in the vertex shader, no
// per-particle JS work, no overhead on Ringan or when effects are turned off.
export function spindriftGeometry(high:boolean) {
  const side=high ? 23 : 15, bow=high ? 84 : 44;
  const positions:number[]=[], uvs:number[]=[], triangles:number[]=[];
  for(let n=0;n<side*side+bow;n++) {
    const onBoat=n>=side*side, ix=n%side, iz=Math.floor(n/side);
    const seed=seedAt(n+11,307)+.001;
    const x=onBoat ? (n%2 ? 1 : -1) : (ix+.14+.72*seedAt(n,37))/side;
    const z=onBoat ? seedAt(n,91) : (iz+.14+.72*seedAt(n,317))/side;
    for(let i=0;i<4;i++) {
      positions.push(x,z,onBoat ? -seed : seed);
      uvs.push(i&1,i>>1);
    }
    const a=n*4;
    triangles.push(a,a+1,a+2,a+1,a+3,a+2);
  }
  const geo=new BufferGeometry();
  geo.setAttribute("position",new Float32BufferAttribute(positions,3));
  geo.setAttribute("uv",new Float32BufferAttribute(uvs,2));
  geo.setIndex(triangles);
  return geo;
}

export const spindriftVertex = /* glsl */ `
  ${seaAir}
  ${seaShape}
  uniform vec4 skiff;
  varying vec2 grainUV;
  varying vec2 local;
  varying float opacity;
  varying vec3 tint;
  void main(){
    float seed=abs(position.z);
    bool hull=position.z<0.;
    float duration=hull ? .35+.21*seed : .77+.43*seed;
    float timer=time/duration+seed*13.;
    float age=fract(timer);
    float variation=fract(seed*47.3+floor(timer)*.61803);
    float windUp=smoothstep(.19,.88,windStrength);
    float speed=clamp(abs(skiff.w)/5.5,0.,1.);
    float alpha=smoothstep(0.,.14,age)*(1.-smoothstep(.34,1.,age));
    vec3 at;
    float size;
    if(hull){
      // Emit at the two shoulders of the bow, following the hull's heading.
      vec2 aft=vec2(sin(skiff.z),cos(skiff.z))*sign(skiff.w);
      vec2 outboard=vec2(aft.y,-aft.x)*position.x;
      float d=-1.28+.66*position.y;
      vec2 source=skiff.xy+outboard*(.34+.26*position.y)+aft*d;
      vec4 shape;
      float y=swellAt(source,time,shape);
      at.xz=source+outboard*(.16+.62*seed)*age*speed+aft*(.61+speed*1.18)*age;
      at.y=${seaLevel}+y-.052+4.*age*(1.-age)*(.11+.48*variation)*speed;
      size=(.077+.17*seed)*(.53+age)*(.48+.69*speed);
      alpha*=smoothstep(.07,.63,speed)*(.32+.47*variation);
    }else{
      // World-locked emitters wrap only outside a 19 m radius. Sample a crest
      // at release time, then advect the mist independently of the wave.
      vec2 p=cameraPosition.xz+mod(position.xy*44.-cameraPosition.xz+22.,44.)-22.;
      vec4 shape;
      float launch=swellAt(p,time-duration*age,shape);
      alpha*=(1.-smoothstep(13.,21.5,distance(p,cameraPosition.xz)))*windUp;
      alpha*=smoothstep(.17,.72,launch+.12*shape.y)*(.27+.47*variation);
      alpha*=smoothstep(3.1,5.4,distance(p,skiff.xy));
      at.xz=p+vec2(-.68*seed,1.1+variation)*age*(.55+windUp);
      at.y=${seaLevel}+launch-.10+age*(1.22+variation)*windUp-age*age*.90;
      size=(.34+.48*seed)*(.57+age)*(.47+.95*windUp);
    }
    if(alpha<.004){gl_Position=vec4(2.,2.,2.,1.);return;}
    vec3 view=mat3(viewMatrix)*(at-cameraPosition);
    alpha*=smoothstep(.8,3.,-view.z);
    local=uv*2.-1.;
    grainUV=uv*.46+vec2(seed,variation)+age*vec2(.015,-.028);
    view.xy+=vec2(local.x-local.y*.18,local.y*.85)*size;
    gl_Position=projectionMatrix*vec4(view,1.);
    opacity=alpha;
    tint=mix(vec3(.87,.79,.67),vec3(.48,.68,.83),overcast)+flash*vec3(.15,.20,.26);
  }
`;

export const spindriftFragment = /* glsl */ `
  uniform sampler2D wind;
  uniform sampler2D foamAtlas;
  varying vec2 grainUV;
  varying vec2 local;
  varying float opacity;
  varying vec3 tint;
  void main(){
    vec4 flow=texture2D(wind,grainUV);
    vec4 grain=texture2D(foamAtlas,grainUV+(flow.ra-.5)*.15);
    float rim=1.-smoothstep(.0,.93,dot(local,local));
    float salt=smoothstep(.46,.84,.47*grain.b+.37*flow.a+.32*flow.r);
    gl_FragColor=vec4(tint,opacity*rim*(.24+salt*1.48)*(.46+.69*grain.a));
    #include <colorspace_fragment>
  }
`;
