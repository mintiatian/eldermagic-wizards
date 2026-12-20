"""Blender: 魔術師名鑑のページ用に、骨つきのモデルと動きを GLB に書き出す（その場かぎりの道具）。
  blender.exe -b --python export_glb.py -- <出力フォルダ> char <名前> <FBX> [<BaseColor の画像>]
  blender.exe -b --python export_glb.py -- <出力フォルダ> anim <名前> <FBX>
"""
import sys
import bpy

args = sys.argv[sys.argv.index('--') + 1:]
out, kind, name, fbx = args[0], args[1], args[2], args[3]
tex = args[4] if len(args) > 4 else None

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=fbx, automatic_bone_orientation=False, ignore_leaf_bones=True)

if kind == 'char':
    meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    print('MESHES', [(m.name, len(m.data.polygons), [s.name for s in m.material_slots]) for m in meshes])
    if tex:
        img = bpy.data.images.load(tex)
        mat = bpy.data.materials.new('Body')
        mat.use_nodes = True
        bsdf = mat.node_tree.nodes['Principled BSDF']
        node = mat.node_tree.nodes.new('ShaderNodeTexImage')
        node.image = img
        mat.node_tree.links.new(node.outputs['Color'], bsdf.inputs['Base Color'])
        bsdf.inputs['Roughness'].default_value = 0.85
        bsdf.inputs['Metallic'].default_value = 0.0
        for m in meshes:
            m.data.materials.clear()
            m.data.materials.append(mat)
    bpy.ops.export_scene.gltf(filepath='%s/%s.glb' % (out, name), export_format='GLB', export_animations=False,
                              export_skins=True, export_image_format='JPEG', export_jpeg_quality=85,
                              export_yup=True, export_apply=False, export_morph=False)
else:
    for o in list(bpy.data.objects):
        if o.type == 'MESH':
            bpy.data.objects.remove(o, do_unlink=True)
    acts = list(bpy.data.actions)
    print('ACTIONS', [(a.name, tuple(a.frame_range)) for a in acts])
    for a in acts:
        a.name = name
    bpy.ops.export_scene.gltf(filepath='%s/%s.glb' % (out, name), export_format='GLB', export_animations=True,
                              export_skins=True, export_yup=True, export_force_sampling=True,
                              export_optimize_animation_size=True, export_animation_mode='ACTIONS',
                              export_frame_step=2, export_def_bones=False)
print('DONE', kind, name)
