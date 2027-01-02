from kit import *
from math import pi, sin, cos, radians

start()
cream='#fff1d6'
paint='#e44636'
blue='#147dad'
deep='#14486a'
honey='#e19a49'
oak='#b56831'
cedar='#88421f'
choc='#60321f'
brass='#ffb52c'
cord='#ffbe50'
iron='#495069'
steel='#b2c4d0'
red='#ee2530'
ivory='#fff9e9'

def timber(name,at,size,c=oak,r=.018,parent=None,rot=(0,0,0)):
    o=box(name,at,size,c,parent,bevel=r,rot=rot)
    if r:
        o.modifiers['b'].segments=1
        o.modifiers.new('normals','WEIGHTED_NORMAL')
    return o

def rod(name,a,b,r,c=oak,n=10,p=None):
    o=tube(name,a,b,r,color=c,parent=p,seg=n)
    for f in o.data.polygons:
        if len(f.vertices)>4:f.use_smooth=False
    return o

def multi(name,v,f,colors,smooth=False):
    o=mesh(name,v,f,colors[0],smooth=smooth)
    ids={colors[0]:0}
    for face,col in zip(o.data.polygons,colors):
        if col not in ids:
            ids[col]=len(ids)
            o.data.materials.append(mat(col))
        face.material_index=ids[col]
    return o

# A tube with just one cross-section at each control point.
def bend(name,points,r,c,n=6,parent=None):
    pts=list(map(Vector,points))
    v=[];f=[]
    for i,pt in enumerate(pts):
        axis=(pts[min(len(pts)-1,i+1)]-pts[max(i-1,0)]).normalized()
        if not i: u=axis.orthogonal().normalized()
        t=axis.cross(u).normalized()
        u=t.cross(axis)
        for j in range(n):
            a=2*pi*j/n
            v.append(pt+r*(u*cos(a)+t*sin(a)))
            if i:
                k=(i-1)*n+j
                l=(i-1)*n+(j+1)%n
                f.append((k,l,l+n,k+n))
    f+=[tuple(range(n)),tuple(range(len(v)-n,len(v)))]
    return mesh(name,v,f,c,parent=parent,smooth=True)

# A series of cross sections, given as (fore/aft, half beam, sheer).
frames=[(-3.25,0,.245),(-3.13,.40,.20),(-2.90,.695,.15),(-2.58,.90,.10),
        (-2.17,1.045,.056),(-1.66,1.12,.023),(-1.08,1.15,.004),
        (-.49,1.15,0),(.21,1.15,0),(.95,1.15,.006),(1.55,1.15,.02),
        (2.12,1.105,.05),(2.60,1.025,.083),(2.96,.88,.124),
        (3.18,.66,.16),(3.25,.39,.17),(3.25,0,.17)]
stations=frames+[(y,-x,h) for y,x,h in frames[-2:0:-1]]
N=len(stations)
# Each strake has its own paint pattern and a slightly rolled lower edge.
strakes=[
    [deep]*16,
    [blue,blue,cream,blue,blue,deep,blue,blue,blue,deep,blue,blue,blue,paint,blue,blue],
    [paint,cream,cream,blue,paint,paint,cream,cream,blue,blue,cream,paint,blue,blue,cream,paint],
    [cream,paint,paint,cream,cream,blue,cream,paint,blue,cream,paint,cream,cream,paint,blue,cream]]
levels=[(-.34,.55,.889,.14,deep),(-.205,.77,.922,.35,0),
        (-.052,.87,.952,.58,1),(-.036,.862,.951,.59,choc),(-.024,.889,.955,.60,blue),
        (.135,.929,.975,.74,2),(.150,.919,.974,.75,choc),(.161,.945,.978,.76,cedar),
        (.337,.98,.994,.94,3),(.354,.972,.991,.95,cedar),
        (.366,.995,.999,.97,cream),(.39,1,1,1,cream),(.49,1,1,1,cream),
        (.526,.979,.995,1,ivory),(.526,.89,.959,1,cream),(.505,.874,.954,1,cream),
        (.446,.875,.953,0,oak)]
def plankpoint(st,l):
    y,x,h=st
    z,sx,sy,sh,_=levels[l]
    return (x*sx,y*sy,z+h*sh)
V=[]; F=[]; cols=[]
for j,lv in enumerate(levels):
    V.extend(plankpoint(st,j) for st in stations)
    if j:
        for i in range(N):
            a=(j-1)*N+i
            b=(j-1)*N+(i+1)%N
            F.append((a,b,b+N,a+N))
            c=lv[-1]
            cols.append(strakes[c][min(i,N-1-i)] if isinstance(c,int) else c)
F.extend([tuple(range(N)),tuple(range(len(V)-N,len(V)))])
cols.extend([deep,cedar])
# Inlay chips along the bottoms of the planks, sharing vertices with the seams.
for i,j,u,w,h,c in [(3,8,.05,.41,.34,oak),(5,5,.45,.5,.42,cedar),(6,8,.24,.38,.36,paint),
                    (7,5,.52,.35,.28,oak),(8,8,.62,.36,.48,paint),(9,5,.1,.43,.4,cream),
                    (10,8,.48,.32,.34,oak),(12,5,.05,.52,.39,cedar),(12,8,.56,.32,.5,blue),
                    (1,8,.12,.4,.34,cream),(13,8,.18,.32,.53,cream)]:
    for k in (i,N-1-i):
        idx=(j-1)*N+k
        a,b,d,e=F[idx]
        p,q,r,t=map(lambda index:Vector(V[index]),(a,b,d,e))
        first=len(V)
        for x,z in [(0,0),(.09,.53),(.35,.54),(.43,.97),(.70,1),(.75,.60),(.89,.63),(1,0)]:
            f=u+w*x
            V.append(tuple(p.lerp(q,f).lerp(t.lerp(r,f),z*h)))
        cut=tuple(range(first,first+8))
        F[idx]=(a,*cut,b,d,e)
        F[idx-N]=(a-N,b-N,b,cut[-1],cut[0],a)
        F.append(cut)
        cols.append(c)
shell=multi('Painted clinker hull',V,F,cols,True)
for f in shell.data.polygons:
    if f.index//N not in (0,1,4,7,11):f.use_smooth=False

# Flat boards laid across the boat, tucked into the inner bulwark
def breadth(y):
    for (s,x,_),(t,w,_) in zip(frames,frames[1:]):
        if s<=y/.96<=t:
            return .91*(x+(w-x)*(y/.96-s)/(t-s))
    return 0
V=[];F=[];cols=[]
for k in range(20):
    a=-3.12+k*.312+.005
    b=a+.302
    edge=[a]+[y*.96 for y,x,h in frames if a<y*.96<b]+[b]
    pts=[(breadth(y),y,.45) for y in edge]
    pts+=[(-x,y,z) for x,y,z in pts[::-1]]
    l=len(V)
    V+=pts
    F.append(tuple(range(l,len(V))))
    cols.append(['#ce8448','#dc9050','#d58a4c','#e09a59'][k%4])
multi('Sun warmed deck',V,F,cols)

# Black sidewall fenders with a flattened tread and a rounded inner lip
def fender(x,y,z):
    prof=[(.182,-.087),(.235,-.121),(.30,-.11),(.355,-.07),(.355,.07),(.30,.11),(.235,.121),(.182,.087),(.166,0)]
    v=[];f=[];colors=[]
    n=16
    for i in range(n):
        a=2*pi*i/n
        for j,(r,d) in enumerate(prof):
            v.append((x+d,y+r*cos(a),z+r*sin(a)))
            k=i*len(prof)+j
            l=i*len(prof)+(j+1)%len(prof)
            f.append((k,l,(l+len(prof))%(n*len(prof)),(k+len(prof))%(n*len(prof))))
            colors.append(['#272535','#20202b','#2e2d39','#171a25','#2d2d37','#23242e','#2d2f3d','#141721','#141721'][j])
    multi('Rubber tire',v,f,colors,True)
    for d in [-.047,.047]:
        pts=[(x-.32,y+d,.46),(x-.32,y+d,.63),(x-.17,y+d,.64),(x+.085,y+d,z+.384),
             (x+.148,y+d,z+.277),(x+.096,y+d,z+.15),(x-.075,y+d,z+.138),(x-.111,y+d,z+.25)]
        bend('Fender lash',pts,.042,cord)
    rod('Belaying pin',(x-.32,y-.115,.472),(x-.32,y+.115,.472),.042,cedar,8)
fender(1.175,-2.04,.19)
fender(1.19,2.01,.18)

# Four uprights and a frame beneath the cloth
for side in [-1,1]:
    for y in [-1.425,1.8]:
        x=.265 if side==1 and y==1.8 else .805*side
        timber('Canopy post',(x,y,1.34),(.17,.17,1.78),oak,.025)
        timber('Post shoe',(x,y,.54),(.234,.234,.192),cedar,.02)
        timber('Foot trim',(x,y,.63),(.244,.244,.061),steel,0)
    timber('Long rail',(.896*side,.215,2.051),(.19,3.58,.185),cedar,.024)
for y in [-1.425,1.8]:
    timber('Tie beam',(0,y,2.18),(2.19,.166,.17),oak,.024)
    for side in [-1,1]:
        rod('Beam peg',(1.075*side,y,2.18),(1.145*side,y,2.18),.07,brass,8)
    # Short king posts support the ridge underneath the tent.
    timber('Ridge support',(0,y,2.287),(.18,.17,.154),oak,0)
timber('Ridge',(0,.215,2.323),(.135,3.66,.172),cedar,0)

# Stitched canvas follows a transverse arch with a slight dip along the ridge
def sag(y):return .104*((y-.215)/1.87)**2-.131
roof=[(-1.066,2.302),(-.99,2.389),(-.57,2.507),(0,2.55),(.57,2.507),(.99,2.389),(1.066,2.302)]
for i in range(11):
    a=.215+(i-5.5)*.34
    b=a+.34
    c=red if i%2==0 else ivory
    v=[];f=[]
    for y in (a,b):
        v.extend((x,y,z+sag(y)) for x,z in roof)
    for j in range(6):f.append((j,j+1,j+8,j+7))
    for side,j in [(-1,0),(1,6)]:
        k=len(v)
        for dy,dz in [(0,.11),(.023,.164),(.073,.196),(.267,.196),(.317,.164),(.34,.11)]:
            v.append((side*(1.076+.12*dz),a+dy,2.302+sag(a+dy)-dz))
        f.append((j,*range(k,k+6),j+7))
    o=mesh('Sunshade stripe',v,f,c,smooth=True,thick=.054)
    o.modifiers['t'].use_even_offset=True

# Dockside weighing beam
X=.22
Y=-2.64
def post(name,z1,z2,r,c):
    rod(name,(X,Y,z1),(X,Y,z2),r,c,12)
post('Scale footing',.45,.69,.267,cedar)
post('Foot band',.655,.739,.235,iron)
post('Scale upright',.68,2.04,.145,oak)
post('Hub',1.625,1.87,.184,iron)
post('Finial',1.96,2.085,.156,honey)
lathe('Brass cap',(X,Y,2.075),[(.15,0),(.14,.028),(.10,.062)],brass,seg=10)
post('Base hoop',.49,.55,.275,honey)
beam=pivot('Beam',(X,Y,1.746))
rod('Axle',(X-.21,Y,1.746),(X+.208,Y,1.746),.079,steel,10,beam)
rod('Bolt',(X+.193,Y,1.746),(X+.234,Y,1.746),.052,brass,6,beam)
bend('Balance arm',[(X,Y,1.746),(X,Y+.25,1.84),(X,Y+.56,1.90),(X,Y+.96,1.935)],.077,oak,8,beam)
P=-1.945
rod('Scale band',(X,P-.042,1.895),(X,P+.042,1.908),.091,iron,10,beam)
rod('End cap',(X,Y+.886,1.93),(X,Y+.983,1.935),.09,brass,10,beam)
pan=pivot('Pan',(X,P,1.88),beam)
ring('Shackle',(X,P,1.822),.078,.023,brass,pan,(0,90,0),seg=8)
for i in range(3):
    a=2*pi*i/3+pi
    end=(X+.427*cos(a),P+.427*sin(a),1.)
    rod('Sling',(X,P,1.754),end,.03,cord,7,pan)
    rod('Rope knot',end,(end[0]-.018*cos(a),end[1]-.018*sin(a),1.056),.042,cord,7,pan)
rod('Sling knot',(X,P,1.69),(X,P,1.777),.054,cedar,8,pan)
o=lathe('Wooden weighing bowl',(X,P,0),[(.26,.756),(.35,.804),(.416,.934),(.451,.94),(.458,1.014),(.38,1.014),(.321,.852),(.26,.829)],oak,pan,14)
for c in [honey,cedar]:o.data.materials.append(mat(c))
for face in o.data.polygons:
    j=face.index%7
    face.material_index=1 if j in (2,3,4) else (2 if j==0 or j==6 else 0)
    face.use_smooth=False
    if j==1 and (face.index//7)%2:
        face.material_index=2

# Wooden rack with hanging blank tags and forged hooks
timber('Shop back',(.425,1.815,1.061),(.107,2.08,1.23),cedar,0)
for i in range(7):
    timber('Panel',(.49,.92+i*.295,1.08),(.048,.288,1.168),[oak,'#a35729'][i%2],0)
for y in [.78,2.012,2.854]:
    timber('Stile',(.543,y,1.101),(.164,.098,1.312),oak,.017)
    rod('Peg',(.74 if y<2.1 else .62,y,1.575),(.787 if y<2.1 else .656,y,1.575),.03,brass,8)
timber('Skirting',(.538,1.82,.526),(.132,2.18,.162),cedar,0)
timber('Crown',(.5,1.82,1.678),(.22,2.25,.115),honey,.018)
rod('Hook rail',(.711,.684,1.574),(.711,2.065,1.574),.056,honey)
for y in [.78,2.012]:
    rod('Socket',(.57,y,1.574),(.746,y,1.574),.076,cedar)
def plate(name,x,y,z,w,h,r,depth,c):
    v=[]
    for sy,sz,ang in [(1,1,0),(-1,1,90),(-1,-1,180),(1,-1,270)]:
        for j in [0,45,90]:
            a=radians(ang+j)
            v.append((x,y+sy*(w/2-r)+r*cos(a),z+sz*(h/2-r)+r*sin(a)))
    return mesh(name,v,[tuple(range(12))],c,thick=depth)
for i in range(4):
    y=.94+i*.304
    pts=[(.633,y,1.541),(.633,y,1.607),(.697,y,1.65),(.762,y,1.636),(.79,y,1.573),
         (.79,y,1.508),(.79,y+.076,1.45),(.79,y+.076,1.341),
         (.79,y+.044,1.297),(.79,y-.036,1.297),(.79,y-.079,1.34),(.79,y-.079,1.395)]
    bend('Iron hook',pts,.022,'#c1d2e1',5)
    pivot('Hook'+str(i+1),(.79,y,1.32))
    rod('Badge cord',(.58,y,.942),(.58,y,1.646),.017,cord,6)
    plate('Sign edge',.59,y,.885,.272,.213,.045,.076,honey)
    plate('Blank price board',.632,y,.891,.252,.185,.042,.018,'#ffcb73')

# Illustrated paper sign on the starboard end of the display
plate('Paper shadow',.523,2.432,1.131,.753,.898,.043,.022,choc)
plate('Poster',.541,2.432,1.137,.735,.881,.026,.018,ivory)
def decal(name,x,pts,c):
    v=[(x,2.432+y,1.13+1.15*z+.28*y) for y,z in pts]
    mesh(name,v,[tuple(range(len(v)))],c,thick=.009)
decal('Boat silhouette',.554,[(-.32,.08),(-.265,-.06),(-.193,-.142),(.18,-.142),(.257,-.072),(.319,.08),(.176,.149),(-.159,.149)],C.navy)
decal('Waterline',.554,[(-.21,-.18),(.22,-.18),(.12,-.209),(-.14,-.209)],blue)
decal('Cockpit',.56,[(-.266,.072),(-.125,.116),(.159,.116),(.264,.072),(.145,.031),(-.125,.031)],'#467eae')
decal('Gunwale',.562,[(-.297,.077),(-.17,.045),(.136,.045),(.302,.081),(.276,.046),(.133,.008),(-.16,.008),(-.28,.041)],cream)
for dy in [-.146,-.022,.102]:
    decal('Thwart',.567,[(dy,.04),(dy+.025,.04),(dy+.061,.117),(dy+.033,.117)],honey)
for y in [2.123,2.741]:
    for z in [.757,1.51]:
        rod('Tack',(.548,y,z),(.574,y,z),.021,brass,7)

# A small glass shell jar on a ledge at the far corner of the awning
J=(.805,1.82)
timber('Jar ledge',(*J,2.504),(.55,.54,.086),cedar,.018)
timber('Jar bracket',(*J,2.358),(.21,.17,.27),oak,.016)
glass=mat('#79deff',rough=.18)
shader=glass.node_tree.nodes.get('Principled BSDF')
shader.inputs['Alpha'].default_value=.19
glass.surface_render_method='BLENDED'
lathe('Glass jar',(*J,2.545),[(.158,0),(.193,.042),(.193,.245),(.149,.302),(.149,.344)],glass,seg=12)
for z,r in [(2.566,.176),(2.888,.16)]:
    rod('Jar rim',(*J,z-.018),(*J,z+.018),r,'#78d6eb',12)
def scallop(dx,dy,z,angle,c):
    # Fan of flutes enclosing a low convex shell
    v=[(0,0,0),(-.05,0,.07)]
    f=[]
    for i in range(13):
        a=radians(-56+i*112/12)
        r=.127 if i%2 else .114
        v.append((.025 if i%2 else .01,r*sin(a),r*cos(a)))
        if i:
            f.extend([(0,i+1,i+2),(1,i+2,i+1)])
    f.extend([(0,1,2),(0,14,1)])
    mesh('Scallop',v,f,c,at=(J[0]+dx,J[1]+dy,2.545+z),rot=(angle,0,0))
scallop(.095,-.02,.037,21,'#ff9167')
scallop(.059,.025,.048,-24,ivory)
scallop(.052,-.024,.112,12,'#ffcc68')
scallop(-.035,.006,.031,-13,C.coral)
rod('Gleam',(.94,1.687,2.698),(.94,1.687,2.771),.012,ivory,6)
pivot('ChairSpot',(0,-.28,.45))

done('fishboat', limit=8000)
