// Optimasi kit props hasil Blender untuk web.
// Input : .cache/world-assets/kit-raw.glb (scripts/blender/build-world-kit.py)
// Output: public/models/world/kit.glb
// Tidak menggabungkan node antar-prop: setiap prop tetap satu node bernama
// agar runtime dapat membuat InstancedMesh per prop.
import assert from "node:assert/strict";
import { mkdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTMeshoptCompression } from "@gltf-transform/extensions";
import {
  dedup,
  joinPrimitives,
  palette,
  prune,
  quantize,
  reorder,
  weld,
} from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";

const root = path.resolve(import.meta.dirname, "..");
const input = path.join(root, ".cache/world-assets/kit-raw.glb");
const output = path.join(root, "public/models/world/kit.glb");

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    "meshopt.decoder": MeshoptDecoder,
    "meshopt.encoder": MeshoptEncoder,
  });

function inventory(doc) {
  return doc.getRoot().listNodes().filter(node => node.getMesh()).map(node => {
    const parts = node.getMesh().listPrimitives();
    return {
      name: node.getName(),
      transform: node.getMatrix(),
      triangles: parts.reduce((total, p) => total + p.getIndices().getCount() / 3, 0),
      swaying: parts.reduce((total, p) =>
        total + (/^kit_(leaf|flower|bark)/.test(p.getMaterial().getName()) ? p.getIndices().getCount() / 3 : 0), 0),
    };
  });
}

const document = await io.read(input);
await document.transform(dedup(), prune(), weld());
const expected = inventory(document);

// Warna dan sifat permukaan padat masuk dua strip PNG kecil. Pisahkan
// kelompok yang ditiup angin: pot/batu di bawah daun harus tetap diam.
const meshes = document.getRoot().listMeshes();
const swaying = meshes.flatMap(mesh => mesh.listPrimitives())
  .filter(prim => /^kit_(leaf|flower|bark)/.test(prim.getMaterial().getName()));
await document.transform(palette({ blockSize: 2, min: 2 }));
const windMaterials = new Map();
for (const prim of swaying) {
  const source = prim.getMaterial();
  if (!windMaterials.has(source)) windMaterials.set(source, source.clone().setName("kit_leafPalette"));
  prim.setMaterial(windMaterials.get(source));
}

// Gabungkan bagian kompatibel hanya di dalam satu mesh (satu prop).
for (const mesh of meshes) {
  const buckets = new Map();
  for (const part of mesh.listPrimitives()) {
    const material = part.getMaterial();
    if (!buckets.has(material)) buckets.set(material, []);
    buckets.get(material).push(part);
  }
  for (const parts of buckets.values()) {
    if (parts.length < 2) continue;
    mesh.addPrimitive(joinPrimitives(parts));
    for (const part of parts) part.dispose();
  }
}

await document.transform(
  prune(),
  weld(),
  reorder({ encoder: MeshoptEncoder, target: "performance" }),
  // Posisi tetap float (meter, origin di dasar prop) agar shader angin pada
  // daun memakai tinggi yang konsisten antar bagian mesh. meshopt() bawaan
  // selalu mengkuantisasi posisi, jadi ekstensinya dipasang manual.
  quantize({ pattern: /^(NORMAL|TEXCOORD_\d+)$/ }),
);
document
  .createExtension(EXTMeshoptCompression)
  .setRequired(true)
  .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
await mkdir(path.dirname(output), { recursive: true });
const bytes = await io.writeBinary(document);
const decoded = await io.readBinary(bytes);
assert.deepEqual(inventory(decoded), expected, "Prop, transform atau jumlah segitiga berubah");
await writeFile(output, bytes);

const names = document
  .getRoot()
  .listNodes()
  .filter((node) => node.getMesh())
  .map((node) => node.getName());
const before = (await stat(input)).size;
const after = (await stat(output)).size;
console.log(`${names.length} prop: ${names.join(", ")}`);
console.log(`${before} → ${after} byte (${Math.round((after / before) * 100)}%)`);
