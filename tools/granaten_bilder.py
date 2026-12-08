# Inventarbilder granate.webp und molotow.webp (selbst gebaut). Aufruf: blender -b -P granaten_bilder.py -- <Zielordner>
import bpy, sys, math, mathutils
ziel = sys.argv[sys.argv.index('--')+1]
def start():
    bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
    cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; cam.ortho_scale=0.26; c=bpy.data.objects.new('c',cam); sc.collection.objects.link(c); sc.camera=c
    d=mathutils.Vector((-0.2,-1,0.25)).normalized(); c.location=mathutils.Vector((0,0,0.01))+d*2; c.rotation_euler=(-d).to_track_quat('-Z','Y').to_euler()
    sc.render.engine='BLENDER_WORKBENCH'; sc.display.shading.light='STUDIO'; sc.display.shading.color_type='MATERIAL'; sc.render.film_transparent=True
    sc.render.resolution_x=sc.render.resolution_y=128; sc.render.image_settings.file_format='WEBP'; sc.render.image_settings.color_mode='RGBA'; sc.view_settings.view_transform='Standard'
    return sc
def teil(op, f, **kw):
    op(**kw); o=bpy.context.object; m=bpy.data.materials.new('m'); m.diffuse_color=(*f,1); o.data.materials.append(m); return o
Z=bpy.ops.mesh.primitive_cylinder_add; K=bpy.ops.mesh.primitive_uv_sphere_add
sc=start()
teil(K,(0.1,0.16,0.06),radius=0.065,location=(0,0,-0.015)).scale=(1,1,1.15)
teil(Z,(0.35,0.36,0.34),radius=0.025,depth=0.035,location=(0,0,0.07))
teil(bpy.ops.mesh.primitive_cube_add,(0.45,0.46,0.44),size=1,location=(0.034,0,0.04)).scale=(0.012,0.02,0.09)
teil(bpy.ops.mesh.primitive_torus_add,(0.7,0.6,0.25),major_radius=0.022,minor_radius=0.004,location=(-0.035,0,0.092),rotation=(math.pi/2,0,0))
sc.render.filepath=ziel+'/granate.webp'; bpy.ops.render.render(write_still=True)
sc=start()
teil(Z,(0.08,0.3,0.12),radius=0.045,depth=0.13,location=(0,0,-0.045))
teil(Z,(0.08,0.3,0.12),radius=0.018,depth=0.06,location=(0,0,0.045))
teil(Z,(0.8,0.75,0.6),radius=0.022,depth=0.025,location=(0,0,0.08))
teil(K,(1.0,0.35,0.02),radius=0.022,location=(0.004,0,0.108)).scale=(1,1,1.5)
teil(Z,(0.8,0.7,0.5),radius=0.046,depth=0.05,location=(0,0,-0.05))
sc.render.filepath=ziel+'/molotow.webp'; bpy.ops.render.render(write_still=True)
