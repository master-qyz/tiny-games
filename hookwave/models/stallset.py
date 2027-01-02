"""Seaside grill • all lengths in metres, Z up, counters face -Y."""
from kit import *
import kit, random
from math import sin, cos, pi, tau
from functools import partial
from mathutils import Matrix

start()
# Make the contact sheet large enough for the place setting.
kit._shots = partial(kit._shots, px=1200)
honey='#dd893d'
oak='#bb602b'
caramel='#9d4823'
walnut='#71351f'
maple='#ffb550'
brass=mat('#ffb135',.38,.32)
iron=mat('#303549',.45,.42)
slate=mat('#525e73',.42,.45)
edge=mat('#8a9caf',.34,.55)
coal='#161827'
cream='#fff0cc'
sea='#129994'
tomato='#e73135'
roots=[]
def prop(name):
    p=pivot(name,(0,0,0))
    roots.append(p)
    return p

def block(n,p,s,c,par,b=.008,rot=(0,0,0)):
    o=box(n,p,s,c,par,bevel=b,rot=rot)
    if b: o.modifiers['b'].segments=1
    return o

def cyl(n,xyz,r,h,c,par,seg=12,axis=(0,0,1),r2=None):
    d=Vector(axis).normalized()*h/2
    o=tube(n,Vector(xyz)-d,Vector(xyz)+d,r,r2,c,par,seg)
    for f in o.data.polygons: f.use_smooth=len(f.vertices)==4
    return o

def paint(o,colors,indices):
    # Attach a palette to one continuous surface, e.g. the checked linen.
    for c in colors:
        o.data.materials.append(mat(c) if isinstance(c,str) else c)
    for f,i in zip(o.data.polygons,indices): f.material_index=i
    return o

def spun(n,at,profile,palette,bands,par,seg=16,rot=(0,0,0)):
    o=lathe(n,at,profile,palette[0],par,seg=seg,rot=rot)
    paint(o,palette[1:],bands*seg+[bands[0],bands[-1]])
    for f in o.data.polygons:
        if len(f.vertices)>4 or abs(f.normal.z)>.985: f.use_smooth=False
    return o

def sections(n,rings,c,par,at=(0,0,0),rot=(0,0,0),smooth=False):
    m=len(rings[0])
    f=[(i*m+j,i*m+(j+1)%m,(i+1)*m+(j+1)%m,(i+1)*m+j)
       for i in range(len(rings)-1) for j in range(m)]
    f.extend([tuple(range(m))[::-1],tuple(range((len(rings)-1)*m,len(rings)*m))])
    return mesh(n,sum(rings,[]),f,c,at,par,rot,smooth)

def post(n,levels,c,par):
    # levels are (centre x, centre y, z, width, depth, clipped corner)
    def loop(x,y,z,w,d,b):
        a=w/2; h=d/2
        return [(x+i,y+j,z) for i,j in
                [(-a+b,-h),(a-b,-h),(a,-h+b),(a,h-b),(a-b,h),(-a+b,h),(-a,h-b),(-a,-h+b)]]
    return sections(n,[loop(*s) for s in levels],c,par)

# Tavern stool
st=prop('Stool')
spun('Seat',(0,0,0),[(.159,.329),(.169,.341),(.169,.353),(.202,.353),(.215,.366),(.215,.406),(.2,.419)],
     [walnut,oak,honey],[0,0,0,1,1,2],st,20)
for i in (-1,1):
    for j in (-1,1):
        post('Stool leg',[(i*.126,j*.126,0,.071,.071,.01),(i*.126,j*.126,.026,.077,.077,.01),
             (i*.088,j*.088,.35,.087,.087,.012)],oak,st)
        cyl('Seat plug',(i*.084,j*.084,.41875),.012,.0025,caramel,st,8)
    cyl('Foot rail',(0,i*.114,.13),.018,.23,honey,st,8,(1,0,0))
    cyl('Foot rail',(i*.114,0,.153),.018,.23,honey,st,8,(0,1,0))

# A heavy square table with a cotton runner.
ta=prop('Table')
for i in (-1,1):
    for j in (-1,1):
        x,y=.348*i,.348*j
        post('Tapered oak',[(x,y,0,.088,.088,.009),(x,y,.566,.116,.116,.012),(x,y,.652,.116,.116,.012)],oak,ta)
        block('Foot cap',(x,y,.04),(.102,.102,.08),caramel,ta,0)
        block('Shoulder',(x,y,.536),(.134,.134,.056),honey,ta,0)
        cyl('Joinery pin',(x,j*.407,.595),.016,.006,brass,ta,8,(0,1,0))
    for k in range(2):
        block('Apron',[(0,i*.34,.601),(i*.34,0,.601)][k],[(.693,.073,.104),(.073,.693,.104)][k],caramel,ta,0)
block('Slab',(0,0,.673),(.9,.88,.058),oak,ta,.017)
for i in range(5):
    block('Plank',((i-2)*.18,0,.70),(.179,.878,.039),honey,ta,.006)
# Drape the gingham over the rounded front and back edges. A thicker woven
# stripe at each end and a cream selvedge keep its silhouette clean at distance.
v=[]; f=[]; idx=[]
xs=[-.309,-.297]+[-.297+i*.099 for i in range(1,7)]+[.309]
rows=[(-.446,.5),(-.445,.519),(-.444,.609),(-.443,.704),(-.44,.716),(-.433,.72)]
rows += [(i*.095,.72) for i in range(-4,5)]
rows += [(-y,z) for y,z in rows[:6][::-1]]
for j,(y,z) in enumerate(rows):
    for i,x in enumerate(xs):
        a=max(0,.704-z)
        v.append((x+.055,y*(1+.043*a*cos(29*x)),z-.045*a*cos(26*x)))
        if i and j:
            k=len(v)-1
            f.append((k-10,k-9,k,k-1))
            check=[0,1,2,3,3,3,4,5,6,7,8,9,10,11,12,12,12,13,14,15][j-1]
            idx.append(0 if i in (1,8) or j in (1,20) else (i%2+check%2))
# Turn the two hems under the fabric so they rest on the wooden top.
for side in (0,8):
    for j in range(5,16):
        k=9*j+side
        x,y,z=v[k]
        v.append((x,y,.7194))
        if j>5:
            f.append((k-9,k,len(v)-1,len(v)-2))
            idx.append(0)
cloth=mesh('Gingham',v,f,C.white,parent=ta)
paint(cloth,['#ff7777',tomato],idx)
cloth.data.materials[0].use_backface_culling=False

# Menu easel. Both pairs of feet go down to the pavement.
bd=prop('Board')
for i in (-1,1):
    for j in (-1,1):
        x=i*.307
        post('Easel stile',[(x,.227*j,0,.072,.07,.009),(x,.036*j,.977,.072,.07,.009),
             (x,.033*j,1,.06,.058,.008)],honey if j<0 else oak,bd)
    cyl('Pivot boss',(i*.352,0,.899),.045,.032,caramel,bd,12,(1,0,0))
    cyl('Hinge pin',(i*.368,0,.899),.025,.019,brass,bd,10,(1,0,0))
    block('Folding brace',(i*.306,0,.335),(.039,.332,.041),caramel,bd,0)
    for j in (-1,1):
        cyl('Brace pin',(i*.345,j*.159,.335),.014,.012,brass,bd,8,(1,0,0))
tilt=-11.1
def face_y(z):return -.227+.196*z
block('Blank slate',(0,face_y(.608),.608),(.574,.044,.67),'#173137',bd,.006,(tilt,0,0))
for z in (.251,.945):
    block('Easel rail',(0,face_y(z),z),(.593,.069,.086),oak,bd,.01,(tilt,0,0))
    for i in (-1,1):
        cyl('Fastener',(i*.304,face_y(z)-.035,z),.016,.01,brass,bd,8,(0,-.98,.194))
block('Chalk ledge',(0,-.234,.247),(.736,.142,.047),honey,bd,.012)
block('Rear rung',(0,.167,.305),(.593,.052,.057),oak,bd,0)

# Wood ice chest, its corner uprights and a recessed, ice-filled well.
fr=prop('Freezer')
for i in (-1,1):
    for j in (-1,1):
        block('Chest skid',(i*.982,j*.29,.057),(.173,.152,.114),walnut,fr,.015)
        block('Ivory corner',(i*1.012,j*.321,.427),(.129,.122,.654),cream,fr,.012)
        for z in (.203,.626):
            cyl('Carriage bolt',(i*1.012,j*.385,z),.022,.015,brass,fr,8,(0,1,0))
    block('Plank backing',(0,i*.324,.428),(2.013,.065,.65),'#106873',fr,0)
    for k in range(10):
        block('Sea green plank',((k-4.5)*.19,i*.354,.426),(.189,.048,.563),
              [sea,'#18b4a6'][k%3==1],fr,.009)
    block('End panel',(i*1.015,0,.421),(.102,.591,.636),sea,fr,.012)
    for j in (-1,1):
        block('Handle mount',(i*1.079,.139*j,.482),(.036,.058,.117),brass,fr,0)
    block('End grip',(i*1.08,0,.459),(.04,.298,.056),walnut,fr,.009)
    for z,h,c in ((.119,.082,cream),(.704,.075,cream),(.765,.07,honey)):
        block('Long rail',(0,i*.351,z),(2.2,.098,h),c,fr,.011)
        block('Cross rail',(i*1.051,0,z),(.098,.608,h),c,fr,0)
block('Lining',(0,0,.402),(2.046,.638,.586),'#94e9ef',fr,0)
block('Packed snow',(0,0,.705),(2.014,.611,.046),'#7acde6',fr,0)
rng=random.Random(807)
# Individual tilted chunks with a broad top facet and cut sides.
ice=['#e2fcff','#8ee3fa','#b0f2ff','#f7ffff','#99d9ff']
for i in range(14):
    for j in range(5):
        x=(i-6.5)*.142+rng.uniform(-.015,.015)
        y=(j-2)*.115+rng.uniform(-.014,.014)
        a=rng.uniform(0,pi)
        w=rng.uniform(.08,.105)
        d=rng.uniform(.076,.096)
        z=rng.uniform(.748,.78) if j in (0,4) else rng.uniform(.751,.762)
        slope=rng.uniform(-.014,.014)
        outline=[(w*cos(a+k*tau/4),d*sin(a+k*tau/4)) for k in range(4)]
        sections('Crushed ice',[[(u,t,.704) for u,t in outline],
            [(u*.81,t*.81,z+u*3*slope+t*.12) for u,t in outline]],rng.choice(ice),fr,(x,y,0))
for i in range(5):
    pivot('Slot'+str(i+1),((i-2)*.398,0,.755),fr)

# Cane creel. The undulating weavers pass alternately inside and outside
# the upright stakes. The darker core also gives the empty basket an inside.
fb=prop('FishBasket')
spun('Basket liner',(0,0,0),[(.13,0),(.146,.019),(.172,.226),(.155,.228),(.127,.032)],
     [caramel,oak],[0,0,0,1],fb,16)
for i in range(12):
    a=i*tau/12
    block('Split cane',(.162*cos(a),.162*sin(a),.127),(.008,.025,.208),maple,fb,0,
          (0,7.1,i*30))
for i in range(5):
    z=.048+i*.039
    r=.15+(z-.02)*.125
    weave=[]
    for h,rr in [(-.019,.001),(0,.006),(.019,.001)]:
        weave.append([((r+rr+.011*cos(j*pi/2+i*pi))*cos(j*tau/24),
                       (r+rr+.011*cos(j*pi/2+i*pi))*sin(j*tau/24),z+h) for j in range(24)])
    mesh('Willow weave',sum(weave,[]),
         [(k*24+j,k*24+(j+1)%24,(k+1)*24+(j+1)%24,(k+1)*24+j) for j in range(24) for k in range(2)],
         [honey,'#fda949'][i%2],parent=fb,smooth=True)
rim=spun('Bentwood rim',(0,0,0),[(.173,.212),(.19,.22),(.19,.241),(.18,.25),(.16,.25),(.152,.24),(.152,.218)],
     [honey,maple,oak],[2,0,1,1,0,2],fb,20)
# Leave the inner opening of the moulding uncapped.
def open_ends(o):
    import bmesh
    bm=bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.delete(bm,geom=[f for f in bm.faces if len(f.verts)>5],context='FACES')
    bm.to_mesh(o.data); bm.free()
open_ends(rim)
cyl('Basket foot',(0,0,.02),.153,.031,honey,fb,16)

# Cast-iron range.
sv=prop('Stove')
for i in (-1,1):
    for j in (-1,1):
        post('Flared foot',[(i*.622,j*.293,0,.166,.142,.026),(i*.619,j*.288,.048,.161,.142,.022),
                            (i*.566,j*.24,.185,.105,.11,.018)],iron,sv)
block('Oven',(0,0,.407),(1.394,.71,.539),iron,sv,.072)
block('Base rim',(0,0,.166),(1.448,.764,.084),slate,sv,.025)
block('Copper piping',(0,0,.633),(1.423,.735,.038),brass,sv,.012)
block('Hob',(0,0,.691),(1.5,.818,.091),slate,sv,.03)
for i in (-1,1):
    block('Side escutcheon',(i*.698,0,.417),(.022,.45,.272),slate,sv,0)
    for j in (-1,0,1):
        block('Air vent',(i*.71,0,.415+j*.064),(.012,.33,.029),coal,sv,0)
# Recessed round-shouldered firebox door with hinge and a brass latch.
def arch(n,y,z,w,h,depth,c):
    outline=[(-w*.5,0),(w*.5,0),(w*.5,h-.093)]
    outline += [(w*.5*cos(i*pi/10),h-.093+.093*sin(i*pi/10)) for i in range(1,11)]
    return sections(n,[[(x,q,z+t) for x,t in outline] for q in (y,y-depth)],c,sv)
arch('Oven door surround',-.346,.218,.697,.38,.055,edge)
arch('Door',-.397,.241,.641,.333,.035,iron)
for i in (-1,0,1):
    block('Damper',(i*.114,-.434,.319),(.073,.013,.086),coal,sv,0)
for i in (-1,1):
    cyl('Hinge',(-.34,-.419,.389+i*.093),.027,.082,slate,sv,8)
    cyl('Pull support',(i*.185,-.459,.454),.024,.082,brass,sv,8,(0,1,0))
cyl('Oven pull',(0,-.5,.454),.032,.43,brass,sv,10,(1,0,0))
for i in (-1,1):
    cyl('Regulator seat',(i*.507,-.355,.434),.094,.054,coal,sv,14,(0,1,0))
    cyl('Burner dial',(i*.507,-.392,.434),.069,.063,brass,sv,12,(0,1,0))
    block('Dial grip',(i*.507,-.426,.434),(.038,.025,.113),walnut,sv,.008,(0,i*32,0))

fire=pivot('Fire',(0,0,.749),sv)
for x in (-.473,0,.473):
    spun('Gas burner',(x,0,0),[(.202,.732),(.202,.754),(.182,.768),(.124,.768),(.113,.756)],
        [coal,iron,edge],[0,1,2,0],sv,16)
    for i in range(4):
        a=i*tau/4
        block('Trivet',(x+.172*cos(a),.172*sin(a),.773),(.102,.042,.054),iron,sv,0,(0,0,i*90))
    # Low bed of blue gas with curled tongues surrounding a hot core.
    blue=mat('#1355ff',glow=1.5)
    cyan=mat('#00bdff',glow=1.45)
    hot=mat('#53faff',glow=1.25)
    spun('Gas halo',(x,0,0),[(.107,.755),(.131,.781),(.107,.818),(.05,.825)],
         [blue,cyan],[0,0,1],fire,12)
    for i in range(5):
        a=tau*i/5+.26
        scale=[.94,.7,.9,1.13,.84][i]
        plume=sections('Gas tongue',[[((r*cos(j*tau/6)+dx),r*sin(j*tau/6),.779+z*scale) for j in range(6)]
            for r,dx,z in ((.047,0,0),(.05,.013,.048),(.029,.008,.088),(.003,.043,.151))],
            blue,fire,(x+.092*cos(a),.092*sin(a),0),(0,0,math.degrees(a)+45),True)
        paint(plume,[cyan],[0]*6+[1]*12+[0,1])
    sections('Pilot light',[[(r*cos(j*tau/9)+dx,r*sin(j*tau/9),z) for j in range(9)]
            for r,dx,z in ((.058,0,.788),(.079,-.011,.844),(.054,.014,.9),(.024,.017,.948),(.002,-.015,.992))],
            hot,fire,(x,0,0),smooth=True)

# Round paper lantern. The amber rings are part of the paper profile.
ln=prop('Lantern')
profile=[(.089,.053),(.114,.073)]
bands=[1]
for i in range(-2,3):
    h=i*.053
    r=.175*math.sqrt(1-(h/.18)**2)
    profile += [(r-.003,.21+h-.003),(r,.21+h+.003)]
    bands.extend([0,1])
profile.extend([(.114,.347),(.089,.367)])
bands.extend([0,1])
spun('Rice paper',(0,0,0),profile,[mat('#ffac19',glow=1.12),mat('#ff7512',glow=.42),mat('#ffc234',glow=1.18)],[2 if i in (5,7) else j for i,j in enumerate(bands)],ln,16)
for z in (.046,.374):
    spun('Lacquer cap',(0,0,z),[(.088,-.024),(.105,-.017),(.105,.009),(.103,.017),(.085,.023)],
         [iron,brass],[0,0,1,0],ln,12)
cyl('Base stud',(0,0,.013),.05,.026,brass,ln)
path('Hanger',[(-.068,0,.39),(-.067,0,.441),(0,0,.472),(.067,0,.441),(.068,0,.39)],.009,brass,ln,seg=4)
cyl('Cord',(0,0,.526),.013,.137,C.rope,ln,8)
cyl('Binding',(0,0,.473),.023,.041,tomato,ln,10)

def lemon(p,loc,r,rot,both=False):
    # A fine pale pith and eight individually separated segments.
    profile=[(r*.9,-.0042),(r,-.004),(r,.004),(r*.9,.0042)]
    spun('Lemon wheel',loc,profile,['#ffbf08','#fff6ae'],[1,0,1],p,16,rot)
    verts=[]; faces=[]
    for sign in ((1,-1) if both else (1,)):
        for i in range(8):
            a=tau*i/8
            k=len(verts)
            verts.extend([(r*q*cos(a+t),r*q*sin(a+t),sign*.0045)
                         for q,t in ((.1,pi/8),(.8,.069),(.847,pi/8),(.8,pi/4-.069))])
            faces.append(tuple(range(k,k+4))[::sign])
    mesh('Juicy pulp',verts,faces,'#ffcc00',loc,p,rot,thick=.0008)

pl=prop('Plate')
spun('Porcelain',(0,0,0),[(.089,0),(.095,.002),(.098,.006),(.146,.021),(.15,.026),
    (.149,.03),(.143,.031),(.138,.03),(.133,.029),(.101,.014),(.092,.012)],
    [mat(C.white,.27),sea],[0,0,0,0,0,0,1,0,0,0],pl,28)
food=pivot('Food',(0,0,.012),pl)
# Whole grilled sea bream, belly towards the diner.
outline=[(-.119,.006,.006,.037),(-.097,.029,.021,.039),(-.069,.041,.03,.042),
         (-.022,.048,.032,.044),(.022,.039,.028,.04),(.06,.018,.013,.034),(.077,.011,.009,.034)]
body=sections('Grilled bream',[[(x,.009+w*cos(j*tau/12),z+h*sin(j*tau/12)) for j in range(12)]
            for x,w,h,z in outline],honey,food,smooth=True)
paint(body,[maple,caramel,oak],([2,2,3,0,1,1,1,1,0,3,2,2]*6)+[0,0])
def fin(name,points,c):
    o=mesh(name,points,[tuple(range(len(points)))],c,parent=food,thick=.005)
    return o
fin('Forked tail',[(.062,.008,.035),(.083,.026,.039),(.116,.05,.047),(.106,.012,.042),
                  (.122,-.021,.047),(.09,-.012,.037),(.064,.002,.034)],caramel)
fin('Back fin',[(-.067,.037,.037),(-.012,.077,.043),(.037,.065,.043),(.017,.04,.04)],oak)
fin('Side fin',[(-.066,-.025,.045),(-.03,-.053,.037),(-.049,-.02,.055)],caramel)
ball('Golden eye',(-.092,.013,.06),(.012,.012,.006),C.yellow,food,seg=8)
ball('Eye',(-.093,.013,.063),(.0075,.0075,.005),coal,food,seg=8)
ball('Catchlight',(-.096,.012,.067),.002,C.white,food,seg=6)
# Three slashes following the grilled surface.
bpy.context.view_layer.update()
for x in (-.045,-.014,.016):
    verts=[]
    for j in range(6):
        a=.87+j*.32
        for k in (-1,1):
            u=x+.012*cos(a)+k*.004*sin((j+.5)*pi/6)
            for left,right in zip(outline,outline[1:]):
                if left[0]<=u<=right[0]:
                    t=(u-left[0])/(right[0]-left[0])
                    w,h,z=[l*(1-t)+r*t for l,r in zip(left[1:],right[1:])]
                    y=.009+w*cos(a)
                    point=body.ray_cast((u,y,.1),(0,0,-1))[1]
                    verts.append((u,y,point.z+.00055))
    mesh('Sear',verts,[(2*j,2*j+1,2*j+3,2*j+2) for j in range(5)],walnut,parent=food,thick=.002)
for i in range(5):
    a=-.2+i*.69
    leaf=[(0,0,0),(.031,-.019,.007),(.066,0,.018),(.029,.018,.007),(.03,0,.014)]
    mesh('Basil',leaf,[(k,(k+1)%4,4) for k in range(4)],[C.green,'#86cd39',C.leaf][i%3],
         (.05,.042,.012),food,(0,0,math.degrees(a)))
lemon(food,(-.01,-.076,.021),.036,(-11,-3,0))
lemon(food,(.041,-.064,.024),.036,(-10,13,16))

# Lemon soda in a flared, heavy-bottomed tumbler.
gl=prop('Glass')
frost=mat('#dfffff',.2)
clear=mat('#83e8ff',.18)
clear.node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value=.21
clear.diffuse_color=(.4,.88,1,.21)
clear.surface_render_method='BLENDED'
# Share the lower wall with the liquid to avoid stacked transparent
# faces washing out the juice or sorting incorrectly on a game renderer.
spun('Tumbler',(0,0,0),[(.033,0),(.036,.005),(.036,.012),(.0436,.109),(.0444,.119),
     (.046,.138),(.0455,.141),(.042,.141),(.0415,.138),(.04,.119)],
     [frost,clear,mat('#ff9800',.33,glow=.18),mat('#ffca0b',.33,glow=.14)],
     [0,0,2,3,1,0,0,0,1],gl,16)
cyl('Juice surface',(0,0,.118),.0405,.003,'#ffcd0c',gl,16)
for x,y,a in [(-.019,-.01,26),(.013,-.012,-19),(.004,.018,51)]:
    block('Ice cube',(x,y,.12),(.023,.022,.021),'#fff7cc',gl,.004,(16,7,a))
for x,y,z,r in [(-.016,-.037,.08,.0045),(-.021,-.034,.066,.0028),(.016,-.034,.045,.0036),(.022,-.032,.057,.0024)]:
    cyl('Fizz',(x,y,z),r,.003,'#fff6a6',gl,8,(x,y,0))
path('Bendy straw',[(-.003,.006,.101),(-.018,.006,.185),(-.045,.006,.1968)],.004,C.red,gl,seg=4)
lemon(gl,(.044,.007,.157),.032,(78,0,12),True)
for x,y in [(-.029,-.027),(.027,-.029)]:
    path('Glint',[(x*.958,y*.958,.033),(x*1.146,y*1.146,.126)],.0018,C.white,gl,seg=4,taper=.42)

# Bake the kit modifiers in one pass and combine static parts locally.
# Keep the eleven independently controlled meshes and all empty pivots.
bpy.ops.object.select_all(action='DESELECT')
pieces=[o for o in bpy.context.scene.objects if o.type=='MESH']
for o in pieces:
    o.select_set(True)
bpy.context.view_layer.objects.active=pieces[0]
bpy.ops.object.convert(target='MESH')
for parent in roots+[food,fire]:
    batch=[o for o in parent.children if o.type=='MESH']
    bpy.ops.object.select_all(action='DESELECT')
    for o in batch:
        o.select_set(True)
    base=batch[0]
    bpy.context.view_layer.objects.active=base
    if len(batch)>1:
        bpy.ops.object.join()
    # Put the vertices in the pivot's local space.
    bpy.context.view_layer.update()
    base.data.transform(parent.matrix_world.inverted() @ base.matrix_world)
    base.matrix_parent_inverse=Matrix.Identity(4)
    base.matrix_basis=Matrix.Identity(4)
    base.name=base.data.name=parent.name+' geometry'
    base.data.update()

# Display the loose pieces with their local bases centred at each origin.
order=[sv,bd,ta,st,pl,gl,ln,fb,fr]
widths=[1.5,.736,.9,.43,.3,.16,.35,.38,2.2]
gaps=[.24,.17,.16,.115,.09,.105,.12,.16]
depths=[.94,.567,.9,.43,.30,.092,.35,.38,.8]
y=(sum(depths)+.09*8)*.5
x=-(sum(widths)+sum(gaps))*.5
for p,w,d,gap in zip(order,widths,depths,gaps+[0]):
    p.location=(x+w/2,y-d/2,0)
    y-=d+.09
    x+=w+gap
bpy.context.view_layer.update()
assert tris() <= 13000
done('stallset', limit=13000)
