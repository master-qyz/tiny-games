from kit import *
from mathutils.geometry import delaunay_2d_cdt
from math import pi, sin, cos, radians, degrees, atan2

start()

# Timber, paint and fittings
deep = '#603525'
walnut = '#8F4927'
oak = '#B86531'
honey = '#E19346'
sun = '#FFBA60'
tan = '#CA8047'
split = '#71402C'
blue = '#097E91'
lagoon = '#189CA3'
petrol = '#10516A'
brick = '#D14B37'
rust = '#A63629'
cream = '#FFF5DB'
canvas = '#FFFBE9'
azure = '#1878D6'
cord = '#F8CB77'
gold = mat('#FFB328', .35, .28)
bronze = '#AA4F12'
iron = '#263048'
rubber = '#1C1D2B'
glass = '#184060'

def block(name, at, size, color, b=0, rot=(0,0,0), parent=None):
    o=box(name,at,size,color,bevel=b,rot=rot,parent=parent)
    if b: o.modifiers[0].segments=1
    return o

def tint(o,cols):
    slots={}
    for p,c in zip(o.data.polygons,cols):
        if c not in slots:
            slots[c]=len(slots)
            if slots[c]: o.data.materials.append(mat(c) if isinstance(c,str) else c)
        p.material_index=slots[c]
    return o

def strip(name, rows, colors, loop=False, join=False, smooth=False, parent=None, caps=False):
    n=len(rows[0])
    f=[]; cs=[]
    for i in range(len(rows)-1+int(join)):
        k=(i+1)%len(rows)
        for j in range(n-1+int(loop)):
            m=(j+1)%n
            f.append((i*n+j,i*n+m,k*n+m,k*n+j))
            cs.append(colors(i,j) if callable(colors) else colors[i])
    if caps and join:
        f.extend([tuple(range(0,n*len(rows),n)),tuple(range(n*len(rows)-1,0,-n))])
        cs.extend([cs[0],cs[-1]])
    elif caps:
        f.extend([tuple(reversed(range(n))),tuple(range((len(rows)-1)*n,len(rows)*n))])
        cs.extend([cs[0],cs[-1]])
    return tint(mesh(name,[p for row in rows for p in row],f,cs[0],parent=parent,smooth=smooth),cs)

def pole(name,a,b,r,c,parent=None,n=10):
    return tube(name,a,b,r,color=c,seg=n,parent=parent)

# Waterline z=0. Each station runs from the centre of the stem to the transom.
side=[(0,-6.5),(.84,-6.39),(1.49,-6.03),(1.91,-5.4),(2.13,-4.5),
      (2.20,-3.28),(2.20,-1.65),(2.20,0),(2.20,1.65),(2.20,3.28),
      (2.16,4.72),(2.02,5.73),(1.67,6.25),(1.08,6.5),(0,6.5)]
plan=side+[(-x,y) for x,y in side[-2:0:-1]]
def station(p,d,z):
    x,y=p
    # Raked stem below the rubbing strake
    rake=max(0,.355-z)*.54 if y<0 else max(0,.355-z)*.12
    return Vector((x*(1-d/2.2),y*(1-(d+rake)/6.5),z))
def outline(d,z):
    return [station(p,d,z) for p in plan]
# inset from the gunwale, height, face finish above that edge
profile=[(.69,-.52,deep),(.53,-.44,rust),(.31,-.13,brick),(.194,.30,rust),
 (.19,.335,split),(.133,.36,petrol),(.112,.42,blue),(.080,.766,petrol),
 (.092,.79,split),(.093,.818,tan),(.045,1.215,deep),(.030,1.24,lagoon),
 (.025,1.36,walnut),(.0,1.39,honey),(.0,1.47,sun),(.035,1.5,honey),
 (.235,1.5,oak),(.27,1.465,walnut),(.27,1.38,oak),(.211,1.34,tan),
 (.254,.84,walnut),(.26,.683,deep)]
def hullcolor(i,j):
    if i==9:
        return lagoon if j in (0,2,3,6,9,10,13,14,15,18,21,22,25,27) else [tan,'#B77240',oak][j%3]
    return profile[i][2]

# Broad longitudinal planks, clipped at the inside of the bulwark
def extent(x):
    s=[station(p,.255,.70) for p in side]
    yy=[a.y+(b.y-a.y)*(abs(x)-a.x)/(b.x-a.x) for a,b in zip(s,s[1:])
        if min(a.x,b.x)<=abs(x)<=max(a.x,b.x) and a.x!=b.x]
    return min(yy),max(yy)
mesh('Deck bed',outline(.25,.687),[tuple(range(len(plan)))],split)
for j in range(14):
    x0=(j-7)*1.945/7+.005; x1=x0+1.945/7-.01
    xs=[x0]+sorted(set(t for x,y,z in outline(.255,.7) for t in [x] if x0<t<x1))+[x1]
    p=[(x,extent(x)[0],.7) for x in xs]+[(x,extent(x)[1],.7) for x in xs[::-1]]
    mesh('Sawn deck',p,[tuple(range(len(p)))],['#DD904D','#ECA657','#E69A50','#F0AB61'][j%4])

# Patchy paint, with the exposed wood confined to each strake.
peels=[
 [(0,.16),(.24,.1),(.31,.26),(.65,.23),(.6,.47),(1,.55),(.89,.83),(.37,.79),(.26,.95),(.08,.87)],
 [(0,.37),(.16,.13),(.62,.14),(.57,.31),(.95,.34),(1,.65),(.83,.86),(.23,.78),(.32,.55)],
 [(0,.35),(.3,.28),(.36,.05),(.81,.15),(.78,.36),(1,.51),(.76,.76),(.45,.72),(.36,.94),(.14,.88)],
 [(0,.25),(.72,.07),(1,.39),(.92,.89),(.4,.72),(.31,.94),(.1,.8)]]
wear={}
def flake(i,j,x,y,w,h,c,k):
    shape=[Vector((x+w*u,y+h*v)) for u,v in peels[k%4]]
    wear.setdefault((i,j),[]).append((shape,c))
for j in range(len(plan)):
    q=(j*3+1)%8
    c=tan if hullcolor(9,j)==lagoon else lagoon
    if q!=0:
        flake(9,j,[0,.14,.21,.33,.04,.03,.14,.12][q],[0,.12,.28,.02,.03,.05,.33,0][q],
              [0,.48,.72,.61,.62,.90,.29,.73][q],[0,.8,.71,.67,.95,.87,.59,.99][q],c,q//2+j%2)
    if q in (1,4,6):
        flake(9,j,.73,.08,.21,.34,c,3)
    if q in (0,3,4,6,7):
        flake(6,j,[.41,0,0,.08,.62,0,.05,.26][q],.02 if q%2 else .29,
              [.43,0,0,.25,.34,0,.79,.42][q],.46 if q==6 else .7,tan,j+1)
        if q in (3,7): flake(6,j,.74,.52,.13,.27,honey,3)
    if j in (1,2,5,6,8,11,14,17,19,22,23,26):
        flake(2,j,.05 if q%2 else .39,.51 if q%3 else .21,.21+.045*q,.44 if q%3 else .75,'#C4763B',j)
        if j in (5,11,19,23): flake(2,j,.76,.18,.14,.42,tan,3)
# Cut the islands into the plank faces so no floating paint layers are needed.
def planked_hull():
    n=len(plan)
    verts=[p for d,z,_ in profile for p in outline(d,z)]
    faces=[]; colors=[]
    for i in range(len(profile)-1):
        for j in range(n):
            a=i*n+j; b=i*n+(j+1)%n
            ids=[a,b,b+n,a+n]
            base=hullcolor(i,j)
            if (i,j) not in wear:
                faces.append(ids); colors.append(base)
                continue
            uv=list(map(Vector,[(0,0),(1,0),(1,1),(0,1)]))
            patches=[]; palette=[base]
            for shape,c in wear[i,j]:
                patches.append(tuple(range(len(uv),len(uv)+len(shape))))
                uv+=shape; palette.append(c)
            pts,_,fs,orig,_,regions=delaunay_2d_cdt(uv,[],patches,0,1e-6)
            mapping=[]
            for (u,v),src in zip(pts,orig):
                if src and src[0]<4:
                    mapping.append(ids[src[0]])
                else:
                    mapping.append(len(verts))
                    verts.append(verts[a].lerp(verts[b],u).lerp(verts[a+n].lerp(verts[b+n],u),v))
            for f,inside in zip(fs,regions):
                faces.append(tuple(mapping[t] for t in f))
                colors.append(palette[inside[0]+1 if inside else 0])
    faces.append(tuple(range(n-1,-1,-1))); colors.append(deep)
    tint(mesh('Planked hull and cap rail',verts,faces,colors[0]),colors)
planked_hull()

# Oak stanchions on the vertical plank band
for s in [-1,1]:
    for j in range(1,14):
        p=Vector((s*side[j][0],side[j][1]))
        t=Vector(side[j+1])-Vector(side[j-1])
        angle=degrees(atan2(-s*t.x,t.y))
        block('Frame', station(p,.079 if j==13 else .063,1.013),(.124,.143,.462),walnut,rot=(0,0,angle))
        q=station(p,.245,1.07)
        block('Inner frame',q,(.128,.135,.74),oak,rot=(0,0,angle))

# Passenger saloon, six places on each of two solid slatted benches.
for k,s in enumerate([-1,1]):
    x=1.12*s
    for y in [-2.72,-.93,.93,2.52]:
        block('Bench trestle',(x,y,.91),(.57,.17,.44),walnut)
    block('Apron',(x,-.10,1.057),(.34,6,.17),oak)
    for d in [-1,1]:
        block('Seat board',(x+.169*d,-.10,1.155),(.319,6.08,.11),honey,.024)
    for i in range(6):
        pivot('Seat'+str(1+6*k+i),(x-.062*s,i-.1-2.5,1.21))
pivot('Captain',(0,-4.47,.70))

# Awning frame
for y in [-3.32,-.20,2.92]:
    for s in [-1,1]:
        x=1.79*s
        block('Canopy post',(x,y,1.68),(.18,.19,1.96),oak)
        for z in [1.47,2.42]:
            block('Post collar',(x,y,z),(.206,.215,.095),gold)
        block('Knee',(1.503*s,y,2.352),(.138,.148,.843),honey,rot=(0,-45*s,0))
    block('Tie beam',(0,y,2.65),(3.77,.173,.106),honey)
for s in [-1,1]:
    block('Eave rail',(s*1.84,-.2,2.61),(.19,6.75,.147),walnut)
# Curved cloth with individual scalloped falls
def arch(x): return 3-.315*(x/2)**2
def roofline(y,rise=0):
    return [(x,y,arch(x)+rise) for x in [-2,-1.5,-1,-.5,0,.5,1,1.5,2]]
Y=[-3.63+6.81*i/9 for i in range(10)]
stripes=[azure if i%2==0 else canvas for i in range(9)]
# Closed arch with blue hemmed ends
def hem(y,s):
    return [roofline(y+s*d,h) for d,h in [(.035,-.033),(.035,-.112),(.009,-.135),(-.04,-.135),(-.04,-.054)]]
arches=[roofline(y) for y in Y]+hem(Y[-1],1)+[roofline(y,-.054) for y in Y[-2:0:-1]]+hem(Y[0],-1)[::-1]
strip('Striped canvas',arches,stripes+[azure]*5+stripes[::-1]+[azure]*5,join=True,caps=True)
for s in [-1,1]:
    v=[]; f=[]; cols=[]
    for j,(y,ye) in enumerate(zip(Y,Y[1:])):
        pts=[(s*2,y,arch(2)),(s*2,ye,arch(2))]
        pts.extend((s*2,y+t*(ye-y),z) for t,z in [(1,2.55),(.88,2.43),(.66,2.37),(.34,2.37),(.12,2.43),(0,2.55)])
        i=len(v)
        if j==0:
            f.append(tuple(range(8))); v+=pts
        else:
            prev=f[-1]
            f.append((prev[1],i,i+1,i+2,i+3,i+4,i+5,prev[2]))
            v+=pts[1:7]
        cols.append(stripes[j])
    tint(mesh('Scalloped valance',v,f,cols[0],thick=.032),cols)

# Planked wheelhouse. A small overhang and deep window reveals.
cy=4.59
block('Wheelhouse',(0,cy,2.305),(2.80,2.48,3.21),'#B49064',.06)
for j in range(9):
    block('White siding',(0,cy,1.508+j*.281),(2.84,2.52,.258),cream)
for x in [-1.375,1.375]:
    for y in [cy-1.224,cy+1.224]:
        block('Corner board',(x,y,2.60),(.147,.148,2.61),canvas)
block('Waist rail',(0,cy,2.46),(2.96,2.64,.12),honey,.023)
def panel(name,x,y,z,w,d,h,c,a,b=0):
    t=radians(a)
    return block(name,(cos(t)*x-sin(t)*y,cy+sin(t)*x+cos(t)*y,z),(w,d,h),c,b,rot=(0,0,a))
for a in [0,90,180,270]:
    D=1.26 if a%180==0 else 1.42
    for s in [-1,1]:
        x=s*(.644 if D==1.26 else .572)
        W=1.09 if D==1.26 else 1.01
        panel('Window casing',x,-D-.03,3.09,W,.102,1.1,walnut,a,.042)
        panel('Recess',x,-D-.081,3.09,W-.125,.032,.966,glass,a)
        t=radians(a)
        w=W/2-.1
        def reflect(u,v):
            return (cos(t)*(x+u)+sin(t)*(D+.101),cy+sin(t)*(x+u)-cos(t)*(D+.101),3.12+v)
        pane=[reflect(u,v) for u,v in [(-w,.417),(w,.417),(w,.234),(-w,-.13),(w,-.417),(-w,-.417)]]
        tint(mesh('Sea glass',pane,[(0,1,2,3),(3,2,4,5)],'#66C7E8',thick=.022),['#66C7E8','#277EAC'])
        panel('Sill',x,-D-.095,2.575,W+.047,.168,.095,honey,a)
# Entrance facing the centre aisle
block('Door jamb',(0,3.296,1.583),(1.173,.11,1.773),walnut,.023)
block('Door',(0,3.232,1.577),(1.027,.045,1.675),blue)
for z in (1.15,1.945):
    block('Door panel',(0,3.206,z),(.79,.025,.606),petrol)
pole('Latch',(.382,3.13,1.595),(.382,3.226,1.595),.062,gold,n=8)
# Arched red roof
roofX=[-1.71,-1.61,-1.26,-.72,0,.72,1.26,1.61,1.71]
def cabinroof(y,d):
    return [(x,y,4.29-.31*(x/1.71)**2+d) for x in roofX]
strip('Vermilion roof',[cabinroof(y,d) for y,d in [(3.01,-.227),(2.97,-.16),(2.97,-.06),(3.06,0),(6.12,0),(6.21,-.06),(6.21,-.16),(6.17,-.227)]],
      [rust,C.red,'#FF6042','#EE3934','#FF6042',C.red,rust,walnut],join=True)
for s in (-1,1):
    block('Roof verge',(1.71*s,cy,3.873),(.145,3.26,.26),rust,.047)
for y in (3.325,5.855):
    strip('Gable',[[ (x,y,3.766) for x in roofX[1:-1]],cabinroof(y,-.2)[1:-1]],[cream]).modifiers.new('Plank','SOLIDIFY').thickness=.08

# Bell swings from the pin underneath the projecting bracket
block('Bell davit',(0,2.96,3.952),(.182,1.16,.204),oak,.024)
pole('Pin',(-.156,2.56,3.846),(.156,2.56,3.846),.061,gold)
bell=pivot('Bell',(0,2.56,3.846))
lathe('Ships bell',(0,2.56,3.26),[(.355,0),(.377,.058),(.289,.136),(.235,.345),(.221,.414),(.159,.496),(.066,.527),(.06,.612)],gold,bell,seg=16)
pole('Bell rim',(0,2.56,3.307),(0,2.56,3.334),.372,bronze,bell,16)
ball('Clapper',(0,2.56,3.222),.103,bronze,bell,seg=10)

# A life preserver on the aft bulkhead
def circle(a): return (cos(a),sin(a))
def donut(name,pos,r,profile,n,c,normal='x',smooth=True,parent=None):
    def point(i,d,z):
        u,v=circle(2*pi*i/n)
        x,y=(r+d)*u,(r+d)*v
        return Vector(pos)+Vector((z,x,y) if normal=='x' else (x,z,y))
    rows=[[point(i,d,z) for i in range(n)] for d,z in profile]
    return strip(name,rows,c,True,True,smooth,parent)
donut('Life buoy',(0,5.951,1.982),.377,[(.118*u,.118*v) for u,v in [circle(j*pi/4) for j in range(8)]],24,
      lambda i,j: canvas if j%6 in (2,3) else '#F44525','y')

# Thick hemp warp wound around the bow bitt
py=-5.65
lathe('Mooring bitt',(0,py,0),[(.28,.7),(.28,.836),(.21,.89),(.212,1.967),(.261,2.005),(.261,2.166),(.223,2.21)],oak,seg=12)
pole('End grain',(0,py,2.20),(0,py,2.224),.222,sun,n=12)
pole('Foot band',(0,py,.804),(0,py,.89),.279,iron,n=12)
rope=pivot('Rope',(0,py,1.72))
def cable(name,points,r,color,parent=None,n=6):
    pts=list(map(Vector,points)); rows=[]
    for i,p in enumerate(pts):
        v=(pts[min(len(pts)-1,i+1)]-pts[max(0,i-1)]).normalized()
        if i==0:
            b=v.orthogonal().normalized()
        a=b.cross(v).normalized()
        b=v.cross(a).normalized()
        rows.append([p+r*(a*cos(j*2*pi/n)+b*sin(j*2*pi/n)) for j in range(n)])
    o=strip(name,rows,lambda i,j:color,True,False,True,parent,caps=True)
    if not parent: return o
    for p,v in [(pts[0],pts[1]),(pts[-1],pts[-2])]:
        pole('Whipping',p,p+(v-p).normalized()*.041,r*1.035,walnut,parent,n)
    return o

coil=[(.271*cos(i*pi/7),py+.271*sin(i*pi/7),1.427+i*.0094) for i in range(55)]
coil.extend([(.287,py-.132,1.921),(.35,py-.017,1.822),(.378,py+.007,1.612),(.374,py+.068,1.35),(.335,py+.145,1.205)])
cable('Hemp turns',coil,.068,cord,rope)

# Three rubber fenders on the starboard rail
for y in [-4.22,0,4.22]:
    x=2.32 if y==0 else 2.28
    z=.68
    prof=[(-.164,-.091),(-.125,-.155),(.072,-.155),(.137,-.106),(.152,-.06),(.152,.067),(.139,.11),(.08,.154),(-.066,.154),(-.092,.164),(-.132,.164),(-.164,.115)]
    donut('Tyre',(x,y,z),.453,prof,20,lambda i,j: '#323342' if i in [3,4,5,9] else rubber)
    for offset in [-.055,.055]:
        cable('Fender lashing',[(x-.356,y+offset,1.308),(x-.41,y+offset,1.46),(x-.347,y+offset,1.552),(x-.127,y+offset,1.553),
        (x+.044,y+offset,1.512),(x+.178,y+offset,1.309),(x+.196,y+offset,1.09),(x+.123,y+offset,.95),(x-.167,y+offset,.925),(x-.21,y+offset,1.066)],.053,cord)

# Sweep, stowed outboard in its bronze crutch
def shaft(t):
    return Vector((-2.425,-.73+t,1.249-.143*t))
oar=pivot('Oar',shaft(0))
block('Rowlock base',(-2.224,-.73,1.245),(.46,.245,.22),walnut,.03)
pole('Rowlock pin',(-2.43,-.73,1.14),(-2.43,-.73,1.395),.083,gold)
tube('Ash loom',shaft(-3.74),shaft(3.24),.098,.133,sun,oar,seg=12)
for t,u,r,c in [(-3.85,-3.22,.127,walnut),(-3.26,-3.15,.12,gold),(-.25,.25,.144,iron),(-.29,-.20,.15,gold),(.20,.29,.15,gold),(3,3.31,.161,walnut)]:
    pole('Oar fitting',shaft(t),shaft(u),r,c,oar,10)
def paddle(t,w,b):
    return [shaft(t)+Vector((dx,.143*dz,dz)) for dx,dz in [(-b,0),(-.046,w),(.046,w),(b,0),(.046,-w),(-.046,-w)]]
blade=[(3.21,.125,.109),(3.75,.33,.115),(5.38,.391,.093),(5.57,.393,.093),(5.73,.38,.081),(5.866,.29,.069),(5.912,.12,.057)]
strip('Broad paddle',[paddle(*p) for p in blade],[honey,sun,C.red,cream,honey,honey],True,parent=oar,caps=True)
# Batch the stationary meshes for the game. The interactive fittings keep
# their individual pivots and the empty spawn points stay in world space.
bpy.ops.object.select_all(action='DESELECT')
fixed=[o for o in bpy.context.scene.objects if o.type=='MESH' and o.parent is None]
for part in fixed:
    part.select_set(True)
bpy.context.view_layer.objects.active=bpy.data.objects['Planked hull and cap rail']
bpy.ops.object.convert(target='MESH')
bpy.ops.object.join()
bpy.context.object.name='Ferry'
done('ferry', limit=11000)
