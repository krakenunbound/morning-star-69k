"""Run in Blender background factory startup, from the project root."""
import bpy,zipfile,pathlib,numpy as np
root=pathlib.Path.cwd()
(root/'work').mkdir(exist_ok=True)
for name,number,ending,height in [
 ('guard','7271286 - part 2','Deathwatch.stl',2.25),
 ('rifle','7271286 - part 2','tactical_squad.stl',2.05),
 ('heavy','7271286 - part 2','Terminators.stl',2.25),
 ('boss','4378737','Nob.stl',2.6),
 ('boy','7345971','Boy_001.stl',2.05)]:
 bpy.ops.wm.read_factory_settings(use_empty=True)
 with zipfile.ZipFile(next((root/'source-assets'/'print-archives').glob('*'+number+'*.zip'))) as z:
  b=z.read(next(f for f in z.namelist() if f.endswith(ending)))
 if number.startswith('727'):
  # isolate one complete marine above the squad's shared plinth
  faces=np.frombuffer(b[84:],dtype='V50')
  v=np.ndarray((len(faces),3,3),'<f',b,96,(50,12,4))
  separate=abs(v[:,:,0]).max(1)<4.1 if name=='heavy' else v[:,:,0].max(1)<-12
  faces=faces[separate & (v[:,:,2].max(1)>1.22)]
  b=b[:80]+len(faces).to_bytes(4,'little')+faces.tobytes()
 path=root/'work'/(name+'.stl')
 path.write_bytes(b)
 bpy.ops.wm.stl_import(filepath=str(path))
 obj=bpy.context.object
 if len(obj.data.polygons)>50000:
  obj.data.remesh_voxel_size=obj.dimensions.z/155
  bpy.ops.object.voxel_remesh()
  m=obj.modifiers.new('Tabletop','DECIMATE')
  m.ratio=45000/len(obj.data.polygons)
  bpy.ops.object.modifier_apply(modifier=m.name)
 obj.data.validate()
 for face in obj.data.polygons: face.use_smooth=True
 lo,hi=np.array(obj.bound_box).min(0),np.array(obj.bound_box).max(0)
 off=(lo+hi)/2
 off[2]=lo[2]
 from mathutils import Matrix
 obj.data.transform(Matrix.Scale(float(height/(hi-lo)[2]),4)@Matrix.Translation(-off))
 assert abs(min(v.co.z for v in obj.data.vertices))<.001
 print(name,len(obj.data.polygons),lo,hi,flush=True)
 bpy.ops.export_scene.gltf(filepath=str(root/'public'/(name+'.glb')),export_format='GLB',export_materials='NONE')




