import { DoubleSide, ShaderMaterial } from "three";
import { patterns as skin, surface } from "./fishMesh";

// All detail is local to the catch. No texture creation, image decode, extra
// shadow pass or per-species program change when a new fish is hooked.
export function fishFinish(low: boolean) {
  return new ShaderMaterial({
    side: DoubleSide, vertexColors: true, toneMapped: false,
    defines: low ? { ECONOMY: 1 } : {},
    uniforms: { wag: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute vec4 fishDetail;
      uniform float wag;
      varying vec4 anatomy;
      varying vec3 tint, eyeDir, normalV;
      void main() {
        anatomy = fishDetail;
        tint = color;
        vec3 p = position;
        float t = clamp((p.x-.29)/.51,0.,1.);
        float load = t*t*(3.-2.*t);
        // The lip at x=0 is the hook socket, never displaced. A softer
        // secondary billow occurs only toward the free edge of each fin.
        float fringe = abs(fishDetail.z - 1.) < .1
          ? fishDetail.y*fishDetail.y*.21*sin(4.3*fishDetail.x+1.1) : 0.;
        p.z += wag*(load + fringe);
        vec3 n = normal;
        n.x -= n.z*wag*(6./.51)*t*(1.-t);
        normalV = normalMatrix*n;
        vec4 view = modelViewMatrix*vec4(p,1.);
        eyeDir = -view.xyz;
        gl_Position = projectionMatrix*view;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec4 anatomy;
      varying vec3 tint, eyeDir, normalV;
      const vec3 ink = vec3(.008,.007,.023);
      const vec3 ivory = vec3(1.,.912,.72);
      float cut(float span, float d) {
        float a = max(.0011, fwidth(d)*.56);
        return 1.-smoothstep(span-a,span+a,abs(d));
      }
      float spot(vec2 p, float r) {
        return cut(r,length(p));
      }
      vec3 scales(vec3 base, vec2 uv, float rows, float coarse) {
        vec2 cell = uv * vec2(rows*1.9,rows*.57);
        float fade = 1.-smoothstep(.45,1.18,max(fwidth(cell.x),fwidth(cell.y)));
        float row = floor(cell.y);
        vec2 q = fract(cell+vec2(.5*mod(row,2.),0.))-.5;
        float edge = q.x + 1.38*q.y*q.y-.28;
        float shade = cut(.061,edge), lip = cut(.058,edge+.13);
        float hue = sin(43.*uv.x+18.*uv.y+row*1.3);
        vec3 pearl = mix(vec3(.97,.85,.59),vec3(.48,.87,.99),.5+.5*hue);
        float body = smoothstep(.25,.38,uv.x)*(1.-smoothstep(.7,.98,abs(uv.y)));
        vec3 shell = base*(1.-shade*.45 + q.x*.13) + pearl*(.12*lip+.008);
        return mix(base,shell,body*fade*coarse);
      }
      vec3 markings(vec3 c, vec2 uv, int fish) {
        float u = uv.x, v = uv.y;
        if (fish == ${skin.badut}) {
          float stripes = min(min(abs(u-.344-.031*v*v+.025*v)-.033,
            abs(u-.595+.028*v-.045*v*v)-.046),abs(u-.861+.017*v)-.032);
          float aa = max(.001,fwidth(u)*.66);
          c = mix(c,ink,1.-smoothstep(.011-aa,.011+aa,stripes));
          c = mix(c,vec3(.97,.964,.85),1.-smoothstep(-aa,aa,stripes));
        } else if (fish == ${skin.buntal}) {
          vec2 cell=uv*vec2(8.,3.7);
          cell.x+=.5*mod(floor(cell.y),2.);
          float spots = spot(fract(cell)-.5,.18);
          c=mix(c,vec3(.025,.137,.068),spots*smoothstep(-.48,-.12,v)*.88);
        } else if (fish == ${skin.pari} || fish == ${skin.sungut}) {
          vec2 stars=uv*vec2(10.,5.4);
          stars.x+=.45*mod(floor(stars.y),2.);
          vec2 p=fract(stars)-.5;
          float s=sin(13.*floor(stars.x)+23.*floor(stars.y));
          float bead=spot(p,.082+.035*s);
          c+=vec3(.39,.87,1.)*(bead+.34*spot(p,.167));
          if (fish == ${skin.pari}) c+=vec3(.09,.47,.71)*smoothstep(.76,1.,abs(v));
        } else if (fish == ${skin.marlin}) {
          float bar=sin(56.*u+v*1.65)*.5+.5;
          c+=vec3(.092,.5,.62)*smoothstep(.67,.92,bar)*smoothstep(.455,.495,u)*smoothstep(.02,.28,v);
          c+=vec3(.35,.65,.8)*cut(.039,v+.075);
        } else if (fish == ${skin.koi}) {
          float coat=.53*sin(16.*u+1.88*v)+.32*sin(41.*u-4.*v)+.19*sin(9.*v);
          c=mix(c,vec3(.98,.89,1.),smoothstep(.11,.175,coat));
          c=mix(c,vec3(1.,.36,.58),smoothstep(.48,.55,coat));
        } else if (fish == ${skin.kuda}) {
          float rings = abs(fract(29.*u)-.5);
          c*=1.-.32*cut(.047,rings);
          c+=ivory*cut(.039,rings-.102)*.18;
        } else if (fish == ${skin.naga} || fish == ${skin.feniks}) {
          float vein=cut(.04, v-.29*sin(u*20.)*.12-.18);
          c+=vec3(.94,.34,.028)*vein*smoothstep(.31,.5,u);
        }
        #ifndef ECONOMY
          if (fish != ${skin.pari} && fish != ${skin.kuda} && fish != ${skin.buntal}) {
            bool plated = fish == ${skin.arwana} || fish == ${skin.naga};
            c=scales(c,uv,plated ? 7. : 13.,plated ? 1. : .68);
          }
        #endif
        return c;
      }
      void main() {
        int part=int(anatomy.z+.5), fish=int(anatomy.w+.5);
        vec2 uv=anatomy.xy;
        vec3 N=normalize(normalV), V=normalize(eyeDir);
        if (dot(N,V)<0.) N=-N;
        vec3 L=normalize(vec3(-.43,.84,.51));
        float edge=1.-clamp(dot(N,V),0.,1.);
        float shine=pow(max(0.,dot(N,normalize(L+V))),43.);
        vec3 c=tint;
        if (part==${surface.trunk}) {
          c=markings(c,uv,fish);
        } else if (part==${surface.membrane}) {
          float rib=uv.x*14.+.11*sin(uv.y*3.);
          float fade=1.-smoothstep(.38,1.,fwidth(rib));
          float rays=pow(.5+.5*cos(6.283185*rib),5.)*fade;
          c*=.95-.29*uv.y+.35*rays;
          c+=ivory*(rays*.135+.13*smoothstep(.88,.99,uv.y));
          if (fish==${skin.badut}) c=mix(c,ink,.88*cut(.065,uv.y-.907));
        }
        vec3 lit=c*(.77+.34*dot(N,L));
        lit+=vec3(.48,.8,.93)*pow(edge,2.7)*.19;
        lit+=vec3(.99,.89,.69)*shine*.30;
        if (part==${surface.eye}) {
          float r=length(uv);
          float fleck=sin(atan(uv.y,uv.x)*27.+r*6.);
          lit=mix(tint*(.97+.22*fleck-.36*uv.y),ink,smoothstep(.74,.95,r));
          lit=mix(lit,vec3(.003,.006,.017),spot(uv+vec2(.09,0.),.57));
          lit+=vec3(.12,.24,.42)*(.5+.42*uv.y)*spot(uv,.63);
          lit+=ivory*(spot(uv+vec2(.31,-.31),.205)+.89*spot(uv-vec2(.17,.39),.081));
        }
        if (part==${surface.glow}) lit=vec3(1.,.98,.37)+.52*(1.-edge);
        gl_FragColor=vec4(lit,1.);
        #include <colorspace_fragment>
      }
    `,
  });
}
