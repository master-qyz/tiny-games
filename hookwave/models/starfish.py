"""Starfish, a 2.10 m luminous sea bass. Forward is -Y in Blender."""
from kit import *
from mathutils.bvhtree import BVHTree
from math import sin, cos, radians, pi, hypot
import random

start()
body = pivot('Body', (0,-.32,0))
mid = pivot('Mid', (0,-.205,0),body)
tail = pivot('Tail', (0,.525,0),mid)
jaw = pivot('Jaw', (0,-.786,-.045),body)
fins = {s:pivot('Fin'+('L' if s>0 else 'R'), (s*.24,-.512,-.055),body) for s in (1,-1)}

# Vertex colours keep the bands of colour continuous across the rounded forms.
def rgb(h):
    return tuple(int(h[i:i+2],16)/255 for i in (1,3,5))
def blend(a,b,t):
    return tuple(x+(y-x)*t for x,y in zip(a,b))
def ramp(t,keys):
    for (p,a),(q,b) in zip(keys,keys[1:]):
        if t<=q: return blend(rgb(a),rgb(b),max(0,(t-p)/(q-p)))
    return rgb(keys[-1][1])

def paint_material(glow, emission=None):
    m=mat('#ffffff',rough=.53,glow=glow)
    tree=m.node_tree
    attr=tree.nodes.new('ShaderNodeVertexColor')
    attr.layer_name='Tint'
    shader=tree.nodes['Principled BSDF']
    tree.links.new(attr.outputs[0],shader.inputs['Base Color'])
    if glow:
        # glTF uses a constant RGB emissive factor independent of COLOR_0.
        shader.inputs['Emission Color'].default_value=(*emission,1.)
    return m
paint=paint_material(0)
light=paint_material(1,(.103,.044,.76))
rim=mat('#71ccff',glow=1)
raylight=mat('#6d99ff',glow=1)
def coloured(name,v,f,cols,parent,emit=()):
    o=mesh(name,v,f,paint,parent=parent,smooth=True)
    data=o.data
    attr=data.color_attributes.new(name='Tint',type='BYTE_COLOR',domain='POINT')
    for a,c in zip(attr.data,cols):
        a.color_srgb=(*c,1.)
    if emit:
        data.materials.append(light)
        data.materials.append(rim)
        data.materials.append(raylight)
        for i,slot in emit: data.polygons[i].material_index=slot
    return o

# Cross sections from nose to caudal peduncle.
# y, half width, top, upper lip, lower lip, keel
nose=[
 (-1.050,.001,-.038,-.060,-.111,-.123),
 (-1.041,.060,-.001,-.058,-.109,-.145),
 (-1.004,.105,.044,-.055,-.103,-.175),
 (-.952,.148,.100,-.046,-.089,-.204),
 (-.890,.183,.155,-.038,-.065,-.233),
 (-.833,.207,.192,-.028,-.046,-.253),
 (-.786,.222,.218,-.017,-.017,-.267)]
# y, width, back, belly
trunk=[
 (-.786,.222,.218,-.267),(-.695,.247,.257,-.286),
 (-.58,.267,.293,-.302),(-.46,.278,.313,-.310),
 (-.335,.281,.318,-.309),(-.205,.277,.310,-.302),
 (-.085,.265,.297,-.285),(.04,.244,.274,-.264),
 (.16,.209,.241,-.225),(.27,.168,.198,-.182),
 (.37,.127,.153,-.138),(.46,.096,.118,-.106),
 (.525,.082,.102,-.090),(.578,.077,.094,-.082),
 (.634,.060,.079,-.068),(.671,.032,.048,-.038)]
angles=[0,14,28,42,56,70,83,92,100,110,127,144,162,180]
def tint(a,y):
    c=ramp(a,[(0,'#303baf'),(40,'#18278c'),(78,'#101469'),(93,'#261478'),
              (110,'#5928b3'),(127,'#a756e6'),(144,'#baa4ff'),(170,'#bfe6ff')])
    return blend(c,rgb('#37129a'),max(0,min(.55,(y+.14)*.72)))
def ringpoints(row):
    y,w,t,b=row
    shape=angles if y!=-.786 else [0,14,28,42,56,69,79,85,90,106,125,144,162,180]
    return [(w*sin(radians(a)),y,(t+b)/2+(t-b)*.5*cos(radians(a))) for a in shape]
join=ringpoints(trunk[0])
def reflect(row):
    return row+[(-x,y,z) for x,y,z in row[-2:0:-1]]
def loft(name,rows,colors,parent):
    n=len(rows[0])
    v=sum(rows,[])
    f=[]
    for k in range(0,len(v)-n,n):
        for i in range(n):
            a=k+i; b=k+(i+1)%n
            f.append((a,b,b+n,a+n))
    f.extend([tuple(range(n)),tuple(range(len(v)-n,len(v)))])
    return coloured(name,v,f,sum(colors,[]),parent)

hull=[]
for name,parent,stations in [
    ('Mantle',body,trunk[:6]+[(-.137,.254,.283,-.272),(-.068,.19,.21,-.2),(-.019,.070,.08,-.07)]),
    ('Flank',mid,[(-.368,.056,.065,-.061),(-.318,.180,.194,-.191),(-.264,.252,.278,-.269)]+trunk[5:])]:
    rows=[reflect(ringpoints(r)) for r in stations]
    cols=[[tint(a,r[0]) for a in angles+angles[-2:0:-1]] for r in stations]
    hull.append(loft(name,rows,cols,parent))

# Roll the lips inwards, leaving a crescent for the mouth cavity.
for upper in [True,False]:
    rows=[]; cols=[]
    for k,(y,w,t,u,l,b) in enumerate(nose):
        f=k/6
        if upper:
            edge=u
            row=[(w*sin(radians(a)),y,edge+(t-edge)*cos(radians(a))) for a in (0,14,28,42,56,69,79,85,90)]
            if k==6: row=join[:9]
            x,_,z=row[-1]
            row.extend([(x*.94,y+.004,z-.008),(x*.71,y+.012,z-.006),(0,y+.016,z+.006)])
            col=[tint(a,y) for a in angles[:9]]+[rgb('#4e40bb'),rgb('#28165b'),rgb('#200f44')]
        else:
            y+=.008*(1-f)
            w*=.995+.005*f
            row=[(w*sin(radians(a)),y,l+(l-b)*cos(radians(a))) for a in (180,162,144,125,106,90)]
            if k==6: row=join[8:][::-1]
            x,_,z=row[-1]
            row.extend([(x*.945,y+.004,z+.008),(x*.75,y+.009,z+.006),(0,y+.015,z-.008)])
            col=[tint(a,y) for a in angles[8:][::-1]]
            col[-2:]=[blend(col[-2],rgb('#9079ff'),1-f**6),blend(col[-1],rgb('#b09cff'),1-f**6)]
            col.extend([rgb('#7954ca'),rgb('#3a1a60'),rgb('#301343')])
        rows.append(reflect(row))
        cols.append(col+col[-2:0:-1])
    hull.append(loft('Brow' if upper else 'Chin',rows,cols,body if upper else jaw))
mouth=[]
for y,w,t,u,l,b in nose[2:]:
    r=w*.76
    mouth.append([(0,y-.015,u+.022),(r,y,u+.014),(r,y,l-.017),(0,y-.015,l-.028),(-r,y,l-.017),(-r,y,u+.014)])
loft('Smile',mouth,[[rgb('#200d40')]*6 for _ in mouth],body)

# Blue glass eyes with an iris that gets lighter towards the bottom.
def eye(s):
    normal=Vector((s*.81,-.58,.19)).normalized()
    side=Vector((.58,s*.81,0)).normalized()
    up=normal.cross(side).normalized()
    base=Vector((s*.209,-.772,.089))
    def pos(x,z,d):
        return base+side*x+up*z+normal*d
    v=[]; c=[]; f=[]; n=20
    bands=[(.078,-.043,'#302178'),(.109,-.010,'#413eb9'),(.102,.008,'#17164e'),
           (.093,.016,'#142080'),(.085,.020,'#148cff'),(.068,.029,'#58edff'),
           (.059,.031,'#132679'),(.054,.034,'#080e4b')]
    for j,(r,d,h) in enumerate(bands):
        for i in range(n):
            a=2*pi*i/n
            dz=.009*max(0,j-4)/3
            v.append(pos(r*cos(a),r*sin(a)+dz,d))
            color=rgb(h)
            if j in (4,5):color=blend(color,rgb('#3046e6'),max(0,sin(a))*.9)
            c.append(color)
            if j:
                k=j*n+i; l=j*n+(i+1)%n
                f.append((k-n,l-n,l,k))
    f.append(tuple(range(n)))
    v.append(pos(0,.009,.045)); c.append(rgb('#090e42'))
    for i in range(n): f.append((len(v)-1,7*n+i,7*n+(i+1)%n))
    coloured('Azure eye',v,f,c,body)
    for x,z,r in [(-s*.025,.034,.018),(s*.023,.001,.007)]:
        def gleam(u,w,h):
            return pos(u,w,.045-hypot(u,w-.009)*.011/.054+h)
        verts=[gleam(x,z,.003)]
        for i in range(10):
            a=2*pi*i/10
            verts.append(gleam(x+r*cos(a),z+r*sin(a),-.00015))
        mesh('Catchlight',verts,[(0,1+i,1+(i+1)%10) for i in range(10)],mat('#ecffff',glow=1),parent=body)
for s in (1,-1):eye(s)

# Build double sided fins from curved rays. Each row specifies a root,
# a free edge, an arc offset and the thickness at the root.
def fan(name,parent,rays,axis,stripes=()):
    # Narrow bands within the fin surface form the luminous rays.
    for i in sorted(stripes,reverse=True):
        a,b=rays[i-1:i+1]
        rays.insert(i,tuple(Vector(a[k]).lerp(Vector(b[k]),.80) for k in range(3))+(a[3]*.2+b[3]*.8,))
    bright={i+1+j for j,i in enumerate(stripes)}
    v=[]; f=[]; c=[]; emit=[]
    n=len(rays)
    ts=[0,.26,.5,.78,.954,1]
    axis=Vector(axis)
    for face in (1,-1):
        for j,t in enumerate(ts):
            for i,(root,tip,bend,thick) in enumerate(rays):
                p=Vector(root).lerp(Vector(tip),t)+Vector(bend)*(4*t*(1-t))
                h=thick*(1-.88*t)*(.75+.25*sin(pi*t))
                v.append(p+axis*face*h)
                col=ramp(t,[(0,'#252793'),(.26,'#3831d6'),(.5,'#5142f2'),(.78,'#9855ff'),(.93,'#a978ff'),(1,'#67faff')])
                if i in [0,n-1]:
                    col=blend(col,rgb('#51bfff'),.70)
                elif i%3==1:
                    col=blend(col,rgb('#5bbcff'),.37)
                c.append(col)
                if i and j:
                    k=len(v)-1
                    if t>.5:
                        edge=t==1 or (name=='Paddle' and i in (1,n-1))
                        emit.append((len(f),2 if edge else 3 if i in bright else 1))
                    f.append((k-n-1,k-n,k,k-1))
    m=len(ts)*n
    perimeter=list(range(n))+list(range(2*n-1,m,n))+list(range(m-2,m-n-1,-1))+list(range(m-2*n,0,-n))
    for a,b in zip(perimeter,perimeter[1:]+perimeter[:1]):
        if min(a,b)>=n*2:emit.append((len(f),2 if a>=m-n and b>=m-n else 1))
        f.append((a,b,b+m,a+m))
    coloured(name,v,f,c,parent,emit)

# Rays radiate from the narrow tail wrist to a concave, forked edge.
rays=[]
for i,(y,z) in enumerate([(.84,-.243),(.937,-.273),(1.003,-.274),(1.028,-.261),(.971,-.211),
                          (.932,-.147),(.904,-.078),(.89,.006),(.907,.087),(.943,.164),
                          (.994,.234),(1.05,.294),(1.018,.303),(.931,.293),(.853,.269)]):
    u=(i-7)/7
    root=(0,.511,.083*u)
    rays.append((root,(0,y,z),(0,-.018*abs(u),.024*u),.082-.040*abs(u)))
fan('Moon fan',tail,rays,(1,0,0),(4,6,8,10))

def crest(name,parent,outline,sign):
    rays=[]
    for y,z,a,b in outline:
        rays.append(((0,y,z*sign),(0,a,b*sign),(0,-.027,.019*sign),.041))
    fan(name,parent,rays,(1,0,0),(3,6,9,12) if sign==1 else ())
crest('Crown',mid,[(-.400,.265,-.38,.319),(-.342,.27,-.284,.403),
 (-.288,.266,-.181,.474),(-.219,.26,-.07,.506),(-.160,.25,.002,.508),
 (-.11,.243,.026,.496),(-.045,.239,.013,.455),(.028,.221,.106,.421),
 (.089,.195,.146,.393),(.148,.175,.150,.369),(.195,.152,.241,.33),
 (.263,.127,.295,.283),(.32,.104,.38,.223),(.377,.082,.456,.158),(.426,.069,.490,.110)],1)
crest('Keel fin',mid,[(.066,.201,.103,.262),(.123,.180,.207,.283),(.184,.149,.31,.274),
 (.234,.121,.364,.263),(.285,.10,.346,.227),(.331,.089,.388,.185),(.378,.072,.449,.145),(.426,.06,.474,.11)],-1)
for s in (1,-1):
    rays=[]
    for u in (0,.05,.18,.31,.44,.56,.69,.82,.95,1):
        root=(s*.224,-.537+.020*u,-.002-.108*u)
        tip=(s*(.489-.012*u),-.030-.017*u,-.228-.031*u)
        arc=(s*.040,-.013,.072-.133*u)
        thickness=.010+.034*sin(pi*u)
        rays.append((root,tip,arc,thickness))
    fan('Paddle',fins[s],rays,(s*.86,-.50,.08),(3,6))

# Match the shading at the two articulation seams.
for part in hull:
    normals=[]
    for vertex in part.data.vertices:
        x,y,z=vertex.co
        if abs(y+.205)<.0001:
            normal=Vector((x/.277**2,.41,(z-.004)/.306**2)).normalized()
        elif abs(y+.786)<.0001:
            normal=Vector((x/.222**2,-1.67,(z+.0245)/.2425**2)).normalized()
        else:normal=vertex.normal.copy()
        normals.append(normal)
    part.data.normals_split_custom_set_from_vertices(normals)

# Place each constellation directly on the triangulated surface.
trees=[BVHTree.FromObject(o,bpy.context.evaluated_depsgraph_get()) for o in hull]
def surface(y,a):
    d=Vector((sin(a),0,cos(a)))
    hits=[tr.ray_cast(Vector((0,y,0))+d,-d) for tr in trees]
    loc,no,_,dist=min((h for h in hits if h[0]!=None),key=lambda h:h[3])
    return loc,no
stars=mat('#88ecff',glow=3)
def flecks(parent,spots):
    v=[];f=[]
    for loc,no,r,special in spots:
        u=no.cross(Vector((0,0,1))).normalized()
        w=u.cross(no).normalized()
        for s in (1,-1):
            def add(p):v.append((s*p.x,p.y,p.z))
            base=len(v)
            add(loc+no*.003)
            n=8
            for i in range(n):
                a=2*pi*i/n
                rr=r*((.37 if i%2 else 1.32) if special else 1)
                p=loc+rr*(u*cos(a)+w*sin(a)*(1.32 if special else 1))
                surf,norm=surface(p.y,math.atan2(p.x,p.z))
                add(surf-norm*.00012)
                f.append((base,base+1+i,base+1+(i+1)%n))
    mesh('Constellation',v,f,stars,parent=parent)
random.seed(18)
spots={body:[],mid:[]}
for i in range(47):
    for attempt in range(500):
        y=random.uniform(-.93,.455)
        a=random.uniform(.16,2.11)
        loc,no=surface(y,a)
        special=i<5
        r=.022 if special else random.choice([.006,.008,.010,.012,.015])
        if y<-.785 and loc.z<.027:continue
        if abs(y+.205)<.035 or abs(y+.786)<.022:continue
        if loc.x<.048 or (a<.24 and y>-.45):continue
        if (loc-Vector((.204,-.773,.067))).length<.145:continue
        if -.576<y<-.374 and -.17<loc.z<.034:continue
        if any((loc-p).length<(.224 if star and special else .055+r+q) for group in spots.values() for p,n,q,star in group):continue
        spots[body if y<-.205 else mid].append((loc,no,r,special))
        break
for par,group in spots.items():
    flecks(par,group)

done('starfish', limit=5000)
