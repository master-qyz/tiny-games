from kit import *
from math import sin,cos,pi,radians
from mathutils import Matrix

start()
tau=2*pi
roots={}
def root(name):
    roots[name]=pivot(name,(0,0,0))
    return roots[name]

# Surfaces made with kit.mesh can share vertices across colour boundaries.
def painted(name,par,v,f,cols,at=(0,0,0),rot=(0,0,0),smooth=True):
    palette=list(dict.fromkeys(cols))
    ob=mesh(name,v,f,palette[0],at,parent=par,rot=rot,smooth=smooth)
    for col in palette[1:]:
        ob.data.materials.append(mat(col) if isinstance(col,str) else col)
    for face,col in zip(ob.data.polygons,cols):
        face.material_index=palette.index(col)
    return ob

def loft(name,par,rows,paints,at=(0,0,0),rot=(0,0,0),caps=True,smooth=True):
    n=len(rows[0])
    verts=sum(rows,[])
    faces=[]; cols=[]
    for j,paint in enumerate(paints):
        for i in range(n):
            a=j*n+i; b=j*n+(i+1)%n
            faces.append((a,b,b+n,a+n))
            cols.append(paint[i] if isinstance(paint,list) else paint)
    if caps:
        m=len(verts)
        faces.extend([tuple(reversed(range(n))),tuple(range(m-n,m))])
        cols.extend([cols[0],cols[-1]])
    return painted(name,par,verts,faces,cols,at,rot,smooth)

def circle(r,z,n):
    return [(r*cos(tau*i/n),r*sin(tau*i/n),z) for i in range(n)]

def turned(name,par,profile,paints,n=16):
    return loft(name,par,[circle(r,z,n) for r,z in profile],paints)

# Mirrored foot beds. Local +Y is the round toe.
for side,name in [(1,'SlipperL'),(-1,'SlipperR')]:
    par=root(name)
    base='#c3111d'; red='#f21925'; top='#ff3033'
    outline=[(0,150),(34,145),(59,129),(72,105),(75,75),(70,43),
             (56,4),(55,-35),(62,-80),(56,-115),(36,-141),
             (7,-150),(-25,-145),(-49,-126),(-60,-98),(-61,-55),
             (-60,-15),(-70,30),(-76,71),(-73,104),(-59,130),(-34,145)]
    rows=[]
    for k,z in [(.89,0),(.98,.006),(1,.026),(.99,.034),(.92,.041)]:
        rows.append([(side*x*k*.001,y*k*.001,z+max(0,y-85)**2*.0000022) for x,y in outline])
    # Keep the outermost ring exactly 300 mm long.
    sole=loft('Rubber',par,rows,[base,base,red,top])
    for p in sole.data.polygons[-2:]:p.use_smooth=False
    sole.data.materials.append(mat('#e40e18'))
    sole.data.polygons[-1].material_index=3
    tube('Toe post',(side*.013,.097,.039),(side*.013,.097,.085),.009,.012,red,par,seg=8)
    for s in [-1,1]:
        # High soft Y strap, with wide flared ends tucked into sole.
        sections=[(.013,.101,.078,.014,.000),(.013+s*.014,.078,.088,.015,.002),
                  (.013+s*.028,.045,.090,.017,.005),
                  (.009+s*.041,.014,.083,.018,.009),
                  (.004+s*.049,-.012,.065,.017,.012),
                  (s*.044,-.037,.035,.014,.006)]
        rows=[]
        for x,y,z,w,h in sections:
            rows.append([(side*(x+s*(u*w+v*h*.42)),y+u*.010,z-u*h+v*.007)
                         for u,v in [(-1,0),(-.79,.88),(.73,1),(1,0),(.8,-.88),(-.79,-.88)]])
        loft('Thong',par,rows,['#ff3133']*5)
    ball('Y joint',(side*.013,.096,.080),(.017,.017,.011), '#ff3133',par,seg=7)

# Woven baskets. Each course bows over alternating stakes.
honey='#e39938'; cane='#ffbf56'; ochre='#b76624'; reed='#f6af44'
def basket(par,full):
    n=32
    rings=[circle(.183,0,n), circle(.204,.017,n),circle(.208,.035,n)]
    colors=[ochre,honey]
    for j,r in enumerate([.232,.256,.273,.282]):
        z=.035+j*.066
        r0=[.208,.232,.256,.273][j]
        for t in [.19,.76,1]:
            row=[]
            for i in range(n):
                a=tau*i/n
                d=(r0+(r-r0)*t)+((.009*cos(i*pi/2+j*pi)+.011) if t<1 else 0)
                row.append((d*cos(a),d*sin(a),z+t*.066))
            rings.append(row)
            colors.append([([reed,'#ed9c38'][j%2] if (i+2*j)%4 in (0,3)
                            else ['#e59a3c','#f6ad45'][j%2]) for i in range(n)]
                          if t<1 else '#c37727')
    for r,z,c in [(.298,.305,ochre),(.30,.328,cane),(.284,.342,cane),
                  (.262,.334,reed),(.256,.303,ochre)]:
        rings.append(circle(r,z,n));colors.append(c)
    if not full:
        for r,z,c in [(.245,.18,honey),(.203,.060,'#cf7c30'),(.177,.036,ochre)]:
            rings.append(circle(r,z,n));colors.append(c)
    else:
        rings.append(circle(.246,.297,n));colors.append('#2f5880')
    ob=loft('Willow',par,rings,colors)
    for p in ob.data.polygons[-2:]:p.use_smooth=False
    for s in [-1,1]:
        rows=[]
        for k in range(9):
            a=pi*k/8
            row=[]
            for l in range(6):
                b=tau*l/6
                x=.252+.030*sin(a)+.016*cos(b)
                y=(.101+.018*sin(b))*cos(a)
                z=.313+((.107-.018*sin(pi/3))+.018*sin(b))*sin(a)
                row.append((s*x,y,z))
            rows.append(row)
        loft('Ear',par,rows,[ochre,honey,cane,cane,cane,cane,honey,ochre])
basket(root('Basket'),False)
full=root('BasketFull')
basket(full,True)

blue='#2364ad'; aqua='#69bce9'; ice='#c8eeff'; milk='#f3faff'
def sardine(pos,rot,scale=1):
    # Nose to caudal peduncle, silver belly, and blue shoulders.
    rows=[]
    for x,w,h in [(-.132,.013,.014),(-.112,.035,.037),(-.065,.044,.052),
                  (.009,.035,.040),(.070,.011,.013)]:
        rows.append([(x*scale,w*cos(tau*i/8)*scale,h*sin(tau*i/8)*scale) for i in range(8)])
    loft('Pilchard',full,rows,[[aqua,blue,blue,aqua,ice,milk,milk,ice]]*4,pos,rot)
    def fin(name,outline,half,c):
        rows=[[(x*scale,y*scale,z*scale) for x,z in outline] for y in (-half,half)]
        loft(name,full,rows,[c],pos,rot,smooth=False)
    fin('Fork',[(.057,.001),(.119,.046),(.128,.042),(.111,.001),(.128,-.043),(.119,-.046)],.009,blue)
    fin('Dorsal',[(-.065,.042),(-.021,.072),(-.012,.036)],.008,blue)
    # Inlaid eyes on each cheek, with a pale rim.
    for side in [-1,1]:
        rows=[]
        for radius,y in [(.016,.025),(.016,.038),(.010,.040)]:
            rows.append([((-.101+radius*cos(tau*i/6))*scale,side*y*scale,
                          (.005+radius*sin(tau*i/6))*scale) for i in range(6)])
        eye=loft('Eye',full,rows,[milk,milk],pos,rot)
        eye.data.materials.append(mat('#10234a'))
        eye.data.polygons[-1].material_index=1

for loc,angles,k in [
 ((-.008,-.175,.345),(-28,1, -3),1.10),((.156,-.055,.338),(28,4,68),1.02),
 ((-.165,-.029,.340),(-24,6,100),1.02),((.146,.111,.333),(25,5,142),.93),
 ((-.063,.165,.339),(-30,-8,18),1.06),((.003,-.028,.332),(0,-3,13),1.08),
 ((.017,-.088,.410),(26,5,175),1.15),((-.088,.031,.405),(-26,6,64),1.00),
 ((.073,.080,.397),(15,-6,139),1.05),((-.004,-.007,.483),(-22,5,-9),1.13)]:
    sardine(loc,angles,k)


cream='#e6c698'; gold='#ed9917'; pearl='#fff1ce'; sand='#ddad62'
def shell(par,at,angle=(0,0,0),k=1,small=False):
    # Fluted fan face, raised crown, and a continuous rolled gold edge.
    n=11 if small else 16
    mid=n//2
    fan=[]
    for i in range(n):
        u=2*i/(n-1)-1
        a=radians(64*u)
        ridge=(i%2 if small else i%3!=0)
        r=(.080 if ridge else .075)*(1-.12*u*u)
        fan.append((r*sin(a),r*cos(a)))
    sx=.05/max(x for x,y in fan)
    v=[]; f=[]; c=[]
    def add(face,col):
        f.append(face);c.append(col)
    def pt(x,y,z):
        v.append((x*k*sx,(y-.038)*k,z*k))
    for t in ([0,2] if small else [0,2,3]):
        for i,(x,y) in enumerate(fan):
            h=i%2 if small else int(i%3!=0)
            if t==0:pt(x,y,.002)
            if t==2:pt(x*.95,y*.95,.011+h*.004)
            if t==3:pt(x*.54,y*.54,.011+h*.008+.004*sin(pi*i/(n-1)))
    end=len(v)-n
    for j in range(0,end,n):
        for i in range(n-1):
            a=j+i
            add((a,a+1,a+n+1,a+n),gold if small or j+n<end else (pearl if i%3 else cream))
    b=len(v)
    for z in [.002,.01]:
        for x in [-.014,.014]:
            pt(x,0,z)
    add((b,b+1,b+3,b+2),gold)
    for i in range(n-1):
        add((i,i+1,b+(i>=mid)),sand)
        add((end+i,end+i+1,b+2+(i>=mid)),cream if (i%2 if small else i%3==0) else pearl)
    add((b,b+1,mid),sand)
    add((b+2,b+3,end+mid),cream)
    for side,j in enumerate((0,n-1)):
        add((b+side,b+2+side,*range(end+j,j-1,-n)),gold)
    painted('Scallop',par,v,f,c,at,angle,smooth=False)

shell(root('Shell'),(0,0,-.002))
pile=root('ShellPile')
for x,y,z,a,rx,ry in [
    (-.054,-.042,-.002,-24,0,0),(.052,-.044,-.002,11,0,0),
    (-.057,.043,-.002,165,0,0),(.050,.045,-.002,225,0,0),
    (-.066,-.010,.018,79,3,-5),(.055,-.014,.019,-47,2,4),
    (-.007,.047,.023,145,-7,-5),(-.006,-.023,.033,-18,6,2)]:
    shell(pile,(x,y,z),(rx,ry,a))

jar=root('Jar')
glass=mat('#ade6ff',rough=.19)
glass.name='Pale blue glass'
glass.node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value=.35
glass.diffuse_color=(.43,.79,1,.35)
glass.surface_render_method='BLENDED'
glass.use_backface_culling=True
lathe('Glass', (0,0,0),[(.093,0),(.117,.010),(.128,.029),(.148,.100),
      (.148,.169),(.136,.217),(.110,.249),(.087,.260),(.087,.273),
      (.100,.276),(.101,.296),(.092,.302),(.076,.301),(.073,.284)],
      glass,jar,seg=20)
turned('Stopper',jar,[(.066,.266),(.074,.303),(.082,.309),(.082,.332),(.073,.34)],
       ['#925127','#ab5c29','#d88742','#ffc367'])
for i in range(5):
    h=.005+i*.047
    layer=pivot('Fill'+str(i+1),(0,0,h),jar)
    radius=[.074,.093,.101,.096,.072][i]
    # A solid fluted stack behind the visible coins supports each successive layer.
    stack=[]
    for z,r in [(-.004 if i==0 else 0,radius+.012),(.033,radius+.002),(.0475,radius-.011)]:
        stack.append([((r+.004*(j%2))*cos(tau*j/12),
                       (r+.004*(j%2))*sin(tau*j/12),h+z) for j in range(12)])
    loft('Coin stack',layer,stack,[[sand,cream,pearl]*4,gold])
    for j in range(5):
        a=tau*(j/5+i*.07)
        shell(layer,(radius*sin(a),-radius*cos(a),h+.031),
              (39,2,math.degrees(a)),1.0 if i<4 else .85,True)
    shell(layer,(0,0,h+.043),(0,0,i*53),1,True)
# Sky reflections run along the curvature of the glass.
for a in [-.85*pi,-.15*pi]:
    rows=[]
    for r,z,w in [(.13955,.070,.008),(.148,.100,.045),(.148,.169,.060),(.136,.217,.004)]:
        d=r*cos(pi/20)+.0001
        rows.append([(d*cos(a)-u*sin(a),d*sin(a)+u*cos(a),z) for u in (-r*w,r*w)])
    # Set the two ends into the glass so there is no detached highlight.
    for i in (0,3):
        rows[i]=[(x*.998,y*.998,z) for x,y,z in rows[i]]
    mesh('Gleam',sum(rows,[]),[(j,j+1,j+3,j+2) for j in [0,2,4]],'#dafaff',parent=jar)


# Thick, tapered fish steaks with a dark skin, caramel crust and grill marks.
crust='#e97819'; flesh='#ffae35'; cooked='#ffcd58'; sear='#913b19'
def steak(par,at,scale,angle):
    outline=[(-.1,0),(-.091,-.039),(-.068,-.058),(-.028,-.066),
             (.038,-.055),(.081,-.035),(.10,-.012),(.10,.015),
             (.081,.035),(.038,.055),(-.028,.066),(-.068,.058),(-.091,.039)]
    rows=[]
    for r,z in [(.79,0),(.98,.011),(1,.046),(.93,.064),(.80,.071)]:
        rows.append([(scale*r*x,scale*r*y,scale*z) for x,y in outline])
    ob=loft('Steak',par,rows,[[sear]*13,['#934722']*4+[crust]*9,flesh,cooked],at,(0,0,angle))
    for p in ob.data.polygons[-2:]:p.use_smooth=False
    turn=Matrix.Rotation(radians(angle),3,'Z')
    for x,l in [(-.035,.087),(.028,.075)]:
        mid=Vector(at)+turn@Vector((x,0,.070))*scale
        marks=[]
        for z in [-.002,.002]:
            marks.append([(u*scale,w*scale*l,z*scale) for u,w in
                          [(-.008,-.4),(0,-.52),(.009,-.42),(.007,.43),
                           (.001,.53),(-.008,.46)]])
        loft('Grill',par,marks,[sear],mid,(0,0,angle-22))
    # Exposed centre bone in the cross section.
    tube('Bone',Vector(at)+Vector((0,0,.069))*scale,
         Vector(at)+Vector((0,0,.072))*scale,.011*scale,.009*scale,pearl,par,seg=8)
slicepar=root('Slice')
steak(slicepar,(0,0,0),1,0)
skewer=root('Skewer')
tube('Bamboo',(-.175,0,.027),(.149,0,.027),.008,.0055,'#cd8537',skewer,seg=10)
tube('Point',(.149,0,.027),(.175,0,.027),.0055,0,'#f2bc6b',skewer,seg=10)
steak(skewer,(.031,0,0),.80,0)

bob=root('Float')
turned('Spindle',bob,[(.006,0),(.009,.012),(.011,.20),(.009,.357),(.011,.387),(.008,.40)],
       [C.gold,C.navy,C.navy,C.red,C.red],10)
turned('Belly',bob,[(.012,.067),(.033,.088),(.059,.111),(.076,.143),
                   (.079,.160),(.079,.190),(.076,.206),(.064,.234),
                   (.041,.257),(.014,.277),(.012,.29)],
       ['#f08717',C.yellow,C.yellow,C.orange,C.white,C.orange,C.yellow,C.yellow,C.yellow,C.orange],16)


bucket=root('Bucket')
# Split staves with softened ends, set in two wide iron hoops.
wood=['#bf682d','#ed9748','#d67b35','#f09e4a']
N=14
for i in range(N):
    a=tau*i/N
    rows=[]
    for r,z,margin in [(.135,0,.010),(.144,.010,.006),(.18,.345,.006),
                       (.174,.356,.012)]:
        half=pi/N-margin
        rows.append([(d*cos(a+b),d*sin(a+b),z) for d,b in
                    [(r,-half),(r,half),(r-.019,half),(r-.019,-half)]])
    ob=loft('Stave',bucket,rows,[C.darkwood,[wood[i%4],C.darkwood,C.wood,C.darkwood],
                                '#ffbd68'],smooth=False)
turned('Pail',bucket,[(.13,.004),(.149,.316),(.16,.334)],[C.darkwood,'#8d4b1d'],N)
for z,r in [(.048,.149),(.279,.173)]:
    rows=[circle(d,h,N) for d,h in [(r-.007,z),(r+.003,z+.006),
        (r+.007,z+.042),(r+.002,z+.048),(r-.008,z+.048)]]
    ob=loft('Band',bucket,rows,['#384456','#576577','#8a99a6','#697b88'],caps=False)
    ob.rotation_euler.z=pi/N
    for i in range(0,N,2):
        a=i*tau/N
        tube('Brass stud',((r-.004)*cos(a),(r-.004)*sin(a),z+.024),
             ((r+.006)*cos(a),(r+.006)*sin(a),z+.024),.010,.008,C.gold,bucket,seg=6)

bait=['#d99034','#fbb944','#dd8025','#f2a334']
for n,d,z,r in [(12,.127,.342,.034),(6,.065,.359,.036),(1,0,.364,.036)]:
    for j in range(n):
        a=tau*(j/n+(.042 if n==6 else 0))
        center=(d*cos(a),d*sin(a),z)
        pts=[(0,0,-r)]
        faces=[]
        for t in [-.87,0,.87]:
            pts.extend([(r*cos(t)*cos(b*tau/6),r*cos(t)*sin(b*tau/6),r*sin(t))
                        for b in range(6)])
        pts.append((0,0,r))
        for u in range(6):
            x=u+1; y=(u+1)%6+1
            faces.extend([(0,y,x),(x,y,y+6,x+6),(x+6,y+6,y+12,x+12),(19,x+12,y+12)])
        mesh('Bait',pts,faces,bait[(j+(n==6))%4],center,bucket,smooth=True)

# Batch fixed pieces under their pivot, leaving transparent glass separate.
def batch(par):
    parts=[m for m in par.children if m.type=='MESH' and m.name!='Glass']
    if len(parts)<2:
        return
    bpy.ops.object.select_all(action='DESELECT')
    for m in parts:
        m.select_set(True)
    ob=min(parts,key=lambda m: m.matrix_world.translation.length_squared)
    bpy.context.view_layer.objects.active=ob
    bpy.ops.object.join()
    ob.data.transform(par.matrix_world.inverted() @ ob.matrix_world)
    # Remove roundoff from the join at the ground plane.
    if par.parent is None:
        for v in ob.data.vertices:
            if abs(v.co.z)<1e-7:
                v.co.z=0.0
        ob.data.update()
    ob.matrix_parent_inverse=Matrix.Identity(4)
    ob.matrix_basis=Matrix.Identity(4)
    ob.name=ob.data.name=par.name+'Model'

bpy.context.view_layer.update()
for par in list(roots.values())+[o for o in jar.children if o.type=='EMPTY']:
    batch(par)
bpy.context.view_layer.update()

# Check size in each item's own axes before arranging the display.
for name,par in roots.items():
    vertices=[m.matrix_world@v.co for m in par.children_recursive
              if m.type=='MESH' for v in m.data.vertices]
    assert abs(min(v.z for v in vertices))<1e-6,name
    dims=[max(v[i] for v in vertices)-min(v[i] for v in vertices) for i in range(3)]
    print(name, 'metres', tuple(round(d,5) for d in dims))
assert tris()<=12000

# A shallow display in three ranks, leaving each origin under its prop.
layout={
    'Basket':(-.32,.39,0),'BasketFull':(.43,.39,0),
    'SlipperL':(-.66,-.16,12),'SlipperR':(-.45,-.16,1),
    'Float':(-.17,-.105,0),'Jar':(.16,-.145,0),'Bucket':(.638,-.14,0),
    'Skewer':(-.485,-.518,-8),'Slice':(-.105,-.51,8),
    'ShellPile':(.241,-.513,0),'Shell':(.493,-.517,-14)}
for name,(x,y,yaw) in layout.items():
    par=roots[name]
    par.location=(x,y,0)
    par.rotation_euler.z=radians(yaw)

done('props1', limit=12000)
