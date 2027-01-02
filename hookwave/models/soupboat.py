from kit import *
from math import sin,cos,pi,radians,sqrt
from mathutils import Matrix
start()
V=Vector
iron='#30344b'; steel='#55617b'; dark='#242038'; honey='#ffbc12'
ivory='#ffedbb'; copper='#ec8132'; ruby='#d73535'; butter='#ffda56'
sea='#08747a'; pine='#006851'; enamel=mat('#06bd78',.24,.12); mint='#6af1ae'
violet='#853bc2'; plum='#57278c'; lilac='#c176f7'; aqua='#10bda8'
skin='#f8a56e'; blush='#f3695e'; hair='#382339'
# Assign colours to strips of a single continuous surface.
def paint(o,colors,indices):
    for col in colors[1:]: o.data.materials.append(mat(col) if type(col)==str else col)
    for p,i in zip(o.data.polygons,indices): p.material_index=i
    return o
def turn(name,at,prof,colors,seq,n=12,p=None,rot=(0,0,0),scale=(1,1,1)):
    o=lathe(name,at,prof,colors[0],p,n,rot)
    o.scale=scale
    paint(o,colors,seq*n+[seq[0],seq[-1]])
    for f in o.data.polygons:
        if len(f.vertices)>4:f.use_smooth=False
    return o

def bead(name,at,rr,c,p=None,n=8,m=5,rot=(0,0,0)):
    x,y,z=(rr,)*3 if isinstance(rr,(float,int)) else rr
    v=[(0,0,-z)]
    for j in range(1,m):
        a=pi*j/m
        v += [(x*cos(2*pi*i/n)*sin(a),y*sin(2*pi*i/n)*sin(a),-z*cos(a)) for i in range(n)]
    v += [(0,0,z)]
    f=[]
    for i in range(n):
        a,b=i+1,1+(i+1)%n
        f += [(0,b,a),(len(v)-1,a+(m-2)*n,b+(m-2)*n)]
        for j in range(m-2):
            u,w=a+n*j,b+n*j
            f += [(u,w,w+n,u+n)]
    return mesh(name,v,f,c,at,p,rot,True)

def sweep(name,points,radii,col,p=None,n=7,normal=(0,1,0),bands=None,cap=True):
    pts=list(map(V,points));v=[];f=[];indices=[]
    for j,pt in enumerate(pts):
        d=(pts[min(j+1,len(pts)-1)]-pts[max(j-1,0)]).normalized()
        a=d.cross(V(normal)).normalized(); b=d.cross(a)
        r=radii[j] if type(radii)==list else radii
        x,y=r if type(r)==tuple else (r,r)
        v.extend(pt+a*(x*cos(i*2*pi/n))+b*(y*sin(i*2*pi/n)) for i in range(n))
        if j:
            for i in range(n):
                u,w=(j-1)*n+i,(j-1)*n+(i+1)%n
                f.append((u,w,w+n,u+n)); indices.append(bands[j-1] if bands else 0)
    if cap:
        f.extend([tuple(range(n))[::-1],tuple(range(len(v)-n,len(v)))])
        indices.extend([indices[0],indices[-1]])
    o=mesh(name,v,f,col[0] if bands else col,parent=p,smooth=True)
    return paint(o,col,indices) if bands else o
def stick(name,a,b,r,c,p=None,n=8,r1=None,cap=True):
    o=tube(name,a,b,r,r1,c,p,seg=n,cap=cap)
    for f in o.data.polygons:
        if len(f.vertices)>4:f.use_smooth=False
    return o
def block(name,at,sz,c,rot=(0,0,0),p=None):
    return box(name,at,sz,c,p,rot,bevel=0)
# Sheer line and flared clinker sides, flat sole at 10 cm above water.
stations=[(.0,-2.50,.845),(.215,-2.335,.777),(.49,-2.01,.67),(.72,-1.58,.565),(.871,-1.08,.508),(.936,-.55,.48),(.95,.01,.47),(.935,.67,.48),(.87,1.28,.515),(.777,1.84,.573),(.651,2.265,.646),(.51,2.46,.69),(.0,2.50,.695)]
rail=stations+[(-x,y,z) for x,y,z in stations[-2:0:-1]]
def shell():
    v=[]; f=[]; ids=[]
    # x scale, longitudinal scale, sheer weight, offset
    sections=[(.65,.82,.21,-.328),(.82,.92,.24,-.224),(.886,.958,.19,-.031),(.916,.97,.30,-.04),(.98,.993,1,-.164),(.988,.996,1,-.112),(1,1,1,-.084),(1,1,1,-.022),(.98,.994,1,0),(.901,.962,1,0),(.865,.943,1,-.052),(.848,.937,1,-.12),(.756,.886,0,.10)]
    colors=[sea,'#ff8726',honey,'#ffca29',ruby,ivory,'#b55724','#e38b31','#d58a43']
    strips=[0,0,1,2,3,4,6,5,5,6,7,8]
    n=len(rail)
    for j,(xs,ys,zs,h) in enumerate(sections):
        v += [(x*xs,y*ys,z*zs+h) for x,y,z in rail]
        if j:
            for i in range(n):
                a,b=(j-1)*n+i,(j-1)*n+(i+1)%n
                f.append((a,b,b+n,a+n)); ids.append(strips[j-1])
    f += [tuple(range(n))[::-1],tuple(range(len(v)-n,len(v)))];ids += [0,8]
    o=mesh('Marigold hull',v,f,colors[0],smooth=True)
    paint(o,colors,ids)
    for e in o.data.edges:
        a,b=e.vertices
        if a//n==b//n and a//n in (0,2,3,5,6,8,9,10,11,12):e.use_edge_sharp=True
shell()
for y,w in [(-1.67,.64),(-1.23,1.01),(-.8,1.27),(-.37,1.36),(.06,1.405),(.49,1.39),(.92,1.306),(1.35,1.20),(1.78,1.01)]:
    mesh('Floorboard seam',[(x,y+dy,z) for x in [-w/2,w/2]
                            for dy,z in [(-.011,.099),(0,.102),(.011,.099)]],
         [(0,3,4,1),(1,4,5,2)],'#a35329')
for y,w,z,depth in [(1.43,1.45,.49,.47),(-1.44,1.245,.44,.39),(2.045,1.15,.505,.27)]:
    block('Teak thwart',(0,y,z),(w,depth,.089),'#ac5026')
    block('Sunlit seat',(0,y,z+.047),(w-.012,depth,.019),'#fda941')
    for x in [-1,1]:block('Seat knee',(x*w*.315,y,z/2+.04),(.07,.217,z-.11),'#a35429')
# Bow crook and hanging lantern
sweep('Bent prow post',[(.672,-1.54,.521),(.672,-1.54,1.397),(.672,-1.58,1.486),(.672,-1.675,1.524),(.672,-2.136,1.524)],[.052,.047,.045,.044,.036],'#823a24',n=8,normal=(1,0,0))
for z in [.627,1.346]:
    stick('Brass binding',(.672,-1.54,z-.053),(.672,-1.54,z+.053),.056,butter,n=8)
stick('Pendant cord',(.672,-2.012,1.524),(.672,-2.012,1.421),.017,dark,n=6)
glow=mat('#ffc845',.6,0,.5)
turn('Round lamp',(.672,-2.012,1.166),[(.066,-.227),(.096,-.218),(.096,-.174),(.155,-.145),(.204,-.075),(.217,0),(.204,.075),(.155,.145),(.096,.174),(.096,.208),(.064,.223)],[dark,butter,glow,mat('#ffdc7d',.55,0,.5)],[1,0,2,2,3,3,2,2,0,1],12,scale=(1.105,1.105,1.15))
# 不要穗子
# Range
Y=-.08
for x in [-.242,.242]:
    for y in [-.18,.18]: stick('Cast foot',(x,y+Y,.102),(x*.87,y+Y,.265),.069,iron,n=7,r1=.053)
turn('Iron range',(0,Y,0),[(.371,.185),(.412,.218),(.412,.27),(.382,.29),(.382,.661),(.427,.674),(.443,.714),(.443,.759),(.39,.78)],[iron,steel,copper],[0,1,2,0,0,2,1,0],16)
# Inlaid arched fire door on curved barrel
def arch(name,r,w,h,z,c):
    contour=[(-w,0),(w,0)]+[(w*cos(pi*i/8),h+w*.80*sin(pi*i/8)) for i in range(9)]
    pts=[(r*sin(x/.382),Y-r*cos(x/.382),z+v) for x,v in [(0,.11)]+contour]
    mesh(name,pts,[(0,i+1,(i+1)%len(contour)+1) for i in range(len(contour))],c)
arch('Brass door',.394,.236,.139,.29,copper)
arch('Firebox',.401,.201,.118,.311,'#271e32')
def flame(name,x,y,z,w,h,c):
    shape=[(-.51,.12),(-.59,.54),(-.28,.4),(-.19,1.02),(.26,.55),(.46,.72),(.57,.21),(.31,0),(-.23,0)]
    pts=[(x+w*u,y,z+h*v) for u,v in shape]+[(x,y+.065,z+.41*h)]
    mesh(name,pts,[tuple(range(9))]+[(9,(k+1)%9,k) for k in range(9)],mat(c,.6,0,.58))
flame('Coals',0,Y-.405,.32,.241,.242,'#ff4a0c')
flame('Fire',0,Y-.412,.318,.141,.145,butter)
for feature in ('Brass door','Firebox','Coals','Fire'):
    o=bpy.data.objects[feature]
    for u in o.data.vertices:
        u.co=V((0,Y,.025))+Matrix.Rotation(radians(-29),3,'Z') @ (u.co-V((0,Y,0)))
for s in [-1,1]:
    for i in [-1,0,1]:
        a=i*.285
        bead('Draft vent',(s*.379*cos(a),Y+.379*sin(a),.461),(.012,.033,.094),dark,n=6,m=3,rot=(0,0,s*math.degrees(a)))
# Enamel stockpot
turn('Jade stockpot',(0,Y,0),[(.302,.758),(.398,.783),(.461,.855),(.485,.967),(.485,1.19),(.5,1.208),(.5,1.249),(.469,1.254),(.459,1.18)],[enamel,pine,ivory,mint],[1,0,0,0,1,2,2,1],20)
for s in (-1,1):
    sweep('Loop ear',[(.46*s,Y-.155,1.113),(.626*s,Y-.149,1.127),(.684*s,Y-.10,1.13),(.684*s,Y+.10,1.13),(.626*s,Y+.149,1.127),(.46*s,Y+.155,1.113)],.044,pine,n=7,normal=(0,0,1),cap=False)
stock=mat('#f4510a',.24,0,.1)
stick('Tom yum',(0,Y,1.183),(0,Y,1.212),.466,stock,n=20)
# lid rests inboard with the knob facing out
lid=pivot('Lid',(.561,-.441,.5875))
def lidpart(name,profile,cols,ids,n):
    turn(name,lid.location,profile,cols,ids,n,lid,rot=(0,80,0))
lidpart('Domed lid',[(.454,-.032),(.493,-.019),(.493,.016),(.441,.034),(.342,.093),(.177,.132),(.076,.139)],[enamel,pine,ivory],[1,2,0,0,0,0],16)
lidpart('Lid button',[(.091,.125),(.095,.156),(.057,.171),(.102,.217),(.093,.251),(.067,.254)],[butter,iron],[0,0,1,1,0],10)
# Soup garnish
for x,y,a in [(-.201,-.159,22),(.223,.113,-103)]:
    def prawn(u,v,h):
        return (x+u*cos(radians(a))-v*sin(radians(a)),Y+y+v*cos(radians(a))+u*sin(radians(a)),h)
    pts=[prawn(.097*cos(radians(t)),.099*sin(radians(t)),1.237+.012*sin(radians(t))) for t in [-39,-4,9,48,63,101,116,155,194,213]]
    sweep('Tiger prawn',pts,[.045,.067,.065,.066,.065,.061,.054,.049,.035,.022],['#ff8968','#ffefbc'],n=7,normal=(0,0,1),bands=[0,1,0,1,0,1,0,0,0])
    for sign in [-1,1]:
        sweep('Tail fan',[pts[-1],prawn(-.053+sign*.022,-.106,1.257),prawn(-.039+sign*.034,-.143,1.265)],[.013,(.033,.018),(.024,.009)],ruby,n=5,normal=(0,0,1))
for x,y,a in [(.114,-.271,13),(-.273,.191,-17)]:
    turn('Lime wheel',(x,Y+y,1.237),[(.103,-.036),(.106,.011),(.089,.018),(.079,.019)],['#60bd12','#e8ff91','#bde936'],[0,1,2],10,rot=(a,0,0))
    for i in range(3):
        # diameters, tilted with the slice
        b=i*pi/3+.15; r=Matrix.Rotation(radians(a),3,'X')
        def limept(t):return V((x,Y+y,1.237))+r@V((t*cos(b),t*sin(b),.020))
        stick('Pith',limept(-.081),limept(.081),.006,'#fffab6',n=4,cap=False)
for x,y,a in [(.319,-.155,9),(-.018,.341,96),(-.381,.015,176)]:
    q=Matrix.Rotation(radians(a),3,'Z')
    sweep('Bird pepper',[V((x,Y+y,1.213))+q@V(t) for t in [(.032,-.10,.012),(0,-.045,.028),(0,.019,.028),(.005,.058,.021),(.027,.104,.021)]],[.004,.028,.039,.029,.011],['#d91729','#498332'],n=6,normal=(0,0,1),bands=[0,0,0,1])
# Breakfast bowls and two tied bunches of lemongrass
for x,y,z in [(-.414,-1.395,.494),(-.414,-1.395,.5615),(-.075,-1.416,.494)]:
    turn('Porcelain bowl',(x,y,z),[(.068,0),(.067,.026),(.132,.084),(.151,.132),(.158,.154),(.133,.155),(.107,.081),(.06,.045)],[C.white,'#265ac0'],[1,0,0,1,1,0,0],10)
for j in range(2):
    x=.414-j*.169
    for k in range(3):
        dx=[-.038,.038,0][k]; z=.531+.058*(k==2)
        pts=[(x+dx,-1.62+.019*k,z),(x+dx,-1.545,z),(x+dx,-1.315,z+.009),(x+dx*1.39,-.999-.049*k,z+.153+.041*k)]
        sweep('Lemongrass',pts,[.038,.035,.03,(.050,.009)],['#fff1a4','#bcd848','#5ba625'],n=5,normal=(0,0,1),bands=[0,1,2])
    stick('Tie',(x,-1.445,.55),(x,-1.391,.552),.069,ruby,n=8,cap=False)
# The stirrer is independent of the hand, rotating about its grip
grip=V((-.525,.658,1.349))
ladle=pivot('Ladle',grip)
bowl=V((-.045,Y+.129,1.225))
turn('Dipper',bowl,[(.062,-.067),(.112,-.02),(.123,.035),(.105,.038),(.088,-.005),(.061,-.042)],[C.fishsilver,steel],[0,0,0,1,1],10,ladle,(14,6,0))
d=(grip-bowl).normalized()
stick('Ladle shank',bowl+d*.081,grip,.025,C.fishsilver,ladle,8)
stick('Wooden grip',grip-d*.213,grip+d*.26,.046,'#8e452a',ladle,8,.055)
stick('End brass',grip+d*.229,grip+d*.264,.057,butter,ladle,8)
# Seated cook
aunt=pivot('Aunt',(0,1.39,.542))
pants='#363054'
bead('Seated hips',(0,1.338,.682),(.371,.33,.205),pants,aunt,10,5)
for s in [-1,1]:
    x=s*.245
    sweep('Bloomers',[(s*.144,1.38,.726),(x,1.066,.733),(s*.277,.909,.696),(s*.294,.882,.535),(s*.303,.903,.355)],[.173,.198,.182,.137,.113],pants,aunt,9,normal=(1,0,0))
    stick('Ankle',(s*.30,.903,.386),(s*.305,.89,.206),.083,skin,aunt,n=7,cap=False)
    bead('Slipper',(s*.306,.827,.187),(.128,.212,.087),ruby,aunt,8,4)
turn('Sea silk blouse',(0,1.334,0),[(.348,.694),(.416,.799),(.434,.88),(.415,1.005),(.431,1.197),(.373,1.33),(.268,1.393),(.209,1.41)],[aqua,sea,butter],[1,1,2,0,0,0,2],14,aunt,scale=(1,.807,1))
stick('Neck',(0,1.321,1.362),(0,1.319,1.587),.195,skin,aunt,n=10,cap=False)
for z in [1.11,1.249]:bead('Gold button',(0,1.002,z),(.041,.03,.041),butter,aunt,6,3)
arm=pivot('ArmR',(-.335,1.315,1.279),aunt)
for s,p,elbow,hand in [(-1,arm,(-.58,.947,1.036),grip),(1,aunt,(.573,1.104,1.031),(.323,.874,.925))]:
    shoulder=V((s*.327,1.32,1.267)); elbow=V(elbow); hand=V(hand)
    reach=(elbow-shoulder)
    sweep('Puff sleeve',[shoulder-.228*reach,shoulder+.21*reach,shoulder+.48*reach,shoulder+.785*reach,shoulder+.922*reach],[.103,.184,.206,.162,.141],[aqua,sea],p,10,(0,0,1),[0,0,0,1])
    sweep('Forearm',[shoulder+.76*reach,elbow,elbow.lerp(hand,.28),elbow.lerp(hand,.55),elbow.lerp(hand,.57),elbow.lerp(hand,.67),elbow.lerp(hand,.69),hand],[.114,.132,.121,.108,.12,.116,.098,.074],[skin,butter],p,9,(1,0,0),[0,0,0,1,1,1,0],cap=False)
    bead('Hand',hand,(.128,.138,.128),skin,p,9,5)
    bead('Thumb',hand+V((-.083*s,-.071,.037)),(.063,.084,.067),skin,p,7,4)
# Scarf, hair and face, looking down toward the ladle
head=pivot('Head',(0,1.314,1.461),aunt)
def face(name,x,y,z,r,c,n=8,m=5,rot=(0,0,0)):
    return bead(name,(x,1.31+y,1.83+z),r,c,head,n,m,rot)
face('Cheeks',0,-.015,-.024,(.447,.403,.434),skin,18,12)
face('Hair',0,.069,.062,(.477,.434,.459),hair,14,7)
for s in [-1,1]:
    face('Ear',.422*s,-.024,-.038,(.097,.076,.111),skin)
    face('Golden earring',.48*s,-.071,-.134,(.058,.047,.071),butter,7,4)
    face('Curl',.352*s,-.196,.14,(.104,.084,.186),hair,9,5,(0,-s*19,0))
    face('Fringe',.162*s,-.29,.274,(.221,.112,.112),hair,10,5,(0,21*s,16*s))
    # flushed cheek patches, curved smiling eyes
    face('Blush',s*.256,-.33,-.099,(.088,.017,.047),blush,9,4,(9,0,s*34))
    def plane(x,z,offset):
        return (x,1.295-.403*sqrt(max(0,1-(x/.447)**2-((z+.024)/.434)**2))-offset,1.83+z)
    for brow in [0,1]:
        coords=[(.091,.048),(.126,.071),(.177,.073),(.214,.057)] if brow else [(.075,-.046),(.104,-.009),(.151,.006),(.198,-.004),(.228,-.034)]
        sweep('Brow' if brow else 'Happy eye',[plane(s*x,z,.003) for x,z in coords],[.008,.017,.018,.008] if brow else [.01,.023,.026,.022,.009],hair,head,6)
face('Nose',0,-.411,-.075,(.072,.056,.056),'#f5915a',9,5)
def grin(name,contour,c,offset):
    v=[plane(x,z,offset) for x,z in contour]
    v.insert(0,plane(sum(x for x,z in contour)/len(contour),sum(z for x,z in contour)/len(contour),offset))
    # Lip and inlays taper back into the face
    v.append(V(v[0])+V((0,.058,0)))
    f=[(0,i+1,(i+1)%len(contour)+1) for i in range(len(contour))]
    mesh(name,v,f+[(len(v)-1,b,a) for _,a,b in f],c,parent=head)
grin('Laugh',[(-.161,-.14),(-.078,-.157),(.0,-.16),(.078,-.157),(.161,-.143),(.124,-.218),(.068,-.267),(0,-.283),(-.068,-.267),(-.124,-.218)],'#612032',.01)
grin('Tongue',[(-.087,-.242),(-.033,-.221),(.047,-.222),(.084,-.242),(.045,-.266),(0,-.272),(-.05,-.264)],'#ff6974',.016)
grin('Smile',[(-.129,-.153),(0,-.166),(.129,-.153),(.09,-.186),(0,-.199),(-.09,-.186)],C.white,.015)
turn('Violet kerchief',(0,1.329,1.83),[(.445,.171),(.509,.222),(.523,.302),(.486,.405),(.38,.5),(.213,.561),(.089,.578)],[violet,plum,lilac],[1,2,0,0,0,0],16,head,rot=(4,0,0),scale=(1,.965,1))
face('Scarf knot',.406,.229,.246,(.137,.139,.137),plum,8,5)
for j in [0,1]:
    sweep('Kerchief ties',[(.403,1.54,2.094),(.548,1.592,2.152-.155*j),(.678,1.583,2.247-.321*j),(.75,1.542,2.316-.422*j)],[.053,(.1,.065),(.081,.05),.013],violet,head,7)
# Little plum blossoms, mapped onto the sloping panels of the kerchief
cap=bpy.data.objects['Violet kerchief']
bpy.context.view_layer.update()
def blossom(angle,z,size):
    def oncloth(u,v,height):
        a=angle+u/.47
        if z>.47:a=angle+u/.334
        vec=V((cos(a),sin(a),0))
        ok,pt,norm,i=cap.ray_cast(vec+V((0,0,z+v)),-vec)
        assert ok
        return cap.matrix_world @ (pt+vec*height)
    verts=[]
    for k in range(20):
        r=size*[.51,.918,1,.918][k%4]
        verts.append(oncloth(r*cos(pi*k/10),r*sin(pi*k/10),.0035))
    verts.extend(oncloth(.029*cos(pi*k/2.5),.029*sin(pi*k/2.5),.011) for k in range(5))
    f=[]
    for i in range(5):
        a,b=20+i,20+(i+1)%5
        j=4*i
        f.extend([(a,j,j+1),(a,j+1,j+2),(a,j+2,b),(b,j+2,j+3),(b,j+3,(j+4)%20)])
    f.append(tuple(range(20,25)))
    paint(mesh('Plum blossom',verts,f,'#ffbede',parent=head,smooth=True),['#ffbede',butter],[0]*25+[1])
for angle in [-157,-104,-51,2,55,108,161]:
    blossom(radians(angle),.381,.077 if angle!=-104 else .083)
for angle in [-132,-24,83]:
    blossom(radians(angle),.49,.053)

head.rotation_euler=(radians(3),radians(-4),radians(-10))
assert tris() <= 8000
done('soupboat', limit=8000)
