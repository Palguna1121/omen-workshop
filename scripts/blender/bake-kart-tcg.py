"""Bake owner-provided TCG chibi rigs into lightweight, posed local kart GLBs.
Usage: blender -b --python bake-kart-tcg.py -- <TCG unity/Assets/Generated/Characters> <output directory>
Does not overwrite the source assets or use network services.
"""
import argparse
from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Vector

args = argparse.ArgumentParser()
args.add_argument("source", type=Path)
args.add_argument("output", type=Path)
opts = args.parse_args(sys.argv[sys.argv.index("--") + 1:])
opts.output.mkdir(exist_ok=True, parents=True)
UP = Vector((0, 0, 1))


def bone_position(rig, p):
    return rig.matrix_world @ p.head


def align(rig, joint, child, target):
    pivot = bone_position(rig, joint)
    current = bone_position(rig, child) - pivot
    desired = target - pivot
    if min(current.length, desired.length) < 1e-6:
        return
    turn = current.normalized().rotation_difference(desired.normalized()).to_matrix().to_4x4()
    world = rig.matrix_world
    joint.matrix = world.inverted_safe() @ Matrix.Translation(pivot) @ turn @ Matrix.Translation(-pivot) @ world @ joint.matrix
    bpy.context.view_layer.update()


def solve(rig, a, b, c, destination, pole):
    shoulder = bone_position(rig, a)
    l1 = (bone_position(rig, b) - shoulder).length
    l2 = (bone_position(rig, c) - bone_position(rig, b)).length
    ray = destination - shoulder
    distance = max(abs(l1 - l2) + .003, min(ray.length, (l1 + l2) * .984))
    forward = ray.normalized()
    destination = shoulder + forward * distance
    normal = pole - forward * pole.dot(forward)
    along = (l1 * l1 - l2 * l2 + distance * distance) / (2 * distance)
    joint = shoulder + forward * along + normal.normalized() * max(0, l1 * l1 - along * along) ** .5
    align(rig, a, b, joint)
    align(rig, b, c, destination)


def export(name, slug, facing):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    folder = opts.source / name
    bpy.ops.import_scene.fbx(filepath=str(folder / f"{name}.fbx"), use_anim=False)
    objects = list(bpy.context.scene.objects)
    rig = next(o for o in objects if o.type == "ARMATURE")
    meshes = [o for o in objects if o.type == "MESH"]
    p = rig.pose.bones
    fwd = Vector(facing)
    side = Vector((-fwd.y, fwd.x, 0))
    hip = bone_position(rig, p["Hips"])
    highest = max((mesh.matrix_world @ Vector(v)).z for mesh in meshes for v in mesh.bound_box)
    # Keep all three silhouettes above their own seat without scaling the artist's head independently.
    scale = 1.10 / (highest - hip.z)
    for prefix, flank in [("Left_", 1), ("Right_", -1)]:
        hand_target = hip + (fwd*.34 + side*(.205*flank) + UP*.36) / scale
        solve(rig, p[prefix+"UpperArm"], p[prefix+"LowerArm"], p[prefix+"Hand"], hand_target,
              side*flank*.66 - UP*.92 - fwd*.26)
        fingers = next((b for b in p[prefix+"Hand"].children if "Middle" in b.name), None)
        if fingers:
            align(rig,p[prefix+"Hand"],fingers,bone_position(rig,p[prefix+"Hand"])+fwd*.077-UP*.085)
        foot_target = hip + (fwd*.59 + side*(.215*flank) - UP*.155) / scale
        solve(rig, p[prefix+"UpperLeg"], p[prefix+"LowerLeg"], p[prefix+"Foot"], foot_target, fwd*.88+UP*.72)
        toes = p.get(prefix+"Toes")
        if toes:
            align(rig,p[prefix+"Foot"],toes,bone_position(rig,p[prefix+"Foot"])+fwd*.10-UP*.038)
    # Convert basis to cart coordinates (glTF +Y up, -Z forward), pivot at seated pelvis.
    target = Matrix(((-side.x,-side.y,0,side.dot(hip)),(fwd.x,fwd.y,0,-fwd.dot(hip)),(0,0,1,-hip.z),(0,0,0,1)))
    target = Matrix.Diagonal((scale,scale,scale,1)) @ target
    baked = []
    graph = bpy.context.evaluated_depsgraph_get()
    for i, source in enumerate(meshes):
        evaluated = source.evaluated_get(graph)
        mesh = bpy.data.meshes.new_from_object(evaluated, preserve_all_data_layers=True, depsgraph=graph)
        mesh.transform(target @ evaluated.matrix_world)
        out = bpy.data.objects.new(slug+"_"+source.name,mesh)
        bpy.context.collection.objects.link(out)
        baked.append(out)
        part = {"CoatMesh":"Coat","TrousersMesh":"Trousers","BootsMesh":"Boots","HeadMesh":"Head"}.get(source.name)
        suffix = (f"_{part}" if part else "")+"_BaseColor.png"
        image = bpy.data.images.load(str(folder/(name+suffix)),check_existing=True)
        max_dim = 1024 if part in (None,"Head") else 768
        if max(image.size)>max_dim:
            factor=max_dim/max(image.size)
            image.scale(max(1,round(image.size[0]*factor)),max(1,round(image.size[1]*factor)))
            image.pack()
        material = bpy.data.materials.new(f"{slug}-cloth-{i}")
        material.use_nodes = True
        bsdf = material.node_tree.nodes.get("Principled BSDF")
        bsdf.inputs["Roughness"].default_value = .78
        bsdf.inputs["Metallic"].default_value = 0
        texture = material.node_tree.nodes.new("ShaderNodeTexImage")
        texture.image = image
        material.node_tree.links.new(texture.outputs["Color"], bsdf.inputs["Base Color"])
        mesh.materials.clear()
        mesh.materials.append(material)
        for face in mesh.polygons:face.material_index=0
    bpy.ops.object.select_all(action="DESELECT")
    for item in baked:item.select_set(True)
    bpy.context.view_layer.objects.active=baked[0]
    filepath = opts.output / f"{slug}.glb"
    bpy.ops.export_scene.gltf(filepath=str(filepath), export_format="GLB", use_selection=True,
                              export_animations=False, export_normals=True, export_texcoords=True,
                              export_image_format="WEBP", export_image_quality=86,
                              export_attributes=False, export_yup=True)
    print(f"kart bake: {slug} parts={len(baked)} size={filepath.stat().st_size}",flush=True)


for entry in [("Diluc","diluc",(0,-1,0)),("RaidenCloth","raiden",(1,0,0)),("YaeCloth","yae",(1,0,0))]:
    export(*entry)
