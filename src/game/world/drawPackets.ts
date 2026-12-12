import {
  BufferAttribute, BufferGeometry, DynamicDrawUsage, Group, Matrix3, Matrix4,
  Mesh, MeshBasicMaterial, Vector3, type Frustum, type MeshLambertMaterial,
  type MeshStandardMaterial, type Object3D,
} from "three";

type Paint = MeshBasicMaterial | MeshLambertMaterial | MeshStandardMaterial;
type Part = {
  mesh: Mesh;
  geometry: BufferGeometry;
  paint: Paint;
  test: Mesh["intersectsFrustum"];
  tint: Paint["color"];
  colorPacket: boolean;
  depthPacket: boolean;
};

// Three r186: Workshop has one perspective view and an orthographic sun.
// Never use the eye's visibility list for the shadow map.
function sunPass(frustum: Frustum) {
  return frustum.planes[0].normal.dot(frustum.planes[1].normal) < -0.999999;
}

function unchanged(part: Part) {
  return part.mesh.geometry === part.geometry && part.mesh.material === part.paint &&
    part.paint.color.equals(part.tint);
}

function inTree(object: Object3D | null, root: Group) {
  for (; object; object = object.parent) {
    if (!object.visible) return false;
    if (object === root) return true;
  }
  return false;
}

function colorKey(m: Paint, mesh: Mesh) {
  // Tint is the only property that may differ inside one colour packet.
  // Keep UVs, texture transforms, relief tile, roughness and shader hooks.
  return [
    m.type, m.side, mesh.receiveShadow, m.toneMapped, m.fog, m.map?.uuid,
    m.userData.workshopFinish, m.customProgramCacheKey(),
    "roughness" in m && m.roughness, "metalness" in m && m.metalness,
    "flatShading" in m && m.flatShading, "emissive" in m && m.emissive.toArray(),
    "emissiveIntensity" in m && m.emissiveIntensity,
  ].join("|");
}

function eligible(mesh: Mesh): mesh is Mesh<BufferGeometry, Paint> {
  if (mesh.type !== "Mesh" || !mesh.isMesh || "isInstancedMesh" in mesh || "isBatchedMesh" in mesh ||
      !mesh.frustumCulled || mesh.renderOrder ||
      mesh.layers.mask !== 1 || mesh.customDepthMaterial || mesh.morphTargetInfluences) return false;
  const m = mesh.material;
  if (Array.isArray(m) || !(m instanceof MeshBasicMaterial || m.type === "MeshStandardMaterial" ||
      m.type === "MeshLambertMaterial") || !m.visible ||
      m.transparent || m.alphaTest || m.opacity !== 1 || m.vertexColors ||
      !m.depthWrite || !m.depthTest || m.polygonOffset || m.userData.workshopProject) return false;
  const p = m as Paint;
  if (p.alphaMap || p.aoMap || p.lightMap || p.envMap ||
      ("normalMap" in p && (p.normalMap || p.bumpMap || p.emissiveMap || p.displacementMap)) ||
      ("roughnessMap" in p && (p.roughnessMap || p.metalnessMap))) return false;
  const { attributes, drawRange } = mesh.geometry;
  return !!(attributes.position && attributes.normal && attributes.uv &&
    drawRange.start === 0 && drawRange.count === Infinity);
}

function allocate(count: number, stride: number) {
  return new BufferAttribute(new Float32Array(count * stride), stride).setUsage(DynamicDrawUsage);
}

/**
 * One draw for many small meshes; source nodes stay mounted and keep their
 * animation, culling, colliders and React state. Only repack the visible
 * index ranges that changed. Static positions are transformed just once.
 */
function packet(root: Group, parts: Part[], depth: boolean) {
  const first = parts[0];
  const paint = first.paint;
  const material = depth
    ? new MeshBasicMaterial({ side: paint.shadowSide ?? paint.side })
    : paint.clone();
  if (!depth) {
    material.vertexColors = true;
    material.color.setScalar(1);
    material.onBeforeCompile = paint.onBeforeCompile;
    material.customProgramCacheKey = paint.customProgramCacheKey;
  } else material.shadowSide = paint.shadowSide;

  let vertices = 0, indices = 0;
  const ranges = parts.map(part => {
    const original = part.geometry;
    const size = original.attributes.position.count;
    const length = original.index?.count ?? size;
    const range = { part, offset: vertices, size, length, slot: -1, matrix: new Matrix4() };
    vertices += size;
    indices += length;
    if (depth) part.depthPacket = true;
    else part.colorPacket = true;
    return range;
  });
  const g = new BufferGeometry();
  const index = new BufferAttribute(vertices > 65535 ? new Uint32Array(indices) :
    new Uint16Array(indices), 1).setUsage(DynamicDrawUsage);
  const position = allocate(vertices, 3);
  const normal = depth ? null : allocate(vertices, 3);
  const color = depth ? null : allocate(vertices, 3);
  const uv = depth ? null : allocate(vertices, 2);
  g.setIndex(index);
  g.setAttribute("position", position);
  if (normal && color && uv) {
    g.setAttribute("normal", normal);
    g.setAttribute("color", color);
    g.setAttribute("uv", uv);
  }
  const target = new Mesh(g, material);
  target.name = depth ? "Omen · sun casters" : "Omen · " + parts.length + " surfaces";
  target.matrixAutoUpdate = false;
  target.castShadow = depth;
  target.receiveShadow = !depth && first.mesh.receiveShadow;
  const vector = new Vector3();
  const normals = new Matrix3();
  function place(range: typeof ranges[number]) {
    const { part, offset, size, matrix } = range;
    const src = part.geometry.attributes;
    // The world packet root has no local transform.
    matrix.copy(part.mesh.matrixWorld);
    if (normal) normals.getNormalMatrix(matrix);
    for (let i = 0; i < size; i++) {
      vector.fromBufferAttribute(src.position, i).applyMatrix4(matrix);
      position.setXYZ(offset + i, vector.x, vector.y, vector.z);
      if (normal) {
        vector.fromBufferAttribute(src.normal, i).applyNormalMatrix(normals);
        normal.setXYZ(offset + i, vector.x, vector.y, vector.z);
      }
    }
  }
  for (const range of ranges) {
    place(range);
    if (!color || !uv) continue;
    const { part, offset, size } = range;
    const src = part.geometry.attributes.uv;
    const { r, g, b } = part.tint;
    for (let i = 0; i < size; i++) {
      color.setXYZ(offset + i, r, g, b);
      uv.setXY(offset + i, src.getX(i), src.getY(i));
    }
  }
  g.computeBoundingSphere();
  target.intersectsFrustum = (frustum) => {
    if (!("planes" in frustum) || sunPass(frustum) !== depth) return false;
    let count = 0, start = indices, end = 0, lo = vertices, hi = 0;
    for (const range of ranges) {
      const { part, offset, size, length, matrix } = range;
      const mesh = part.mesh;
      if (!unchanged(part) || !part.paint.visible || !inTree(mesh, root) ||
          !part.test.call(mesh, frustum)) {
        range.slot = -1;
        continue;
      }
      if (!matrix.equals(mesh.matrixWorld)) {
        place(range);
        lo = Math.min(lo, offset);
        hi = Math.max(hi, offset + size);
      }
      if (range.slot !== count) {
        const src = part.geometry.index;
        for (let i = 0; i < length; i++) index.array[count + i] = offset + (src ? src.getX(i) : i);
        range.slot = count;
        start = Math.min(start, count);
        end = count + length;
      }
      count += length;
    }
    if (end > start) {
      index.clearUpdateRanges();
      index.addUpdateRange(start, end - start);
      index.needsUpdate = true;
    }
    if (hi > lo) {
      position.clearUpdateRanges();
      position.addUpdateRange(lo * 3, (hi - lo) * 3);
      position.needsUpdate = true;
      if (normal) {
        normal.clearUpdateRanges();
        normal.addUpdateRange(lo * 3, (hi - lo) * 3);
        normal.needsUpdate = true;
      }
    }
    g.setDrawRange(0, count);
    return count > 0;
  };
  root.add(target);
  return () => { root.remove(target); g.dispose(); material.dispose(); };
}

/** Install after room masks and profile materials, before async relief maps. */
export function packWorkshopDraws(root: Group) {
  root.updateWorldMatrix(true, true);
  if (!root.matrixWorld.equals(new Matrix4())) return () => {};
  const groups = new Map<string, Part[]>();
  const parts: Part[] = [];
  const cleanups: (() => void)[] = [];
  const add = (key: string, part: Part) => {
    const group = groups.get(key);
    if (group) group.push(part);
    else groups.set(key, [part]);
  };
  root.traverse(node => {
    const mesh = node as Mesh;
    if (!eligible(mesh) || mesh.matrixWorld.determinant() <= 0) return;
    const paint = mesh.material;
    const part = { mesh, geometry: mesh.geometry, paint, test: mesh.intersectsFrustum,
      tint: paint.color.clone(), colorPacket: false, depthPacket: false };
    parts.push(part);
    add(colorKey(paint, mesh), part);
    if (mesh.castShadow) add("sun:" + paint.side + ":" + paint.shadowSide, part);
  });
  for (const [key, list] of groups) {
    if (list.length > 1) cleanups.push(packet(root, list, key.startsWith("sun:")));
  }
  for (const p of parts) {
    if (!p.colorPacket && !p.depthPacket) continue;
    const test: Mesh["intersectsFrustum"] = f => {
      if ("planes" in f && (sunPass(f) ? p.depthPacket : p.colorPacket) && unchanged(p)) return false;
      return p.test.call(p.mesh, f);
    };
    p.mesh.intersectsFrustum = test;
    cleanups.push(() => {
      if (p.mesh.intersectsFrustum === test) p.mesh.intersectsFrustum = p.test;
    });
  }
  return () => cleanups.forEach(clean => clean());
}
