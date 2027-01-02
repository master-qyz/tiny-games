from kit import *
from math import sin,cos,pi,sqrt,copysign

start()
TAU = 2*pi
steel = mat('#59657a', .38, .42)
iron = mat('#333746', .48, .28)
black = mat('#23212c', .49)
silver = mat('#c6d2db', .32, .48)
gold = mat('#ffad16', .32, .48)
amber = mat('#c96d0d', .39, .36)
lightgold = mat('#ffda47', .32, .36)
oak = '#eaa053'
leather = '#784636'
cream = '#fff9e9'

# Each part is drawn in coordinates measured from its own hook or floor point.
def item(name,loc,eye_offset=0):
    global origin,root
    origin=Vector(loc)+Vector((0,0,eye_offset))
    root=pivot(name,loc)

def at(v): return origin+Vector(v)
def block(name,p,size,col,b=.01,parent=None,rot=(0,0,0)):
    ob=box(name,at(p),size,col,parent or root,rot,bevel=b)
    if b: ob.modifiers[0].segments=1
    return ob
def rod(name,a,b,r,c,n=8,r2=None,parent=None,cap=True):
    obj=tube(name,at(a),at(b),r,r2,c,parent or root,seg=n,cap=cap)
    for f in obj.data.polygons:
        if len(f.vertices)>4: f.use_smooth=False
    return obj

def paint(obj,func):
    m=obj.data.materials
    for p in obj.data.polygons:
        c=func(p)
        if c is None: continue
        c=mat(c) if isinstance(c,str) else c
        if m.find(c.name)<0: m.append(c)
        p.material_index=m.find(c.name)
    return obj

def bands(o,steps,cols):
    for p in o.data.polygons:
        if len(p.vertices)>4: p.use_smooth=False
    return paint(o, lambda p:cols.get(min(v%steps for v in p.vertices)) if len(p.vertices)==4 else None)

def spin(name,loc,prof,c,n=14,axis='Z',cols={},parent=None):
    rot={'X':(0,90,0),'-X':(0,-90,0),'Y':(-90,0,0),'-Y':(90,0,0),'Z':(0,0,0)}[axis]
    ob=lathe(name,at(loc),prof,c,parent or root,n,rot)
    return bands(ob,len(prof),cols)

def grid(name,points,m,n,c,closed=False,caps=False,parent=None):
    faces=[]
    for i in range(m if closed else m-1):
        for j in range(n):
            k=(j+1)%n
            l=(i+1)%m
            faces.append((i*n+j,i*n+k,l*n+k,l*n+j))
    if caps:
        faces.extend([tuple(range(n)),tuple(range((m-1)*n,m*n))])
    ob=mesh(name,points,faces,c,origin,parent or root,smooth=True)
    if caps:
        for f in ob.data.polygons:
            if len(f.vertices)==n and n>4: f.use_smooth=False
    return ob

# Rounded rectangular horizontal sections, with optional asymmetric taper.
def shell(name,rows,col,n=16,exp=.68,cols={},parent=None):
    points=[]
    def curve(x): return copysign(abs(x)**exp,x)
    for row in rows:
        z,xr,yr,cy,*dx=row
        for j in range(n):
            a=TAU*j/n
            points.append(((dx[0] if dx else 0)+xr*curve(cos(a)),cy+yr*curve(sin(a)),z))
    ob=grid(name,points,len(rows),n,col,caps=True,parent=parent)
    return paint(ob,lambda f:cols.get(min(f.vertices)//n) if len(f.vertices)==4 else None)

# Low-resolution tubing. Use one shared cross-section at each bend.
def cord(name,pts,r,c,n=6,normal=(0,1,0),parent=None):
    pts=list(map(Vector,pts))
    v=[]
    for i,p in enumerate(pts):
        t=(pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)]).normalized()
        u=t.cross(Vector(normal)).normalized()
        w=t.cross(u)
        for j in range(n):
            v.append(p+r*(cos(TAU*j/n)*u+sin(TAU*j/n)*w))
    return grid(name,v,len(pts),n,c,parent=parent)

def hoop(name,pos,r,t,c,n,m=6,vertical=True):
    vertices=[]
    for i in range(n):
        a=TAU*i/n
        for j in range(m):
            b=TAU*j/m
            rad=r+t*cos(b)
            x,h,d=rad*sin(a),rad*cos(a),t*sin(b)
            vertices.append(Vector(pos)+Vector((x,d,h) if vertical else (x,h,d)))
    return grid(name,vertices,n,m,c,closed=True)

def eye(z,r,t,c):
    return hoop('Hanging eye',(0,0,z),r,t,c,10,5)

def line():
    item('ThickLine',(-.935,.615,1.53),.026)
    # A single scalloped section forms three nested winds. The slanted
    # tracer bands are faces of the same surface, so they cannot lift off.
    z=-.318
    half=[(-.075,0),(-.066,.041),(-.046,.056),(-.025,.031),
          (-.019,.058),(0,.067),(.019,.058),(.025,.031),(.046,.056),(.066,.041)]
    section=half+[(.075,0)]+[(x,-y) for x,y in reversed(half[1:])]
    n=len(section)
    v=[]
    for i in range(12):
        for off in [0,.070,.50]:
            for x,y in section:
                turn=(x-.075)*4.0+.035*sin(40*pi*x)+pi/12
                a=TAU*(i+off)/12+turn
                v.append(((.20+x)*sin(a),y,z+(.20+x)*cos(a)))
    coil=grid('White line with blue tracer',v,36,n,'#f4f6fb',closed=True)
    def tint(f):
        i,j=divmod(f.index,n)
        if j in (3,6,13,16): return '#a1b7d5'
        if i%3==0: return '#389fef'
    paint(coil,tint)
    eye(-.026,.026,.009,steel)
    keeper=[(x,r*.923*sin(TAU*i/12),z+.20+r*cos(TAU*i/12))
            for x,r in [(-.021,.061),(-.019,.086),(.019,.086),(.021,.061)] for i in range(12)]
    grid('Leather keeper',keeper,4,12,leather,closed=True)
    rod('Brass stud',(0,-.071,z+.20),(0,-.084,z+.20),.012,gold)

def reel():
    item('GoldReel',(-.401,.303,1.53),.026)
    z=-.259
    spool=pivot('Spool',at((0,0,z)),root)
    eye(-.026,.026,.009,gold)
    cord('Reel bail',[(-.133,0,z+.095),(-.127,0,-.106),(-.094,0,-.063),(-.054,0,-.046),
         (.054,0,-.046),(.094,0,-.063),(.127,0,-.106),(.133,0,z+.095)],.014,iron,7)
    block('Bail clasp',(0,0,-.047),(.074,.058,.05),gold,.012)
    for s in [-1,1]:
        spin('Bell flange',(0,0,z),[(.127,.083),(.144,.09),(.149,.101),(.149,.127),(.142,.138),(.114,.143),
                   (.106,.146),(.104,.151)],gold,16,'X' if s==1 else '-X',{0:amber,1:lightgold,3:lightgold,5:amber,6:iron})
        rod('Brake plate',(.149*s,0,z),(.153*s,0,z),.105,iron,16)
        spin('Axle boss',(0,0,z),[(.054,.152),(.045,.163),(.026,.166),(.021,.176)],steel,10,
             'X' if s==1 else '-X',{1:gold,2:amber},spool)
    prof=[(.091,-.088)]+[(.093 if i%2 else .088,(i-5)*.014) for i in range(11)]+[(.091,.088)]
    spin('Wound gold drum',(0,0,z),prof,lightgold,12,'X',
         {i:gold for i in [2,4,6,8,10]},spool)
    for y,dz in [(-.127,0),(.127,0),(0,.126),(0,-.126)]:
        rod('Frame rail',(-.094,y,z+dz),(.094,y,z+dz),.014,gold if y else iron,8,cap=False)
    # The crank, handle and winding drum turn together about local X.
    rod('Winder',(.177,0,z),(.177,-.081,z-.152),.018,gold,8,.023,spool)
    rod('Crank pin',(.155,-.081,z-.152),(.233,-.081,z-.152),.029,gold,10,parent=spool)
    spin('Rubber handle',(0,-.081,z-.152),[(.028,.214),(.041,.227),(.055,.272),(.053,.298),(.041,.317),(.021,.324)],black,12,'X',parent=spool)

def propeller(z,y,old=False):
    p=root if old else pivot('Prop',at((0,y,z)),root)
    # Rounded swept tips, narrow roots, slightly pitched blade faces.
    scale=.84 if old else 1.08
    for i in range(2 if old else 3):
        a=i*TAU/(2 if old else 3)+(1.14 if old else .47)
        coords=[]
        for d,c,w,t,h in [(.014,0,.014,.009,0),(.057,.001,.034,.014,.002),(.099,.013,.043,.014,0),(.122,.024,.031,.009,-.003),(.13,.028,.013,.005,-.005)]:
            for j in range(8):
                u=c+w*cos(TAU*j/8)
                v=h+t*sin(TAU*j/8)+.32*(u-c)
                coords.append((scale*(u*cos(a)-d*sin(a)),y+scale*v,z+scale*(u*sin(a)+d*cos(a))))
        grid('Paddle',coords,5,8,steel if old else cream,caps=True,parent=p)
    spin('Propeller boss',(0,y,z),[(scale*r,scale*d) for r,d in [(.031,-.046),(.043,-.018),(.042,.019),(.03,.029),(.022,.039),(.012,.044)]],
        steel if old else cream,12,'-Y',{3:gold,4:gold},p)

def big_motor():
    item('BigMotor',(.267,-.17,1.53),.023)
    red=mat('#ed242e',.34,.13)
    eye(-.023,.023,.009,iron)
    shell('Candy red cowling',[
        (-.376,.165,.17,.02),(-.36,.204,.206,.02),(-.32,.23,.226,.02),
        (-.269,.237,.232,.02),(-.263,.233,.23,.02),(-.255,.237,.232,.02),
        (-.225,.236,.231,.02),(-.177,.233,.229,.02),(-.131,.225,.218,.02),
        (-.081,.201,.195,.02),(-.048,.153,.15,.02),(-.033,.084,.085,.02)],
        red,20,.72,{0:'#ba1823',3:'#851321',4:'#851321',6:cream})
    for x in [-.151,.151]:
        rod('Trim fastener',(x,-.158,-.201),(x,-.192,-.201),.011,steel)
    shell('Gear case',[(-.758,.061,.075,0),(-.634,.063,.082,.012),(-.46,.082,.10,.02),
        (-.407,.11,.128,.02),(-.393,.169,.17,.02),(-.374,.184,.182,.02),(-.357,.17,.17,.02)],steel,12,.68,{4:iron})
    shell('Cavitation plate',[(-.680,.112,.156,-.017),(-.674,.118,.16,-.017),(-.653,.115,.156,-.017)],steel,12,.77,{0:iron})
    shell('Shaft collar',[(-.632,.067,.088,.012),(-.612,.07,.089,.012)],iron,12)
    spin('Lower gearbox',(0,0,-.7765),[(.027,-.132),(.068,-.084),(.081,-.024),(.074,.062),(.045,.134),(.032,.184)],steel,12,'-Y')
    propeller(-.7765,-.205)
    block('Transom mount',(-.111,.067,-.47),(.084,.116,.09),iron)
    rod('Tilt hinge',(-.161,.059,-.451),(.092,.059,-.451),.041,steel,10)
    block('Tilt lever',(-.182,.054,-.45),(.094,.061,.035),steel)

def net():
    item('SideNet',(.923,-.708,1.53),.032)
    z=-.351
    r=.275
    wood=hoop('Bentwood hoop',(0,0,z),r,.0225,oak,32)
    paint(wood,lambda f:'#c6793a' if f.index%6 in (2,3) else None)
    eye(-.032,.032,.011,leather)
    # Two crossing families follow the same lattice on the dished bag.
    # Include boundary intersections in each cord to seat every end in the wood.
    for family in (-1,1):
        for i in range(-3,4):
            u=i/3.76
            w=sqrt(1-u*u)
            chain=[]
            for v in [-w]+[j/3.76 for j in range(-3,4) if abs(j/3.76)<w-.008]+[w]:
                f=1-u*u-v*v
                x=(u+v)*.7071*r
                h=(u-v)*.7071*r*family
                chain.append((x,.228*f,z+h-.089*f))
            cord('Knotted green mesh',chain,.0086,'#15ab57',4)
    for a in [0,pi/2,pi,1.5*pi]:
        binding=[]
        for t,radius in [(-.093,.016),(-.08,.026),(.08,.026),(.093,.016)]:
            for j in range(8):
                b=j*TAU/8
                d=r+radius*cos(b)
                binding.append((d*sin(a+t),radius*sin(b),z+d*cos(a+t)))
        grid('Hoop binding',binding,4,8,leather)

def brazier():
    item('Brazier',(-.569,.29,0))
    ember=mat('#ff2911',.65,glow=2)
    fire=mat('#ff5b09',.65,glow=2)
    for a in [pi,pi/3,-pi/3]:
        x,y=sin(a),cos(a)
        shell('Stove foot',[(0,.032,.032,.154*y,.154*x),
              (.014,.032,.032,.151*y,.151*x),(.068,.026,.026,.130*y,.130*x)],
              iron,8,.82,{0:steel})
    spin('Cast iron fire bowl',(0,0,0),[(.143,.047),(.159,.054),(.163,.073),(.163,.116),
            (.177,.13),(.213,.157),(.225,.186),(.225,.201),(.201,.201),(.178,.162)],steel,20,
            cols={0:iron,2:iron,3:silver,6:iron,7:silver,8:iron})
    for i in range(10):
        a=TAU*i/10
        block('Vent recess',(.161*sin(a),-.161*cos(a),.096),(.052,.005,.033),black,0,rot=(0,0,i*36))
        block('Draft window',(.162*sin(a),-.162*cos(a),.096),(.042,.004,.022),ember,0,rot=(0,0,i*36))
    for i in range(10):
        a=i*TAU/8
        x,y=(.13*cos(a),.13*sin(a)) if i<8 else (.043*(-1)**i,0)
        ob=spin('Charcoal',(x,y,.161),[(.051,-.009),(.058,.018),(.029,.034 if i%3 else .035)],ember if i%3 else fire,6,cols={1:fire if i%2 else ember})
        ob.rotation_euler.z=a*.8
        paint(ob,lambda p:'#71302a' if p.center.z>.033 and i%3 else None)
    for i in range(-3,4):
        d=i*.055
        l=sqrt(.212**2-d*d)
        rod('Grill wire',(-l,d,.203),(l,d,.203),.0057,silver,5,cap=False)
        rod('Grill wire',(d,-l,.213),(d,l,.213),.0057,silver,5,cap=False)
    hoop('Grill rim',(0,0,.208),.21,.010,silver,24,5,False)

def old_motor():
    item('OldMotor',(.815,-.29,0))
    yellow=mat('#ffbd25',.48,.18)
    grey=mat('#878d92',.46,.32)
    shell('Vintage cowling',[(.408,.114,.133,.019),(.427,.154,.173,.019),(.456,.164,.178,.019),
          (.534,.165,.18,.019),(.545,.174,.183,.019),(.571,.174,.183,.019),(.627,.163,.174,.019),
          (.651,.136,.147,.019),(.657,.084,.099,.019)],yellow,16,.62,{0:steel,1:grey,2:grey,3:iron,4:'#ffe496'})
    spin('Starter cap',(0,.02,0),[(.08,.653),(.08,.671),(.063,.682)],iron,12,cols={1:grey})
    block('Pull start',(0,.02,.688),(.115,.047,.024),yellow,.008)
    for h in [.477,.512]:
        block('Air intake',(0,-.161,h),(.18,.014,.016),iron,.006)
    shell('Old drive shaft',[(.134,.052,.062,0),(.306,.043,.06,.01),(.385,.055,.077,.014),
          (.425,.114,.128,.017)],grey,10)
    shell('Yellow collar',[(.19,.057,.071,.002),(.23,.055,.069,.005)],yellow,10)
    shell('Lower fin',[(0,.024,.075,.022),(.082,.037,.097,.007)],steel,8)
    spin('Drive pod',(0,0,.105),[(.018,-.111),(.06,-.049),(.065,.03),(.044,.087),(.023,.114)],grey,10,'-Y')
    propeller(.105,-.133,True)
    rod('Tiller hinge',(.015,0,.378),(.146,0,.378),.032,steel,10)
    rod('Tiller',(.128,0,.378),(.227,-.136,.354),.017,grey)
    rod('Tiller grip',(.214,-.118,.357),(.29,-.215,.339),.032,iron)
    rod('Grip plug',(.287,-.211,.34),(.296,-.223,.338),.028,yellow,8,.023)

for make in [line,reel,big_motor,net,brazier,old_motor]:
    before=tris()
    make()
    print(root.name,tris()-before)

# Keep the runtime scene small. Each pivot gets one local-space mesh with
# a material slot per colour. Child pivots stay independent of this batch.
def batch(node):
    g=bpy.context.evaluated_depsgraph_get()
    parts=[o for o in node.children if o.type=='MESH']
    verts,faces,materials,shading=[],[],[],[]
    for part in parts:
        data=part.evaluated_get(g).data
        transform=node.matrix_world.inverted() @ part.matrix_world
        k=len(verts)
        verts.extend(transform @ v.co for v in data.vertices)
        for f in data.polygons:
            faces.append(tuple(k+i for i in f.vertices))
            m=part.data.materials[f.material_index]
            if m not in materials: materials.append(m)
            shading.append((materials.index(m),f.use_smooth))
    obj=mesh(node.name+' geometry',verts,faces,materials[0],node.matrix_world.translation,node)
    for m in materials[1:]: obj.data.materials.append(m)
    for f,(index,smooth) in zip(obj.data.polygons,shading):
        f.material_index=index
        f.use_smooth=smooth
    for part in parts: bpy.data.objects.remove(part,do_unlink=True)

count=tris()
for node in [o for o in bpy.context.scene.objects if o.type=='EMPTY']:
    batch(node)
assert tris()==count and count<=9000
done('gear', limit=9000)
