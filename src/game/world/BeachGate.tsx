import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { BoxGeometry, Color, DoubleSide, Float32BufferAttribute, type Mesh, type MeshBasicMaterial } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { useGameStore } from "@/store/gameStore";
import { BEACH_GATE } from "../config";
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
  }
  block(0, 2.4, 0, 2.2, 0.17, 0.29, "#895744");
  block(0, 2.48, 0.12, 2.32, 0.035, 0.06, "#bb8c5c");
  block(0, 2.23, 0.22, 0.22, 0.22, 0.065, "#bb8c5c", Math.PI / 4);
  const result = mergeGeometries(pieces)!;
  pieces.forEach((piece) => piece.dispose());
  return result;
}

/** A wooden tide gate. The inexpensive surface is independent of the roof portal. */
export function BeachGate() {
  const glint = useRef<Mesh>(null);
  const frame = useMemo(() => makeFrame(), []);
  useEffect(() => () => frame.dispose(), [frame]);
  useFrame(({ clock }) => {
    const mesh = glint.current;
    if (!mesh) return;
    const near = Math.abs(runtime.player.x - BEACH_GATE[0]) < 13 && Math.abs(runtime.player.z - BEACH_GATE[2]) < 13;
    const moving = near && !useGameStore.getState().reducedMotion;
    mesh.rotation.z = moving ? clock.elapsedTime * 0.27 : 0;
    (mesh.material as MeshBasicMaterial).opacity = moving ? 0.72 + Math.sin(clock.elapsedTime * 2.1) * 0.13 : 0.72;
  });
  return (
    <group position={BEACH_GATE} rotation={[0, -0.42, 0]}>
      <mesh geometry={frame} receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.78} />
      </mesh>
      <mesh position={[0, 1.22, 0]} scale={[1, 1.17, 1]}>
        <ringGeometry args={[0.69, 0.76, 32]} />
        <meshBasicMaterial color="#64dbc7" side={DoubleSide} toneMapped={false} />
      </mesh>
      <mesh position={[0, 1.22, 0]} scale={[1, 1.17, 1]}>
        <circleGeometry args={[0.7, 32]} />
        <meshBasicMaterial color="#143f55" side={DoubleSide} transparent opacity={0.84} depthWrite={false} />
      </mesh>
      <group position={[0, 1.22, 0.018]} scale={[1, 1.17, 1]}>
        <mesh ref={glint}>
          <ringGeometry args={[0.51, 0.56, 28, 1, 0.65, Math.PI * 1.48]} />
          <meshBasicMaterial color="#92ffe1" side={DoubleSide} transparent depthWrite={false} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}
