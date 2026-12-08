# Inventarbilder armbrust.webp und mun_armbrust.webp. Aufruf: blender -b -P armbrust_bilder.py -- <client/modelle/armbrust.glb> <Zielordner>
import bpy, sys, math, mathutils
src, ziel = sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; c=bpy.data.objects.new('c',cam); sc.collection.objects.link(c); sc.camera=c
sc.render.engine='BLENDER_WORKBENCH'; sc.display.shading.light='STUDIO'; sc.render.film_transparent=True
sc.render.resolution_x=sc.render.resolution_y=128; sc.render.image_settings.file_format='WEBP'; sc.render.image_settings.color_mode='RGBA'; sc.view_settings.view_transform='Standard'
def blick(d, mitte, breite):
    d=mathutils.Vector(d).normalized(); c.location=mitte+d*3; c.rotation_euler=(-d).to_track_quat('-Z','Y').to_euler(); cam.ortho_scale=breite
bpy.ops.import_scene.gltf(filepath=src); sc.display.shading.color_type='TEXTURE'
blick((-0.45,-0.6,0.65), mathutils.Vector((0.12,0,0.05)), 0.95); sc.render.filepath=ziel+'/armbrust.webp'; bpy.ops.render.render(write_still=True)
for o in list(sc.objects):
    if o!=c: bpy.data.objects.remove(o)
def mat(f):
    m=bpy.data.materials.new('m'); m.diffuse_color=(*f,1); return m
def teil(op, m, **kw):
    op(**kw); o=bpy.context.object; o.data.materials.append(m); return o
sc.display.shading.color_type='MATERIAL'
holz=mat((0.35,0.2,0.09)); stahl=mat((0.55,0.57,0.6)); feder=mat((0.5,0.08,0.06))
for dz in (-0.07,0.0,0.07):
    r=(0,math.pi/2,0)
    teil(bpy.ops.mesh.primitive_cylinder_add,holz,radius=0.012,depth=0.38,rotation=r,location=(0,0,dz))
    teil(bpy.ops.mesh.primitive_cone_add,stahl,radius1=0.028,depth=0.08,rotation=r,location=(0.23,0,dz))
    teil(bpy.ops.mesh.primitive_cube_add,feder,size=1,location=(-0.16,0,dz)).scale=(0.08,0.004,0.05)
blick((0,-1,0), mathutils.Vector((0.04,0,0)), 0.52)
for o in list(sc.objects):
    if o!=c: pass
c.rotation_euler.rotate_axis('Z', -math.radians(35)); cam.ortho_scale=0.5
sc.render.filepath=ziel+'/mun_armbrust.webp'; bpy.ops.render.render(write_still=True)
