import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { BoxGeometry, Color, DoubleSide, Float32BufferAttribute, type Mesh, MeshStandardMaterial, ShaderMaterial } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { useGameStore } from "@/store/gameStore";
import { ARCADE_GATE } from "../config";
import { runtime } from "../runtime";


// One draw for all wooden, stone and inlaid parts. The ring is the only emitter.
function makeFrame() {
  const pieces: BoxGeometry[] = [];
  function block(x: number, y: number, z: number, w: number, h: number, d: number, color: string, angle = 0) {
    const geometry = new BoxGeometry(w, h, d);
    if (angle) geometry.rotateZ(angle);
    geometry.translate(x, y, z);
    const tint = new Color(color);
    const colors = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) {
      colors[i] = tint.r;
      colors[i + 1] = tint.g;
      colors[i + 2] = tint.b;
    }
    geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
    pieces.push(geometry);
  }
  block(0, 0.055, 0, 2.3, 0.11, 0.66, "#535568");
  block(0, 0.13, 0.04, 1.96, 0.045, 0.43, "#677779");
  for (const x of [-0.87, 0.87]) {
    block(x, 1.24, 0, 0.18, 2.38, 0.22, "#895744");
    block(x, 0.26, 0, 0.27, 0.34, 0.31, "#535568");
    block(x, 1.97, 0.13, 0.095, 0.31, 0.025, "#71f1d7");
    block(x, 2.17, 0, 0.24, 0.12, 0.3, "#bb8c5c");
    for (const z of [-.112,.112]) {
      block(x,1.11,z,.145,1.35,.033,"#694432");
      block(x,1.14,z*1.23,.028,1.18,.019,"#a17243");
      block(x,2.05,z*1.25,.036,.036,.021,"#d8ba81",Math.PI/4);
      block(x,.41,z*1.26,.041,.041,.022,"#cab17d",Math.PI/4);
    }
    block(x*.84,2.33,0,.27,.10,.23,"#674533",Math.sign(x)*.83);
  }
  block(0, 2.4, 0, 2.2, 0.17, 0.29, "#895744");
  block(0, 2.48, 0.12, 2.32, 0.035, 0.06, "#bb8c5c");
  block(0, 2.5, 0, 2.28, 0.035, 0.31, "#6d4935");
  for (const x of [-.65,-.43,.43,.65]) {
    block(x,2.41,.155,.036,.036,.022,"#d3aa6a",Math.PI/4);
  }
  block(0, 2.23, 0.22, 0.22, 0.22, 0.065, "#bb8c5c", Math.PI / 4);
  const result = mergeGeometries(pieces)!;
  pieces.forEach((piece) => piece.dispose());
  return result;
}

/** Pintu Arcade dibangun dalam dua draw: rangka detail dan selaput energi. */
export function ArcadeGate() {
  const gate = useRef<Mesh>(null);
  const frame = useMemo(() => makeFrame(), []);
  const frameMat = useMemo(() => {
    const m = new MeshStandardMaterial({vertexColors:true,roughness:.78});
    m.userData.workshopFinish="oak";
    m.userData.workshopProject=true;
    return m;
  },[]);
  const film = useMemo(() => new ShaderMaterial({
    transparent:true, depthWrite:false, side:DoubleSide, toneMapped:false,
    uniforms:{ uTime: {value:0} },
    vertexShader: /* glsl */ `
      varying vec2 vGate;
      void main() { vGate = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vGate;
      uniform float uTime;
      void main() {
        float r = length(vGate), angle = atan(vGate.y,vGate.x);
        float rim = exp(-pow(abs(r - .89) * 34.0, 2.0));
        float filament = sin(r * 35.0 + angle * 5.0 - uTime * 2.4 + .8*sin(angle * 4.0));
        float ripple = smoothstep(.36,.99,filament) * smoothstep(.22,.8,r);
        float crest = pow(max(0.0,sin(angle * 2.0 + uTime * .46)),3.0);
        float shell = 1.0 - smoothstep(.86,.98,r);
        vec3 abyss = vec3(.012,.052,.081);
        vec3 mint = vec3(.24,.91,.72);
        vec3 rgb = abyss + mint * (rim * (.85 + crest *.4) + ripple * .09 + .12 * crest * r);
        gl_FragColor = vec4(rgb,max(rim,.69*shell));
        #include <colorspace_fragment>
      }`,
  }),[]);
  useEffect(() => () => { frame.dispose(); frameMat.dispose(); film.dispose(); }, [frame, frameMat, film]);
  useFrame((_, dt) => {
    const near = Math.abs(runtime.player.x - ARCADE_GATE[0]) < 13 && Math.abs(runtime.player.z - ARCADE_GATE[2]) < 13;
    if (gate.current && near && !useGameStore.getState().reducedMotion)
      (gate.current.material as ShaderMaterial).uniforms.uTime.value += Math.min(.1,dt);
  });
  return (
    <group position={ARCADE_GATE} rotation={[0, -0.42, 0]}>
      <mesh geometry={frame} material={frameMat} receiveShadow />
      <mesh ref={gate} material={film} position={[0,1.22,.015]}>
        <planeGeometry args={[1.67,1.94]} />
      </mesh>
    </group>
  );
}
