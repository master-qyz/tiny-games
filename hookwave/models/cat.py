from kit import *
from math import sin, cos, pi, radians

start()
# Design in millimetres, with all joints and meshes created in metres.
def m(p):
    return tuple(x*.001 for x in p)

fur = '#ffa137'
stripe = '#d95817'
milk = '#fff4db'
rose = '#fb8280'
pink = '#ff7080'
ink = '#421e26'
dark = '#221b27'
jade = '#4ecd72'
light = '#ffffff'
body = pivot('Body', m((0,42,0)))
head = pivot('Head', m((0,-88,84)), body)
shut = pivot('EyesShut', m((0,-196,113)), head)
awake = pivot('EyesOpen', m((0,-196,113)), head)

def piece(name, parent, verts, faces, colors, smooth=True):
    palette = list(dict.fromkeys(colors))
    obj = mesh(name, [m(p) for p in verts], faces, palette[0],
               parent=parent, smooth=smooth)
    for c in palette[1:]:
        obj.data.materials.append(mat(c))
    for p,c in zip(obj.data.polygons, colors):
        p.material_index = palette.index(c)
    return obj

def loft(name, parent, rings, colour, ends=True):
    # Join successive sections. Sections may narrow to a single point.
    v, f, cs, rows = [], [], [], []
    for row in rings:
        rows.append(list(range(len(v),len(v)+len(row))))
        v.extend(row)
    n = max(map(len,rows))
    for j,(a,b) in enumerate(zip(rows,rows[1:])):
        for i in range(n):
            q = [a[i%len(a)], a[(i+1)%len(a)], b[(i+1)%len(b)], b[i%len(b)]]
            f.append(tuple(dict.fromkeys(q)))
            cs.append(colour(j,i) if callable(colour) else colour)
    if ends:
        for j,row in [(0,rows[0]),(len(rows)-2,rows[-1])]:
            if len(row)>1:
                f.append(tuple(row))
                cs.append(colour(j,0) if callable(colour) else colour)
    return piece(name,parent,v,f,cs)

def sp(a,p=.91):
    return math.copysign(abs(a)**p,a)

# A broad belly with a level underside. Offsetting each pair of stripe
# boundaries at the flanks makes the bands curl and narrow over the ribs.
sections = [
    (-128,90,81),(-75,140,108),
    (-51,151,115),(-15,163,123),(9,169,126),
    (37,175,129),(77,178,130),(102,176,129),
    (127,171,125),(161,159,118),(184,143,109),
    (205,121,95),(222,94,77),(236,61,52),(243,30,28)]
bands = {2:(5,-7),5:(6,-11),8:(5,-15),11:(4,-10)}
def torso_point(j,i):
    a = i*2*pi/16
    y,w,h = sections[j]
    k = min(i,16-i)
    for start,(reach,bend) in bands.items():
        if j in (start,start+1):
            t = min(1,k/reach)**2.1
            shift = t*(bend + (1 if j==start else -1) *
                       (sections[start+1][0]-sections[start][0])*.47)
            other = j+ (1 if shift>0 else -1)
            u,v,r = sections[other]
            w += shift*(v-w)/(u-y)
            h += shift*(r-h)/(u-y)
            y += shift
    z = (h if h>=108 else 108-(108-h)*.16)+h*sp(cos(a),.94)
    return (w*sp(sin(a)),y,max(0,z-4 if z<35 else z))
loft('Pumpkin',body,[[torso_point(j,i) for i in range(16)]
                     for j in range(len(sections))],
     lambda j,i: stripe if j in bands and min(i,15-i)<bands[j][0] else fur)

# Face sections from chin to crown. The centre and two outer locks
# of the forehead blaze each taper to their own point.
face_rows = [
# z, x radius, y radius, y centre
    (0,49,47,-160),(10,87,74,-159),(29,118,91,-156),
    (59,140,101,-149),(85,147,105,-148),(111,145,104,-147),
    (137,136,100,-145),(157,124,92,-143),(179,106,79,-140),
    (199,78,59,-138),(213,38,30,-136)]
def head_point(j,i):
    z,w,d,y = face_rows[j]
    angles = [5,13,21,31,40,49,60,75,91,110,130,150,170]
    if j==6:
        angles[:3] = [0.8,16,23]
    if j==7:
        angles[:3] = [4,20,22]
    if j>=8:
        angles[:3] = [7.5,15,27]
    if j==10:
        angles[:3] = [2,18,22]
    k=min(i,25-i)
    if 3<=j<=6 and 5<=k<=9:
        # Shape the two cheek stripes below the temples.
        if j in (3,4):
            z = (70 if j==3 else 72) + (j-3)*min(16,(k-5)*8) - 5*min(k-5,2)
        else:
            z = (96 if j==5 else 98) + (j-5)*min(18,(k-5)*9) + 4*min(k-5,2)
        for (z0,w0,d0,y0),(z1,w1,d1,y1) in zip(face_rows,face_rows[1:]):
            if z0 <= z <= z1:
                t = (z-z0)/(z1-z0)
                w,d,y = [a*(1-t)+b*t for a,b in [(w0,w1),(d0,d1),(y0,y1)]]
                break
    a = radians(angles[k])*(1 if i<13 else -1)
    return (w*sp(sin(a),.97), y-d*sp(cos(a),.94), z)
def head_color(j,i):
    if (j>=6 and i==25) or (j>=7 and i in (1,23)):
        return stripe
    if j in (3,5) and min(i,24-i) in (5,6,7):
        return stripe
    return fur
face = loft('Cheeks', head, [[head_point(j,i) for i in range(26)]
                             for j in range(len(face_rows))],head_color)

# Outer ear rim and recessed coral centres.
def ear(s,label):
    v,f,c = [],[],[]
    outline = [(48,156),(66,187),(109,237),(124,249),(131,250),
               (135,244),(136,220),(134,172),(126,140),(85,145)]
    n=len(outline)
    for scale,depth in [(1,0),(.91,-15),(.63,-17),(.46,-10),(.80,20)]:
        for x,z in outline:
            x,z = 102+(x-102)*scale,189+(z-189)*scale
            v.append((s*x,-151+.44*(x-102)+.07*(z-189)+depth,z))
    for a,b,colour in [(0,1,fur),(1,2,fur),(2,3,rose),(4,0,fur)]:
        for i in range(n):
            k=(i+1)%n
            f.append((a*n+i,a*n+k,b*n+k,b*n+i))
            c.append(colour)
    for j,depth,co in [(3,-8,rose),(4,31,fur)]:
        o=len(v)
        v.append((s*102,-151+depth,189))
        for i in range(n):
            f.append((j*n+i,j*n+(i+1)%n,o))
            c.append(co)
    piece('Ear'+label,head,v,f,c)

def front(obj,x,z):
    hit,p,normal,index = obj.ray_cast(m((x,-400,z)),(0,1,0))
    assert hit,(obj.name,x,z)
    return p.y*1000

def stroke(name,parent,pts,col):
    rings=[]
    for j,(x,y,z,r) in enumerate(pts):
        before,after=pts[max(0,j-1)],pts[min(len(pts)-1,j+1)]
        dx,dz=after[0]-before[0],after[2]-before[2]
        length=math.hypot(dx,dz)
        rings.append([(x-r*dz/length*cos(a), y+r*sin(a), z+r*dx/length*cos(a))
                      for a in (0,pi/2,pi,3*pi/2)] if r else [(x,y,z)])
    loft(name,parent,rings,col)

def open_eye(s,label):
    # Concentric domed iris, pupil and outer rim.
    x,z=s*63,123
    y=front(face,x,z)
    def pos(h,v,depth):
        return (x+.94*h+s*.34*depth,y+s*.34*h-.94*depth+.16*v,z+v+.16*depth)
    rows=[]
    for r,d in [(34,-11),(34,1),(30,5),(19,10),(0,14)]:
        rows.append([pos(r*cos(a*pi/7),r*sin(a*pi/7),d)
                     for a in range(14)] if r else [pos(0,0,d)])
    loft('Emerald'+label,awake,rows,lambda j,i: [dark,dark,jade,dark][j])
    loft('Spark'+label,awake,[[pos(-7+6*cos(a*pi/4),9+6*sin(a*pi/4),11.3)
                              for a in range(8)],[pos(-7,9,16)]], light)

for s,label in [(-1,'R'),(1,'L')]:
    ear(s,label)
    lid=[(27,119,0),(34,114,3.6),(46,109,5.1),(60,108,5.6),
         (74,111,5.1),(84,116,4.5),(90,122,3.2),(94,128,0)]
    stroke('Doze'+label,shut,[(s*x,front(face,s*x,z)-min(2.2,r*.55),z,r) for x,z,r in lid],ink)
    open_eye(s,label)
    muzzle=ball('Muzzle'+label,m((s*26,-238,60)),m((49,34,44)),milk,
                parent=head,seg=10)
    smile = [(0,76,2.3),(7,65,3),(16,60,3),(24,59,2.9),(33,63,2.4),(39,71,0)]
    stroke('Grin'+label,head,[(s*x,front(muzzle,s*(x-26),z-60)-238.87,z,r)
                              for x,z,r in smile],ink)
loft('Berry',head,[[(x,-y,z) for x,z in
                   [(-w*.72,b),(-w,b+h*.55),(-w*.84,b+h*.92),(0,b+h),
                    (w*.84,b+h*.92),(w,b+h*.55),(w*.72,b),(0,b-h*.48)]]
                   for y,w,b,h in [(255,14,81,12),(268,19,80,14),(275,12,82,10)]],pink)

# Short outstretched legs with a continuous change from orange to cream.
def leg(s,label,rear):
    if rear:
        owner=body
        rows=[(106,67,68,57,58),(132,111,63,65,65),
              (142,138,52,58,54),(149,154,41,47,43),(158,173,34,44,36),
              (163,199,32,41,34),(167,220,31,33,28),(170,230,31,17,16)]
    else:
        owner=pivot('Paw'+label,m((s*97,-99,37)),body)
        rows=[(95,-78,50,49,52),(103,-146,38,48,41),
              (105,-187,34,46,37),(108,-207,34,48,37),(112,-230,34,51,36),
              (116,-249,33,47,33),(118,-262,31,36,26),(119,-267.6,31,18,15)]
    rings=[]
    for x,y,z,w,h in rows:
        row=[]
        for i in range(10):
            a=i*pi/5
            u=w*sp(sin(a),.85)
            row.append((s*(x+u*.96-(.716 if rear else 10)), y+u*(-.27 if rear else .27),
                        max(0,z+h*sp(cos(a),.87)-2)))
        rings.append(row)
    foot=loft(('Haunch' if rear else 'Mitten')+label,owner,rings,
         lambda j,i: milk if j>=(4 if rear else 3) else fur)
    if not rear:
        for n,x in enumerate((93,123)):
            pts = [(s*x,front(foot,s*x,z)-r*.25,z,r)
                   for z,r in [(17,0),(31,2.3),(42,1.9),(51,0)]]
            stroke('Toe'+label+str(n),owner,pts,'#da9d69')
for s,label in [(-1,'R'),(1,'L')]:
    leg(s,label,False)
    leg(s,label,True)

# Curled tail. The last portion can flick about its own joint.
route=[(46,175,84,30),(44,220,76,35),(23,237,74,37),
       (-7,237,74,38),(-42,232,75,38),(-76,221,78,37),
       (-107,206,83,36),(-134,183,92,35),(-151,155,101,34),
       (-161,124,109,34),(-165,94,118,35),(-164,65,133,35),
       (-164,40,152,36),(-164,25,168,31),(-163,17,179,22),(-162,12,184,12),(-161,10,186,0)]
tail=pivot('Tail',m(route[8][:3]),body)
def tail_row(i):
    p = Vector(route[i][:3])
    r = route[i][3]
    if not r:return [tuple(p)]
    d=Vector(route[min(len(route)-1,i+1)][:3])-Vector(route[max(i-1,0)][:3])
    u=d.cross(Vector((0,0,1))).normalized()
    v=d.normalized().cross(u)
    return [tuple(p+r*(u*cos(a*pi/5)+v*sin(a*pi/5))) for a in range(10)]
tailrings=[tail_row(i) for i in range(len(route))]
# Rounded overlapping ends keep the tail connected as the tip pivots.
def joint_row(offset,scale):
    c = Vector(route[8][:3])
    axis = (Vector(route[9][:3])-Vector(route[7][:3])).normalized()
    return [tuple(c + offset*axis + scale*(Vector(p)-c)) for p in tailrings[8]]
loft('Curl',body,tailrings[:9]+[joint_row(18,.80)],lambda j,i: stripe if j in (2,4,6) else fur)
loft('Brush',tail,[joint_row(-18,.8)]+tailrings[8:],lambda j,i: stripe if j in (1,3) else milk if j>=5 else fur)

# Both eye sets are included in the GLB. Collapse the unused set inside
# the head so a plain GLB viewer displays the sleeping pose.
# To wake the cat, swap the two scales.
awake.scale=(.001,)*3
assert tris() <= 3000
done('cat', limit=3000)
