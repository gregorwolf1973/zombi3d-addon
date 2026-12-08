# Texturen der Ego-Fäuste verkleinern (vor tools/faust_bauen.py): blender -b -P faust_bilder.py -- <entpackter Ordner>/textures <Zielordner>
import bpy, sys
src, dst = sys.argv[sys.argv.index('--')+1:]
for n, z, px in (('Arms_diffuse.png','arme_farbe.jpg',1024), ('Arms_normal.png','arme_normal.jpg',512)):
    i = bpy.data.images.load(f'{src}/{n}'); i.scale(px, px)
    s = bpy.context.scene.render.image_settings; s.file_format = 'JPEG'; s.quality = 88
    bpy.context.scene.view_settings.view_transform = 'Standard'
    i.filepath_raw = f'{dst}/{z}'; i.file_format = 'JPEG'; i.save()
