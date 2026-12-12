import { useEffect, useMemo } from "react";
import { PerspectiveCamera } from "three";
import { Batch } from "./shapes";
import { livery, type Build } from "./garage";

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

// Keep this pane in sync with the garage's CSS columns/rows. Only the lens
// shifts. The turntable never needs a second WebGL context or another RAF.
export function garageCamera(camera: PerspectiveCamera, width: number, height: number) {
  const stacked = width / height <= 1.1;
  const panel = stacked ? 0 : Math.min(width * 0.5, clamp(width * 0.386, 335, 490));
  const tray = stacked ? Math.min(height * 0.59, clamp(height * 0.406, 279, 368)) : 0;
  const space = height - tray;
  const edge = space < 330 ? 74 : 115;
  const scale = Math.min((width - panel) / 4.57, Math.max(120, space - edge) / 3.17);
  const fov = 34, pitch = 0.336;
  const distance = height / (2 * Math.tan(fov * Math.PI / 360) * scale);
  const flat = Math.cos(pitch) * distance;
  camera.fov = fov;
  camera.position.set(-flat * 0.645, 0.83 + distance * Math.sin(pitch), -flat * 0.764);
  camera.lookAt(0, 0.83, 0);
  camera.setViewOffset(width, height, -panel / 2, tray / 2 + (stacked ? 0 : 16), width, height);
}

export function Turntable({ build }: { build: Build }) {
  const accent = livery(build.model, build.paint).accent;
  const floor = useMemo(() => {
    const b = new Batch();
    for (let i = 0; i < 60; i++) {
      const angle = i * Math.PI / 30;
      const major = i % 5 === 0;
      b.box(major ? "#f5dcbd" : "#817493", [Math.sin(angle) * 1.922, -0.018, Math.cos(angle) * 1.922],
        [major ? 0.029 : 0.015, 0.01, major ? 0.144 : 0.081], [0, angle, 0]);
    }
    return b.geometry();
  }, []);
  useEffect(() => () => floor.dispose(), [floor]);
  return (
    <>
      <color attach="background" args={["#281e39"]} />
      <hemisphereLight args={["#fff6ec", "#c0b1dc", 1.92]} />
      <directionalLight position={[-3, 7, -4]} color="#ffe7d1" intensity={2.23} />
      <directionalLight position={[4, 4, 3]} color="#a3edff" intensity={1.43} />
      <mesh position={[0, -0.17, 0]}>
        <cylinderGeometry args={[2.08, 2.16, 0.294, 60]} />
        <meshStandardMaterial color="#544661" roughness={0.78} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.012, 0]}>
        <ringGeometry args={[2.015, 2.061, 60]} />
        <meshBasicMaterial color={accent} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.016, 0]}>
        <circleGeometry args={[1.77, 60]} />
        <meshBasicMaterial color="#433650" />
      </mesh>
      <mesh geometry={floor}><meshBasicMaterial vertexColors /></mesh>
    </>
  );
}
