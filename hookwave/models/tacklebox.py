from kit import *
from math import sin, cos, pi, radians
from mathutils import Matrix

start()
# Dimensions in millimetres, with the case resting on the XY plane.
def m(p):
    return tuple(t*.001 for t in p)

def joint(name,point,par=None):
    return pivot(name,m(point),par)

def finish(o,sharp=41):
    o.data.set_sharp_from_angle(angle=radians(sharp))
    return o

def part(name,verts,faces,c,par=None,shade=True):
    o=mesh(name,[m(v) for v in verts],faces,c,parent=par,smooth=shade)
    return finish(o) if shade else o

def rect(w,d,r,n=3,x=0,y=0):
    return [(x+sx*(w/2-r)+r*cos(a), y+sy*(d/2-r)+r*sin(a))
            for k,(sx,sy) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1)))
            for i in range(n+1) for a in [(k+i/n)*pi/2]]

def loft(name,rows,c,par=None,caps=True,loop=False,closed=True,shade=True):
    # One material per strip, optionally including the two end faces.
    palette=c if isinstance(c,list) else [c]
    n=len(rows[0])
    faces=[]; slots=[]
    for j in range(len(rows)-1+loop):
        for i in range(n-1+closed):
            a=j*n; b=(j+1)%len(rows)*n; t=(i+1)%n
            faces.append((a+i,a+t,b+t,b+i))
            slots.append(j)
    if caps and not loop:
        faces.extend([tuple(reversed(range(n))),tuple(range((len(rows)-1)*n,len(rows)*n))])
        slots.extend([0,len(rows)-1])
    o=part(name,sum(rows,[]),faces,palette[0],par,shade)
    for col in palette[1:]:
        o.data.materials.append(mat(col) if isinstance(col,str) else col)
    for f,s in zip(o.data.polygons,slots):
        f.material_index=min(s,len(palette)-1)
    return o

def block(name,p,d,col,par=None,rad=0):
    return box(name,m(p),m(d),col,par,bevel=rad*.001)

def rod(name,a,b,r,col,par=None,n=10,caps=True):
    o=tube(name,m(a),m(b),r*.001,color=col,parent=par,seg=n,cap=caps)
    return finish(o,52)

def circle(radius,n=10):
    return [(radius*cos(2*pi*i/n),radius*sin(2*pi*i/n)) for i in range(n)]

def sweep(name,pts,r,c,par=None,n=8,axis=(0,1,0),closed=False):
    rows=[]
    for j,p in enumerate(pts):
        a=Vector(pts[j-1 if j or closed else j])
        b=Vector(pts[(j+1)%len(pts) if j<len(pts)-1 or closed else j])
        u=Vector(axis); v=(b-a).cross(u).normalized()
        rows.append([tuple(Vector(p)+u*x+v*y) for x,y in circle(r,n)])
    return finish(loft(name,rows,c,par,caps=not closed,loop=closed),65)

hide='#914323'; saddle='#bd6337'; welt='#602b1d'; seam='#49261e'
lining='#613023'; tray='#482b26'; edge='#da8343'
brass=mat('#e99c43',.37,.48); shine=mat('#ffc35c',.34,.42)
bronze=mat('#9b5025',.47,.4)

case=joint('Case',(0,0,0))
lid=joint('Lid',(0,206,193),case)

def shell(name,sections,cols,par):
    return loft(name,[[(x,y,z) for x,y in rect(w,d,r)] for z,w,d,r in sections],cols,par)

shell('Chestnut leather',[(3,592,392,20),(9,612,412,26),(20,612,412,26),
    (24,608,408,24),(165,608,408,24),(170,612,412,26),(186,612,412,26),
    (191,604,404,22),(191,564,364,14),(185,554,354,12),(34,554,354,12)],
    [welt,welt,saddle,hide,welt,welt,saddle,edge,lining,lining,tray],case)
shell('Lid leather',[(257,592,392,20),(249,612,412,26),
    (207,610,410,25),(196,610,410,25),(193,603,403,22),(193,550,350,15),
    (199,540,340,12),(234,540,340,12)],
    [saddle,hide,welt,seam,welt,bronze,lining,seam],lid)
# The leather bindings and the corner boots follow the same quarter circle.
def bend(sx,sy,r,e):
    return [(sx*(280+x),sy*(180+y)) for x,y in
        [(-e,r)]+[(r*sin(i*pi/6),r*cos(i*pi/6)) for i in range(4)]+[(r,-e)]]

def boot(sx,sy,z,sign,h,par):
    def row(r,e,d):
        return [(x,y,z+sign*d) for x,y in bend(sx,sy,r,e)]
    rows=[row(12,31,5),row(24,37,0),row(29,42,5),
          row(29,42,h-10),row(29,32,h),row(21,31,h+1)]
    for line in rows:
        x,y,t=line[0]; line.insert(0,(x-sx*2,sy*199,t))
        x,y,t=line[-1]; line.append((sx*299,y-sy*2,t))
    o=loft('Brass corner',rows,[brass,shine,brass,brass,shine],par,False,closed=False)
    if o.data.polygons[16].normal.y*sy<0: o.data.flip_normals()
    for side in range(2):
        pts=[(sx*(309 if side else 254+i),sy*(154+i if side else 209),z+sign*(h-16)+j)
             for i,j in circle(5,7)]
        if sx*sy*(1 if side else -1)<0: pts.reverse()
        pts.append((sx*(310 if side else 254),sy*(154 if side else 210),z+sign*(h-16)))
        part('Stud',pts,[(i,(i+1)%7,7) for i in range(7)],bronze,par)

for sx in (-1,1):
    for sy in (-1,1):
        o=loft('Bound edge',[[(sx*261,sy*202,z)]+[(x,y,z) for x,y in bend(sx,sy,27,17)]+[(sx*302,sy*161,z)]
                for z in (26,165)],saddle,case,False,closed=False)
        if o.data.polygons[1].normal.y*sy<0: o.data.flip_normals()
        boot(sx,sy,0,1,50,case)
        boot(sx,sy,192,-1,44,case)
        boot(sx,sy,260,-1,58 if sy==1 else 63,lid)


# Knuckles along the back seam and the pair of catches at the front.
def plate(name,x,y,z,w,h,t,r,c,par):
    return loft(name,[[(a,y+dy,b) for a,b in rect(w,h,r,1,x,z)]
            for dy in (-t/2,t/2)],c,par)
for s in (-1,1):
    x=s*193
    for q,par in [(-1,case),(1,lid)]:
        block('Hinge leaf',(x,206,193+q*23),(53,6,32),brass,par)
    for a,b,par in [(-34,-16,case),(-16,16,lid),(16,34,case)]:
        rod('Hinge barrel',(x+a,206,193),(x+b,206,193),10,shine if par==lid else bronze,par,8,par==case)
    plate('Clasp',x,-207,228,48,62,16,8,brass,lid)
    block('Leather runner',(x,0,255.5),(45,400,8),welt,lid)
    block('Clasp lip',(x,-198,196.7),(37,26,7),shine,lid)
    block('Clasp recess',(x,-216,215),(24,3,14),bronze,lid)
    plate('Catch',x,-207,169,44,45,12,8,brass,case)

    rod('Button head',(x,-212,176),(x,-222,176),12,shine,case,8)
    plate('Handle pad',s*84,-207,146,49,48,14,10,brass,case)
    rod('Socket',(s*84,-213,146),(s*84,-237,146),16,bronze,case,8)

sweep('Carry handle',[(x*.88,-228,z) for x,z in [(-95,146),(-95,122),(-89,108),(-73,101),
       (73,101),(89,108),(95,122),(95,146)]],11,brass,case)
rod('Hand grip',(-57,-228,101),(57,-228,101),15,welt,case,10,False)
for s in (-1,1):
    rod('Ferrule',(55*s,-228,101),(64*s,-228,101),16.5,shine,case)


# The print is assembled face down inside the closed lid.
photo=joint('Photo',(0,0,234),lid)
block('Ivory paper',(0,0,232),(520,320,4),'#fff4db',photo)
block('Silver sky',(0,0,229),(495,295,2),'#96949b',photo)
def cutout(name,xy,height,col):
    pts=[(x,-y,228-height*.18) for x,y in xy]
    # The layered paper shapes face -Z before opening the lid.
    if sum(x*yy-xx*y for (x,y),(xx,yy) in zip(xy,xy[1:]+xy[:1]))<0: pts.reverse()
    return part(name,pts,[tuple(range(len(pts)))],col,photo,False)
snow='#fffefa'
for x,y,w in [(-181,48,54),(176,96,66),(119,-6,38)]:
    cutout('Cloud',[(x+w*a,y+w*b) for a,b in [(-1,0),(-.7,.17),(-.43,.16),(-.2,.42),
        (.08,.47),(.32,.35),(.46,.14),(.74,.13),(1,0)]],1,'#cfced2')
cutout('Horizon',[(-247,-147),(247,-147),(247,-61),(-247,-61)],1,'#53545f')
cutout('Breakers',[(-247,-147),(247,-147),(247,-113),(183,-111),(136,-106),(182,-92),
    (143,-94),(169,-58),(141,-75),(117,-75),(94,-89),(74,-89),
    (104,-65),(112,-40),(86,-61),(69,-62),(42,-77),(23,-73),(0,-54),
    (-13,-58),(-25,-69),(-47,-65),(-76,-45),(-105,-39),(-86,-67),(-69,-79),
    (-108,-68),(-129,-72),(-166,-57),(-153,-81),(-130,-94),
    (-192,-88),(-148,-103),(-218,-100),(-186,-113),(-247,-119)],2,snow)
for x,y,r in [(-195,-49,8),(-126,-31,5),(-62,-8,7),(54,-25,9),(146,-38,8),(181,-72,5)]:
    cutout('Spray',[(x+a,y+1.3*b) for a,b in circle(r,6)],2,snow)
def boat(xy,h,c):
    cutout('Overturned dinghy',[(x-7,y+39+.12*x) for x,y in xy],h,c)
boat([(-170,-32),(-151,0),(-105,43),(-76,53),(94,53),(118,47),(147,-27),
    (79,-13),(-6,-11),(-85,-15)],3,'#171822')
boat([(-133,6),(-95,39),(-65,43),(105,43),(112,33),(-63,30)],4,'#51515b')
boat([(-177,-36),(-177,-21),(-65,-4),(48,-4),(153,-15),(154,-32),
      (52,-17),(-56,-17)],5,'#101018')
boat([(-161,-14),(-65,-1),(48,-1),(139,-10),(138,-6),(49,5),(-65,5),(-159,-10)],6,'#737480')
boat([(-72,52),(-64,61),(92,61),(93,52)],4,'#23232a')
for sx in (-1,1):
    for sy in (-1,1):
        cutout('Photo corner',[(sx*x,sy*y) for x,y in [(218,161),(261,161),(261,118)]],6,welt)
lid.rotation_euler.x=radians(-110)


# Removable tackle tray.
block('Tray',(0,0,59),(552,348,49),tray,case)
block('Partition',(46,0,133),(12,351,105),saddle,case)
block('Float well',(-116,-107,105),(312,139,46),lining,case)
loft('Frame shelf',[[(-265,y,81),(40,y,81),(40,y,h),(-265,y,h)]
        for y,h in [(-36,148.5),(158,200.5)]],tray,case)
frame=joint('EmptyFrame',(-114,59,184),case)
# Open centre, a stepped bevel on the inner rebate.
loft('Maple surround',[[(-114+i*w/2,59+k*d/2,z) for i,k in [(1,1),(-1,1),(-1,-1),(1,-1)]]
        for w,d,z in [(300,206,174),(300,206,191),(289,195,196),
                      (254,160,196),(244,150,188),(244,150,174)]],
        ['#98512c','#ffbf64','#e59647','#ae5328',welt,welt],frame,loop=True)
frame.rotation_euler.x=radians(15)
for x in [-176,-29]:
    bob=joint('Float',(x,-98,174),case)
    loft('Yellow cork',[[(x+a,-98+b,174+h) for a,b in circle(r)]
        for r,h in [(10,-53),(30,-43),(43,-23),(46,1),(42,21),(28,39),(11,44)]],
        [C.yellow,C.yellow,C.white,C.white,C.yellow,C.yellow],bob)
    rod('Antenna',(x,-98,215),(x,-98,254),6,C.navy,bob,7)
    rod('Tip',(x,-98,246),(x,-98,266),8,C.yellow,bob,7)
    bob.rotation_euler.y=radians(-67)
coil=joint('Fishing line',(164,20,150),case)
for j,(r,z) in enumerate(((89,144),(60,144),(74,167))):
    pts=[(164+x,20+y,z) for x,y in circle(r,14)]
    sweep('Coil',pts,17,['#eeba71','#dea75d','#ffda8e'][j],coil,6,(0,0,1),True)
for s in (-1,1):
    rows=[[(164+s*x,20+y,z) for x,z in [(42,142),(51,126),(96,126),(105,141),
        (105,158),(85,185),(62,185),(43,156)]] for y in (-12,12)]
    tie=loft('Line tie',rows,welt,coil,False)
    if tie.data.polygons[1].normal.z>0: tie.data.flip_normals()
coil.rotation_euler.x=radians(33)


# Child's slide, with the thong tied round the catch on the front.
shoe=joint('Slipper',(193,-226,176),case)
def slide(x,y,d):
    return (193+x,-226-d,176-y)
sole=[(0,0),(24,7),(37,23),(39,47),(35,83),(45,124),(46,164),
      (32,190),(9,200),(-17,198),(-38,186),(-47,166),(-48,122),
      (-39,82),(-40,40),(-34,19),(-21,5)]
def outline(s,d):
    return [slide(x*s,111+(y-111)*s,d) for x,y in sole]
cherry='#de2033'; scarlet='#ff3944'; darkred='#ae1729'; pink='#ff8180'
loft('Rubber sole',[outline(.95,-3),outline(1,1),outline(1,6),outline(1,16),
    outline(.87,18),outline(.81,12)],
    [darkred,'#ffd7ae',cherry,scarlet,darkred,'#f63439'],shoe)
def band(y,dr):
    return [slide(x*(1+dr/49),y+4*(x/49)**2,8+(h+dr)) for x,h in
        [(-46,0),(-45,21),(-33,42),(-17,48),(17,48),(33,42),(45,21),(46,0)]]
loft('Strap',[band(y,q) for y,q in [(93,-4),(93,2),(99,3),(135,3),
       (141,2),(141,-4)]],[darkred,pink,cherry,pink,darkred,darkred],
       shoe,False,loop=True,closed=False)
rod('Eyelet',slide(0,22,10),slide(0,22,17),10,shine,shoe,8)
sweep('Cord',[slide(0,y,d) for y,d in [(21,12),(22,24),(9,28),(-6,24),
    (-12,10),(-11,-6),(0,-8),(6,-1)]],4.8,C.rope,shoe,6,(1,0,0))
shoe.rotation_euler.y=radians(34)
shoe.rotation_euler.x=radians(-7)

# Bake the resting lean into the slide meshes, leaving the hanging pivot free.
bpy.context.view_layer.update()
rest = shoe.matrix_world.copy()
shoe.rotation_euler=(0,0,0)
bpy.context.view_layer.update()
for child in shoe.children:
    child.data.transform(rest @ child.matrix_parent_inverse @ child.matrix_basis)
    child.matrix_basis=Matrix.Identity(4)
    child.matrix_parent_inverse=shoe.matrix_world.inverted()

assert tris() <= 4000
done('tacklebox', limit=4000)
