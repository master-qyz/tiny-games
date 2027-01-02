from kit import *

start()

# The bow is at y = -4.10. The flat transom is at +3.42 and the engines
# reach +4.10. Heights are measured from the waterline at z = 0.
# Sheer line, from the stem around the port quarter to mid-transom.
# Each station gives y, half beam, lift, and the inward direction of the trim.
stations = [
    (-4.10, 0,    .48,   0,   1),
    (-4.055,.113, .46,  -.56, .82),
    (-3.90, .329, .401, -.68, .73),
    (-3.64, .569, .306, -.81, .59),
    (-3.29, .788, .201, -.9,  .43),
    (-2.87, .966, .112, -.95, .31),
    (-2.36,1.085, .046, -.986,.17),
    (-1.76,1.16,  .012, -1,   .08),
    (-1,   1.195, 0,    -1,   .027),
    ( 0,   1.20,  0,    -1,   0),
    ( 1.12,1.195, 0,    -1,  -.012),
    ( 2.18,1.17,  0,    -1,  -.04),
    ( 3.11,1.122, 0,    -1,  -.06),
    ( 3.23,1.095, 0,    -.92,-.39),
    ( 3.335,1.03, 0,    -.71,-.71),
    ( 3.40,.925,  0,    -.38,-.92),
    ( 3.42,.812,  0,     0,  -1),
    ( 3.42,0,     0,     0,  -1),
]

def surround(half):
    return half + [(-x,y,z) for x,y,z in half[-2:0:-1]]

def finish(o, colors, hard=()):
    slots={}
    for p,c in zip(o.data.polygons,colors):
        if c not in slots:
            if not slots:
                o.data.materials[0]=mat(c)
            else:
                o.data.materials.append(mat(c))
            slots[c]=len(slots)
        p.material_index=slots[c]
    for e in o.data.edges:
        if tuple(sorted(e.vertices)) in hard:
            e.use_edge_sharp=True
    return o

def loft(name,rows,parent=None,at=(0,0,0),rot=(0,0,0),keel=False):
    # Rows carry the surface colour going to the next loop and a crease flag.
    v=[]; faces=[]; cols=[]; hard=set()
    n=len(rows[0][0])
    for i,(loop,col,crease) in enumerate(rows):
        v.extend(loop)
        for j in range(n):
            a=i*n+j; b=i*n+(j+1)%n
            if i+1<len(rows):
                faces.append((a,b,b+n,a+n)); cols.append(col)
            if crease or i in (0,len(rows)-1):
                hard.add(tuple(sorted((a,b))))
    faces.append(tuple(range(len(v)-n,len(v))))
    cols.append(rows[-1][1])
    if keel:
        # Pair the chines across the centre line, with a shallow V underneath.
        m=n//2
        spine=[0]
        for x,y,z in v[1:m]:
            spine.append(len(v))
            v.append((0,y,z-.082*x/.59))
        spine.append(m)
        for i in range(m):
            for sign in (1,-1):
                strip=[sign*i%n,sign*(i+1)%n,spine[i+1],spine[i]]
                faces.append(tuple(dict.fromkeys(strip)))
                cols.append(rows[0][1])
    else:
        faces.append(tuple(reversed(range(n))))
        cols.append(rows[0][1])
    return finish(mesh(name,v,faces,cols[0],at,parent,rot,smooth=True),cols,hard)

# The exterior laps roll into a white cap, then a maple inwale and cedar lining.
ink='#112958'; blue='#153974'; mid='#174385'; top='#1b4b91'
rim='#fffaf3'; maple='#ecb778'; cedar='#bd7745'; oak='#a56138'
floor='#99532f'; seat='#f1c28b'

def section(z,scale,rake,inset,lift):
    return surround([(w*scale+nx*inset, y+(.145-.082*y)*rake+ny*inset,
                      z+rise*lift) for y,w,rise,nx,ny in stations])
shell=[]
def layer(z,scale,rake,inset,lift,c,crease=False):
    shell.append((section(z,scale,rake,inset,lift),c,crease))
layer(-.318,.59/1.2,1.36,0,.56,ink)
layer(-.272,.672, 1.09, 0,.735,blue)
layer(-.205,.774, .88, 0,.84,blue)
layer(-.015,.866,.51, 0,.88,ink,True)
layer(.002,.856, .50, 0,.88,mid,True)
layer(.032,.88,  .47, 0,.89,mid)
layer(.294,.932, .26, 0,.94,ink,True)
layer(.31, .921, .25, 0,.94,top,True)
layer(.34, .949, .22, 0,.95,top)
layer(.625,.978, .035,0,1,ink,True)
layer(.633,.997, .01, 0,1,rim,True)
layer(.650,1,    0,   0,1,rim)
layer(.722,1,    0,   0,1,rim)
layer(.75, 1,    0, .028,1,rim)
layer(.75, 1,    0, .118,1,maple,True)
layer(.75, 1,    0, .164,1,maple)
layer(.728,1,    0, .183,1,maple)
layer(.637,1,    0, .183,1,oak,True)
layer(.623,1,    0, .169,1,cedar,True)
layer(.365,.95, .21,.17,.65,oak,True)
layer(.349,.95, .21,.17,.65,cedar,True)
layer(.092,.893, .54,.172,0,floor,True)
# The sole stops short of the raked stem under the raised foredeck.
sole=shell[-1][0]
sole[:]=[(x,y+.68*max(0,-3.29-y),z) for x,y,z in sole]
loft('Clinker hull',shell,keel=True)

# Cut longitudinal boards to the outline of the cockpit and foredeck.
def clip(poly,axis,cut,sign):
    out=[]
    for a,b in zip(poly,poly[1:]+poly[:1]):
        u=(a[axis]-cut)*sign; v=(b[axis]-cut)*sign
        if u>=0: out.append(a)
        if (u<0)!=(v<0):
            out.append(tuple(x+(y-x)*u/(u-v) for x,y in zip(a,b)))
    return out

def boards(name,outline,level,depth,width,colors,seam):
    for k in range(-4,5):
        p=clip(clip(outline,0,(k-.5)*width+.003,1),0,(k+.5)*width-.003,-1)
        if len(p)<3: continue
        n=len(p)
        v=[(x,y,z) for z in [level-depth,level] for x,y,*_ in p]
        f=[tuple(reversed(range(n))),tuple(range(n,2*n))]
        f.extend((i,(i+1)%n,n+(i+1)%n,i+n) for i in range(n))
        finish(mesh(name+str(k+5),v,f,seam),[seam,colors[k%len(colors)]]+[seam]*n)

boards('Sole ',clip(shell[-1][0],1,-2.5,1),.1,.025,.237,
       ['#c38555','#cf905d','#c88956'],floor)

def inside(z):
    boundary=[]
    for i,(y,w,rise,nx,ny) in enumerate(stations):
        for upper,lower in zip(shell[16:],shell[17:]):
            a=upper[0][i]; b=lower[0][i]
            if b[2]<=z<=a[2]:
                t=(z-a[2])/(b[2]-a[2])
                boundary.append((a[0]+(b[0]-a[0])*t-.012*nx,
                                 a[1]+(b[1]-a[1])*t-.012*ny,z))
                break
    return surround(boundary)

bow=clip(inside(.68),1,-2.32,-1)
boards('Foredeck ',bow,.68,.1,.225,['#e9ac6b',maple,'#eeb376'],oak)

def block(name,at,size,col,bevel,parent=None,steps=1,rot=(0,0,0)):
    o=box(name,at,size,col,parent=parent,bevel=bevel,rot=rot,smooth=True)
    o.modifiers[0].segments=steps
    o.modifiers.new('Planar faces','WEIGHTED_NORMAL').keep_sharp=True
    return o

block('Deck beam',(0,-2.356,.53),(1.79,.10,.16),cedar,.026)
block('Deck nosing',(0,-2.272,.619),(1.79,.110,.122),maple,.018)
for i,(y,w) in enumerate([(-1.67,.978),(-.61,1.005),(.45,1.005),(1.51,.991),(2.57,.956)]):
    block('Thwart '+str(i+1),(0,y,.441),(w*2,.4,.115),seat,.032,steps=2)
    for side in [-1,1]:
        box('Seat knee',(side*(w-.13),y,.25),(.115,.28,.294),oak,bevel=0,
              rot=(0,side*10,0))

# Rounded rectangular sections, shared by the two outboard engines.
def oval(w,d,r,z,offset=0):
    ring=[]
    for j in range(4):
        x=(1 if j in [0,3] else -1)*(w/2-r)
        y=(1 if j<2 else -1)*(d/2-r)
        for i in range(3):
            a=(j*2+i)*math.pi/4
            ring.append((x+r*math.cos(a),y+r*math.sin(a)+offset,z))
    return ring

# The kit turns the boat about Z on export. Port becomes negative X.
for sign,label in [(1,'MotorL'),(-1,'MotorR')]:
    x=.555*sign
    block('Stern clamp',(x,3.355,.641),(.385,.228,.275),C.navy,.035)
    axis=pivot(label,(x,3.48,.605))
    block('Steering yoke',(x,3.565,.576),(.296,.338,.295),'#344563',.046,axis)
    rows=[
        (.44,.46,.105,.573,0,ink,False),
        (.596,.595,.127,.731,0,C.navy,False),
        (.615,.635,.137,.802,0,ink,True),
        (.65,.664,.15,.829,0,blue,True),
        (.656,.681,.15,.974,0,C.red,True),
        (.66,.69,.15,1.054,0,'#224b88',True),
        (.625,.66,.143,1.233,0,'#3569a6',False),
        (.538,.58,.115,1.30,0,'#457bb8',False),
    ]
    loft('Cowling',[(oval(*p[:5]),*p[5:]) for p in rows],axis,(x,3.755,0))
    block('Drive leg',(x,3.762,.211),(.215,.276,.86),C.navy,.048,axis,rot=(8,0,0))
    block('Cavitation plate',(x,3.808,-.048),(.391,.522,.058),'#364b6b',.022,axis)
    lathe('Gearcase',(x,3.76,-.239),[(.028,-.21),(.106,-.095),(.107,.088),(.066,.172)],
          '#263754',axis,seg=10,rot=(-90,0,0))
    tube('Propeller shaft',(x,3.912,-.239),(x,4.042,-.239),.051,.036,C.metal,axis,seg=8)
    for angle in [0,120,240]:
        a=math.radians(angle)
        block('Blade',(x+.092*math.sin(a),3.978,-.239+.092*math.cos(a)),
              (.087,.046,.134),C.metal,.018,axis,rot=(0,angle,0))

# The flag turns about its hoist on the short bow staff.
px,py=0,-3.40
lathe('Socket',(px,py,.674),[(.118,0),(.118,.05),(.072,.09),(.068,.154)],oak,seg=10)
tube('Staff',(px,py,.79),(px,py,2.316),.045,.034,C.gold,seg=10)
ball('Finial',(px,py,2.331),.094,C.yellow,seg=10)
flag=pivot('Flag',(px,py,2.234))
cloth=[]
for i,(x,y,dz) in enumerate([(0,0,0),(.14,.038,.018),(.30,.16,-.009),
                             (.46,.261,-.056),(.56,.297,-.072),(.818,.448,-.039)]):
    for j in range(3):
        notch=.165 if j==1 and i==5 else 0
        cloth.append((px+x-notch,py+y-.61*notch+.01*(j%2),
                      2.231+dz-j*(.268-.046*x)))
mesh('Swallowtail',cloth,[(i+j,i+3+j,i+4+j,i+j+1) for i in range(0,15,3)
                           for j in (0,1)],'#ffd521',parent=flag,thick=.016,smooth=True)
# Twin rope-hung bow fenders with a blue rubber foot.
for side in (-1,1):
    x=side*.689
    y=-3.65
    lathe('Tie down',(side*.489,-3.65,1.023),
          [(.073,0),(.073,.045),(.053,.064)],'#8697b3',seg=8)
    # Bend the line over the cap at constant radius.
    loops=[]
    for t in range(0,181,30):
        a=math.radians(t)
        centre=Vector((side*(.589-.1*math.cos(a)),y,1.03+.1*math.sin(a)))
        radial=Vector((-side*math.cos(a),0,math.sin(a)))
        loops.append(([(centre+.026*(math.cos(b)*radial+Vector((0,math.sin(b),0))))
                       for b in [j*math.pi/3 for j in range(6)]],C.wood,False))
    loops.append(([(v.x,v.y,.84) for v in loops[-1][0]],C.wood,False))
    loft('Lanyard',loops)
    float_profile=[(.047,-.205),(.123,-.171),(.16,-.113),(.177,-.059),(.18,.003),
                   (.165,.075),(.108,.155),(.05,.18),(.043,.219)]
    buoy=lathe('Fender',(x,y,.652),float_profile,rim,seg=10)
    finish(buoy,(['#2984c9']*3+[rim]*4+[mid])*10+['#2984c9',mid])

assert tris() <= 5000
done('bigboat', limit=5000)
