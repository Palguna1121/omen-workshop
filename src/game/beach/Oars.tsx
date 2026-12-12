import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { type Mesh } from "three";
import { buildOar } from "./boatArt";
import type { RowRig } from "./rowing";

// Render as children of the moving hull. Never apply wave pitch, heading
// or position here; its parent has already transformed both oarlocks.
export function Oars({ boat, low }: { boat: { row: RowRig }; low: boolean }) {
  const left = useRef<Mesh>(null), right = useRef<Mesh>(null);
  const geometry = useMemo(() => buildOar(low),[low]);
  useEffect(() => () => geometry.dispose(),[geometry]);
  useFrame(() => {
    left.current?.quaternion.copy(boat.row.left.rotation);
    right.current?.quaternion.copy(boat.row.right.rotation);
  });
  return <>
    <mesh name="port oar" ref={left} geometry={geometry} position={boat.row.left.pivot}>
      <meshBasicMaterial vertexColors toneMapped={false} />
    </mesh>
    <mesh name="starboard oar" ref={right} geometry={geometry} position={boat.row.right.pivot}>
      <meshBasicMaterial vertexColors toneMapped={false} />
    </mesh>
  </>;
}
