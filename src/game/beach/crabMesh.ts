import {
  Color, DodecahedronGeometry, Float32BufferAttribute, InstancedBufferAttribute,
  InstancedBufferGeometry, OctahedronGeometry, Vector3,
} from "three";

type P = [number, number, number];

// A single shared carapace, two jointed pincers and eight walking legs.
// Stride weights are shared across both sides of every joint to avoid gaps.
export function crabMesh(count: number) {
  const xyz: number[] = [], colors: number[] = [], parts: number[] = [];
  const color = new Color();
  const shell = new DodecahedronGeometry(1);
  const bead = new OctahedronGeometry(1);
  function vertex(x: number,y: number,z: number,light: number,part: number,weight: number) {
    xyz.push(x,y,z);
    colors.push(color.r*light,color.g*light,color.b*light);
    parts.push(part,weight);
  }
  function stone(c: string, center: P, size: P, part=0, fine=false) {
    color.set(c);
    const { position, normal } = (fine ? shell : bead).attributes;
    for (let i=0; i<position.count; i++) {
      const value = .74 + .37*normal.getY(i) + .11*normal.getX(i) + .09*normal.getZ(i);
      vertex(center[0]+position.getX(i)*size[0], center[1]+position.getY(i)*size[1],
        center[2]+position.getZ(i)*size[2],value,part,0);
    }
  }
  function joint(c: string, a: P, b: P, r0: number,r1: number,part: number, w0=0,w1=0) {
    color.set(c);
    const axis = new Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize();
    const u = new Vector3(0,0,1).cross(axis).normalize();
    const v = new Vector3().crossVectors(axis,u);
    const point = (p:P,r:number,w:number,index:number) => {
      const t = index*Math.PI/2, cs = Math.cos(t), sn = Math.sin(t);
      const x = cs*u.x + sn*v.x, y = cs*u.y + sn*v.y, z = cs*u.z + sn*v.z;
      vertex(p[0]+x*r,p[1]+y*r,p[2]+z*r,.79+.27*y+.08*z,part,w);
    };
    for (let i=0; i<4; i++) {
      point(a,r0,w0,i); point(b,r1,w1,i); point(a,r0,w0,i+1);
      point(a,r0,w0,i+1); point(b,r1,w1,i); point(b,r1,w1,i+1);
    }
  }
  stone("#a52926",[0,.075,0],[.132,.048,.1],0,true);
  stone("#ed6039",[0,.096,-.006],[.137,.058,.095],0,true);
  stone("#ffad63",[-.028,.144,.008],[.052,.012,.029]);
  for (const s of [-1,1]) {
    for (let i=0; i<4; i++) {
      const z = (i-1.5)*.044;
      const group = (i%2 ? -1 : 1)*s;
      const reach = .215 - (i===0 || i===3 ? .022 : 0);
      const a: P = [.074*s,.065,z], knee: P = [.155*s,.092,z*1.47];
      const elbow: P = [reach*s,.054,z*1.82], foot: P = [(reach+.02)*s,.005,z*2.11];
      joint("#ad3023",a,knee,.018,.013,group,0,.26);
      joint("#ef713b",knee,elbow,.014,.01,group,.26,.71);
      joint("#883029",elbow,foot,.011,.002,group,.71,1);
    }
    const arm = 2*s;
    joint("#bd3427",[.074*s,.077,.045],[.166*s,.083,.126],.021,.018,arm);
    stone("#ee5328",[.169*s,.105,.153],[.046,.045,.055],arm,true);
    joint("#ff9961",[.169*s,.12,.16],[.133*s,.154,.198],.023,.004,arm);
    joint("#ffc27e",[.163*s,.094,.174],[.125*s,.113,.207],.018,.004,arm);
    joint("#9d3829",[.056*s,.114,.054],[.074*s,.163,.077],.014,.009,0);
    stone("#2b1f2d",[.074*s,.163,.077],[.017,.021,.018]);
    stone("#ffebc6",[.074*s,.173,.087],[.008,.009,.008]);
    stone("#ffd081",[.078*s,.131,-.028],[.017,.009,.016]);
  }
  shell.dispose(); bead.dispose();
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute("position",new Float32BufferAttribute(xyz,3));
  geometry.setAttribute("color",new Float32BufferAttribute(colors,3));
  geometry.setAttribute("part",new Float32BufferAttribute(parts,2));
  geometry.setAttribute("pose",new InstancedBufferAttribute(new Float32Array(count*4),4));
  geometry.setAttribute("stepData",new InstancedBufferAttribute(new Float32Array(count*4),4));
  geometry.instanceCount = 0;
  return geometry;
}

export const crabVertex = /* glsl */ `
  uniform float time;
  uniform float cover;
  attribute vec2 part;
  attribute vec4 pose;
  attribute vec4 stepData;
  varying vec3 tint;
  void main() {
    vec3 p = position;
    float phase = stepData.x, stride = stepData.y;
    float bob = (.003+.003*sin(phase*2.))*stride;
    if(abs(part.x)==1.) {
      // Alternating legs sweep back while grounded, recover on the lift.
      float weight = part.y;
      p.x -= .033*sin(phase)*part.x*weight*stride;
      p.y += .036*max(0.,-cos(phase)*part.x)*weight*stride;
      p.y += bob*(1.-weight);
    } else {
      p.y += bob;
      if(abs(part.x)>1.) {
        float feel = sin(time*3.8+stepData.z+part.x);
        float raise = smoothstep(.048,.147,p.z)*(.014*feel+.013*stride);
        p.y += raise;
        p.x += raise*part.x*.22;
      }
    }
    float c = cos(pose.z), s = sin(pose.z);
    p *= pose.w;
    p.xz = mat2(c,s,-s,c)*p.xz + pose.xy;
    tint = color * mix(vec3(1.),vec3(.68,.77,.95),cover);
    tint.g *= stepData.w;
    gl_Position = projectionMatrix*viewMatrix*vec4(p,1.);
  }
`;

export const crabFragment = /* glsl */ `
  varying vec3 tint;
  void main() {
    gl_FragColor = vec4(tint,1.);
    #include <colorspace_fragment>
  }
`;
