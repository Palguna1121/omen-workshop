import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "@react-three/fiber";
import { Box3, BufferGeometry, Group, Mesh, type Material } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const keep = new Set(["position", "normal", "uv"]);

/** Sumber terpisah bermatriks identitas: transform parent diterapkan oleh output. */
export function buildStaticBatches(source: Group, castShadow: boolean, receiveShadow: boolean) {
  source.updateMatrixWorld(true);
  const groups = new Map<Material, BufferGeometry[]>();
  source.traverse((object) => {
    const mesh = object as Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material)) return;
    const geometry = mesh.geometry.clone();
    for (const name of Object.keys(geometry.attributes))
      if (!keep.has(name)) geometry.deleteAttribute(name);
    if (!geometry.attributes.uv) {
      geometry.dispose();
      return;
    }
    geometry.morphAttributes = {};
    geometry.applyMatrix4(mesh.matrixWorld);
    const list = groups.get(mesh.material) ?? [];
    list.push(geometry);
    groups.set(mesh.material, list);
  });
  const merged: Mesh[] = [];
  for (const [material, geometries] of groups) {
    // mergeGeometries butuh format indeks seragam. Jangan menggandakan
    // vertex box/sphere hanya karena ada satu bentuk tanpa indeks.
    if (geometries.some((geometry) => geometry.index)) {
      for (const geometry of geometries) {
        if (!geometry.index)
          geometry.setIndex(Array.from({ length: geometry.attributes.position.count }, (_, i) => i));
      }
    }
    const geometry = mergeGeometries(geometries, false);
    geometries.forEach((g) => g.dispose());
    if (!geometry) continue;
    geometry.computeBoundingSphere();
    geometry.computeBoundingBox();
    const mesh = new Mesh(geometry, material);
    // Material glow (tanpa tone mapping) adalah sumber cahaya: tidak membuat bayangan.
    const emitter = !material.toneMapped;
    mesh.castShadow = castShadow && !emitter;
    mesh.receiveShadow = receiveShadow && !emitter;
    mesh.matrixAutoUpdate = false;
    // Batang/pagar panjang sering lolos bola batas meski seluruhnya di luar layar.
    const bounds = new Box3();
    mesh.intersectsFrustum = (frustum) =>
      frustum.intersectsBox(bounds.copy(geometry.boundingBox!).applyMatrix4(mesh.matrixWorld));
    merged.push(mesh);
  }
  return merged;
}

/**
 * Satu draw call per material. Sumber JSX di luar scene utama tidak ikut
 * updateMatrixWorld setiap frame atau ikut terunggah saat warm-up.
 * Jangan taruh lampu, objek beranimasi, atau Html di dalamnya.
 */
export function StaticBatch({
  children,
  castShadow = true,
  receiveShadow = true,
}: {
  children: ReactNode;
  castShadow?: boolean;
  receiveShadow?: boolean;
}) {
  const [source] = useState(() => new Group());
  const output = useRef<Group>(null);
  useLayoutEffect(() => {
    const destination = output.current;
    if (!destination) return;
    const merged = buildStaticBatches(source, castShadow, receiveShadow);
    for (const mesh of merged) destination.add(mesh);
    return () => {
      for (const mesh of merged) {
        destination.remove(mesh);
        mesh.geometry.dispose();
      }
    };
  }, [source, castShadow, receiveShadow]);
  return (
    <>
      {createPortal(children, source)}
      <group ref={output} dispose={null} />
    </>
  );
}
