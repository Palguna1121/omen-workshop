import { useEffect, useMemo } from "react";
import { AdditiveBlending, BufferGeometry, Color, Float32BufferAttribute } from "three";
import { destinations } from "./navigation";
import { lighthouseX } from "./headland";

const lightVertex = /* glsl */ `
  varying vec3 glow;
  void main() {
    vec4 view = modelViewMatrix * vec4(position,1.);
    gl_Position = projectionMatrix * view;
    gl_PointSize = clamp(180. / -view.z, 3., 58.);
    glow = color;
  }
`;
const lightFragment = /* glsl */ `
  varying vec3 glow;
  void main() {
    float r = length(gl_PointCoord - .5) * 2.;
    float halo = exp(-4.7*r*r) * (1. - smoothstep(.75,1.,r));
    gl_FragColor = vec4(glow, .34 * halo);
    #include <colorspace_fragment>
  }
`;

function points() {
  const pos: number[] = [], rgb: number[] = [], color = new Color();
  const put = (x: number, y: number, z: number, tint: string) => {
    pos.push(x,y,z);
    color.set(tint).toArray(rgb, rgb.length);
  };
  for (const x of [-1.35,1.35]) {
    for (const i of [0,2,4]) {
      if (x > 0 && i === 4) continue;
      put(x,.74,-2.77 - 1.73*i,"#ffbd72");
    }
  }
  for (const side of [-1,1]) put(destinations.shop.x + side*1.85,1.98,.75,"#ffd294");
  put(lighthouseX,4.3,-26,"#fff2c8");
  return new BufferGeometry()
    .setAttribute("position", new Float32BufferAttribute(pos, 3))
    .setAttribute("color", new Float32BufferAttribute(rgb, 3));
}

export function PierLights() {
  const geometry = useMemo(() => points(), []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <points geometry={geometry}>
    <shaderMaterial vertexColors transparent depthWrite={false} blending={AdditiveBlending}
      toneMapped={false} vertexShader={lightVertex} fragmentShader={lightFragment} />
  </points>;
}
