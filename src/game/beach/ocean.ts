import { DataTexture, LinearFilter, LinearMipmapLinearFilter, MathUtils, RepeatWrapping } from "three";
import { coastGLSL, sandSlope } from "./coastline";
import type { WeatherMode } from "./weather";

export type WaveDetail = "low" | "normal" | "high";
export const defaultWind = 0.45;

export function windAmount(value = defaultWind) {
  return Number.isFinite(value) ? MathUtils.clamp(value, 0, 1) : defaultWind;
}

export function weatherAmount(mode: WeatherMode): number {
  return mode === "clear" ? 0 : mode === "rain" ? 0.62 : 1;
}

// A single soft attack and decay. Strikes are 8.6–10.7 seconds apart;
// the pulse follows simulation time so closing the tab never queues a replay.
export function lightningAt(time: number) {
  const phase = time % 28.6;
  const elapsed = phase - (phase < 8 ? 3.6 : phase < 18 ? 12.95 : 23.6);
  return MathUtils.smoothstep(elapsed, -0.22, 0) * (1 - MathUtils.smoothstep(elapsed, 0, 0.78));
}

// Spatial frequency (rad / m), speed and amplitude of each wave train. The
// outrigger follows these very same waves; the protected casting area stays flat.
const trains = [
  [0.36, 0.73, 1.68, 0.53],
  [-0.69, 0.49, 1.97, 0.31],
  [0.39, 1.27, 2.46, 0.19],
  [-0.57, 1.66, 2.81, 0.12],
];
const column = (i: number) => "vec4(" + trains.map(t => t[i].toFixed(2)).join(",") + ")";
const calm = 13.7, open = 22.4;
const horizonFade = [87,117] as const;
const channelDepth = .68;

// The outer reef carries taller surf; the basin inside stays navigable.
// The envelope is geographic (it doesn't travel with the player's camera).
export function harbourSwell(x: number, z: number) {
  return 1-channelDepth*(1-MathUtils.smoothstep(Math.abs(x),11.8,16.9))
    *MathUtils.smoothstep(-z,17,22.5)*(1-MathUtils.smoothstep(-z,40.5,48));
}

export function surfaceHeight(x: number, z: number, time: number, weather = 0, windStrength = defaultWind) {
  if (z >= -calm || z <= -horizonFade[1]) return 0;
  // Match waterVertex. Only the envelope changes, never the phase, so a
  // gust lifts the boat and the underlying water at exactly the same time.
  const wind = windAmount(windStrength);
  const gain = 1 + (wind - defaultWind) * (2 - 0.5 * wind);
  const strength = MathUtils.smoothstep(-z, calm, open) * (1 - MathUtils.smoothstep(-z, ...horizonFade))
    * gain * (1 + 0.27 * weather * MathUtils.smoothstep(-z, 18, 24));
  let height = 0;
  for (const [kx, kz, rate, amplitude] of trains) {
    const s = Math.sin(x * kx + z * kz - time * rate);
    height += amplitude * (s + 0.27 * (s * s - 0.5));
  }
  const depth = MathUtils.smoothstep(-z,37,51);
  const roller = .7*Math.sin(.195*x+.43*z-1.16*time)+.26*Math.sin(-.27*x+.54*z-1.53*time);
  return strength * ((1-depth)*height*harbourSwell(x,z) + depth*(.29*height+.42*roller));
}

// Bake a small, seamless, isotropic field locally. Integer wave numbers make
// the tile wrap exactly; mipmaps keep oblique glints from sparkling like pixels.
// R = long swells, GB = surface slopes, A = fine cloud and foam density.
export function windMap(low: boolean) {
  const size = low ? 128 : 256, mask = size - 1;
  const sine = Float32Array.from({ length: size }, (_, i) => Math.sin(i * Math.PI * 2 / size));
  const body = new Float32Array(size * size), detail = new Float32Array(size * size);
  const bytes = new Uint8Array(size * size * 4);
  let seed = 82513;
  const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
  const weights = [0.083, 0.057, 0.034, 0.021, 0.012];
  for (let band = 0; band < (low ? 4 : 5); band++) {
    const field = band === 0 ? body : detail;
    for (let n = 0; n < 12; n++) {
      const angle = n * 2.4 + band * 1.17;
      const freq = (3.2 + 2.7 * rand()) * (1 << band);
      const dx = Math.round(freq * Math.cos(angle)), dy = Math.round(freq * Math.sin(angle));
      const phase = Math.floor(size * rand());
      const weight = weights[band];
      for (let y = 0; y < size; y++) {
        let p = phase + y * dy;
        for (let x = 0; x < size; x++, p += dx) {
          field[y * size + x] += sine[p & mask] * weight;
        }
      }
    }
  }
  const pack = (x: number) => Math.max(0, Math.min(255, Math.round(127.5 + 255 * x)));
  const slope = low ? 1.23 : 2.05;
  for (let i = 0; i < body.length; i++) {
    const row = i & ~mask;
    bytes[i * 4] = pack(body[i]);
    bytes[i * 4 + 1] = pack(slope * (detail[row + ((i + 1) & mask)] - detail[row + ((i - 1) & mask)]));
    bytes[i * 4 + 2] = pack(slope * (detail[(i + size) & (detail.length - 1)] - detail[(i - size) & (detail.length - 1)]));
    bytes[i * 4 + 3] = pack(detail[i]);
  }
  const texture = new DataTexture(bytes, size, size);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

export const seaAir = /* glsl */ `
  uniform float time;
  uniform sampler2D wind;
  uniform float flowTime;
  uniform float windStrength;
  uniform float overcast;
  uniform float flash;
  const vec3 sun = vec3(.101,.083,-.9914);
  const vec3 gold = vec3(1.,.54,.24);
  // A cold break in the cloud shelf, offset from the low evening sun.
  const vec3 opening = vec3(.253,.147,-.9563);
  #ifndef LIGHT_COAST
    uniform sampler2D foamAtlas;
  #endif
  const mat2 twist = mat2(.828,.561,-.561,.828);
  vec3 mist(vec3 dir) {
    float front = max(dot(dir, sun), .0);
    vec3 warm = mix(vec3(.332,.21,.238), vec3(1.,.54,.26), pow(front, 6.));
    float gap = max(.0,dot(dir,opening));
    vec3 grey = mix(vec3(.182,.248,.33),vec3(.045,.079,.138),smoothstep(.61,1.,overcast));
    grey += vec3(.080,.126,.171) * pow(gap,10.);
    grey += vec3(.27,.35,.48)*flash;
    return mix(warm,grey,smoothstep(.0,.68,overcast));
  }
`;

export const skyVertex = /* glsl */ `
  varying vec3 dir;
  void main(){
    dir = position;
    // Remove translation: sun direction is fixed even on the moving camera.
    gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.)).xyww;
  }
`;

export const skyFragment = /* glsl */ `
  varying vec3 dir;
  ${seaAir}
  float kink(float t) {
    vec2 p = fract((floor(t)+vec2(0.,1.))*.1031);
    p *= p + 33.33;
    p *= p + p;
    vec2 k = fract(p);
    return mix(k.x,k.y,fract(t))-.5;
  }
  float stormBolt(vec3 d) {
    float beat = mod(time,28.6);
    float bearing = beat < 8. ? -.158 : (beat < 18. ? .202 : -.058);
    float h = d.y;
    float offset = d.x - bearing - h*.18 + kink(h*39.+bearing*119.)*.036 + kink(h*147.)*.019 + kink(h*448.)*.006;
    float fork = abs(offset + (.128-h)*.54 + .018*kink(h*82.));
    float line = abs(offset);
    float aa = max(.0016, fwidth(line));
    float stroke = 1.-smoothstep(.0002,aa,line);
    stroke += (1.-smoothstep(.0001,aa*.8,fork))*smoothstep(.064,.109,h)*(1.-smoothstep(.127,.13,h))*.51;
    return (stroke + .33*exp(-126.*line)) * smoothstep(-.0,.034,h)
      * (1.-smoothstep(.129,.212,h)) * max(0.,-d.z);
  }
  void main(){
    vec3 d = normalize(dir);
    float h = max(d.y, 0.);
    float r = length(d - sun);
    float rain = smoothstep(.0,.69,overcast);
    float storm = smoothstep(.62,1.,overcast);
    float warmth = exp(-2.7*r);
    vec3 horizon = mist(d);
    vec3 sky = mix(horizon, vec3(.049,.109,.179), smoothstep(.008,.25,h));
    sky = mix(sky, vec3(.007,.018,.056), smoothstep(.19,.54,h));
    sky += vec3(.31,.103,.047) * exp(-7.5*h) * (.38 + warmth);
    sky += gold * (.49 * exp(-6.*r) + .86 * exp(-24.*r));

    // A lower cloud shelf in the rain. The clearing and its shafts use
    // a world direction, so they remain fixed as the player turns the camera.
    vec3 ray=normalize(mix(sun,opening,rain));
    float gap=distance(d,ray);
    float toward=exp(-3.12*gap);
    vec3 diffuse=mix(horizon,vec3(.025,.063,.119),smoothstep(.01,.19,h));
    diffuse*=1.-.48*storm;
    diffuse+=vec3(.22,.38,.63)*toward + vec3(.43,.57,.76)*exp(-15.*gap);
    sky=mix(sky,diffuse,rain);
    vec2 uv=d.xz*(.23/(.164+h));
    vec4 bank=texture2D(wind,uv*.55+flowTime*vec2(.0032,.0007));
    vec2 q=twist*uv+(bank.ra-.5)*.11+flowTime*vec2(.004,-.0014);
    vec4 shape=texture2D(wind,q);
    float mass=.55*bank.r+.29*shape.r+.27*shape.a;
    float billow=.5;
    #ifndef LIGHT_COAST
      vec2 eddies=twist*q*2.87+vec2(flowTime*.0016,.0);
      vec4 scud=texture2D(wind,eddies);
      vec2 knots=uv*.38+(bank.ar-.5)*.071+(scud.ra-.5)*.016;
      billow=texture2D(foamAtlas,knots+flowTime*vec2(.0021,.0005)).a;
      mass+=.16*(scud.a-.5)+.15*(billow-.64);
      #ifdef FINE_SURF
        // Smaller edge rolls are carried by the same cloud, not by UV scroll
        // in screen coordinates. Two scales keep the rim from reading as noise.
        vec4 tips=texture2D(wind,twist*eddies*2.33+shape.ra*.17);
        float curls=texture2D(foamAtlas,twist*knots*3.42+flowTime*.004).a;
        mass+=.073*(tips.a-.5)+.066*(curls-.62);
      #endif
    #endif
    float height=smoothstep(.018,.218,h);
    float windowDepth=1.-smoothstep(.014,.219,gap*(1.+.38*abs(d.y-ray.y)));
    float density=mass+.315*height+.112*rain+.092*storm-(.29+.253*rain)*windowDepth;
    float coverage=smoothstep(.49,.675,density)*smoothstep(.004,.075,h);
    float light=texture2D(wind,q-vec2(.027,.034)).r;
    float normal=max(0.,shape.r-light+.15*shape.b+.12*(billow-.5));
    float rim=(1.-smoothstep(.515,.815,density))*(.48+normal);
    float glow=exp(-8.1*gap);
    vec3 shade=mix(vec3(.063,.089,.144),vec3(.011,.021,.05),smoothstep(.54,1.02,density));
    shade*=.55+.89*shape.a;
    shade+=vec3(.235,.079,.056)*warmth*(1.-.61*height);
    shade+=mix(vec3(.21,.295,.405),gold,min(1.,warmth*1.78))
      *(rim+.22*normal)*(.32+1.83*warmth);
    vec3 rainShade=mix(vec3(.079,.137,.206),vec3(.006,.018,.041),smoothstep(.48,.99,density));
    rainShade*=(.44+shape.a+.17*normal)*(1.-.58*storm);
    rainShade+=vec3(.41,.62,.91)*(.065+1.18*glow+.14*toward)*(rim+.37*normal);
    rainShade+=vec3(.024,.051,.096)*toward*billow;
    shade=mix(shade,rainShade,rain);
    sky=mix(sky,shade,coverage);
    float sunDisc=1.-smoothstep(.028,.0305,r);
    sky=mix(sky,vec3(1.24,1.04,.696),sunDisc*(1.-.93*coverage)*(1.-rain));
    sky+=vec3(1.,.53,.18)*exp(-17.*r)*(.32+.27*rim)*(1.-rain);
    // Fan narrow beams down through the aperture, not across the whole sky.
    // The falloff on both sides of the opening hides the angular singularity.
    vec2 axis=d.xy-ray.xy;
    float fan=axis.x/(.035+max(0.,-axis.y));
    float beam=texture2D(wind,vec2(fan*.32+flowTime*.003,.46+axis.y*.33)).r;
    float penumbra=exp(-1.85*abs(fan+.48));
    float shafts=penumbra*(.35+smoothstep(.26,.74,beam))*(1.-smoothstep(-.066,.014,axis.y));
    shafts*=smoothstep(.011,.063,gap)*(1.-smoothstep(.145,.336,gap))*max(0.,-d.z);
    sky+=mix(gold,vec3(.37,.625,.98),rain)*shafts*(.26+.31*storm)*(1.-.78*coverage);
    sky=mix(horizon,sky,smoothstep(.0,.07,h));
    if(flash>.001){
      float bolt = stormBolt(d);
      vec3 edge = vec3(.41,.60,.97)*(.52+rim+normal*.5)*(.17+toward);
      sky += flash*(edge*smoothstep(.0,.084,h) + vec3(.69,.84,1.)*bolt*1.79);
    }
    gl_FragColor = vec4(sky,1.);
    #include <colorspace_fragment>
  }
`;

export const seaShape = /* glsl */ `
  // Shared field for water and airborne spray. Wave origins agree with
  // surfaceHeight; no change to the hull, float or landing simulation.
  float swellAt(vec2 p, float clockSec, out vec4 shape) {
    vec4 kx = ${column(0)}, kz = ${column(1)};
    vec4 phase = p.x*kx + p.y*kz - clockSec*${column(2)};
    vec4 s = sin(phase);
    vec4 a = ${column(3)};
    vec4 gradient = a * cos(phase) * (1. + .54*s);
    float height = dot(a, s + .27*(s*s-.5));
    float openSea = smoothstep(${calm},${open},-p.y)*(1.-smoothstep(${horizonFade[0]}.0,${horizonFade[1]}.0,-p.y));
    float gain = 1.+(windStrength-${defaultWind})*(2.-.5*windStrength);
    float gust = gain*(1.+.27*overcast*smoothstep(18.,24.,-p.y));
    float harbour = 1.-${channelDepth}*(1.-smoothstep(11.8,16.9,abs(p.x)))
      *smoothstep(17.,22.5,-p.y)*(1.-smoothstep(40.5,48.,-p.y));
    float depth = smoothstep(37.,51.,-p.y);
    float a1 = .195*p.x+.43*p.y-1.16*clockSec;
    float a2 = -.27*p.x+.54*p.y-1.53*clockSec;
    float roller = .7*sin(a1)+.26*sin(a2);
    vec2 rollSlope=.7*cos(a1)*vec2(.195,.43)+.26*cos(a2)*vec2(-.27,.54);
    float rideHeight = mix(height*harbour,.29*height+.42*roller,depth);
    vec2 slope = mix(vec2(dot(gradient,kx),dot(gradient,kz))*harbour,
      vec2(dot(gradient,kx),dot(gradient,kz))*.29+.42*rollSlope,depth);
    shape = vec4(slope*gust, rideHeight*gain, openSea);
    return rideHeight * openSea * gust;
  }
`;

export const waterVertex = /* glsl */ `
  uniform float time;
  uniform float windStrength;
  uniform float overcast;
  varying vec3 world;
  varying vec4 wave;
  ${seaShape}
  ${coastGLSL}
  void main(){
    world = (modelMatrix * vec4(position, 1.)).xyz;
    // Allocate the same triangle budget around the observer, not the origin.
    // At full detail the first 12 m are spaced by about 30 cm, even 70 m
    // offshore. Wave and foam coordinates always remain anchored in metres.
    vec2 q = world.xz / 150.;
    vec2 power = q*q;
    power *= power;
    power *= power;
    #ifdef LIGHT_COAST
      const vec2 span = vec2(20.,20.);
    #else
      const vec2 span = vec2(24.,23.);
    #endif
    world.xz = cameraPosition.xz + q * (span + (161.-span)*power);
    world.y += swellAt(world.xz,time,wave);
    float d = contact(world.xz);
    if(d > -5.3 && d < 1.2 && abs(world.x)<18.3 && world.z > -9.) {
      float reach = reachOf(windStrength, overcast);
      float phase = coastPhase(world.xz,time);
      float front = washFront(phase, reach);
      float mainCoast = smoothstep(-5.8,-4.6,world.z)*(1.-smoothstep(-1.8,-.9,world.z));
      float band = smoothstep(-5.2,-1.75,d)*(1.-smoothstep(-.88,-.42,d));
      float roller = pow(.5+.5*cos(d*2.25/sqrt(1.+windStrength)-phase*6.283),6.);
      float runupBand = smoothstep(-1.6,-.55,d)*(1.-smoothstep(.78,1.18,d));
      // Positive d runs up the sand. Moving the actual intersection, rather
      // than only moving texture, gives an advancing and retreating waterline.
      world.y = min(-.018, world.y + mainCoast * (front*${sandSlope}*runupBand + reach*.48*roller*band));
    }
    gl_Position = projectionMatrix * viewMatrix * vec4(world,1.);
  }
`;

export const waterFragment = /* glsl */ `
  varying vec3 world;
  varying vec4 wave;
  uniform vec4 skiff;
  uniform vec4 pulseLeft;
  uniform vec4 pulseRight;
  ${seaAir}
  ${coastGLSL}

  // Compact light lobes. Estimate only the nearest lamp on each row of
  // the dock, instead of rendering the scene again into a reflection map.
  float glimmer(vec3 source, vec3 reflected) {
    vec3 l = source-world;
    float range = dot(l,l);
    float facing = max(0., dot(reflected,l)*inversesqrt(max(range,.02)));
    return (pow(facing, 10.)*.37 + pow(facing, 72.)*2.8)/(1.+.52*range);
  }

  // Jitter each ring inside a rotated cell; its radius fades out before it
  // can touch a tile edge. Skip this near-field detail on the mobile tier.
  float ringlets(vec2 p) {
    vec2 tile = twist*p*2.04;
    vec2 id = floor(tile);
    vec2 cycle = fract(id*vec2(.1973,.1031));
    cycle += dot(cycle,cycle.yx + 33.33);
    float offset = fract(cycle.x*cycle.y);
    float age = time*(1.11+.57*offset) + fract(13.3*offset);
    vec3 q = fract(vec3(id.xyx+floor(age))*vec3(.1031,.103,.0973));
    q += dot(q,q.yzx+33.33);
    vec2 center = .5+.39*(fract((q.xx+q.yz)*q.zy)-.5);
    float r = distance(fract(tile),center);
    float phase = fract(age);
    float edge = abs(r-.278*phase);
    float aa = clamp(fwidth(r),.022,.077);
    return (1.-smoothstep(.0,aa,edge)) * (1.-phase) * smoothstep(.0,.12,phase);
  }

  float oarRing(vec2 p, vec4 r, float fuzz) {
    if(r.z <= .001) return 0.;
    float life = 1.-smoothstep(.12,1.15,r.w);
    float edge = .15+r.w*.96;
    float d = length((p-r.xy)*vec2(.82,1.18));
    float ring = 1.-smoothstep(.026,.095+.12*r.w,abs(d-edge));
    float foam = 1.-smoothstep(.08,.31+.15*r.w,d);
    return r.z*life*(ring*(.45+.47*fuzz)+foam*(.23+.43*fuzz));
  }
  void main(){
    vec3 eye = cameraPosition-world;
    float range = length(eye);
    vec3 v = eye / range;
    vec2 p = world.xz;
    float d = contact(p);
    float beach = max(0.,-d);
    float shallow = 1.-smoothstep(.12,5.2,beach);
    float detail = 1.-smoothstep(14.,46.,range);
    float sea = wave.w;
    float windDelta = windStrength-${defaultWind};
    float rain = smoothstep(.0,.69,overcast);
    float storm = smoothstep(.62,1.,overcast);

    // Different headings and velocities for the swell, wind chop and
    // capillaries. The gradients, not a screen-space grid, drive the glitter.
    vec2 uv = p * vec2(.049,.104) + flowTime*vec2(-.012,-.035);
    vec4 broad = texture2D(wind,uv);
    vec2 drift = (broad.ra-.5)*.062;
    vec4 chop = texture2D(wind,twist*p*vec2(.141,.216)+drift+flowTime*vec2(.014,-.059));
    vec2 rough = (broad.gb-.5)*vec2(.35,.61) + ((chop.gb-.5)*twist)*.32;
    float froth = .56*chop.a + .44*broad.a;
    #ifndef LIGHT_COAST
      vec4 grain = texture2D(wind,(p*twist)*vec2(.391,.623)+drift*1.68-flowTime*vec2(.023,.086));
      rough += (twist*(grain.gb-.5))*.18*detail;
      froth += (grain.a-.5)*.42;
    #endif
    #ifdef FINE_SURF
      // Extra crossing capillaries at the highest setting. No additional
      // texture allocation, geometry batch or reflection camera.
      vec4 fleck = texture2D(wind,twist*p*vec2(.813,1.17)-drift*2.2+flowTime*vec2(.077,-.08));
      rough += (fleck.gb-.5)*.125*detail;
      froth += (fleck.a-.5)*.21*detail;
    #endif
    float chopGain = 1.+windDelta*(1.51-.62*windStrength);
    // Let detail soften in the distance rather than resolving into bright,
    // isolated pixels. Keep the protected float lanes quiet at all presets.
    float scaleChop=chopGain*(.39+.44*sea+.097*overcast)*(.66+.34*detail);
    vec2 slope = wave.xy*(.043+.957*sea) + rough*scaleChop;
    vec3 coastNormal = cross(dFdx(world),dFdy(world));
    vec2 shoreSlope = -coastNormal.xz / max(abs(coastNormal.y),.0001) * sign(coastNormal.y);
    slope += clamp(shoreSlope,vec2(-.52),vec2(.52))*.73*(1.-smoothstep(3.,5.2,beach))*smoothstep(-7.,-5.3,p.y);
    vec3 n = normalize(vec3(-slope.x,1.,-slope.y));
    vec3 r = reflect(-v,n);
    vec3 key=normalize(mix(sun,opening,rain));
    float light=max(0.,dot(n,key));
    float facing=clamp(dot(n,v),0.,1.);
    float fresnel=.027+.914*pow(1.-facing,4.75);
    float crestHeight=wave.z/(1.+.65*max(.0,windDelta));
    float swell=smoothstep(-.25,.64,crestHeight);
    float scatter=sea*swell;
    float path=max(0.,dot(r,key));
    float flare=pow(path,26.);
    float backlight=max(0.,-dot(v,key));
    float up=max(.0,r.y);
    vec3 radiance=mix(gold,vec3(.49,.72,1.),rain);

    // The lee faces of steep waves should remain dark and glassy. The
    // shorter optical path across the crest transmits more blue-green light.
    vec3 water=mix(vec3(.002,.025,.046),vec3(.008,.142,.143),shallow);
    water*=(.63+.47*broad.r+.24*light)*(1.-.55*overcast);
    float transmittance=pow(swell,2.58)*(.19+.65*backlight*backlight+.59*light);
    water+=vec3(.009,.168,.179)*sea*transmittance*(1.+.24*flash);
    water+=vec3(.005,.04,.042)*scatter*(.49+.4*chop.r);

    // Approximate radiance from the same cloud opening as the visible sky.
    // The broken reflection changes with view and normal, not screen UV.
    float shelf=exp(-5.8*up);
    vec3 sky=mix(vec3(.026,.083,.151),vec3(.246,.229,.238),shelf);
    sky=mix(sky,mix(vec3(.009,.021,.052),vec3(.123,.195,.287),shelf),rain);
    float reflectedCloud=.54+.53*broad.r+.22*chop.r;
    #ifndef LIGHT_COAST
      vec4 cloud=texture2D(wind,twist*r.xz*(.21/(.17+up))+flowTime*vec2(.004,-.0014));
      reflectedCloud*=.72+.36*cloud.r+.19*cloud.a;
    #endif
    sky*=reflectedCloud*(1.-.22*storm);
    sky+=radiance*(.39*flare+.79*pow(path,92.))*(1.-.35*rain);
    sky+=vec3(.45,.65,.95)*flash*(.16+.85*flare);
    // A reflected ray below the wave horizon strikes the next wave, not sky.
    sky=mix(water,sky,smoothstep(-.22,.012,r.y));
    vec3 color=mix(water,sky,fresnel);
    float sandBar=shallow*(1.-smoothstep(.05,.46,sea))*(.5+.5*broad.a);
    color+=sandBar*(1.-fresnel)*vec3(.079,.072,.048);
    float specular=max(0.,dot(normalize(v+key),n));
    float gloss=mix(815.,464.,rain)*(1.-.54*windDelta)*(.68+.32*detail);
    vec3 gleam=mix(vec3(1.,.77,.48),radiance,rain);
    color+=gleam*pow(specular,gloss)*(1.82+2.27*fresnel)*(.71+.29*detail)*(1.-.61*rain+.31*flash);
    // A cold glint along the crest, visible broadside to the light too.
    float lipLight=smoothstep(.13,.56,crestHeight)*sea;
    color+=mix(vec3(.14,.149,.14),vec3(.173,.29,.42),rain)*
      lipLight*pow(1.-facing,2.6)*(.26+.79*up);
    #ifndef LIGHT_COAST
      if(shallow>.01){
        // Warped caustics on the sheltered sand, fading into deeper water.
        vec2 bed=p*.233+rough*.078+(broad.ra-.5)*.06;
        vec4 pool=texture2D(foamAtlas,bed+flowTime*vec2(.013,-.022));
        color+=vec3(.029,.071,.054)*pool.r*shallow*(1.-fresnel)*(.43+.67*broad.r)*(1.-.75*rain);
      }
    #endif

    vec3 lamp = vec3(p.x<0.? -1.35 : 1.35, .70, p.y> -4.5 ? -2.77 : -6.23);
    if(p.x<0. && p.y< -7.96) lamp.z = -9.69;
    vec2 mooring = vec2(-7.58,-16.) + (vec2(sin(.47*time)*.23,cos(.53*time+.42)*.18))*(.22+.78*windStrength);
    vec2 under = p-mooring;
    if (abs(under.x)<3.5 && abs(under.y)<2.) {
      float shade = 1.-smoothstep(.12,1.,length(vec2(under.x*.36,(under.y+.23*under.x)*1.12)));
      color *= 1.-shade*(.29+.23*(1.-fresnel));
    }
    float reflection=0.;
    if (p.y > -21. && abs(p.x)<13.) {
      reflection=glimmer(lamp,r)+glimmer(vec3(mooring.x+.96,.35,mooring.y+.02),r);
      if (p.x>5.9) {
        float lampZ=p.y< -8.15 ? -10.345 : -6.93;
        reflection+=glimmer(vec3(7.965,.69,lampZ),r);
        if(p.y> -8.15) reflection+=glimmer(vec3(9.635,.69,lampZ),r);
      }
    }
    color += vec3(1.,.392,.097)*reflection*(1.+.71*overcast);
    #ifndef LIGHT_COAST
      if (overcast>.01) color += vec3(.057,.084,.116)*ringlets(p)*overcast*detail*(1.-sea);
    #endif

    // Detach the breaking lip offshore, then wash its trailing lace up
    // the sand. The same moving contact line makes the exposed sand wet.
    float reach = reachOf(windStrength, overcast);
    float phase = coastPhase(p,time);
    float front = washFront(phase,reach);
    float moving = smoothstep(.06,.23,phase)*(1.-smoothstep(.74,.98,phase));
    float wobble = (chop.a-.48)*(.10+.24*reach);
    float edge = d - front + wobble;
    float outline = 1.-smoothstep(.024,.10+.14*reach,abs(edge));
    float leftBehind = smoothstep(-1.11,-.15,edge)*(1.-smoothstep(-.13,.03,edge));
    float runout = outline*(.33+.67*moving) + leftBehind*.51*moving;
    float pulse = .5+.5*cos(d*2.25/sqrt(1.+windStrength)-phase*6.283);
    float lipFoam = smoothstep(.89,.995,pulse+(froth-.5)*.13)
      * smoothstep(-4.55,-1.89,d)*(1.-smoothstep(-.64,-.15,d));
    float web = smoothstep(.40,.60,froth+(broad.r-.5)*.7);
    float shoreFront = smoothstep(-6.1,-4.2,p.y)*(1.-smoothstep(-1.8,-.9,p.y));
    float foam = clamp(runout*(.25+.75*web)+lipFoam*(.39+.61*web)*min(1.,.46+reach),0.,1.)*shoreFront;
    // The crest spills over its leading edge before breaking. Long shreds
    // and residual flecks ride a slightly different current to the ripples.
    // Let the face of a high wave stay translucent. Foam should roll over
    // its lip, not paint the entire swell white as its amplitude increases.
    float lip=crestHeight-.17*wave.y/(1.+.85*max(0.,windDelta));
    float streaks=.61*froth+.39*chop.r;
    float fibres=web;
    float oxygen=.5;
    #ifndef LIGHT_COAST
      vec2 advect=vec2(p.x*.149,p.y*.272-flowTime*.29)+drift*1.54+slope*.019;
      vec4 spray=texture2D(wind,advect);
      vec4 cells=texture2D(foamAtlas,advect+(spray.ra-.5)*.143);
      streaks+=.26*(spray.a-.5)+.13*(spray.r-.5);
      fibres=.61*cells.r+.28*cells.g+.23*spray.a;
      oxygen=cells.b;
      #ifdef FINE_SURF
        vec4 fine=texture2D(foamAtlas,twist*advect*3.42+(spray.ra-.5)*.23);
        fibres+=.26*fine.r-.12*fine.g;
        oxygen=.53*oxygen+.47*fine.b;
      #endif
    #endif
    float peaks=smoothstep(.2,.54,lip+.5*(streaks-.5));
    float breakingLip=smoothstep(.28,.62,lip+.37*(streaks-.5));
    float shreds=smoothstep(.49,.82,streaks+.23*lip+.13*fibres);
    float whitecap=(.49*breakingLip+.47*shreds*peaks+.38*peaks*fibres)
      *sea*smoothstep(.085,.72,windStrength);
    float breaking=clamp(max(foam*(.58+.75*fibres),whitecap)*(.81+.38*oxygen),0.,1.);
    vec3 foamColor=mix(vec3(.62,.786,.767),vec3(.42,.59,.767),rain);
    foamColor*=.58+.54*froth+.28*light;
    foamColor+=radiance*flare*.17;
    foamColor*=1.-.16*overcast+.41*flash;
    color=mix(color,foamColor,.94*breaking);

    // Shaded keel, the bow wave and two receding rows of churn, all locked
    // to the animated hull. Negative speed flips wake, never the shadow.
    vec2 toBoat=p-skiff.xy;
    float range2=dot(toBoat,toBoat);
    if(range2<89.){
      vec2 stern=vec2(sin(skiff.z),cos(skiff.z));
      float along=dot(toBoat,stern);
      float side=abs(dot(toBoat,vec2(stern.y,-stern.x)));
      float hull=length(vec2(side*1.28,along*.564));
      float shade=1.-smoothstep(.65,1.53,hull+.1*(froth-.5));
      color*=1.-shade*(.34+.27*(1.-fresnel));
      if(abs(skiff.w)>.15){
        float d=along*sign(skiff.w);
        float down=max(0.,d-1.11);
        float speed=clamp(abs(skiff.w)/5.2,.09,1.);
        float trail=.85+7.1*speed;
        float wobble=.22*(streaks-.49)+.06*(broad.r-.5);
        float arm=abs(side-(.44+.164*down)+wobble);
        float edgeFoam=(1.-smoothstep(.018,.24+.093*down,arm))*smoothstep(.16,.73,streaks+.29*fibres);
        float churn=(1.-smoothstep(.09,.52+.084*down,side))*smoothstep(.33,.74,froth+.37*fibres);
        float wake=smoothstep(.0,.46,down)*(1.-smoothstep(trail*.23,trail,down));
        float bow=abs(side-(.67-.195*max(0.,-d)-.055*d*d)+wobble);
        float fan=(1.-smoothstep(.01,.23,bow))*smoothstep(-1.63,-.77,d)*(1.-smoothstep(-.22,1.69,d));
        float cascade=fan*(.48+.68*fibres)+wake*(.63*edgeFoam+.54*churn);
        color=mix(color,foamColor,clamp(speed*cascade*(.63+.54*oxygen),.0,.95));
      }
      if (range2<40.) color=mix(color,foamColor,min(.77,oarRing(p,pulseLeft,froth)+oarRing(p,pulseRight,froth)));
    }
    float fog = smoothstep(22.-7.*overcast,114.-42.*overcast,range);
    color = mix(color,mist(-v),fog);
    gl_FragColor = vec4(color,1.);
    #include <colorspace_fragment>
  }
`;
