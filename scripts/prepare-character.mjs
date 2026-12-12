import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, prune, quantize, reorder } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const sourceDir = path.resolve('assets-src/omen');
const output = path.resolve('public/models/omen-character.glb');
const sources = [];
const hash = data => crypto.createHash('sha256').update(data).digest('hex');
const align = length => Math.ceil(length / 4) * 4;

function readGlb(file) {
  const bytes = fs.readFileSync(path.join(sourceDir, file));
  if (bytes.readUInt32LE(0) !== 0x46546c67 || bytes.readUInt32LE(4) !== 2 || bytes.readUInt32LE(8) !== bytes.length) throw new Error(`Invalid GLB: ${file}`);
  let json, bin;
  for (let offset = 12; offset < bytes.length;) {
    const length = bytes.readUInt32LE(offset);
    const type = bytes.readUInt32LE(offset + 4);
    const chunk = bytes.subarray(offset + 8, offset + 8 + length);
    if (type === 0x4e4f534a) json = JSON.parse(chunk.toString());
    if (type === 0x004e4942) bin = chunk;
    offset += 8 + length;
  }
  if (!json || !bin || json.buffers.length !== 1 || json.buffers[0].uri) throw new Error(`Expected embedded GLB buffer: ${file}`);
  sources.push({ file, sha256: hash(bytes) });
  return { json, bin };
}

const base = readGlb('chibi-animation-source.glb');
const json = base.json;
const chunks = [base.bin.subarray(0, json.buffers[0].byteLength)];
let binaryLength = chunks[0].length;
const targetNodes = new Map(json.nodes.map((node, index) => [node.name, index]));

function addClip(file, name) {
  const source = readGlb(file);
  const animation = source.json.animations?.find(clip => clip.name === name);
  if (!animation) throw new Error(`Missing clip ${name}: ${file}`);
  if (json.animations.some(clip => clip.name === name)) throw new Error(`Duplicate clip: ${name}`);
  const views = new Map();
  const accessors = new Map();
  function copyAccessor(index) {
    if (accessors.has(index)) return accessors.get(index);
    const accessor = structuredClone(source.json.accessors[index]);
    if (accessor.sparse || accessor.bufferView === undefined) throw new Error(`Unsupported animation accessor: ${file}`);
    const oldView = accessor.bufferView;
    if (!views.has(oldView)) {
      const view = structuredClone(source.json.bufferViews[oldView]);
      if (view.buffer !== 0) throw new Error(`Unsupported buffer: ${file}`);
      const data = source.bin.subarray(view.byteOffset || 0, (view.byteOffset || 0) + view.byteLength);
      if (data.length !== view.byteLength) throw new Error(`Truncated animation data: ${file}`);
      const padded = align(binaryLength);
      if (padded > binaryLength) chunks.push(Buffer.alloc(padded - binaryLength));
      view.byteOffset = padded;
      binaryLength = padded + data.length;
      chunks.push(data);
      views.set(oldView, json.bufferViews.length);
      json.bufferViews.push(view);
    }
    accessor.bufferView = views.get(oldView);
    accessors.set(index, json.accessors.length);
    json.accessors.push(accessor);
    return accessors.get(index);
  }
  const clip = structuredClone(animation);
  clip.samplers = clip.samplers.map(sampler => ({ ...sampler, input: copyAccessor(sampler.input), output: copyAccessor(sampler.output) }));
  clip.channels = clip.channels.map(channel => {
    const node = source.json.nodes[channel.target.node];
    const target = targetNodes.get(node.name);
    if (target === undefined) throw new Error(`Unmatched bone: ${node.name}`);
    const rest = value => [value.translation || [0, 0, 0], value.rotation || [0, 0, 0, 1], value.scale || [1, 1, 1]];
    if (JSON.stringify(rest(node)) !== JSON.stringify(rest(json.nodes[target]))) throw new Error(`Incompatible bind pose: ${node.name}`);
    return { ...channel, target: { ...channel.target, node: target } };
  });
  json.animations.push(clip);
}

// Copy only animation buffers: the runtime keeps one mesh/texture/skeleton.
addClip('chibi-omen-run.glb', 'run');
addClip('chibi-omen-standing-relax.glb', 'standing_relax');
json.buffers[0].byteLength = binaryLength;
const rawJson = Buffer.from(JSON.stringify(json));
const jsonChunk = Buffer.alloc(align(rawJson.length), 0x20);
rawJson.copy(jsonChunk);
const binChunk = Buffer.alloc(align(binaryLength));
Buffer.concat(chunks).copy(binChunk);
const header = Buffer.alloc(12);
header.writeUInt32LE(0x46546c67, 0);
header.writeUInt32LE(2, 4);
header.writeUInt32LE(28 + jsonChunk.length + binChunk.length, 8);
function chunkHeader(length, type) {
  const header = Buffer.alloc(8);
  header.writeUInt32LE(length, 0);
  header.writeUInt32LE(type, 4);
  return header;
}
const merged = Buffer.concat([header, chunkHeader(jsonChunk.length, 0x4e4f534a), jsonChunk, chunkHeader(binChunk.length, 0x004e4942), binChunk]);

// Drop a bone property only if *all* clips keep it at bind pose. Dropping a
// static channel in just one action can change the result of a cross-fade.
function trimBindTracks(clips) {
  const moving = new Map();
  for (const clip of clips) {
    for (const channel of clip.listChannels()) {
      const node = channel.getTargetNode();
      const path = channel.getTargetPath();
      const sampler = channel.getSampler();
      const rest = { translation: node.getTranslation(), rotation: node.getRotation(), scale: node.getScale() }[path];
      const keys = sampler.getOutput();
      if (rest && !keys.getNormalized() && sampler.getInterpolation() !== 'CUBICSPLINE' &&
          keys.getArray().every((v, i) => Math.abs(v - rest[i % rest.length]) <= 1e-6)) continue;
      if (!moving.has(node)) moving.set(node, new Set());
      moving.get(node).add(path);
    }
  }
  for (const clip of clips) {
    for (const channel of clip.listChannels()) {
      if (!moving.get(channel.getTargetNode())?.has(channel.getTargetPath())) channel.dispose();
    }
    const used = new Set(clip.listChannels().map(channel => channel.getSampler()));
    for (const sampler of clip.listSamplers()) if (!used.has(sampler)) sampler.dispose();
  }
}

// Reweight only the original mesh's rear cloth. Its imported arm weights
// pulled the hem across the centre seam every time the hands came down.
// These metre-space bounds belong to this particular T-pose, not replacements.
function fitCape(root, sourceHash) {
  if (sourceHash !== 'cdbda0b81f7ab376aee7343220fb64e122a8b6d7aa2b6cd8a0064725c00104f7') return 0;
  const joints = root.listSkins()[0].listJoints().map(j => j.getName());
  const spine = joints.indexOf('mixamorig:Spine1');
  const hips = joints.indexOf('mixamorig:Hips');
  assert(spine >= 0 && hips >= 0, 'Unexpected cape rig');
  const mesh = root.listMeshes()[0].listPrimitives()[0];
  const positions = mesh.getAttribute('POSITION');
  const bones = mesh.getAttribute('JOINTS_0');
  const weights = mesh.getAttribute('WEIGHTS_0');
  function ramp(a, b, value) {
    const t = Math.min(1, Math.max(0, (value - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }
  let changed = 0;
  for (let i = 0; i < positions.getCount(); i++) {
    const [x, y, z] = positions.getElement(i, []);
    const width = Math.abs(x);
    // Keep the existing shoulder attachment and arm motion at the edges.
    const fit = ramp(0.096, 0.113, -z) * ramp(0.535, 0.45, y) *
      (1 - 0.44 * ramp(0.055, 0.225, width)) * ramp(0.295, 0.282, width);
    if (!fit) continue;
    const ids = bones.getElement(i, []);
    const mix = new Map();
    const add = (id, weight) => mix.set(id, (mix.get(id) || 0) + weight);
    weights.getElement(i, []).forEach((w, j) => add(ids[j], w * (1 - fit)));
    const hem = 0.33 * ramp(0.475, 0.235, y);
    add(spine, fit * (1 - hem));
    add(hips, fit * hem);
    const influences = [...mix].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = influences.reduce((total, [, w]) => total + w, 0);
    while (influences.length < 4) influences.push([0, 0]);
    bones.setElement(i, influences.map(([id]) => id));
    weights.setElement(i, influences.map(([, w]) => w / sum));
    changed++;
  }
  assert.equal(changed, 2963, 'Unexpected cape vertex selection');
  return changed;
}

// Check the decoded result, not just the JSON header. Keep all moving keys,
// clip lengths, skin, geometry counts and the original baked texture.
function inventory(root) {
  return {
    bones: root.listSkins().map(skin => skin.listJoints().map(node => node.getName())),
    images: root.listTextures().map(texture => hash(texture.getImage())),
    geometry: root.listMeshes().flatMap(mesh => mesh.listPrimitives().map(prim =>
      [prim.getAttribute('POSITION').getCount(), prim.getIndices().getCount()])),
    clips: root.listAnimations().map(clip => ({
      name: clip.getName(),
      keys: clip.listChannels().map(channel => {
        const sampler = channel.getSampler();
        return [channel.getTargetNode().getName(), channel.getTargetPath(), sampler.getInterpolation(),
          hash(sampler.getInput().getArray()), hash(sampler.getOutput().getArray())];
      }),
    })),
  };
}

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.decoder': MeshoptDecoder,
  'meshopt.encoder': MeshoptEncoder,
});
const doc = await io.readBinary(merged);
const clips = doc.getRoot().listAnimations();
const durations = () => clips.map(clip => Math.max(...clip.listSamplers().map(s => s.getInput().getMax([])[0])));
const originalDurations = durations();
trimBindTracks(clips);
assert.deepEqual(durations(), originalDurations, 'Animation duration changed');
const capeVertices = fitCape(doc.getRoot(), sources[0].sha256);
const expected = inventory(doc.getRoot());
await doc.transform(
  prune({ keepLeaves: true }), dedup(), reorder({ encoder: MeshoptEncoder, target: 'performance' }),
  quantize({
    pattern: /^(NORMAL|TEXCOORD_0|WEIGHTS_0)$/,
    quantizeNormal: 16, quantizeTexcoord: 16, quantizeWeight: 16, normalizeWeights: true,
  }),
);
// Mesh-only quantization. FILTER would also resample motion data.
doc.createExtension(EXTMeshoptCompression).setRequired(true)
  .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
const bytes = await io.writeBinary(doc);
const decoded = (await io.readBinary(bytes)).getRoot();
assert.deepEqual(inventory(decoded), expected, 'Runtime assets changed during compression');
const report = {
  entry: '/models/omen-character.glb', bytes: bytes.length, sha256: hash(bytes), sources,
  clips: decoded.listAnimations().map(clip => clip.getName()),
  channels: decoded.listAnimations().map(clip => clip.listChannels().length),
  mergedBytes: merged.length, capeVertices,
};
fs.writeFileSync(output, bytes);
fs.writeFileSync('docs/character-runtime.json', JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
