import { coastGLSL } from "./coastline";
import { joint } from "./ranuPose";

// One material per existing landscape batch, without shadow maps or image downloads.
export const surfaceKinds: Record<string, number> = {
  sand: 0, horizon: 1, coast: 6, outposts: 2, dock: 3, boat: 5, shop: 4, camp: 2,
};

export const beachSurfaceVertex = /* glsl */ `
  uniform float kind;
  uniform float time;
  uniform float windStrength;
  varying vec3 worldPos;
  varying vec3 objectPos;
  varying vec3 tint;
  varying vec3 facet;
  void main() {
    objectPos = position;
    vec3 p = position;
    if (kind > 4.5 && kind < 5.5) {
      // Keep mast and stays fixed, let the canvas breathe away from the luff.
      float cloth = smoothstep(.72,1.2,p.y)*smoothstep(.068,.95,abs(p.x))*smoothstep(-.03,.13,p.z);
      p.z += cloth*(.025+.089*windStrength)*sin(time*(2.2+windStrength*.65)-objectPos.x*3.3+objectPos.y*2.);
    }
    if (kind > 5.5) {
      // Leaf hues sway, while nearby rocks, logs and trunks stay fixed.
      float leaf = smoothstep(.018,.08,color.g-color.r)*smoothstep(-.038,.027,color.g-.76*color.b);
      float flex = min(.15,.068*max(0.,p.y))*leaf;
      p.x += flex*(.22+windStrength*.92)*sin(p.x*1.57+p.z*.87+time*2.22);
      p.z += flex*.43*(.36+windStrength*.64)*sin(p.x*.65+p.z*.41+time*2.61);
    }
    worldPos = (modelMatrix * vec4(p, 1.)).xyz;
    tint = color;
    facet = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.);
  }
`;

// Only this program has skinning: shoreline, boat and sand do not pay for it.
// The stall and Pak Ranu remain in the same draw, with no per-frame uploads
// of vertices. A joint index of zero means ordinary unanimated shop geometry.
export const kioskVertex = /* glsl */ `
  attribute vec2 ranuSkin;
  uniform mat4 ranuJoints[${Object.keys(joint).length}];
  varying vec3 worldPos, objectPos, tint, facet;
  varying float merchant;
  void main() {
    vec3 p = position;
    vec3 n = normal;
    merchant = 0.;
    if (ranuSkin.x > .5) {
      mat4 rig = ranuJoints[int(ranuSkin.x)];
      if (ranuSkin.y < 254.5) {
        float k = ranuSkin.y / 255.;
        rig = (1.-k) * ranuJoints[${joint.chest}] + k * rig;
      }
      p = (rig * vec4(position, 1.)).xyz;
      n = normalize(mat3(rig) * normal);
      merchant = 1.;
    }
    objectPos = position;
    worldPos = (modelMatrix * vec4(p, 1.)).xyz;
    facet = normalize(mat3(modelMatrix) * n);
    // Subtle light on the turning face complements its baked dusk shading.
    tint = color * (1. + .13 * dot(n - normal, vec3(-.52, .72, .45)));
    gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.);
  }
`;

export const beachSurfaceFragment = /* glsl */ `
  uniform float kind;
  uniform float detail;
  uniform float overcast;
  uniform float time;
  uniform float windStrength;
  ${coastGLSL}
  #ifdef RANU_KIOSK
    varying float merchant;
  #endif
  varying vec3 worldPos;
  varying vec3 objectPos;
  varying vec3 tint;
  varying vec3 facet;
  float hash(vec2 p) {
    vec3 q = fract(p.xyx * .1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float n2(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1.,0.)), f.x),
      mix(hash(i + vec2(0.,1.)), hash(i + 1.), f.x), f.y);
  }
  void main() {
    vec3 v = cameraPosition - worldPos;
    float dist = length(v);
    vec3 N = normalize(facet);
    vec3 rgb = tint;
    vec2 p = objectPos.xz + vec2(dot(objectPos.xy,vec2(.0,.61)), objectPos.y*.47);
    float mottled = n2(p * 3.2);
    float near = 1. - smoothstep(8., 34., dist);
    if (kind < .5) {
      float reach = reachOf(windStrength,overcast);
      float phase = coastPhase(worldPos.xz,time);
      float front = washFront(phase,reach);
      float d = contact(worldPos.xz);
      // Backwash leaves a reflective film. The film recedes more slowly than
      // the visible foam, so there's still a damp band between pulses.
      float highMark = reach*(.23 + .53*smoothstep(.10,.61,phase) - .44*smoothstep(.72,1.,phase));
      float wet = 1.-smoothstep(highMark-.11,highMark+.28,d+(mottled-.5)*.12);
      float recent = 1.-smoothstep(front-.04,front+.57,d);
      vec2 ripples = vec2(.39,.92);
      float relief = dot(p,ripples)*28. + mottled*4.5 + .57*sin(p.x*5.1);
      float grit = sin(relief) * (1.-smoothstep(.36,2.3,fwidth(relief)));
      // Tiny bumps catch the orange light between the damp hollows.
      N = normalize(N+vec3(ripples.x,0.,ripples.y)*grit*.09*near*(1.-.72*wet));
      float grain = detail > .5 && dist < 18. ? n2(p * 63.) : .5;
      rgb *= .87 + .25*mottled + near*(.16*grain+.025*grit);
      rgb = mix(rgb,rgb*vec3(.55,.64,.73),.79*wet);
      float gloss = pow(1.-abs(dot(normalize(v),N)),3.6);
      rgb += wet*gloss*(.6+.4*recent)*mix(vec3(.115,.096,.087),vec3(.083,.115,.153),overcast);
      rgb += vec3(.073,.063,.05)*recent*wet*pow(max(0.,dot(normalize(v+normalize(vec3(.22,.30,-.91))),N)),23.);
    } else if (kind > 4.5 && kind < 5.5 && objectPos.y > .50 && objectPos.z > -.08 && tint.r > .25) {
      // Fine woven threads and seams rather than the dock's wood treatment.
      vec2 weaveUV = vec2(objectPos.x+.14*objectPos.y,objectPos.y);
      vec2 px = fwidth(weaveUV)*vec2(102.,141.);
      float weave = sin(weaveUV.x*102.)*sin(weaveUV.y*141.)*(1.-smoothstep(.36,2.25,max(px.x,px.y)));
      float cloth = .83+.20*mottled + weave*.041;
      float through = abs(dot(N,normalize(vec3(.19,.28,-.94))));
      rgb = rgb * cloth + (.045 + .077*through)*vec3(.63,.41,.25)*(1.-.60*overcast);
    #ifdef RANU_KIOSK
    } else if (merchant > .5) {
      // Do not print the kiosk's wood grain across Pak Ranu's face or clothes.
      rgb *= .975 + near * .065 * mottled;
      rgb += near * vec3(.013,.009,.006) * max(dot(N,normalize(vec3(.4,.72,.57))),0.);
    #endif
    } else if (kind > 2.5 && kind < 5.5) {
      // Elongated bands and dark cuts stay attached to the wood while the boat rocks.
      vec2 plank = vec2(p.x * 2.45, (p.y + .06 * p.x) * 29.);
      float line = n2(plank + vec2(0., 9. * mottled));
      float streak = .5 + .5 * sin(209. * p.y + 14. * mottled + 6. * line);
      float fine = detail > .5 ? (streak - .5) * .125 : 0.;
      bool isLamp = tint.r > .65 && tint.g > .32;
      if (!isLamp) {
        rgb *= .91 + .20 * mottled + near * ((line - .46) * .23 + fine);
        // Sparse sheen, not uniform plastic: the grain interrupts the specular edge.
        vec3 H = normalize(normalize(v) + normalize(vec3(.29,.42,-.86)));
        rgb += near * max(.22, mottled) * pow(max(dot(N,H),0.), 22.) * vec3(.16,.12,.085);
      }
      if (worldPos.z < -2.6 && worldPos.z > -9.85 && abs(worldPos.x) < 1.5) {
        float lampDZ = abs(mod(worldPos.z + 2.77 + 1.73, 3.46) - 1.73);
        float lampDX = 1.35 - abs(worldPos.x);
        float spill = exp(-2.6 * lampDZ * lampDZ - 4.3 * lampDX * lampDX) *
          (1. - smoothstep(.0,.44,worldPos.y));
        rgb += spill * vec3(.078,.035,.012);
      }
    } else {
      float leaf = kind > 5.5 ? smoothstep(.021,.074,tint.g-tint.r)*smoothstep(-.04,.026,tint.g-tint.b*.76) : 0.;
      float stratum = .5 + .5 * sin(objectPos.y * 34. + p.x * 3. + mottled * 4.8);
      float crag = detail > .5 && dist < 22. ? n2(p * 21.) : .5;
      rgb *= .86 + .25 * mottled + near * ((crag - .45) * .16 + stratum * .075);
      float splashZone = 1. - smoothstep(.05,.62,worldPos.y);
      rgb *= 1. - .20 * splashZone;
      rgb += near * splashZone * vec3(.016,.032,.038);
      rgb += leaf*vec3(.047,.077,.023)*smoothstep(.03,.62,worldPos.y)*(.48+.52*abs(N.y))*(1.-.58*overcast);
    }
    float haze = smoothstep(15., 106., dist) * (.82 - .29 * smoothstep(0.,8.,worldPos.y));
    vec3 mist = mix(vec3(.215,.182,.236), vec3(.413,.247,.222), smoothstep(-.67,.33,normalize(v).x));
    mist = mix(mist, vec3(.081,.124,.176), overcast);
    if (tint.r < .66 || tint.g < .30) {
      rgb = mix(rgb, rgb * vec3(.66,.78,.94), overcast);
      float sheen = pow(1.-abs(dot(normalize(v),N)), 3.);
      rgb += (near * .028 * overcast * sheen * (.3+mottled)) * vec3(.58,.8,1.);
    }
    rgb = mix(rgb, mist, haze);
    gl_FragColor = vec4(rgb,1.);
    #include <colorspace_fragment>
  }
`;

export const kioskFragment = "#define RANU_KIOSK 1\n" + beachSurfaceFragment;
