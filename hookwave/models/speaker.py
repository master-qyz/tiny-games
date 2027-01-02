from kit import *

start()
orange = '#ff6b0d'
cream = '#ffdea1'
rubber = '#191c2a'
charcoal = '#303449'
brass = '#ffb633'
hemp = '#e4ae59'
cherry = '#f12e3e'
# Rounded rectangles in the x,z plane. Separate perimeter profiles keep
# broad faces planar even with a very soft lip around the cabinet.
def rounded(name, x, z, width, height, radius, sections, color, corners=3, parent=None):
    points, faces = [], []
    n = 4*(corners+1)
    for j,(y,inset) in enumerate(sections):
        for k,(sx,sz) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1))):
            for i in range(corners+1):
                a=(k+i/corners)*math.pi/2
                points.append((sx*(width/2-radius)+(radius-inset)*math.cos(a),
                               y,sz*(height/2-radius)+(radius-inset)*math.sin(a)))
        if j:
            for i in range(n):
                p=(j-1)*n+i
                q=(j-1)*n+(i+1)%n
                faces.append((p,p+n,q+n,q))
    faces += [tuple(range(n)),tuple(range(len(points)-1,len(points)-n-1,-1))]
    obj=mesh(name,points,faces,color,at=(x,0,z),parent=parent,smooth=True)
    for f in obj.data.polygons:
        if len(f.vertices)>4: f.use_smooth=False
    return obj

rounded('Tangerine cabinet',0,.328,.516,.516,.055,
        [(-.147,.040),(-.141,.020),(-.127,.006),(-.107,0),
         (.121,0),(.149,.012),(.161,.04)],orange)
rounded('Vanilla baffle',0,.339,.428,.401,.034,
        [(-.157,.009),(-.154,.002),(-.146,0)],cream)

# A radial cross section from the outer edge inwards, facing -Y.
# An open back seats inside the panel or inside the flexible surround.
def driver(name,x,z,profile,color,n,parent=None,cap=False):
    verts,faces=[],[]
    for j,(r,depth) in enumerate(profile):
        for i in range(n):
            a=i*math.tau/n
            verts.append((r*math.cos(a),-depth,r*math.sin(a)))
            if j:
                p=(j-1)*n+i
                q=(j-1)*n+(i+1)%n
                faces.append((p,q,q+n,p+n))
    if cap:
        faces.append(tuple(range(len(verts)-n,len(verts))))
    obj=mesh(name,verts,faces,color,at=(x,0,z),parent=parent,smooth=True)
    # Keep the exposed face pointing forward for open radial strips.
    if sum(f.normal.y*f.area for f in obj.data.polygons)>0: obj.data.flip_normals()
    return obj

cx,cz=-.019,.329
cone=pivot('Cone',(cx,-.18,cz))
driver('Woofer surround',cx,cz,[(.179,.154),(.179,.169),(.172,.184),(.157,.188),
       (.143,.181),(.143,.157)],rubber,24)
driver('Paper diaphragm',cx,cz,[(.147,.169),(.125,.164),(.056,.159)],'#f6e7d2',24,cone)
driver('Cherry dust cap',cx,cz,[(.064,.158),(.061,.177),(.046,.193),
       (.022,.2)],cherry,16,cone,cap=True)
tx,tz=.157,.484
driver('Tweeter gasket',tx,tz,[(.042,.155),(.042,.168),(.036,.176),(.028,.168)],rubber,14)
driver('Tweeter flare',tx,tz,[(.032,.172),(.015,.16)],C.fishsilver,14)
driver('Tweeter dome',tx,tz,[(.018,.159),(.017,.17),(.008,.175)],charcoal,10,cap=True)

# Front row of dials, with light index marks.
for i,x in enumerate((-.15,-.05,.05,.15)):
    y=-.084
    angle=(-27,12,38,-8)[i]
    lathe('Dial %d'%(i+1),(x,y,.584),
          [(.035,0),(.035,.034),(.030,.04)],rubber,seg=10,rot=(0,0,angle))
    # The stripe straddles the flat facet centered on local -Y.
    stripe=[(.011,.622),(.011,.625),(.029,.625),(.034,.619),(.034,.604),(.032,.604)]
    mesh('Index',[(u,-d,z) for d,z in stripe for u in (-.005,.005)],
         [(k,k+2,k+3,k+1) for k in range(0,10,2)]+[tuple(range(0,12,2)),tuple(range(1,12,2))],
         C.white,at=(x,y,0),rot=(0,0,angle))

# Sweep a tube in a plane, using an explicit normal at each bend.
def sweep(name,sections,axis,r,color,parent=None,n=8,loop=False,lay=False):
    points,faces=[],[]
    for j,(p,out) in enumerate(sections):
        for i in range(n):
            a=math.tau*i/n
            offset = math.cos(a)*Vector(out)+math.sin(a)*Vector(axis)
            # Bias the ridges on the long front span to suggest laid hemp.
            if lay and 11 < j < 31:
                radius=.013 if j%2==0 else .018
                points.append(Vector(p)+radius*offset+Vector((.010*math.sin(a),0,0)))
            else:
                points.append(Vector(p)+r*offset)
    m=len(sections)
    for j in range(m if loop else m-1):
        for i in range(n):
            p=n*j+i
            q=n*j+(i+1)%n
            faces.append((p,q,(q+n)%(m*n),(p+n)%(m*n)))
    if not loop:
        faces += [tuple(range(n)),tuple(range(len(points)-n,len(points)))]
    obj=mesh(name,points,faces,color,parent=parent,smooth=True)
    if lay:
        obj.data.materials.append(mat('#ffce79'))
        for f in obj.data.polygons:
            j=f.index//n
            if 12<=j<30 and j%2==0:
                f.material_index=1
    return obj

def section(x,z,angle,y=.05):
    a=math.radians(angle)
    return (x,y,z),(math.cos(a),0,math.sin(a))

for side in (-1,1):
    tube('Handle shoe',(side*.138,.05,.583),(side*.138,.05,.604),.042,.036,brass,seg=8)
grip=[section(-.138,.592,180)]
for side in (-1,1):
    for i in range(4):
        a=180-30*i if side==-1 else 90-30*i
        grip.append(section(side*.1+.038*math.cos(math.radians(a)),
                           .638+.038*math.sin(math.radians(a)),a))
grip.append(section(.138,.592,0))
sweep('Carry handle',grip,(0,1,0),.026,rubber)

socket=(.191,.103,.59)
tip=(.286,.176,.696)
antenna=pivot('Antenna',socket)
tube('Aerial foot',(.191,.103,.582),(.191,.103,.606),.024,.019,charcoal,seg=10)
tube('Whip',socket,tip,.010,.007,C.metal,antenna,seg=7)
ball('Signal bead',tip,.024,cherry,antenna,seg=10)

# A little wooden sled with space for the rope underneath.
edge=[(.294,-.2),(.31,-.184),(.31,-.033),(.28,-.021),(.28,.021),
      (.31,.033),(.31,.184),(.294,.2)]
edge += [(-x,y) for x,y in edge[::-1]]
n=len(edge)
deck=[(x,y,z) for z in (.03,.063) for x,y in edge]
deck += [(x-math.copysign(.007,x),y-math.copysign(.007,y) if abs(y)>.18 else y,.07)
         for x,y in edge]
sides=[(j+i,j+(i+1)%n,j+(i+1)%n+n,j+i+n) for j in (0,n) for i in range(n)]
mesh('Slotted oak plank',deck,sides+[tuple(range(n)),tuple(range(2*n,3*n))],C.wood)
for y in (-.134,.134):
    box('Runner',(0,y,.015),(.55,.066,.03),C.darkwood,bevel=0)

ropes=pivot('Ropes',(0,0,.07))
belt=[]
for k,(sx,sy) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1))):
    for i in range(4):
        a=(k+i/3)*math.pi/2
        c,s=math.cos(a),math.sin(a)
        belt.append(((sx*.218+.052*c,.007+sy*.114+.052*s,.111),(c,s,0)))
    if k==2:
        for j in range(1,20):
            belt.append(((-.218+j*.0218,-.159,.111),(0,-1,0)))
sweep('Waist rope',belt,(0,0,1),.015,hemp,ropes,n=6,loop=True,lay=True)

cord=[]
for sx in (-1,1):
    part=[section(sx*.270,.015,-90,0),section(sx*.288,.021,-45 if sx>0 else -135,0),
          section(sx*.295,.039,0 if sx>0 else 180,0),
          section(sx*.295,.111,0 if sx>0 else 180,0),
          section(sx*.271,.192,0 if sx>0 else 180,-.003)]
    for i in range(4):
        a=i*30
        part.append(section(sx*(.203+.068*math.cos(math.radians(a))),
                            .531+.068*math.sin(math.radians(a)),a if sx>0 else 180-a,-.013))
    cord.extend(part if sx<0 else part[::-1])
sweep('Tie down',cord,(0,1,0),.015,hemp,ropes,n=8,loop=True)

# Recessed dark ventilation slots on the rear.
for z in (.465,.428,.391):
    rounded('Vent',0,z,.244,.020,.008,[(.160,0),(.162,.001)],'#783519',corners=1)

done('speaker', limit=2500)
