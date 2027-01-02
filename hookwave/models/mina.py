from kit import *
from mathutils import Euler, geometry

start()
skin = '#ffb489'
blush = '#f78262'
hair = '#e54419'
copper = '#ff5c1b'
shade = '#b82a13'
ink = '#391c26'
navy = '#233365'
pants = '#293761'
fold = '#3e5184'
leather = '#834229'
hide = '#a95a30'
sole = '#522b24'
gold = '#ffb729'
ivory = C.white

hips = pivot('Hips',(0,0,.868))
head = pivot('Head',(0,-.012,1.236),hips)

# Rows of ellipses, with a separate centre and cross section for each row.
def sp(v,p):
    return math.copysign(abs(v)**p,v)

def shell(name,rows,col,parent,bands=None,ends=True):
    n=len(rows[0])
    verts=[pt for row in rows for pt in row]
    faces=[]
    for i in range(len(rows)-1):
        for j in range(n):
            a=i*n+j
            b=i*n+(j+1)%n
            faces.append((a,b,b+n,a+n))
    if ends:
        faces.extend([tuple(range(n))[::-1],tuple(range(len(verts)-n,len(verts)))])
    obj=mesh(name,verts,faces,col,parent=parent,smooth=True)
    if ends:
        for poly in list(obj.data.polygons)[-2:]:
            poly.use_smooth=False
    if bands:
        for start,stop,color in bands:
            obj.data.materials.append(mat(color))
            for poly in list(obj.data.polygons)[n*start:n*stop]:
                poly.material_index=len(obj.data.materials)-1
    return obj

def section(z,w,d,x=0,y=0,n=12,p=1):
    return [(x+w*sp(math.sin(i*math.tau/n),p),y-d*sp(math.cos(i*math.tau/n),p),z) for i in range(n)]

def form(name,prof,col,parent,n=12,p=1,bands=None,ends=True):
    return shell(name,[section(*row,n=n,p=p) for row in prof],col,parent,bands,ends)

# Elliptical cross sections following the tangent of a lock of hair.
def sweep(name,prof,guide,col,parent,n=9):
    pts=[Vector(r[:3]) for r in prof]
    rows=[]
    for i,pt in enumerate(pts):
        t=(pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)]).normalized()
        u=t.cross(Vector(guide)).normalized()
        v=t.cross(u)
        w,d=prof[i][3:]
        rows.append([pt+u*w*math.cos(j*math.tau/n)+v*d*math.sin(j*math.tau/n) for j in range(n)])
    return shell(name,rows,col,parent)

def block(name,at,size,c,par,rot=(0,0,0)):
    return box(name,at,size,c,par,rot=rot,bevel=0)

# Trousers are rounded at the seat, then gathered into deep rolled cuffs.
form('Seat',[(.679,.074,.048),(.718,.18,.1),(.764,.197,.138,0,.005),
     (.812,.184,.133,0,.002),(.871,.149,.112)],pants,hips,16)
for s,side in [(1,'L'),(-1,'R')]:
    leg=pivot('Leg'+side,(s*.093,0,.766))
    x=s*.13
    form('Trouser '+side,[
        (.321,.071,.075,x),(.366,.092,.096,x),(.396,.105,.107,x,.005),
        (.44,.099,.102,s*.127,.005),(.505,.094,.098,s*.12,-.009),
        (.62,.102,.114,s*.11),(.717,.103,.12,s*.095,.004),
        (.777,.085,.096,s*.092,.006)],pants,leg,11)
    form('Turnup '+side,[(.299,.079,.082,x),(.309,.09,.092,x),(.351,.099,.102,x),
        (.363,.09,.096,x)],fold,leg,11)
    tube('Calf '+side,(x,0,.19),(x,0,.33),.055,.065,skin,leg,seg=8)
    # One continuous boot from a broad round toe to a fitted ankle.
    form('Boot '+side,[
        (.0,.09,.137,x,-.043),(.012,.098,.149,x,-.045),(.044,.099,.15,x,-.045),
        (.079,.095,.143,x,-.046),(.104,.088,.122,x,-.035),(.129,.077,.088,x,-.009),
        (.162,.075,.079,x,.002),(.22,.082,.086,x,.003)],leather,leg,12,.82,[(0,2,sole)])
    form('Boot top '+side,[(.174,.08,.085,x),(.185,.089,.092,x),(.227,.091,.093,x),
        (.237,.082,.085,x)],hide,leg,10,.86)
    block('Boot clasp '+side,(x+s*.039,-.084,.199),(.042,.013,.031),gold,leg,(0,0,s*21))
    block('Boot strap '+side,(x+s*.042,-.09,.199),(.023,.014,.014),leather,leg,(0,0,s*21))

# Fitted waistcoat with a shirt front inset in the V.
form('Neck',[(1.119,.091,.082),(1.193,.074,.072),(1.29,.079,.075,0,-.009)],skin,hips,10)
torso=[
    (.811,.182,.134),(.86,.155,.115),(.921,.15,.111),
    (.961,.156,.117,0,-.006),(1.039,.184,.141,0,-.015),
    (1.093,.191,.142,0,-.015),(1.144,.194,.117),
    (1.178,.17,.092),(1.205,.091,.079)]
rows=[]
for profile,width in zip(torso,[None]*4+[.002,.041,.079,.096,.057]):
    row=section(*profile,n=16,p=.93)
    if width:
        z,rx,ry=profile[:3]
        y=row[0][1]+ry*(1-(1-(width/rx)**(2/.93))**(.93/2))
        row[1]=(width,y,z)
        row[-1]=(-width,y,z)
    rows.append(row)
vest=shell('Waistcoat',rows,navy,hips)
vest.data.materials.append(mat(ivory))
for i in range(4,8):
    for j in (0,15):
        vest.data.polygons[16*i+j].material_index=1
def panel(name,pts,c,par,thick=0):
    return mesh(name,pts,[tuple(range(len(pts)))],c,parent=par,thick=thick)
form('Back collar',[(1.193,.1,.085),(1.219,.083,.079)],ivory,hips,10)
panel('Open neck',[(-.052,-.066,1.213),(0,-.122,1.139),(.052,-.066,1.213),
                   (0,-.084,1.216)],skin,hips,.01)
for s,side in [(1,'L'),(-1,'R')]:
    panel('Collar '+side,[(s*.013,-.119,1.159),(s*.058,-.069,1.224),
        (s*.123,-.08,1.177),(s*.097,-.136,1.109)],ivory,hips,.009)
    panel('Collar stand '+side,[(s*.058,-.069,1.224),(s*.123,-.08,1.177),
        (s*.104,.053,1.176),(s*.062,.057,1.217)],ivory,hips,.009)
for z,y in [(.934,-.12),(1.001,-.145)]:
    tube('Brass button',(0,y+.008,z),(0,y-.008,z),.016,.014,gold,hips,seg=7)
form('Belt',[(.82,.18,.136),(.827,.183,.139),(.878,.164,.126),(.885,.158,.12)],leather,hips,16,.9)
block('Buckle',(0,-.139,.853),(.087,.022,.068),gold,hips)
block('Buckle inset',(0,-.151,.853),(.058,.006,.041),sole,hips)
block('Prong',(-.02,-.157,.853),(.04,.008,.009),gold,hips)

# The rule is angled across one hip. Its ticks sit flush with the face.
angle=(-9,-11,16)
rotation=Euler(tuple(math.radians(a) for a in angle)).to_matrix()
def rulepiece(name,offset,size,c):
    block(name,Vector((.11,-.12,.854))+rotation@Vector(offset),size,c,hips,angle)
rulepiece('Measuring rule',(0,-.01,-.144),(.064,.024,.298),C.yellow)
rulepiece('Rule keeper',(0,.005,-.014),(.079,.061,.036),hide)
rulepiece('Stud',(0,-.027,-.014),(.017,.005,.017),gold)
for i in range(8):
    w=.032 if i%2==0 else .018
    rulepiece('Graduation',(.030-w/2,-.0225,-.051-i*.031),(w,.002,.009),sole)

# Both arms hang loose from the shoulders with a small bend at the elbow.
for s,side in [(1,'L'),(-1,'R')]:
    arm=pivot('Arm'+side,(s*.192,0,1.137),hips)
    fore=pivot('Fore'+side,(s*.253,0,.905),arm)
    form('Blouse '+side,[
        (.91,.062,.066,s*.252),(.962,.087,.089,s*.248),
        (1.002,.081,.088,s*.232),(1.083,.091,.098,s*.212),
        (1.144,.084,.087,s*.198),(1.176,.063,.067,s*.188),
        (1.191,.032,.034,s*.178)],ivory,arm,10)
    form('Sleeve roll '+side,[(.892,.065,.072,s*.258),(.903,.081,.086,s*.256),
        (.943,.086,.091,s*.247),(.955,.077,.084,s*.244)],'#fff0db',arm,10)
    form('Forearm '+side,[(.692,.042,.046,s*.274,-.039),(.742,.044,.05,s*.274,-.029),
        (.842,.058,.063,s*.264,-.005),(.902,.057,.062,s*.255),(.938,.033,.039,s*.251)],skin,fore,9)
    form('Hand '+side,[(.584,.021,.024,s*.266,-.052),(.599,.042,.045,s*.27,-.053),
        (.644,.05,.06,s*.276,-.052),(.682,.045,.055,s*.276,-.046),
        (.713,.039,.043,s*.274,-.035)],skin,fore,9)
    if side=='R':
        form('Wristband',[(.688,.046,.052,-.275,-.041),(.695,.052,.056,-.275,-.039),
             (.721,.052,.056,-.274,-.034),(.726,.047,.052,-.274,-.033)],sole,fore,9)
    form('Thumb '+side,[(.617,.01,.012,s*.243,-.105),(.639,.026,.026,s*.247,-.1),
         (.671,.026,.027,s*.252,-.09),(.698,.012,.013,s*.262,-.072)],skin,fore,7)

# Soft cheeks with a tapered chin. Map the expression directly to the
# polygonal surface so the face reads in profile as well as straight on.
faceprof=[
 (1.251,.046,.065,0,-.073),(1.273,.096,.102,0,-.056),
 (1.31,.148,.142,0,-.04),(1.36,.18,.169,0,-.031),
 (1.407,.193,.18,0,-.023),(1.477,.196,.182,0,-.017),
 (1.542,.182,.17,0,-.011),(1.633,.062,.065,0,0)]
features=[]
def surface(x,z):
    def edge(row):
        pts=section(*row,n=24,p=.88)
        for a,b in zip(pts[:6],pts[1:7]):
            if abs(x)<=b[0]:
                return a[1]+(b[1]-a[1])*(abs(x)-a[0])/(b[0]-a[0])
        return row[4]
    for a,b in zip(faceprof,faceprof[1:]):
        if z<=b[0]:
            return edge(a)+(edge(b)-edge(a))*(z-a[0])/(b[0]-a[0])
def patch(coords,color):
    features.append((coords,color))

def oval(x,z,w,h,c,n=10):
    patch([(x+w*math.cos(math.tau*i/n),z+h*math.sin(math.tau*i/n)) for i in range(n)],c)
for s,side in [(1,'L'),(-1,'R')]:
    form('Ear '+side,[(1.316,.017,.014,s*.191,-.016),(1.35,.039,.035,s*.192,-.016),
         (1.395,.038,.034,s*.19,-.016),(1.421,.017,.015,s*.19,-.016)],skin,head,7)
    form('Earring '+side,[(1.317,.007,.006,s*.207,-.047),(1.334,.017,.014,s*.207,-.047),(1.352,.006,.005,s*.207,-.047)],gold,head,7)
    oval(s*.117,1.364,.031,.013,blush)
    oval(s*.081,1.415,.027,.04,ink,14)
    oval(s*.081,1.397,.016,.012,'#914326')
    oval(s*.081-.007,1.432,.01,.011,ivory,8)
    patch([(s*x,z) for x,z in [(.081,1.446),(.099,1.441),(.121,1.45),(.102,1.425),(.092,1.43)]],ink)
    patch([(s*x,z) for x,z in [(.047,1.477),(.065,1.493),(.088,1.498),(.108,1.491),
                   (.122,1.48),(.092,1.485),(.073,1.482),(.053,1.47)]],'#882618')
form('Nose',[(1.358,.006,.006,0,-.203),(1.369,.016,.016,0,-.202),
             (1.385,.009,.009,0,-.202)],skin,head,7)
patch([(-.054,1.347),(-.025,1.339),(0,1.338),(.025,1.341),(.057,1.35),
     (.037,1.323),(.019,1.309),(0,1.305),(-.016,1.308),(-.034,1.32)],'#64202b')
patch([(-.029,1.319),(-.012,1.324),(.01,1.326),(.029,1.319),(.015,1.31),(0,1.307),(-.015,1.31)],'#ff6962')

# Cut the facial color regions into the same continuous skin surface.
def face_mesh():
    verts=[v for r in faceprof for v in section(*r,n=24,p=.88)]
    def index(i,j): return i*24+(j%24)
    faces=[tuple(reversed(range(24))),tuple(range(len(verts)-24,len(verts)))]
    for i in range(len(faceprof)-1):
        for j in range(-12,12):
            if 1<=i<6 and -4<=j<4:
                continue
            faces.append((index(i,j),index(i,j+1),index(i+1,j+1),index(i+1,j)))
    outline=([index(1,j) for j in range(-4,5)]+[index(i,4) for i in range(2,6)]
        +[index(6,j) for j in range(4,-5,-1)]+[index(i,-4) for i in range(5,1,-1)])
    base=outline+[index(i,j) for i in range(2,6) for j in range(-3,4)]
    planar=[Vector((verts[k][0],verts[k][2])) for k in base]
    paths=[list(range(len(outline)))]
    palette=[skin]
    for region,color in features:
        # Mirrored features need to wind counterclockwise too.
        if sum(a*d-b*c for (a,b),(c,d) in zip(region,region[1:]+region[:1]))<0:
            region=region[::-1]
        paths.append(list(range(len(planar),len(planar)+len(region))))
        planar.extend(Vector(pt) for pt in region)
        palette.append(color)
    pts,_,tris2d,orig,_,regions=geometry.delaunay_2d_cdt(planar,[],paths,1,.00001)
    mapping=[]
    for (x,z),source in zip(pts,orig):
        if source and min(source)<len(base):
            mapping.append(base[min(source)])
        else:
            mapping.append(len(verts))
            verts.append((x,surface(x,z),z))
    colors=[skin]*len(faces)
    for face,layers in zip(tris2d,regions):
        if 0 in layers:
            faces.append(tuple(mapping[i] for i in face))
            colors.append(palette[max(layers)])
    assert set(colors)==set(palette)
    o=mesh('Face',verts,faces,skin,parent=head,smooth=True)
    slots=list(dict.fromkeys(palette))
    for col in slots[1:]:
        o.data.materials.append(mat(col))
    for poly,col in zip(o.data.polygons,colors):
        poly.material_index=slots.index(col)
face_mesh()

# Cap follows the hairline from forehead down to nape.
rows=[]
for t in [0,.12,.36,.58,.78,.93]:
    row=[]
    for i in range(20):
        a=math.tau*i/20
        c=math.cos(a)
        start_angle= -.87+1.19*max(0,c)**1.17
        b=start_angle+(math.pi/2-start_angle)*t
        r=math.cos(b)*(1-.065*(t==0))
        row.append((.225*r*math.sin(a),.009-.224*r*c,1.464+.216*math.sin(b)))
    rows.append(row)
shell('Hair swept back',rows,hair,head,[(0,1,shade)])
sweep('Wide fringe',[
    (-.094,-.127,1.597,.03,.026),(-.055,-.155,1.594,.06,.043),
    (.017,-.178,1.589,.057,.046),(.091,-.174,1.566,.051,.042),
    (.156,-.139,1.538,.046,.038),(.19,-.09,1.496,.032,.029),
    (.2,-.051,1.448,.006,.006)],(0,1,0),copper,head)
sweep('Parted fringe',[
    (-.058,-.148,1.599,.027,.027),(-.105,-.156,1.575,.048,.039),
    (-.16,-.125,1.533,.046,.035),(-.191,-.088,1.476,.033,.032),
    (-.199,-.042,1.441,.007,.009)],(0,1,0),hair,head)
for s,side in [(1,'L'),(-1,'R')]:
    sweep('Temple curl '+side,[
        (s*.162,-.114,1.529,.033,.032),(s*.187,-.097,1.47,.038,.03),
        (s*.182,-.096,1.418,.031,.025),(s*.169,-.109,1.377,.02,.017),
        (s*.17,-.096,1.342,.003,.004)],(1,0,0),hair,head,8)
tube('Ponytail band',(.078,.144,1.557),(.128,.212,1.59),.081,.084,gold,head,seg=12)
sweep('Ponytail',[
    (.115,.198,1.578,.052,.055),(.15,.238,1.584,.082,.08),
    (.184,.268,1.582,.099,.095),
    (.224,.304,1.572,.117,.111),(.263,.336,1.523,.139,.128),
    (.289,.354,1.44,.138,.121),(.275,.338,1.352,.111,.104),
    (.257,.33,1.27,.088,.088),(.265,.357,1.196,.082,.083),
    (.312,.411,1.135,.074,.072),(.38,.47,1.116,.055,.055),
    (.439,.524,1.14,.035,.035),(.465,.55,1.175,.022,.022),(.472,.55,1.225,.002,.002)],(1,-.7,0),hair,head,11)
sweep('Ponytail wave',[
    (.149,.247,1.579,.044,.054),(.241,.246,1.562,.067,.059),
    (.323,.249,1.512,.076,.069),(.366,.269,1.458,.077,.07),(.376,.278,1.39,.074,.069),
    (.342,.269,1.295,.061,.059),(.337,.288,1.228,.043,.042),
    (.391,.34,1.17,.023,.024),(.444,.395,1.172,.003,.002)],(1,-1,0),copper,head,8)

done('mina', limit=5000)
