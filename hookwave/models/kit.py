"""建模小工具：GPT / Gemini 写的脚本都从这儿拿零件，出来的东西一个画风、一个规格。
单位米。建的时候 Z 朝上、脸朝 -Y；导出成 glb 以后 Y 朝上、脸（船头）朝 -Z，跟游戏代码里的人和船一样。脚底（船是水线）放在 z=0。
用法：
    from kit import *
    start()
    body = ball('Body', (0,0,.4), (.3,.25,.4), C.fur)
    hat  = ball('Hat', (0,0,1), (.2,.2,.1), C.white, parent=pivot('Head', (0,0,.9), body))
    done('dongci')          # 存 dongci.glb，再出一张四面预览 dongci.png
要能动的部位，都给它一个 pivot（转轴），名字用英文，游戏里照名字去转。
"""
import bpy, math, os, sys
from mathutils import Vector

class C:
    """调色盘，跟分镜对齐。要别的颜色直接写 '#rrggbb'"""
    red='#e5383b'; white='#fbf7ee'; navy='#1f2f5c'; black='#23252e'; yellow='#ffc93c'; orange='#f58a2b'; coral='#ff6f6b'; pink='#f76fa8'; teal='#2bb8a8'; sky='#58b9ea'
    skin='#f0a878'; tan='#c98a5a'; fur='#6b4630'; furlight='#c9a07a'; hair='#1f2a52'; wood='#b57a45'; darkwood='#7c4f2e'; rope='#e0c48a'; rock='#8a6a50'; stone='#a89a8c'; sand='#f3d9a4'; metal='#9aa4b2'; gold='#f2b632'; green='#5fae4b'; leaf='#3f8f4e'; fishsilver='#cfd9e6'

_m={}
def start():
    bpy.ops.wm.read_factory_settings(use_empty=True); _m.clear()
def mat(c, rough=.65, metal=0., glow=0.):
    k=(c,rough,metal,glow)
    if k in _m:return _m[k]
    m=bpy.data.materials.new('m_'+c.strip('#')+('_g' if glow else '')); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']
    f=lambda v:((v+.055)/1.055)**2.4 if v>.04045 else v/12.92
    rgb=[f(int(c[i:i+2],16)/255) for i in(1,3,5)]+[1]
    b.inputs['Base Color'].default_value=rgb; b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    if glow:b.inputs['Emission Color'].default_value=rgb; b.inputs['Emission Strength'].default_value=glow
    _m[k]=m; return m
def _fin(o,name,color,parent,smooth,bevel,rot,**kw):
    o.name=o.data.name=name; o.rotation_euler=[math.radians(a) for a in rot]
    o.data.materials.append(color if not isinstance(color,str) else mat(color,**kw))
    if bevel:
        b=o.modifiers.new('b','BEVEL'); b.width=bevel; b.segments=2; b.limit_method='ANGLE'
    if smooth:
        for p in o.data.polygons:p.use_smooth=True
    if parent:attach(o,parent)
    return o
def attach(o,parent):
    bpy.context.view_layer.update(); w=o.matrix_world.copy(); o.parent=parent; o.matrix_parent_inverse=parent.matrix_world.inverted(); o.matrix_world=w; return o
def pivot(name,at,parent=None):
    """转轴：空物体。把要一起动的都挂在它下头"""
    o=bpy.data.objects.new(name,None); o.location=at; o.empty_display_size=.05; bpy.context.scene.collection.objects.link(o)
    if parent:attach(o,parent)
    return o
def box(name,at,size,color,parent=None,rot=(0,0,0),bevel=.02,smooth=False,**kw):
    bpy.ops.mesh.primitive_cube_add(size=1,location=at); o=bpy.context.object; o.scale=size; bpy.ops.object.transform_apply(location=False,rotation=False,scale=True); return _fin(o,name,color,parent,smooth,min(bevel,min(size)*.45),rot,**kw)
def ball(name,at,radii,color,parent=None,rot=(0,0,0),seg=18,**kw):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg,ring_count=max(6,seg*2//3),radius=1,location=at); o=bpy.context.object; o.scale=(radii,)*3 if isinstance(radii,(int,float)) else radii; bpy.ops.object.transform_apply(location=False,rotation=False,scale=True); return _fin(o,name,color,parent,True,0,rot,**kw)
def tube(name,a,b,r0,r1=None,color=C.wood,parent=None,seg=12,cap=True,**kw):
    """从 a 到 b 一根圆棍，两头可以不一样粗"""
    a,b=Vector(a),Vector(b);d=b-a; bpy.ops.mesh.primitive_cone_add(vertices=seg,radius1=r0,radius2=r0 if r1 is None else r1,depth=d.length,location=(a+b)/2,end_fill_type='NGON' if cap else 'NOTHING'); o=bpy.context.object; o.rotation_mode='QUATERNION'; o.rotation_quaternion=d.to_track_quat('Z','Y'); bpy.ops.object.transform_apply(location=False,rotation=True,scale=False); o.rotation_mode='XYZ'; return _fin(o,name,color,parent,True,0,(0,0,0),**kw)
def ring(name,at,r,thick,color,parent=None,rot=(0,0,0),seg=24,**kw):
    bpy.ops.mesh.primitive_torus_add(location=at,major_radius=r,minor_radius=thick,major_segments=seg,minor_segments=8); return _fin(bpy.context.object,name,color,parent,True,0,rot,**kw)
def lathe(name,at,profile,color,parent=None,seg=20,rot=(0,0,0),**kw):
    """转盘：profile 是 [(半径,高), …]，从下往上"""
    v=[];f=[];n=len(profile)
    for i in range(seg):
        a=2*math.pi*i/seg; v+=[(r*math.cos(a),r*math.sin(a),z) for r,z in profile]
    for i in range(seg):
        for j in range(n-1):p,q=i*n+j,((i+1)%seg)*n+j; f.append((p,q,q+1,p+1))
    f+=[tuple(i*n for i in range(seg))[::-1]] if profile[0][0]>1e-4 else []; f+=[tuple(i*n+n-1 for i in range(seg))] if profile[-1][0]>1e-4 else []
    return mesh(name,v,f,color,at,parent,rot,True,**kw)
def path(name,pts,r,color,parent=None,seg=8,taper=None,closed=False,**kw):
    """沿着一串点走一根软管：绳子、鱼竿、胡须、尾巴。taper 给尾巴粗细比"""
    c=bpy.data.curves.new(name,'CURVE'); c.dimensions='3D'; c.bevel_depth=r; c.bevel_resolution=max(1,seg//4); c.resolution_u=4; c.use_fill_caps=True; s=c.splines.new('NURBS' if len(pts)>3 else 'POLY'); s.points.add(len(pts)-1)
    for i,p in enumerate(pts): s.points[i].co=(*p,1); s.points[i].radius=1 if taper is None else 1+(taper-1)*i/(len(pts)-1)
    if s.type=='NURBS':s.use_endpoint_u=not closed; s.order_u=min(4,len(pts))
    s.use_cyclic_u=closed; o=bpy.data.objects.new(name,c); bpy.context.scene.collection.objects.link(o); bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o; bpy.ops.object.convert(target='MESH'); return _fin(bpy.context.object,name,color,parent,True,0,(0,0,0),**kw)
def mesh(name,verts,faces,color,at=(0,0,0),parent=None,rot=(0,0,0),smooth=False,thick=0,bevel=0,**kw):
    """自己给点和面：旗子、船壳、鱼鳍、石头。thick 给薄片加厚"""
    d=bpy.data.meshes.new(name); d.from_pydata(verts,[],faces); d.validate(); o=bpy.data.objects.new(name,d); o.location=at; bpy.context.scene.collection.objects.link(o)
    import bmesh; b=bmesh.new(); b.from_mesh(d); bmesh.ops.recalc_face_normals(b,faces=b.faces); b.to_mesh(d); b.free()
    if thick:
        m=o.modifiers.new('t','SOLIDIFY'); m.thickness=thick; m.offset=0
    return _fin(o,name,color,parent,smooth,bevel,rot,**kw)
def mirror(o,name):
    """左右对称：照 X=0 翻一份，还挂在同一个爹下头"""
    n=o.copy(); n.data=o.data.copy(); n.name=n.data.name=name; bpy.context.scene.collection.objects.link(n); par=o.parent; bpy.context.view_layer.update(); w=o.matrix_world.copy(); n.parent=None
    from mathutils import Matrix; n.matrix_world=Matrix.Scale(-1,4,(1,0,0))@w; bpy.ops.object.select_all(action='DESELECT'); n.select_set(True); bpy.context.view_layer.objects.active=n; bpy.ops.object.transform_apply(location=False,rotation=True,scale=True); n.data.flip_normals()
    return attach(n,par) if par else n
def tris():
    g=bpy.context.evaluated_depsgraph_get(); return sum(sum(len(p.vertices)-2 for p in o.evaluated_get(g).data.polygons) for o in bpy.data.objects if o.type=='MESH')
def done(name,limit=8000,views=True):
    t=tris(); bpy.context.view_layer.update(); pts=[o.matrix_world@Vector(c) for o in bpy.data.objects if o.type=='MESH' for c in o.bound_box]; lo=Vector(map(min,zip(*pts))); hi=Vector(map(max,zip(*pts)))
    _turn(180)                                                     # 游戏里的规矩：脸朝 -Z
    bpy.ops.export_scene.gltf(filepath=os.path.abspath(name+'.glb'),export_format='GLB',export_apply=True,export_yup=True,export_animations=False,export_cameras=False,export_lights=False)
    _turn(180); print(f'[{name}] 面 {t}{"  超了，上限 "+str(limit) if t>limit else ""}  宽{hi.x-lo.x:.2f} 长{hi.y-lo.y:.2f} 高{hi.z-lo.z:.2f} 米  最低 z={lo.z:.2f}  材质 {len(_m)}  glb {os.path.getsize(name+".glb")//1024}KB'); print('转轴：',[o.name for o in bpy.data.objects if o.type=='EMPTY'])
    if views:_shots(name,lo,hi)
def _turn(a):
    from mathutils import Matrix; M=Matrix.Rotation(math.radians(a),4,'Z')
    for o in [o for o in bpy.data.objects if not o.parent]:o.matrix_world=M@o.matrix_world
    bpy.context.view_layer.update()
def _shots(name,lo,hi,px=460):
    s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.device='CPU'; s.cycles.samples=12; s.cycles.use_denoising=False; s.render.resolution_x=s.render.resolution_y=px; s.view_settings.view_transform='Standard'
    w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.55,.75,.9,1); w.node_tree.nodes['Background'].inputs[1].default_value=.9
    l=bpy.data.lights.new('sun','SUN'); l.energy=3; l.angle=.1; lo_=bpy.data.objects.new('sun',l); lo_.rotation_euler=(.7,.25,-.6); s.collection.objects.link(lo_)
    c=(lo+hi)/2; R=max(hi-lo)*.5*1.25; cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; cam.ortho_scale=R*2.3; co=bpy.data.objects.new('c',cam); s.collection.objects.link(co); s.camera=co; fs=[]
    for i,d in enumerate([(-.55,-1,.45),(0,-1,.05),(1,0,.05),(.5,1,.7)]):
        v=Vector(d).normalized(); co.location=c+v*R*8; co.rotation_euler=(-v).to_track_quat('-Z','Y').to_euler(); s.render.filepath=os.path.abspath(f'_{name}{i}.png'); bpy.ops.render.render(write_still=True); fs.append(s.render.filepath)
    import numpy as np; a=[]
    for f in fs:
        im=bpy.data.images.load(f); q=np.array(im.pixels[:]).reshape(px,px,4); a.append(q); os.remove(f)
    g=np.concatenate([np.concatenate(a[:2],1),np.concatenate(a[2:],1)][::-1],0); o=bpy.data.images.new('o',px*2,px*2); o.pixels=g.ravel(); o.filepath_raw=os.path.abspath(name+'.png'); o.file_format='PNG'; o.save(); print('预览：',name+'.png','（左上斜前，右上正面，左下侧面，右下斜后）')
