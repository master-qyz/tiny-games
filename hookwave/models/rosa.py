from kit import *
from math import sin, cos, pi

start()

# Local construction coordinates are millimetres.
def mm(p):
    return tuple(t*.001 for t in p)

def joint(name,p,par=None):
    return pivot(name,mm(p),par)

def solid(name,points,faces,col,par,smooth=True):
    return mesh(name,[mm(p) for p in points],faces,col,parent=par,smooth=smooth)

def oval(name,p,size,col,par,n=8,rot=(0,0,0)):
    return ball(name,mm(p),mm(size),col,par,rot=rot,seg=n)

def block(name,p,size,col,par,rot=(0,0,0)):
    return box(name,mm(p),mm(size),col,par,rot=rot,bevel=0)

def loft(name,loops,col,par,colors=None,smooth=True):
    n=len(loops[0])
    fs=[]
    for i in range(len(loops)-1):
        for j in range(n):
            k=i*n+j
            t=i*n+(j+1)%n
            fs.append((k,t,t+n,k+n))
    fs.extend((list(range(n))[::-1],list(range((len(loops)-1)*n,len(loops)*n))))
    ob=solid(name,sum(loops,[]),fs,col,par,smooth)
    if colors:
        for i,c in colors.items():
            ob.data.materials.append(mat(c))
            for f in ob.data.polygons[i*n:(i+1)*n]:
                f.material_index=len(ob.data.materials)-1
    for p in ob.data.polygons[-2:]:
        p.use_smooth=False
    return ob

def sections(name,rows,col,par,n=10,colors=None,tilt=0):
    loops=[]
    for z,x,y,w,d in rows:
        loops.append([(x+w*sin(a),y-d*cos(a),z+tilt*w*sin(a)) for a in [2*pi*j/n for j in range(n)]])
    return loft(name,loops,col,par,colors)

# Sweep a series of elliptical cross sections along a gesture line.
def swoop(name,rows,col,par,n=6,axis=(0,1,0)):
    pts=[Vector(r[:3]) for r in rows]
    loops=[]
    for i,(x,y,z,w,d) in enumerate(rows):
        t=(pts[min(i+1,len(pts)-1)]-pts[max(0,i-1)]).normalized()
        u=Vector(axis).cross(t).normalized()
        v=t.cross(u)
        loops.append([pts[i]+u*w*cos(2*pi*j/n)+v*d*sin(2*pi*j/n) for j in range(n)])
    return loft(name,loops,col,par)

skin='#ef945f'
cheek='#ed7150'
cocoa='#492330'
chestnut='#602d29'
lock='#713829'
ink='#311b27'
green='#82cd27'
leaf='#55ad22'
lime='#b0e634'
gold=mat('#ffbe28',rough=.33,metal=.28)
cream='#f6dfbd'
cuff='#fff2d9'
fold='#daaf72'
khaki='#c48b4d'
khlight='#e1af69'
khshade='#a76b39'
belt='#87402a'

hips=joint('Hips',(0,0,819))
head=joint('Head',(0,0,1244),hips)
# Cheeks, chin, temples
face=[(1253,0,-59,43,48),(1278,0,-45,102,103),(1323,0,-29,154,139),
      (1380,0,-18,191,165),(1445,0,-12,201,176),(1515,0,-5,201,174),
      (1585,0,0,174,147),(1628,0,8,124,113),(1656,0,10,46,51)]
sections('Face',face,skin,head,16)

# Follow the face polygons for the small coloured inlays.
def front(x,z):
    for a,b in zip(face,face[1:]):
        if a[0]<=z<=b[0]:
            f=(z-a[0])/(b[0]-a[0])
            _,_,y,w,d=[v+(u-v)*f for v,u in zip(a,b)]
            s=abs(x)/w
            for i in range(4):
                t=i*pi/8
                if s<=sin(t+pi/8):
                    return y-d*(cos(t)+(s-sin(t))*(cos(t+pi/8)-cos(t))/(sin(t+pi/8)-sin(t)))
    return -75

def blush(s):
    # Conform the peach cheek to the angle change near the temple.
    outline=[(103,1395),(112,1403),(134,1405),(139,1402),(150,1395),(138,1388),(134,1386),(114,1387)]
    vertices=[(s*x,front(x,z)-h,z) for h in [2.0,-4] for x,z in outline]
    faces=[(0,1,2,6,7),(2,3,5,6),(3,4,5),tuple(range(8,16))]
    faces.extend([(i,(i+1)%8,(i+1)%8+8,i+8) for i in range(8)])
    solid('Blush',vertices,faces,cheek,head,False)

for s in [-1,1]:
    def eye(x,z,h):
        return (s*x,front(x,z)-h,z)
    # A domed eye with contiguous rings of white, brown and dark pupil.
    loops=[]
    angles=[i*pi/6 for i in range(12)]
    for x,z,w,d,h in [(82,1451,48,45,-7),(82,1451,46,43,2.8),(77,1451,30,38,8),(77,1455,23,29,10)]:
        loops.append([eye(x+w*cos(a),z+d*sin(a)+cos(a)*w*.11,h) for a in angles])
    iris=loft('Eye',loops,C.white,head,{2:'#86391d'})
    iris.data.materials.append(mat(ink))
    iris.data.polygons[-1].material_index=2
    for f in iris.data.polygons[24:30]:
        f.material_index=2
    # Sweep upper eyelid from inner corner to a flick at the temple
    lash=[(34,1441,2,1),(41,1470,5,4),(56,1488,6,5),(81,1497,7,6),
          (106,1493,7,6),(121,1477,9,7),(134,1480,5,4),(144,1488,1,1)]
    swoop('Lash',[(*eye(x,z,3),w,d) for x,z,w,d in lash],ink,head,4)
    x,y,z=eye(77-s*9,1469,10)
    sections('Glint',[(z-10,x,y,4,3),(z,x,y,11,6),(z+10,x,y,5,3)],C.white,head,6)
    swoop('Brow',[(s*x,front(x,z)-8,z,w,8) for x,z,w in [(32,1520,6),(55,1529,12),(83,1536,12),(110,1532,9),(136,1512,2)]],cocoa,head,5)
    blush(s)
    oval('Ear',(s*198,-22,1402),(38,32,51),skin,head,6,(0,16*s,0))
    # Slender, slightly turned gold hoops
    loops=[]
    for j in range(12):
        a=2*pi*j/12
        loops.append([(s*(204+(38+9*cos(t))*cos(a)*.9),-43+(38+9*cos(t))*cos(a)*.43+9*sin(t),
                         1326+(50+9*cos(t))*sin(a)) for t in (0,pi/2,pi,3*pi/2)])
    fs=[]
    for i in range(12):
        for j in range(4):
            a=i*4+j
            b=i*4+(j+1)%4
            fs.append((a,b,(b+4)%48,(a+4)%48))
    solid('Gold hoop',sum(loops,[]),fs,gold,head)

oval('Nose',(0,-180,1405),(22,25,20),skin,head,7)
# Continuous strips for the smile, fitted along the contour of the cheeks.
rows=[(-73,1372,1371,1370,1369),(-51,1368,1354,1339,1336),(-28,1364,1349,1328,1318),
      (0,1363,1348,1335,1311),(28,1366,1350,1328,1319),(51,1370,1357,1342,1339),(73,1377,1376,1375,1374)]
v=[]; f=[]
for x,*zz in rows:
    for i,z in enumerate(zz):
        v.append((x,front(x,z)-[2,4,4,2][i],z))
for j in range(len(rows)-1):
    for i in range(3):
        k=j*4+i
        f.append((k,k+1,k+5,k+4))
# Return the lip edge under the surface of the cheeks.
outline=[i*4 for i in range(7)]+[25,26]+[i*4+3 for i in range(6,-1,-1)]+[2,1]
for i,a in enumerate(outline):
    b=outline[(i+1)%len(outline)]
    f.append((a,b,28+(i+1)%len(outline),28+i))
    x,y,z=v[a]
    v.append((x,y+7,z))
f.append(list(range(28,len(v))))
smile=solid('Laugh',v,f,'#711f2a',head,False)
smile.data.materials.append(mat(C.white))
smile.data.materials.append(mat('#fc6a72'))
for j in range(6):
    smile.data.polygons[j*3].material_index=1
    if j in [1,2,3,4]: smile.data.polygons[j*3+2].material_index=2

# Hair falls in a fan of waves behind the shoulders.
sections('Hair base',[(1272,0,95,124,93),(1355,0,67,197,148),(1464,0,36,216,187),(1596,0,22,182,154)],cocoa,head,10)
for s in (-1,1):
    sections('Rolling curls',[(975,166*s-38,174,10,12),(995,181*s-35,191,50,43),
        (1044,206*s-34,212,84,75),
        (1101,187*s-22,213,97,79),(1163,141*s-4,202,92,85),(1231,165*s,159,89,72),
        (1300,155*s,163,79,99),(1385,115*s,135,65,70)],chestnut,head,8)
    sections('Back wave',[(899,94*s-65,239,15,12),(919,86*s-50,211,54,53),
        (991,70*s-38,200,84,78),(1095,90*s-24,249,107,97),(1201,80*s,225,104,94),
        (1303,91*s,226,103,112),(1406,70*s,154,97,97)],cocoa,head,8)
    swoop('Temple curl',[
        (130*s,-82,1576,27,26),(173*s,-93,1536,34,42),
        (185*s,-73,1467,26,35),(171*s,-94,1410,3,3)],chestnut,head,7)
sections('Cascade',[(938,-95,271,8,10),(965,-70,288,39,45),(1025,-20,304,70,61),
        (1116,-60,316,82,64),(1190,-19,304,95,63),(1275,30,293,88,77),
        (1394,7,193,90,81)],chestnut,head,8)
swoop('Side sweep',[(-162,-100,1501,8,15),(-146,-115,1559,30,32),(-90,-143,1591,35,34),
    (-16,-153,1605,38,41),(35,-137,1600,29,35),(75,-99,1585,6,12)],chestnut,head,8)
swoop('Part',[(2,-130,1587,5,11),(43,-149,1607,32,34),(97,-140,1583,30,32),
    (147,-112,1553,31,35),(170,-87,1491,7,9)],lock,head,7)
# The scarf wraps from forehead to nape, with a turned edge.
loops=[]
for z,y,w,d,h in [(1463,32,209,204,150),(1465,24,233,229,155),(1500,22,239,226,148),
                 (1540,24,229,207,114),(1605,47,187,166,58),(1664,47,110,97,17),(1681,40,13,12,0)]:
    loops.append([(w*sin(a),y-d*cos(a),z+h*cos(a)) for a in [j*pi/8 for j in range(16)]])
loft('Kerchief',loops,green,head,{0:leaf,1:lime})
oval('Scarf knot',(-146,261,1409),(59,61,58),leaf,head,6)
swoop('Flying tie',[(-145,258,1420,25,26),(-188,293,1473,54,26),(-273,244,1495,42,17),
     (-353,216,1549,3,4)],green,head)
swoop('Short tie',[(-142,270,1411,25,25),(-210,294,1405,37,21),(-291,240,1435,3,3)],lime,head)
sections('Neck',[(1148,0,0,85,78),(1221,0,0,64,64),(1305,0,0,72,71)],skin,hips,8)
sections('Blouse',[(863,0,0,143,99),(891,0,0,173,119),(931,0,2,181,124),
    (985,0,-4,162,119),(1047,0,-13,187,149),(1112,0,-10,191,142),
    (1160,0,0,191,112),(1195,0,2,147,91),(1205,0,0,79,70)],cream,hips,12)
solid('Neckline',[(0,-152,1127),(-76,-106,1192),(0,-94,1207),(76,-106,1192),
      (0,-131,1167),(0,-54,1216),(-60,-36,1216),(60,-36,1216)],
      [(0,4,1),(1,4,2),(2,4,3),(3,4,0),(1,2,5,6),(2,3,7,5),(3,0,7),(0,1,6)],skin,hips)
for s in (-1,1):
    swoop('Collar',[(s*55,-34,1215,22,18),(s*80,-104,1182,38,26),
         (s*48,-148,1140,27,19),(s*3,-164,1126,10,13)],cuff,hips,5)
    swoop('Neck tie',[(0,-166,1125,14,13),(s*30,-176,1097,23,14),
         (s*63,-165,1061+15*s,5,6)],fold,hips,5)
sections('Tie knot',[(1101,0,-166,17,13),(1125,0,-170,32,21),(1151,0,-162,17,15)],cuff,hips,6)
sections('Waistband',[(815,0,1,165,119),(876,0,1,155,113)],belt,hips,12)
block('Brass buckle',(0,-120,846),(77,19,54),gold,hips)
block('Leather inset',(0,-131,846),(52,7,32),belt,hips)
sections('Seat',[(671,0,3,136,86),(726,0,3,202,130),(783,0,2,197,134),(826,0,0,159,112)],khaki,hips,12)
arms=[]
for s,side in [(1,'L'),(-1,'R')]:
    arm=joint('Arm'+side,(187*s,0,1144),hips)
    fore=joint('Fore'+side,(278*s,-2,927),arm)
    arms.append(fore)
    sections('Puffed sleeve',[(939,270*s,-5,79,87),(977,267*s,0,104,108),
          (1032,248*s,0,108,112),(1100,222*s,1,92,100),(1157,204*s,0,90,95),
          (1198,192*s,1,63,62),(1206,182*s,1,31,32)],cream,arm,9,tilt=s*.25)
    sections('Rolled sleeve',[(898,284*s,-5,76,77),(908,282*s,-4,88,89),
          (960,268*s,-1,95,98),(965,268*s,0,79,86)],cuff,arm,9,{0:fold},tilt=s*.25)
    sections('Forearm',[(716,326*s,-68,36,36),(756,322*s,-51,40,39),
          (844,301*s,-19,56,55),(924,276*s,-3,57,55),(952,272*s,0,42,44)],skin,fore,8)
    sections('Hand',[(605,317*s,-82,19,19),(623,329*s,-88,35,38),
        (668,336*s,-88,40,51),(703,332*s,-79,40,46),(740,324*s,-58,32,33)],skin,fore,8)
    swoop('Thumb',[(315*s,-102,702,18,20),(313*s,-133,676,21,19),
         (305*s,-143,650,12,12)],skin,fore,6)
for s,side in [(1,'L'),(-1,'R')]:
    leg=joint('Leg'+side,(103*s,0,754))
    sections('Cargo pants',[(244,s*149,1,85,87),(301,s*145,2,94,98),
           (395,s*139,-3,104,111),(527,s*126,1,124,130),(676,s*107,5,126,135),
           (742,s*98,3,113,121),(784,s*94,3,88,93)],khaki,leg,10)
    sections('Trouser roll',[(189,155*s,0,93,94),(202,154*s,0,104,103),
           (258,150*s,0,102,109),(270,149*s,0,90,93)],khlight,leg,10,{0:khshade})
    sections('Ankle',[(76,160*s,0,57,52),(213,152*s,0,62,59)],skin,leg,8)
    # Patch pocket and flap on the outside of each thigh
    sections('Pocket',[(463,s*210,-49,33,57),(482,s*218,-50,44,72),
           (600,s*213,-49,42,74)],khshade,leg,6)
    sections('Pocket flap',[(560,s*222,-51,44,76),(606,s*218,-51,48,82)],khlight,leg,6)
    sections('Canvas',[(28,s*169,-43,83,139),(66,s*169,-44,81,134),
           (89,s*166,-31,76,119),(116,s*159,0,68,79),(129,s*159,0,66,74)],C.white,leg,10,{3:belt})
    sections('Rubber sole',[(0,s*169,-45,85,141),(12,s*169,-45,90,146),
           (38,s*169,-45,90,146)],cuff,leg,10,{0:'#bc7547'})
    for y,z in [(-87,109),(-113,98)]:
        block('Lace',(s*166,y,z),(83,17,10),fold,leg,(24,0,0))

# A three-tier serving stand, nested against the palm.
trays=joint('Trays',(351,-115,686),arms[0])
for j in range(3):
    x,y,z=440,-227,684+j*137
    tray=lathe('Tray',mm((x,y,z)),[(.121,0),(.141,.013),(.141,.034),(.116,.020)],'#05958a',trays,seg=12)
    tray.data.materials.append(gold)
    for poly in list(tray.data.polygons)[2:36:3]:
        poly.material_index=1
    tray.data.polygons[-1].use_smooth=False
    sections('Fries carton',[(z+16,x,y,55,41),(z+77,x,y,76,53)],C.red,trays,7)
    for k,(u,v,h,a) in enumerate([(-47,-1,103,22),(-25,14,115,14),(0,12,107,-5),
            (29,7,116,-23),(48,-1,99,-32),(-14,-19,99,8),(17,-17,105,1)]):
        block('Fries', (x+u,y+v,z+h-24),(20,21,52),[C.yellow,'#ffad28','#ffdc56'][k%3],trays,(0,-a,4*k))
    if j<2:
        for s in [-1,1]:
            tube('Stand',mm((x+s*106,y+34,z+18)),mm((x+s*106,y+34,z+141)),.009,color=gold,parent=trays,seg=6)
assert tris() <= 5500
done('rosa', limit=5500)
