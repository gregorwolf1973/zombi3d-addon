# „crossbow animated“ von DJMaesen (Sketchfab, CC BY 4.0) → starres Waffenmodell. Aufruf: blender -b -P armbrust_bauen.py -- <armbrust.glb von Sketchfab> <Ziel.glb> <Vorschau-Anfang>
# Armbrust ohne Arme als starres Waffenmodell: +x Lauf, +y oben, +z rechts, Ursprung am Griff, Meter
import bpy, sys, math, mathutils
src, out, bild = sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
sc=bpy.context.scene; sc.frame_set(0)
dg=bpy.context.evaluated_depsgraph_get()
S=0.85/75.6; neu=[]
for o in list(sc.objects):
    if o.type!='MESH' or o.name.startswith('Icosphere') or o.name=='Object_7' or 'arms' in o.name: continue
    e=o.evaluated_get(dg); m=bpy.data.meshes.new_from_object(e,depsgraph=dg); m.transform(o.matrix_world)
    for v in m.vertices:
        x,y,z=v.co; v.co=((-y-5.0)*S, x*S, (z+4.0)*S)
    n=bpy.data.objects.new('ab_'+o.name,m); neu.append(n); print(o.name,len(m.vertices),[s.name for s in m.materials])
for o in list(sc.objects): bpy.data.objects.remove(o)
for n in neu: sc.collection.objects.link(n)
bpy.ops.object.select_all(action='SELECT'); bpy.context.view_layer.objects.active=neu[0]; bpy.ops.object.join()
w=bpy.context.view_layer.objects.active; w.name='armbrust'
mo=w.modifiers.new('d','DECIMATE'); mo.ratio=0.6; bpy.ops.object.modifier_apply(modifier=mo.name)
for i in bpy.data.images:
    if i.size[0]>512: i.scale(512,512); i.pack()
P=[v.co for v in w.data.vertices]; print('BOX',[(round(min(p[i] for p in P),3),round(max(p[i] for p in P),3)) for i in range(3)],len(w.data.polygons))
def leer(name,p):
    e=bpy.data.objects.new(name,None); sc.collection.objects.link(e); e.parent=w; e.location=p
mx=max(p.x for p in P)
leer('muendung',(mx,0,0.12)); leer('vorder',(0.28,0,0.02)); leer('griff',(0,0,0))
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_animations=False, export_image_format='JPEG', export_jpeg_quality=85, export_yup=True)
cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; cam.ortho_scale=1.1; c=bpy.data.objects.new('c',cam); sc.collection.objects.link(c); sc.camera=c
sc.render.engine='BLENDER_WORKBENCH'; sc.display.shading.color_type='TEXTURE'; sc.display.shading.light='STUDIO'
sc.render.film_transparent=False; sc.render.resolution_x, sc.render.resolution_y=700,420
mitte=mathutils.Vector((0.25,0,0.05))
for nm,dirv in (('seite',(0,-1,0.0)),('schraeg',(-0.6,-0.6,0.5)),('oben',(0,-0.01,1))):
    d=mathutils.Vector(dirv).normalized(); c.location=mitte+d*3; c.rotation_euler=(-d).to_track_quat('-Z','Y').to_euler()
    sc.render.filepath=f'{bild}_{nm}.png'; bpy.ops.render.render(write_still=True)
