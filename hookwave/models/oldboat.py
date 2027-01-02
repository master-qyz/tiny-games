from kit import *

start()

# The water plane is z=0. Stations run from the stem to the transom.
ys = [-2.04,-1.77,-1.46,-1.11,-.73,-.32,.11,.54,.96,1.36,1.74,2.10]
widths = [.038,.236,.416,.563,.679,.751,.783,.787,.767,.731,.683,.619]
stations = range(len(ys))
def section(i,t):
    s=(ys[i]+2.04)/4.14
    foot=-.128+.104*(1-s)**6+.014*s**4
    sheer=.446+.087*(1-s)**4+.016*s**4
    x=.038+(widths[i]-.038)*(.683+.55*t-.233*t*t)
    y=ys[i]+.38*(1-t)**2*(1-s)**4-.095*(1-t)*s
    z=foot+(sheer-.07-foot)*t
    return Vector((x,y,z))

edge='#6b3520'
groove='#63351f'
gunwale='#d89350'
lip='#ffbf70'
outer=['#864325','#ae5829','#984824','#c7793b']
inner=['#bf7843','#d28b4c','#c88147','#df9c58']
floorwood=['#ad6336','#c17a46','#b86c39']
seat='#e9a157'
endgrain='#ab6234'
brass='#ffd478'
slate='#495970'
rubber='#343b4a'
steel='#788da3'
silver='#acbed1'

# Colour a strip of quads between successive loft sections.
def skin(name,rows,palette,ends,smooth=()):
    n=len(rows[0])
    faces=[]; colors=[]; soft=[]
    for i in range(len(rows)-1):
        for j in range(n):
            a=i*n+j; b=i*n+(j+1)%n
            faces.append((a,b,b+n,a+n))
            colors.append(palette[j])
            soft.append(j in smooth)
    if ends:
        k=n*(len(rows)-1)
        faces.extend([tuple(range(n)),tuple(range(k,k+n))])
        colors.extend([ends,ends]); soft.extend([False,False])
    colorset=list(dict.fromkeys(colors))
    ob=mesh(name,[p for row in rows for p in row],faces,colorset[0])
    for c in colorset[1:]: ob.data.materials.append(mat(c))
    for face,c,sm in zip(ob.data.polygons,colors,soft):
        face.material_index=colorset.index(c)
        face.use_smooth=sm
    return ob

def chamfer(ob):
    # Use one cut on small carpentry and castings.
    if ob.modifiers:
        ob.modifiers[0].segments=1
        ob.modifiers.new('Face normals','WEIGHTED_NORMAL')
    return ob

def block(name,pos,size,c,b=.012,parent=None,rot=(0,0,0)):
    return chamfer(box(name,pos,size,c,bevel=b,parent=parent,rot=rot))

def flank(i):
    row=[]; colors=[]
    def add(t,dx,dz,c):
        p=section(i,t); p.x+=dx if i else .32*dx
        p.z+=dz
        row.append(p); colors.append(c)
    add(0,0,0,None)
    for j in range(4):
        t=(j+1)/4
        if j<3:
            add(t-.024,.006,0,outer[j])
            add(t,-.012,0,edge)
            add(t+.018,0,0,groove)
        else: add(1,0,0,outer[j])
    add(1,.013,.009,groove)
    add(1,.013,.052,edge)
    add(1,-.003,.07,gunwale)
    add(1,-.078,.07,lip)
    add(1,-.092,.055,gunwale)
    add(1,-.092,.004,edge)
    add(1,-.069,0,edge)
    for j in [3,2,1]:
        add(j/4+.018,-.069,0,inner[j])
        add(j/4,-.06,0,endgrain)
        add(j/4-.018,-.069,0,edge)
    p=section(i,.135)
    p.x-=.068 if i else .022
    p.z=-.05+.092*((2.1-ys[i])/4.14)**10
    row.append(p); colors.append(inner[0])
    return row,colors[1:]

sides=[flank(i)[0] for i in stations]
# Join each strake to the floor and belly. The short returns at the
# plank seams share their boundary vertices with the two lowest strakes.
bottom=[]
for i,row in enumerate(sides):
    a=row[0]
    u=(ys[i]+2.04)/4.14
    z=-.1996+.112*(1-u)**7+.012*u**5
    bottom.append(Vector((0,a.y-.148*math.sin(math.pi*u),z)))

def hull():
    verts=[]; indices={}; faces=[]; colors=[]; soft=[]
    def index(v):
        key=tuple(v)
        if key not in indices:
            indices[key]=len(verts)
            verts.append(key)
        return indices[key]
    def patch(points,c,sm=False):
        faces.append(tuple(index(p) for p in points))
        colors.append(c); soft.append(sm)
    def mirror_x(v):
        return Vector((-v.x,v.y,v.z))
    def seam(path0,path1,depth,last):
        if last: return [path0,path1]
        p=[a.lerp(b,.951) for a,b in zip(path0,path1)]
        q=[a.lerp(b,.976)+Vector((0,0,depth)) for a,b in zip(path0,path1)]
        return [path0,p,q,path1]

    palette=flank(0)[1]
    for i,(row,nxt) in enumerate(zip(sides,sides[1:])):
        last=i==len(sides)-2
        belt=seam([row[0],bottom[i],mirror_x(row[0])],
                  [nxt[0],bottom[i+1],mirror_x(nxt[0])],.012,last)
        floor=seam([row[-1],mirror_x(row[-1])],
                   [nxt[-1],mirror_x(nxt[-1])],-.008,last)
        for strip,c in [(belt,['#b16838','#c67d43','#ac6034'][i%3]),
                        (floor,floorwood[i%3])]:
            for m,(a,b) in enumerate(zip(strip,strip[1:])):
                for j in range(len(a)-1):
                    patch([a[j],b[j],b[j+1],a[j+1]],(c,edge,groove)[m])
        for reflect in (lambda v:v,mirror_x):
            for j,c in enumerate(palette):
                pts=[row[j],row[j+1],nxt[j+1],nxt[j]]
                if j==0: pts.extend(r[0] for r in belt[-2:0:-1])
                if j==len(palette)-1:
                    pts[2:2]=[r[0] for r in floor[1:-1]]
                patch([reflect(v) for v in pts],c,j in (0,3,6,9,11,15,17,20,23,26))

    for i in (0,-1):
        row=sides[i]
        for reflect in (lambda v:v,mirror_x):
            for j in range(13):
                patch([reflect(row[k]) for k in (j,j+1,26-j,27-j)],endgrain if j<10 else gunwale)
        patch([row[0],bottom[i],mirror_x(row[0]),mirror_x(row[-1]),row[-1]],outer[0])
    mats=list(dict.fromkeys(colors))
    obj=mesh('Planked hull',verts,faces,mats[0])
    for c in mats[1:]: obj.data.materials.append(mat(c))
    for face,c,sm in zip(obj.data.polygons,colors,soft):
        face.material_index=mats.index(c)
        face.use_smooth=sm
hull()

# Stem, curving continuously under the bow into the keel.
spine=[(-2.04,.552,.048,.047),(-2.04,.539,.061,.06),(-2.04,.46,.061,.06),
       (-2.003,.314,.061,.054),
       (-1.91,.166,.064,.056),(-1.789,.038,.066,.060),(-1.658,-.067,.067,.054)]
for i in list(stations)[1:]:
    p=bottom[i]
    spine.append((p.y,p.z+.006,.073,.057))
rows=[]
for i,(y,z,w,d) in enumerate(spine):
    a=spine[max(i-1,0)]; b=spine[min(i+1,len(spine)-1)]
    dy,dz=Vector((b[1]-a[1],b[0]-a[0])).normalized()
    def pt(x,h): return (x,y+h*dy,z-h*dz)
    rows.append([pt(-w,-.037),pt(-w,d-.02),pt(-w+.02,d),pt(w-.02,d),pt(w,d-.02),pt(w,-.037)])
skin('Oak stem and keel',rows,[endgrain,gunwale,'#e8a65e',gunwale,endgrain,edge],gunwale,smooth=(0,1,2,3,4))

# The transom is a flat raked stack, set between the two sides.
def stern_point(t):
    p=section(-1,t)
    return Vector((p.x-.009,p.y-.003,p.z))
def crossboard(name,a,b,thick,c,bevel):
    verts=[(side*p.x,p.y+off,p.z) for off in (0,-thick) for p in (a,b) for side in (-1,1)]
    return chamfer(mesh(name,verts,[(0,1,3,2),(4,5,7,6),(0,2,6,4),(1,3,7,5),(2,3,7,6),(0,1,5,4)],c,bevel=bevel))
for j in range(4):
    a=stern_point(j*.25); b=stern_point((j+1)*.25)
    if not j:a.z=-.084
    crossboard('Transom '+str(j+1),a,b,.10,outer[j],.009)
crossboard('Transom cap',Vector((.609,2.098,.392)),Vector((.609,2.098,.461)),.10,gunwale,.012)

# Fit the seating and foredeck to the inside of the hull.
def halfwidth(y,t):
    pts=[section(i,t) for i in stations]
    for a,b in zip(pts,pts[1:]):
        if b.y>=y:
            return a.x+(b.x-a.x)*(y-a.y)/(b.y-a.y)
    return pts[-1].x
def plank(name,y1,y2,top,thick,c,t=.78):
    verts=[(sign*(halfwidth(y,t)-.055),y,z) for z in (top-thick,top) for y in (y1,y2) for sign in (-1,1)]
    faces=[(0,1,3,2),(4,5,7,6),(0,2,6,4),(1,3,7,5),(2,3,7,6),(0,1,5,4)]
    return chamfer(mesh(name,verts,faces,c,bevel=.014))
for j,(y1,y2) in enumerate([(-1.975,-1.73),(-1.73,-1.49),(-1.49,-1.25)]):
    plank('Standing deck '+str(j+1),y1,y2,.394,.077,[gunwale,seat,'#da904d'][j],.88)
for j,y in enumerate([-.80,.265,1.36]):
    plank('Bench '+str(j+1),y-.15,y+.15,.283,.083,seat,.745)
    for sign in [-1,1]:
        x=halfwidth(y,.61)-.107
        # Lean the knee inboard as the bottom narrows.
        foot=halfwidth(y,.135)-.118
        head=x-.022
        mid=(head+foot)/2
        tilt=math.degrees(math.atan2(head-foot,.25))
        block('Seat knee',(mid*sign,y,.08),(.079,.145,.293),endgrain,.01,rot=(0,sign*tilt,0))
        tube('Brass pin',(sign*(x-.03),y,.279),(sign*(x-.03),y,.288),.032,color=brass,seg=8)


# Fixed transom clamp and steerable outboard
block('Saddle',(0,2.058,.464),(.29,.15,.05),slate)
block('Motor mount',(0,2.102,.371),(.235,.085,.187),steel,.017)
block('Swivel bracket',(0,2.184,.252),(.184,.205,.121),slate)
tube('Swivel collar',(0,2.312,.193),(0,2.312,.307),.119,color=slate,seg=12)
motor=pivot('Motor',(0,2.312,.318))
def casting(name,pos,size,c,b=.02):
    return block(name,pos,size,c,b,motor)
casting('Leg',(0,2.312,-.019),(.135,.154,.484),steel,.028)
tube('Steering shaft',(0,2.312,.184),(0,2.312,.381),.077,color=steel,parent=motor,seg=12)
casting('Anti spray plate',(0,2.339,-.131),(.234,.276,.035),slate,.013)
ball('Gear housing',(0,2.333,-.265),(.081,.163,.083),slate,parent=motor,seg=10)
tube('Prop hub',(0,2.44,-.265),(0,2.555,-.265),.051,.026,rubber,motor,seg=8)
for j in range(3):
    a=j*math.tau/3
    # Broad, swept blades with a slight pitch.
    blade=[(-.012,.021),(-.038,.085),(-.024,.127),(.02,.135),(.046,.113),(.024,.041)]
    verts=[(x*math.cos(a)+z*math.sin(a),2.503+x*.39+dy,
            -.265+z*math.cos(a)-x*math.sin(a)) for dy in (-.011,.011) for x,z in blade]
    faces=[(i,(i+1)%6,(i+1)%6+6,i+6) for i in range(6)]
    mesh('Propeller blade',verts,faces+[tuple(range(6)),tuple(range(6,12))],steel,parent=motor)
casting('Lower casing',(0,2.345,.431),(.253,.243,.196),slate,.042)
casting('Engine',(0,2.335,.586),(.391,.407,.175),steel,.054)
# Rounded shoulders on the dark seal follow the cover.
seal=box('Cowl gasket',(0,2.335,.660),(.393,.406,.055),rubber,motor,bevel=.024)
seal.modifiers.new('Face normals','WEIGHTED_NORMAL')
cap=box('Motor cover',(0,2.335,.738),(.413,.425,.162),silver,motor,bevel=.065)
cap.modifiers.new('Face normals','WEIGHTED_NORMAL')
for j in range(2):
    casting('Vent',(0,2.537,.551+.042*j),(.213,.021,.025),rubber,.009)
casting('Tiller socket',(-.118,2.149,.585),(.095,.106,.103),slate,.024)
tube('Tiller arm',(-.118,2.144,.587),(-.245,1.688,.584),.031,.023,silver,motor,seg=8)
tube('Grip collar',(-.229,1.747,.584),(-.238,1.716,.584),.047,color='#d9833d',parent=motor,seg=10)
tube('Handle',(-.238,1.72,.584),(-.294,1.51,.596),.052,.048,rubber,motor,seg=10)

# Brass bungs mark the fastenings at the ends of the upper strakes.
for i,u in [(1,.28),(9,.86)]:
    for t in (.627,.876):
        a,b=section(i,t),section(i+1,t)
        at=a.lerp(b,u)
        along=b-a
        across=section(i,t+.01)-section(i,t-.01)
        n=along.cross(across).normalized()
        for sign in (-1,1):
            v=Vector((sign*at.x,at.y,at.z))
            d=Vector((sign*n.x,n.y,n.z))
            tube('Bronze bung',v-.01*d,v+.012*d,.025,.020,brass,seg=8)

done('oldboat', limit=4000)
