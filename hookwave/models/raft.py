from kit import *
from math import sin, cos, pi

start()

# Materials on the turned wood and woven shapes share vertices along their seams.
def paint(o, palette, pick):
    for c in palette:
        o.data.materials.append(mat(c) if isinstance(c, str) else c)
    for f in o.data.polygons:
        f.material_index = pick(f)
    return o

def board(name, pos, size, color, radius=.018):
    o = box(name,pos,size,color,bevel=radius)
    o.modifiers['b'].segments = 1
    return o

def turned(name, pos, profile, wood, end, seg=8, rot=(0,0,0)):
    o=lathe(name,pos,profile,wood,seg=seg,rot=rot)
    paint(o,[end],lambda f: int(len(f.vertices)>4))
    for f in o.data.polygons:
        if f.material_index: f.use_smooth=False
    return o

# Sweep low-sided round cord. The section frame is parallel transported
# so that the cord keeps its thickness when the line turns back on itself.
def cord(name, pts, radius, color, normal, sides=5, closed=False, parent=None):
    points=list(map(Vector,pts))
    verts=[]; faces=[]
    b=Vector(normal).normalized()
    n=len(points)
    for i,v in enumerate(points):
        prev=points[i-1] if closed or i else v
        nex=points[(i+1)%n] if closed or i+1<n else v
        tangent=((v-prev).normalized()+(nex-v).normalized()).normalized()
        a=b.cross(tangent).normalized()
        b=tangent.cross(a)
        for j in range(sides):
            t=j*2*pi/sides
            verts.append(v+radius*(cos(t)*a+sin(t)*b))
            if closed or i<n-1:
                u=i*sides; w=((i+1)%n)*sides; k=(j+1)%sides
                faces.append((u+j,u+k,w+k,w+j))
    if not closed:
        faces.extend([tuple(range(sides))[::-1],tuple(range((n-1)*sides,n*sides))])
    return mesh(name,verts,faces,color,smooth=True,parent=parent)

def hoop(name, center, radius, thick, color, slope=0, steps=8):
    x,y,z=center
    return cord(name,[(x+radius*cos(t),y+radius*sin(t),z+slope*sin(t+.5))
                      for t in (2*pi*i/steps for i in range(steps))],
                thick,color,(0,0,1),closed=True)

# The round logs dip below the waterline. The slightly staggered cut ends
# are contained within the 2.4 m square.
bark=['#915133','#a35e38','#81442c','#9e5832']
cuts=['#df9455','#efaa67','#d78a4d']
for i in range(10):
    a=1.20-[0,.024,.006,.04,.01,.026,.043,0,.03,.012][i]
    b=1.20-[.02,.004,.03,.006,.035,0,.02,.012,.043,0][i]
    turned('Log %02d'%(i+1),(0,(i-4.5)*.24,.051),
           [(.098,-a),(.12,-a+.022),(.12,b-.022),(.098,b)],
           bark[i%4],cuts[i%3],rot=(0,90,0))

deck=['#c3763e','#dc9657','#c7793f','#e7a259','#d28646','#e49955','#bf6934']
for i,col in enumerate(deck):
    rear=[1.131,1.153,1.136,1.16,1.14,1.122,1.152][i]
    front=[1.138,1.124,1.156,1.127,1.138,1.121,1.148][i]
    board('Deck plank %02d'%(i+1),((i-3)*.27,(rear-front)/2,.207),
          (.255,rear+front,.086),col,.021)
for side in [-1,1]:
    board('Side timber',(side*1.049,0,.221),(.18,2.075,.117),'#b96a38')
board('Bait rail',(0,-.991,.348),(2.125,.112,.211),'#ad602e')
board('Stern rail',(0,1.048,.285),(2.13,.108,.087),'#a45b32')

for sx in [-1,1]:
    for sy in [-1,1]:
        x,y=sx*1.043,sy*1.043
        turned('Mooring post',(x,y,0),[(.089,.042),(.093,.538),(.078,.557)],
               '#a65b32','#f6bb77')
        for j in range(3):
            hoop('Hemp lashing',(x,y,.231+.056*j),.116,.037,
                 ['#d49752','#ffe1a0','#edb765'][j],(.007,-.004,.008)[j]*sy)

        # Cinch the three turns together on the exposed corner.
        lock=[]
        for j in range(6):
            a=-.47+j*.503
            r=(.10,.13,.141,.14,.13,.10)[j]
            lock.append((x+sx*r*cos(a),y+sy*r*sin(a),.366-.03*j))
        cord('Diagonal tie',lock,.027,'#ffda8e',(0,0,1))

# A low-poly sphere, with staggered rings for a round silhouette.
def bead(name,pos,r,color,steps=8,rings=4):
    v=[(0,0,-r)]; fs=[]
    for i in range(rings):
        a=pi*((i+1)/(rings+1)-.5)
        for j in range(steps):
            t=2*pi*(j+.5*(i%2))/steps
            v.append((r*cos(t)*cos(a),r*sin(t)*cos(a),r*sin(a)))
    v.append((0,0,r))
    for j in range(steps):
        k=(j+1)%steps
        fs.append((0,1+k,1+j))
        for i in range(rings-1):
            u=1+i*steps
            p,q,s,t=u+j,u+k,u+k+steps,u+j+steps
            fs.extend([(p,q,t),(q,s,t)] if i%2==0 else [(p,q,s),(s,t,p)])
        w=1+(rings-1)*steps
        fs.append((w+j,w+k,len(v)-1))
    return mesh(name,v,fs,color,at=pos,smooth=True)

gold=mat('#ffcf05',rough=.28,glow=.14)
for i in range(9):
    bead('Golden bait %02d'%(i+1),((i-4)*.199,-1.105,.344),.095,gold)

# Three mooring lines, each reaching 1.50 m past the port edge.
for i,y in enumerate([-.8,0,.8]):
    root=pivot('Rope%d'%(i+1),(-1.135,y,.221))
    pts=[(-1.115,y,.221),(-1.34,y,.189),(-1.68,y,.128),
         (-2.03,y,.129),(-2.288,y,.181)]
    for j in range(12):
        a=2*pi*(j+.5)/12
        width=.085 if j in (0,11) else .145
        pts.append((-2.315-.178*(1-cos(a)),y+width*sin(a),
                    .184+.26*width*sin(a)+.024*(1-cos(a))))
    line=cord('Eye splice',pts,.042,'#f6c679',(0,-.25,.97),5,parent=root)
    # Allow for the pentagonal cross section when setting the outer tip.
    dx=-2.7-min(v.co.x for v in line.data.vertices)
    for v in line.data.vertices:
        if v.co.x < -2.25: v.co.x+=dx
    for x,z in [(-1.17,.213),(-2.331,.183)]:
        o=tube('Whipping',(x+.053,y,z),(x-.053,y,z),.076 if x<-2 else .059,color='#af632d',seg=7,parent=root)
        for f in o.data.polygons:
            if len(f.vertices)>4: f.use_smooth=False

# Woven bamboo basket. Over-under bands are modelled as alternating
# proud and recessed quads along the outside of the flared vessel.
x,y=.44,.48
N=16
prof=[(.196,0),(.228,.043),(.24,.092),(.26,.148),(.269,.193),(.282,.252),
      (.29,.302),(.296,.36),(.297,.418),(.259,.418),(.174,.038)]
basket=lathe('Bamboo basket',(x,y,.25),prof,'#99501f',seg=N)
def weave(f):
    if len(f.vertices)>4: return 3
    i,j=divmod(f.index,len(prof)-1)
    if j>=8:return 3
    if j%2: return 1
    return 2 if (i+j//2)%2 else 0
paint(basket,['#f0aa4c','#b06226','#87421c'],weave)
for i in range(N):
    t=2*pi*i/N
    v=[]; fs=[]
    for j,(r,z) in enumerate(prof[:9]):
        r+=.012 if (j//2+i)%2 else -.006
        for a in (t-.091,t+.091):
            v.append((r*cos(a),r*sin(a),z))
        if j:fs.append((2*j-2,2*j-1,2*j+1,2*j))
    mesh('Bamboo rib',v,fs,'#ffd075',at=(x,y,.25),smooth=True)
hoop('Rolled bamboo lip',(x,y,.668),.28,.035,'#ffb94b',steps=16)

# Tapered wooden bait pail with two iron bands, a bail and loose bait.
x,y=.667,-.504
# Both bands are steps in the side profile so the inside stays open.
staves=[(.166,0),(.179,.039),(.187,.04),(.191,.078),(.182,.081),
        (.197,.252),(.206,.255),(.208,.291),(.2,.294),(.203,.329),
        (.197,.352),(.17,.352),(.162,.275)]
iron=mat('#374360',rough=.36,metal=.28)
pail=lathe('Bait pail',(x,y,.25),staves,'#a54b22',seg=10)
def stave(f):
    if len(f.vertices)>4:return 3
    i,j=divmod(f.index,len(staves)-1)
    if j in (1,2,3,5,6,7):return 4
    if j>=11:return 3
    if j>=9:return 2
    return i%2
paint(pail,['#d97532','#ffc788','#78381e',iron],stave)
cord('Pail handle',[(x+.214*cos(i*pi/8),y,.522+.239*sin(i*pi/8)) for i in range(9)],
     .021,iron,(0,1,0),sides=5)
for i in range(5):
    a=2*pi*i/5
    bead('Bait',(x+.099*cos(a),y+.099*sin(a),.578),.057,
         [gold,C.orange,C.coral,C.orange,gold][i],6,3)
bead('Bait',(x,y,.6),.062,C.coral,6,3)
assert tris() <= 5000
done('raft', limit=5000)
