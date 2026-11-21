import json, os, subprocess, tempfile
from pathlib import Path

BLENDER_SCRIPT = r'''import bpy, json, sys, math
from mathutils import Vector
args=json.loads(sys.argv[sys.argv.index('--')+1])
for obj in list(bpy.data.objects): bpy.data.objects.remove(obj, do_unlink=True)
for item in args['components']:
    shape=item['shape']; name=item['name']; c=item['center_mm']; s=item['size_mm']
    if shape=='ellipsoid': bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=20, location=c); obj=bpy.context.object; obj.scale=(max(.5,s[0]/2),max(.5,s[1]/2),max(.5,s[2]/2))
    elif shape=='box': bpy.ops.mesh.primitive_cube_add(size=1, location=c); obj=bpy.context.object; obj.dimensions=tuple(max(.5,v) for v in s)
    elif shape=='cylinder': bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=max(.5,s[0]/2), depth=max(.5,s[2]), location=c); obj=bpy.context.object; obj.scale.y=max(.1,s[1]/max(s[0],.001))
    elif shape=='cone': bpy.ops.mesh.primitive_cone_add(vertices=48, radius1=max(.5,s[0]/2), radius2=max(.2,s[1]/2), depth=max(.5,s[2]), location=c); obj=bpy.context.object
    elif shape=='torus': bpy.ops.mesh.primitive_torus_add(major_radius=max(.5,s[0]/2), minor_radius=max(.3,s[1]/4), major_segments=48, minor_segments=12, location=c); obj=bpy.context.object
    obj.name=name
    mat=bpy.data.materials.new(name+'_material'); rgb=item.get('color_hex','#8b9bb4').lstrip('#'); mat.diffuse_color=tuple(int(rgb[i:i+2],16)/255 for i in (0,2,4))+(1,); obj.data.materials.append(mat)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
# manter componentes separados para que GLB permita selecionar e colorir cada parte
bpy.ops.object.select_all(action='DESELECT')
for obj in [o for o in bpy.context.scene.objects if o.type=='MESH']:
    bpy.ops.object.select_all(action='DESELECT'); obj.select_set(True); bpy.context.view_layer.objects.active=obj
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.mesh.quads_convert_to_tris(quad_method='BEAUTY', ngon_method='BEAUTY'); bpy.ops.object.mode_set(mode='OBJECT')
# alinhar o conjunto pela menor coordenada Z sem juntar as peças
meshes=[o for o in bpy.context.scene.objects if o.type=='MESH']
if not meshes: raise RuntimeError('Nenhuma peça de malha foi criada.')
allpts=[obj.matrix_world @ Vector(corner) for obj in meshes for corner in obj.bound_box]
minz=min(p.z for p in allpts)
for obj in meshes: obj.location.z-=minz
bpy.ops.object.select_all(action='DESELECT')
for obj in meshes: obj.select_set(True)
bpy.context.view_layer.objects.active=meshes[0]
if args['format']=='stl': bpy.ops.wm.stl_export(filepath=args['output'], export_selected_objects=True)
else: bpy.ops.export_scene.gltf(filepath=args['output'], export_format='GLB', use_selection=True)
'''

def build_model(plan: dict, output_dir: Path, blender_bin: str, fmt: str='stl') -> Path:
    output_dir.mkdir(parents=True, exist_ok=True)
    suffix = '.stl' if fmt == 'stl' else '.glb'
    out = output_dir / (''.join(c if c.isalnum() or c in '-_' else '_' for c in plan.get('title','modelo'))[:48] + suffix)
    with tempfile.NamedTemporaryFile('w', suffix='.py', encoding='utf-8', delete=False) as f:
        f.write(BLENDER_SCRIPT); script=Path(f.name)
    payload={'components':plan['components'], 'output':str(out), 'format':fmt}
    try:
        p=subprocess.run([blender_bin,'-b','--python',str(script),'--',json.dumps(payload)],capture_output=True,text=True,timeout=240)
        if p.returncode != 0 or not out.exists() or out.stat().st_size < 84:
            raise RuntimeError('Blender não conseguiu gerar a malha: '+(p.stderr[-1800:] or p.stdout[-1800:]))
        return out
    finally: script.unlink(missing_ok=True)
