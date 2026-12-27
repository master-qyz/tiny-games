"""灵幻万界 头部生成器（Blender 5 / bpy）。
用法：python build_head.py <b-girl|a-girl|b-boy|a-boy> [--fast] [--bald] [--views front,side,...]
输入：chars/<id>.json（由 mkchars.py 从设定图归一而来） 输出：out/<id>/{head.blend,head.glb,mesh.npz,*.png}
几何全在 headgeo.py / hairgeo.py（纯 numpy），这里只负责：组网格、材质、反向外壳描边、正交渲染、导出。"""
import sys, os, json, math, time, numpy as np
R=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,R)
import headgeo as G
from headgeo import hexc, Mesh
import bpy, addon_utils
from mathutils import Vector
A=sys.argv[1:]; CID=A[0]; FAST='--fast' in A; BALD='--bald' in A; VIEWS=(A[A.index('--views')+1].split(',') if '--views' in A else ['front','side','q34','back','bald-side'])
OUT=f'{R}/out/{CID}'; os.makedirs(OUT,exist_ok=True); t0=time.time()
o=json.load(open(f'{R}/chars/{CID}.json')); col=o['col']; hd=G.Head(o); V,F,N,sh=hd.build(); K=hd.K
# ---------- 组网格 ----------
skin=Mesh(); skin.add(V,F,np.c_[np.tile(hexc(col['skin']),(len(V),1)),sh],N)
ears={}
for n,s in (('ear_l',1),('ear_r',-1)): e=hd.ear(s); ears[n]=(e[0],e[1]); skin.add(e[0],e[1],e[2],e[3])
hullskin=(np.vstack(skin.v),list(skin.f)); bl=G.blush(hd); 
bv,bf,bc,bn,bu=bl.arr(); skin.add(bv,bf,bc,bn)
feat=G.features(hd); film=G.eye_film(hd); G.eye_texture(o,f'{OUT}/eye.png')
parts={}   # 头发等
if not BALD:
    import hairgeo; parts={k:p for k,p in hairgeo.build(o,hd,OUT).items() if p['mesh'].v}
# ---------- Blender ----------
bpy.ops.wm.read_factory_settings(use_empty=True); addon_utils.enable('cycles'); sc=bpy.context.scene
sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=6 if FAST else 24; sc.cycles.use_denoising=False; sc.cycles.use_adaptive_sampling=False; sc.cycles.max_bounces=0; sc.cycles.transparent_max_bounces=48; sc.render.threads_mode='FIXED'; sc.render.threads=2
sc.view_settings.view_transform='Standard'; sc.view_settings.look='None'; sc.cycles.pixel_filter_type='BLACKMAN_HARRIS'; sc.cycles.filter_width=1.5
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(*[c**2.2 for c in (.925,.925,.935)],1)
lin=lambda c:np.where(np.asarray(c)<=.04045,np.asarray(c)/12.92,((np.asarray(c)+.055)/1.055)**2.4)
B=lambda v:np.c_[v[:,0],-v[:,2],1-v[:,1]]; LNODES=[]
def material(name,tint=None,tex=None,rim=.0,thr=.5,extras=None):
    """卡通材质：底色×顶点色×贴图；tint=暗部乘色(None=不受光)；顶点色 a<0.5 强制进暗部"""
    m=bpy.data.materials.new(name); m.use_nodes=True; m.use_backface_culling=False; n=m.node_tree.nodes; L=m.node_tree.links; n.clear()
    out=n.new('ShaderNodeOutputMaterial'); em=n.new('ShaderNodeEmission'); at=n.new('ShaderNodeVertexColor'); at.layer_name='Col'; c=at.outputs[0]
    def mixmul(a,b): x=n.new('ShaderNodeMix'); x.data_type='RGBA'; x.blend_type='MULTIPLY'; x.inputs[0].default_value=1; L.new(a,x.inputs[6]); (L.new(b,x.inputs[7]) if hasattr(b,'node') else setattr(x.inputs[7],'default_value',b)); return x.outputs[2]
    def math_(op,a,b): x=n.new('ShaderNodeMath'); x.operation=op; [L.new(v,x.inputs[i]) if hasattr(v,'node') else setattr(x.inputs[i],'default_value',v) for i,v in enumerate((a,b))]; return x.outputs[0]
    if tex: i=n.new('ShaderNodeTexImage'); i.image=bpy.data.images.load(tex); i.image.pack(); i.interpolation='Linear'; c=mixmul(i.outputs[0],c)
    if tint is not None:
        g=n.new('ShaderNodeNewGeometry'); lv=n.new('ShaderNodeCombineXYZ'); LNODES.append(lv); dt=n.new('ShaderNodeVectorMath'); dt.operation='DOT_PRODUCT'; L.new(g.outputs['Normal'],dt.inputs[0]); L.new(lv.outputs[0],dt.inputs[1])
        lit=math_('GREATER_THAN',dt.outputs['Value'],thr); lit=math_('MULTIPLY',lit,math_('GREATER_THAN',at.outputs[1],.5)); dk=mixmul(c,(*lin(tint),1)); x=n.new('ShaderNodeMix'); x.data_type='RGBA'; L.new(lit,x.inputs[0]); L.new(dk,x.inputs[6]); L.new(c,x.inputs[7]); base=c; c=x.outputs[2]
        if rim>0:
            dv=n.new('ShaderNodeVectorMath'); dv.operation='DOT_PRODUCT'; L.new(g.outputs['Normal'],dv.inputs[0]); L.new(g.outputs['Incoming'],dv.inputs[1]); r=math_('MULTIPLY',math_('LESS_THAN',dv.outputs['Value'],.34),lit); x=n.new('ShaderNodeMix'); x.data_type='RGBA'; x.blend_type='ADD'; L.new(math_('MULTIPLY',r,rim),x.inputs[0]); L.new(c,x.inputs[6]); x.inputs[7].default_value=(1,1,1,1); c=x.outputs[2]
    L.new(c,em.inputs[0]); L.new(em.outputs[0],out.inputs[0])
    for k,v in (extras or {}).items(): m[k]=v
    return m
def ink_mat(c):
    m=bpy.data.materials.new('INK_'+c); m.use_nodes=True; n=m.node_tree.nodes; L=m.node_tree.links; n.clear(); out=n.new('ShaderNodeOutputMaterial'); em=n.new('ShaderNodeEmission'); em.inputs[0].default_value=(*lin(hexc(c)),1); tr=n.new('ShaderNodeBsdfTransparent'); mx=n.new('ShaderNodeMixShader'); g=n.new('ShaderNodeNewGeometry'); L.new(g.outputs['Backfacing'],mx.inputs[0]); L.new(em.outputs[0],mx.inputs[1]); L.new(tr.outputs[0],mx.inputs[2]); L.new(mx.outputs[0],out.inputs[0]); return m
def add_mesh(name,m,mat,custom=True):
    v,f,c,nn,uv=m.arr(); me=bpy.data.meshes.new(name); me.from_pydata(B(v).tolist(),[],[q[::-1] for q in f]); me.update()
    a=me.color_attributes.new('Col','FLOAT_COLOR','POINT'); q=np.c_[lin(c[:,:3]),c[:,3]]; a.data.foreach_set('color',q.astype('f').ravel()); me.color_attributes.active_color=a
    if np.abs(uv).sum()>0:
        u=me.uv_layers.new(name='UVMap'); ix=np.zeros(len(me.loops),int); me.loops.foreach_get('vertex_index',ix); u.data.foreach_set('uv',uv[ix].astype('f').ravel())
    me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
    if custom and np.abs(nn).sum()>0:
        z=np.linalg.norm(nn,axis=1)<1e-6; nb=np.c_[nn[:,0],-nn[:,2],-nn[:,1]]; nb[z]=0; me.normals_split_custom_set_from_vertices(nb.tolist())
    me.materials.append(mat); ob=bpy.data.objects.new(name,me); sc.collection.objects.link(ob)
    if hasattr(m,'blink'): ob.shape_key_add(name='Basis'); k=ob.shape_key_add(name='blink'); k.data.foreach_set('co',B(m.blink).astype('f').ravel()); k.value=1 if '--blink' in A else 0
    return ob
def hull(name,v,f,wd,mat):
    v=np.asarray(v,float); key,ui,inv=np.unique(np.round(v,5),axis=0,return_index=True,return_inverse=True); inv=inv.ravel(); wd=np.broadcast_to(wd,(len(v),)); v=v[ui]; wd=np.bincount(inv,wd)/np.bincount(inv); f=[tuple(dict.fromkeys(int(inv[i]) for i in q)) for q in f]; f=[q for q in f if len(q)>2]
    if name=='HULL_skin': wd=np.where((v[:,1]>.86)&(v[:,1]<1.0)&(v[:,2]<-.435)&(v[:,2]>-.74),-.0012,wd)
    n=G.vnormals(v,f); u=v+n*wd[:,None]; me=bpy.data.meshes.new(name); me.from_pydata(B(u).tolist(),[],[tuple(q) for q in f]); me.materials.append(mat); ob=bpy.data.objects.new(name,me); sc.collection.objects.link(ob); return ob
tint=lambda a,b:tuple(float(x) for x in np.clip(hexc(b)/np.maximum(hexc(a),.02),0,1.2))
ts=tint(col['skin'],col['skin2']); OB={}
ex=lambda t,oc,ow:dict(shadowTint=[round(x,4) for x in t] if t else 'unlit',outline=oc or 'none',outlineWidthH=ow)
OB['skin']=add_mesh('head_skin',skin,material('skin',ts,None,0,-.15,ex(ts,col['line'],.0080)))
OB['face']=add_mesh('head_face',feat,material('face_ink',None,extras=ex(None,None,0)),False); OB['eyes']=add_mesh('head_eyes',film,material('eye',None,f'{OUT}/eye.png',extras=ex(None,None,0)),False)
HU=[hull('HULL_skin',*hullskin,.0080,ink_mat(col['line']))]; tri=dict(头=sum(len(f)-2 for f in F),耳=sum(len(f)-2 for f in ears['ear_l'][1])*2,腮红=bl.tris(),五官=feat.tris(),眼片=film.tris())
for k,p in parts.items():
    OB[k]=add_mesh(k,p['mesh'],material(p['mat'],p['tint'],p.get('tex'),p.get('rim',0),p.get('thr',.3),ex(p['tint'],p['ink'],p['w'])) if p['mat'] not in bpy.data.materials else bpy.data.materials[p['mat']]); v,f,_,_,_=p['mesh'].arr(); HU.append(hull('HULL_'+k,v,f,p['w']*np.concatenate(p['mesh'].h),ink_mat(p['ink']))); tri[k]=p['mesh'].tris()
tri['合计']=sum(tri.values()); tri['合计(不含长发饰品)']=tri['合计']-sum(v for k,v in tri.items() if k in('hair_long','acc'))
neckv=set(hd.idx[K:].ravel()); nk={f for f in F if all(i in neckv for i in f)}
objs={'head':(V,F),'neckfaces':(V,nk),**ears,**{k:p['mesh'].arr()[:2] for k,p in parts.items() if k!='acc'}}
if 'ahoge_from' in (parts.get('hair',{})): objs['hair']=(objs['hair'][0],objs['hair'][1][:parts['hair']['ahoge_from']])
np.savez_compressed(f'{OUT}/mesh.npz',objs=np.array(objs,dtype=object),extra=np.array(dict(jaw_edge=V[hd.idx[K-1,:hd.nf_+1]],tris=tri),dtype=object))
print('三角形',tri,'用时',round(time.time()-t0,1))
# ---------- 渲染 ----------
SCL=1.72; RES=700 if FAST else 1200; VW=dict(front=(0,0.0,.5),side=(90,-.42,.5),back=(180,0,.5),q34=(o['yaw34'],None,.5)); cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; cam.ortho_scale=SCL; co=bpy.data.objects.new('cam',cam); sc.collection.objects.link(co); sc.camera=co; sc.render.resolution_x=sc.render.resolution_y=RES
hairset=[ob for ob in sc.collection.objects if ob.name.startswith(('hair','acc','HULL_hair','HULL_acc'))]
def shot(view,path,bald=False):
    yaw=math.radians(VW[view][0]); r=Vector((math.cos(yaw),math.sin(yaw),0)); fw=Vector((-math.sin(yaw),math.cos(yaw),0)); c=r*(-0.42*0) ; cx={'front':0,'back':0,'side':.42,'q34':.42*math.sin(yaw)}[view]; c=r*cx+Vector((0,0,.53)); co.location=c-fw*6; co.rotation_euler=fw.to_track_quat('-Z','Y').to_euler(); cam.clip_end=20
    l=(r*-.42+Vector((0,0,1))*.52-fw*.74).normalized()
    for q in LNODES: q.inputs[0].default_value,q.inputs[1].default_value,q.inputs[2].default_value=l
    for ob in hairset: ob.hide_render=bald
    sc.render.filepath=path; t=time.time(); bpy.ops.render.render(write_still=True); print(view,round(time.time()-t,1),'s')
if '--norender' not in A:
    for v in VIEWS:
        b=v.startswith('bald-'); shot(v.replace('bald-',''),f'{OUT}/{v}.png',b)
json.dump(dict(scale=SCL,res=RES,cx=0,cz=.53),open(f'{OUT}/cam.json','w'))
if not FAST and not BALD:
    for ob in hairset: ob.hide_render=False
    bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/head.blend',compress=True)
    for ob in sc.collection.objects: ob.select_set(ob.name.split('.')[0] in [q.name.split('.')[0] for q in OB.values()] and ob.type=='MESH' and not ob.name.startswith('HULL'))
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/head.glb',export_format='GLB',use_selection=True,export_yup=True,export_apply=False,export_normals=True,export_tangents=False,export_vertex_color='ACTIVE',export_all_vertex_colors=False,export_extras=True,export_materials='EXPORT',export_cameras=False,export_lights=False,export_animations=False,export_morph=True,export_morph_normal=False)
    print('glb',os.path.getsize(f'{OUT}/head.glb')//1024,'KB')
