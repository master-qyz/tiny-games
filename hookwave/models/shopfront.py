from kit import *
from mathutils import Matrix
from math import sin, cos, pi, atan2, degrees, hypot

start()
# All measurements below are in metres in the modelling frame.
front, back, half, wall = -2.93, 3.62, 3.18, .22
lime, butter, ivory = '#fff5df','#ffdf91','#fff1c7'
stone, pale, mortar = '#c69980','#ead0af','#ac7967'
timber, cedar, oak, honey = '#793d30','#a54f2e','#d87e39','#ffb852'
ink, blue, sea, pool = '#143453','#125078','#1476a1','#20b0bd'
iron, bronze, gold = '#283653','#b66220','#ffb82a'
tile, clay, rust, melon = '#e64e29','#f46830','#ad3422','#ff8442'

def block(n,p,d,c,par=None,edge=0,rot=(0,0,0)):
    o=box(n,p,d,c,par,bevel=edge,rot=rot)
    if edge:
        o.modifiers['b'].segments=1
        o.modifiers['b'].harden_normals=True
    return o

# Extrude a profile in the elevation plane. Chamfered contours keep the
# silhouettes soft without bevels on the hidden edges of trim and joinery.
def slab(n,x,y,z,pts,depth,c,par=None,rot=(0,0,0)):
    k=len(pts)
    v=[(u,d,w) for d in (-depth/2,depth/2) for u,w in pts]
    f=[tuple(range(k)),tuple(range(k,2*k))]
    f += [(i,(i+1)%k,(i+1)%k+k,i+k) for i in range(k)]
    return mesh(n,v,f,c,(x,y,z),par,rot)

def cut(n,x,y,z,w,d,h,b,c,par=None,angle=0):
    a=w/2
    t=h/2
    return slab(n,x,y,z,[(-a+b,-t),(a-b,-t),(a,-t+b),(a,t-b),(a-b,t),
                         (-a+b,t),(-a,t-b),(-a,-t+b)],d,c,par,(0,angle,0))

def pin(n,x,y,z,r,d,c,par=None,seg=7):
    # Recessed pins need only the visible cap.
    sign=-1 if y<0 else 1
    vs=[(x+r*cos(i*2*pi/seg),y+u*sign,z+r*sin(i*2*pi/seg)) for u in [-d/2,d/2] for i in range(seg)]
    fs=[(i,(i+1)%seg,seg+(i+1)%seg,seg+i) for i in range(seg)]+[tuple(range(seg,2*seg))]
    o=mesh(n,vs,fs,c,parent=par)
    if o.data.polygons[-1].normal.y*sign<0: o.data.flip_normals()
    return o

def beam(n,p,q,width,depth,c,par=None):
    a,b=Vector(p),Vector(q)
    v=b-a
    return block(n,(a+b)/2,(v.length,depth,width),c,par,rot=(0,-degrees(atan2(v.z,hypot(v.x,v.y))),degrees(atan2(v.y,v.x))))

DoorL=pivot('DoorL',(-.855,front-.16,.45))
DoorR=pivot('DoorR',(.855,front-.16,.45))
Lock=pivot('Lock',(0,front-.293,1.818))
Boards=pivot('Boards',(0,front-.21,1.81))
Shutters=pivot('Shutters',(0,front,1.81))
Sign=pivot('Sign',(0,front-.28,4.32))
Roof=pivot('Roof',(0,.345,5.95))

# The inside is one clear space, with a boarded floor and deep reveals.
block('Foundation',(0,.345,.19),(6.42,6.61,.38),mortar)
# A single solid floor with coplanar planks meeting at z=.45
v=[]
for i in range(14):
    x=6.35*(i/13-.5)
    v.extend([(x,-2.93,.45),(x,3.62,.45),(x,-2.93,.38),(x,3.62,.38)])
fs=[]
for i in range(13):
    q=4*i
    fs.extend([tuple(q+n for n in face) for face in [(0,4,5,1),(2,6,4,0),(1,5,7,3),(2,3,7,6)]])
fs.extend([(0,1,3,2),(52,54,55,53)])
floor=mesh('Oak floor',v,fs,oak)
for c in ['#d78b50','#dfa063','#e4a86e','#de985d']:
    floor.data.materials.append(mat(c))
for i in range(13):
    floor.data.polygons[4*i].material_index=1+i%4
for side in [-1,1]:
    x=side*(half-wall/2)
    block('Whitewash',(x,.345,2.01),(wall,6.55,3.12),lime)
    block('Lemon plaster',(x,.345,4.805),(wall,6.55,2.47),butter)

# Courses between the openings. The floor, doors and rear lights are usable.
def facade(y,s,low,high,holes,c):
    def panel(l,r,z,t):
        if r>l and t>z:
            block('Masonry',((l+r)/2,y-s*wall/2,(t+z)/2),(r-l,wall,t-z),c)
    prev=-half+wall
    for x,w,b,h in holes:
        panel(prev,x-w/2,low,high)
        panel(x-w/2,x+w/2,low,b)
        panel(x-w/2,x+w/2,h,high)
        prev=x+w/2
    panel(prev,half-wall,low,high)

facade(front,-1,.45,3.57,[(-2.038,1.45,.98,2.61),(0,1.76,.45,2.81),(2.038,1.45,.98,2.61)],lime)
facade(front,-1,3.57,6.04,[(i*1.63,1.06,4.57,5.86) for i in [-1,1]],butter)
facade(back,1,.45,3.57,[(i*1.54,2.02,.93,2.95) for i in [-1,1]],lime)
facade(back,1,3.57,6.04,[],butter)

for s,y in [(-1,front),(1,back)]:
    slab('Gable',0,y-s*.11,6.04,[(-3.18,0),(0,1.19),(3.18,0)],wall,butter,Roof)
    block('Storey beam',(0,y+s*.046,3.57),(6.53,.15,.225),timber)
    block('Cornice',(0,y+s*.095,3.69),(6.56,.21,.075),oak)
    block('Gable tie',(0,y+s*.045,5.986),(6.48,.14,.135),cedar,Roof)
    for k in [-1,1]:
        block('Corner post',(k*3.108,y+s*.016,3.34),(.215,.16,5.43),cedar)
        block('Post highlight',(k*3.143,y+s*.105,4.845),(.083,.04,2.21),oak)
        block('Capstone',(k*3.11,y+s*.038,.407),(.3,.31,.814),stone)
        block('Post foot',(k*3.11,y+s*.055,.79),(.344,.33,.12),pale)
        if s<0: beam('Knee brace',(k*3.05,y+s*.063,5.28),(k*2.36,y+s*.063,5.97),.128,.11,cedar)
        w=2.18 if s<0 else 3.17
        x=k*(3.17-w/2)
        block('Dado',(x,y+s*.035,.31),(w,.126,.62),stone)
        block('Skirting',(x,y+s*.063,.619),(w,.178,.102),pale)
    # Bull’s eye vent in the gable
    for r,h,c in [(.421,.06,cedar),(.376,.09,ivory),(.29,.108,ink)]:
        pin('Oculus',0,y+s*(h-.045),6.47,r,.084,c,Roof,12)
    for i in [-1,0,1]:
        block('Vent louvre',(0,y+s*.128,6.46+i*.129),(.45-abs(i)*.075,.065,.052),sea,Roof)

for k in [-1,1]:
    block('Plinth',(k*3.196,.345,.31),(.112,6.55,.62),stone)
    block('Water table',(k*3.223,.345,.619),(.166,6.55,.102),pale)
    block('Side stringer',(k*3.205,.345,3.57),(.152,6.65,.225),timber)
    block('Side moulding',(k*3.224,.345,3.69),(.192,6.71,.075),oak)
    block('Wall plate',(k*3.205,.345,5.9),(.146,6.6,.18),timber,Roof)
    for j in [-1,1]:
        y=.345+j*1.14
        block('Half timber',(k*3.202,y,4.8),(.11,.145,2.25),cedar)
        beam('Diagonal timber',(k*3.205,y+j*.055,3.705),(k*3.205,.345+j*3.14,5.86),.136,.108,cedar)
    for j in range(5):
        y=.345+(j-2)*1.53
        block('Rafter tail',(k*3.327,y,5.844),(.296,.163,.202),cedar,Roof)
        block('Rafter block',(k*3.268,y,5.685),(.18,.156,.14),oak,Roof)

# Side elevations: plaster bays with timber uprights and masonry feet
for k in [-1,1]:
    for j in [-1,1]:
        y=.345+1.14*j
        block('Pier',(k*3.208,y,2.076),(.134,.176,2.84),cedar)
        block('Pier foot',(k*3.226,y,.84),(.202,.279,.456),stone)
        block('Pier collar',(k*3.237,y,1.062),(.228,.315,.105),pale)
        for t in [-1,1]:
            beam('Spandrel',(k*3.205,y,2.846),(k*3.205,y+t*.65,3.496),.132,.122,cedar)
for j in [-1,1]:
    block('Gable stud',(1.096*j,back+.028,4.808),(.165,.128,2.227),cedar)
    beam('Back brace',(j*1.11,back+.03,3.687),(j*3.079,back+.03,5.915),.14,.136,cedar)

# The sea-facing openings have no glazing, bars or scenery in them.
for k in [-1,1]:
    x=k*1.54
    for j in [-1,1]:
        block('Sea window jamb',(x+j*1.032,back+.01,1.95),(.144,.196,2.09),sea)
        block('Inside jamb',(x+j*1.032,back-.22,1.95),(.144,.073,2.09),blue)
    block('Lintel',(x,back+.033,3.002),(2.31,.218,.155),blue)
    block('Drip cap',(x,back+.061,3.104),(2.39,.267,.076),sea)
    block('Sea window sill',(x,back-.018,.917),(2.36,.486,.155),sea,None,.029)
    block('Inside lintel',(x,back-.224,3.002),(2.215,.073,.155),blue)
    for j in [-1,1]:
        block('Sill support',(x+j*.81,back+.079,.77),(.166,.185,.175),blue)

# Rounded limestone doorstep
for i in range(3):
    d=.965-.292*i
    block('Step',(0,front+.025-d/2,.075+i*.15),(2.58-i*.20,d,.15),['#dfb99c','#efd0ad','#f5dabb'][i],None,.035)

for k,p in [(-1,DoorL),(1,DoorR)]:
    x=k*.442
    block('Door casing',(k*.963,front-.004,1.64),(.153,.214,2.38),blue)
    block('Painted edge',(k*1.02,front-.126,1.64),(.052,.051,2.38),pool)
    block('Door leaf',(x,front-.085,1.61),(.863,.07,2.296),ink,p)
    for j in range(4):
        block('Tongue and groove',(k*(.117+.216*j),front-.126,1.61),(.194 if j==0 else .206,.04,2.272),[sea,'#1989ac',sea,'#167da6'][j],p)
    block('Rebate',(k*.026,front-.143,1.61),(.029,.047,2.284),ink,p)
    for h in [.584,2.644]:
        block('Rail',(x,front-.151,h),(.853,.048,.218),blue,p)
    block('Meeting stile',(k*.084,front-.153,1.611),(.094,.044,1.87),blue,p)
    for h in [.875,2.369]:
        cut('Iron strap',k*.646,front-.161,h,.452,.046,.122,.047,iron,p)
        pin('Hinge rivet',k*.5,front-.192,h,.034,.033,gold,p)
        # The hinge shoe supports the moving barrel from below.
        block('Hinge shoe',(k*.926,front-.189,h-.137),(.131,.054,.058),iron)
        block('Hinge foot',(k*.953,front-.136,h-.137),(.08,.095,.092),iron)
        tube('Hinge knuckle',(k*.855,front-.16,h-.108),(k*.855,front-.16,h+.108),.053,color=iron,parent=p,seg=8)
    cut('Hasp',k*.193,front-.193,1.726,.38,.062,.14,.039,iron,p)
    pin('Brass stud',k*.318,front-.229,1.726,.034,.026,gold,p)
block('Door head',(0,front-.026,2.849),(2.14,.265,.142),blue)
block('Staple',(0,front-.255,1.773),(.146,.149,.105),bronze,Lock)
pts=[(-.144,front-.293,1.55)]+[(.144*cos(i*pi/8),front-.293,1.725+.144*sin(i*pi/8)) for i in range(8,-1,-1)]+[(.144,front-.293,1.55)]
def bent(n,pts,r,c,p,sides=7):
    vs=[]
    for i,pt in enumerate(pts):
        a=Vector(pts[min(i+1,len(pts)-1)])-Vector(pts[max(i-1,0)])
        normal=Vector((-a.z,0,a.x)).normalized()
        for j in range(sides):
            angle=2*pi*j/sides
            vs.append(Vector(pt)+r*(normal*sin(angle)+Vector((0,cos(angle),0))))
    fs=[(i*sides+j,i*sides+(j+1)%sides,(i+1)*sides+(j+1)%sides,(i+1)*sides+j) for i in range(len(pts)-1) for j in range(sides)]
    return mesh(n,vs,fs,c,parent=p,smooth=True)

bent('Shackle',pts,.052,'#ffcc50',Lock)
block('Padlock',(0,front-.303,1.422),(.493,.203,.416),gold,Lock,.048)
cut('Lock face',0,front-.409,1.426,.407,.025,.33,.038,'#ffda54',Lock)
pin('Keyhole',0,front-.431,1.466,.067,.026,iron,Lock,10)
slab('Key slot',0,front-.43,1.448,[(-.03,0),(-.059,-.123),(.059,-.123),(.03,0)],.021,iron,Lock)

for k in [-1,1]:
    x=k*2.038
    for j in [-1,1]:
        block('Shop jamb',(x+j*.754,front-.036,1.802),(.112,.189,1.69),blue)
    block('Window crown',(x,front-.065,2.634),(1.725,.237,.14),sea)
    block('Window ledge',(x,front-.074,.955),(1.777,.344,.147),ivory,None,.023)
    block('Apron',(x,front-.044,.841),(1.562,.19,.09),cedar)
    block('Shutter backing',(x,front+.022,1.793),(1.436,.119,1.571),blue,Shutters)
    for j in range(6):
        block('Painted shutter',(x+(j-2.5)*.236,front-.067,1.793),(.224,.068,1.542),[pool,'#2197b2',pool,'#2197b2',pool,'#2197b2'][j],Shutters)
    for j in [-1,1]:
        for z in [1.147,2.441]:
            block('Shutter batten',(x+j*.36,front-.12,z),(.683,.056,.12),sea,Shutters)
        block('Shutter stile',(x+j*.045,front-.117,1.79),(.069,.059,1.195),blue,Shutters)
    for j,(z,angle) in enumerate([(1.858,32*k),(1.56,-15)] if k>0 else [(1.873,-30),(1.663,23)]):
        y=front-.196-j*.098
        w=1.966 if j==0 else 1.787
        h=.292 if j==0 else .234
        cut('Salvaged plank',x,y,z,w,.098,h,.04,[oak,'#efa14f'][j],Boards,angle)
        a=angle*pi/180
        for end in [-1,1]:
            l=end*(w/2-.174)
            tube('Nail',(x+l*cos(a),y,z-l*sin(a)),(x+l*cos(a),front-.074,z-l*sin(a)),.018,color=iron,parent=Boards,seg=5,cap=False)
            pin('Nail head',x+l*cos(a),y-.061,z-l*sin(a),.049,.029,iron,Boards)

# Upper storey, with deep blue glazing, open shutters, and flower boxes
def blossom(x,y,z,r,c):
    pts=[]
    for i in range(10):
        a=2*pi*i/10+.31
        rad=r*(.71 if i%2 else 1.13)
        pts.append((x+rad*cos(a),y,z+rad*sin(a)))
    pts.append((x,y-.055,z))
    pts.append((x,y+.071,z))
    mesh('Hibiscus',pts,[(i,(i+1)%10,j) for i in range(10) for j in [10,11]],c)
    pin('Pollen',x,y-.053,z,r*.32,.038,'#ffdc4c',seg=5)
for k in [-1,1]:
    x=1.63*k
    block('Recessed glass',(x,front+.092,5.2),(1.06,.051,1.295),ink)
    for j in [-1,1]:
        block('Sky reflection',(x+j*.233,front+.052,5.23),(.407,.028,1.127),'#275485')
        block('Glass light',(x+j*.233,front+.029,5.595),(.405,.021,.369),'#3875a0')
        block('Sash',(x+j*.518,front-.009,5.209),(.133,.201,1.334),blue)
        block('Folded blind',(x+j*.796,front-.043,5.22),(.405,.125,1.302),sea)
        for i in range(5):
            block('Slat',(x+j*.796,front-.114,4.79+i*.216),(.314,.042,.159),pool,rot=(-12,0,0))
    block('Mullion',(x,front-.037,5.222),(.068,.103,1.219),ivory)
    block('Transom',(x,front-.036,5.42),(.956,.104,.072),ivory)
    block('Painted lintel',(x,front-.008,5.827),(1.185,.208,.131),sea)
    cut('Window hood',x,front-.087,5.927,1.369,.324,.122,.046,ivory)
    block('Balcony sill',(x,front-.147,4.527),(1.58,.492,.126),ivory,None,.023)
    for j in [-1,1]:
        block('Sill bracket',(x+j*.536,front-.113,4.39),(.125,.244,.174),cedar)
    slab('Terracotta planter',x,front-.222,4.58,[(-.55,0),(.55,0),(.619,.26),(-.619,.26)],.31,rust)
    block('Clay rim',(x,front-.22,4.805),(1.289,.371,.101),melon)
    for j in range(5):
        a=x+(j-2)*.251
        b=4.95+.089*cos(j*4+k*.61)
        slab('Foliage',a,front-.265,b,[(-.196,-.041),(-.168,.131),(.042,.202),(.176,.089),(.153,-.071),(-.028,-.218)],.233,['#469445','#78b637'][j%2])
        blossom(a,front-.424,b+.047,.18 if j%2==0 else .158,['#ff3782','#ff8fae','#ee2874','#ff69a0','#ff3b82'][j])

# A striped canvas with a rolled, scalloped valance and torn right corner
for k in [-1,1]:
    x=2.639*k
    tube('Awning strut',(x,front-.075,2.715),(x,-3.925,3.069),.035,color=iron,seg=7)
    block('Awning bracket',(x,front-.056,2.76),(.102,.201,.225),bronze)
tube('Awning rail',(-2.95,-3.939,3.06),(2.95,-3.939,3.06),.038,color=iron,seg=8)
for k in [-1,1]:
    pin('Finial',2.95*k,-3.939,3.06,.067,.089,gold)
for i in range(13):
    w=.449
    x=(i-6)*w
    c=['#1f70d4','#fff9df'][i%2]
    def canopy(t):
        return (front-.027-t*.998,3.526-.743*t+.308*t*t)
    vs=[(x+u*w,*canopy(t)) for t in [0,.32,.66,1] for u in [-.5,.5]]
    fs=[(0,1,3,2),(2,3,5,4),(4,5,7,6)]
    if i==12:
        vs=vs[:4]+[(x+u*w,*canopy(t)) for u,t in [(-.5,.66),(-.31,.62),(-.18,.728),(.11,.43),(.32,.596),(.5,.501)]]
        fs[1:]=[(2,3,9,8,7,6,5,4)]
    if i==11:
        vs=vs[:6]+[(x+u*w,*canopy(t)) for u,t in [(-.5,1),(-.17,1),(-.04,.79),(.185,.87)]]
        fs[-1]=(4,5,9,8,7,6)
    mesh('Canvas',vs,fs,c,thick=.029)
    hem=[(-.5,0),(.5,0),(.5,-.148),(.305,-.254),(0,-.298),(-.305,-.254),(-.5,-.148)]
    if i==11: hem=[(-.5,0),(-.17,0),(-.071,-.156),(-.25,-.115),(-.28,-.262),(-.5,-.148)]
    if i==12: continue
    slab('Scallop',x,-3.97,3.093,[(u*w,h) for u,h in hem],.06,c)

# Blank framed wooden sign
for k in [-1,1]:
    block('Sign stay',(k*1.18,front-.142,4.246),(.104,.332,.094),iron)
    block('Hanger',(k*1.18,front-.28,4.184),(.104,.076,.234),bronze,Sign)
cut('Sign surround',0,front-.298,3.89,3.59,.17,.674,.145,timber,Sign)
cut('Sign moulding',0,front-.393,3.89,3.442,.045,.56,.108,oak,Sign)
cut('Blank wood',0,front-.421,3.89,3.277,.026,.443,.078,honey,Sign)
for k in [-1,1]:
    pin('Sign rivet',k*1.541,front-.45,3.89,.049,.042,bronze,Sign)

# Terracotta roofs. A continuous underlay and fluted courses with raised lips.
slope=.375
for k in [-1,1]:
    slab('Roof decking',0,.345,0,[(0,7.21),(3.464*k,5.911),(3.464*k,6.017),(0,7.316)],7.114,timber,Roof)
    for y in [-3.224,3.914]:
        beam('Bargeboard',(0,y,7.222),(3.445*k,y,5.93),.204,.153,cedar,Roof)
        beam('Bargeboard lip',(0,y,7.268),(3.441*k,y,5.978),.069,.169,melon,Roof)
    slab('Eaves',0,.345,0,[(3.44*k,5.891),(3.5*k,5.891),(3.5*k,5.968),(3.44*k,5.968)],7.31,cedar,Roof)
    for j in range(5):
        a,b=j*.7,(j+1)*.7
        vs=[]
        for i in range(13*4+1):
            y=-3.31+7.31*i/52
            lift=[0,.067,.09,.067][i%4]
            for x,h in [(a,.0),(b,.048),(b,-lift-.075 if j==4 else .0)]:
                vs.append((k*x,y,7.32-x*slope+lift+h))
        fs=[]
        for i in range(52):
            p=3*i
            fs += [(p,p+1,p+4,p+3),(p+1,p+2,p+5,p+4)]
        o=mesh('Barrel tile course',vs,fs,tile,parent=Roof)
        if o.data.polygons[0].normal.z<0: o.data.flip_normals()
        for color in [clay,'#f95928',rust]:
            o.data.materials.append(mat(color))
        for i,f in enumerate(o.data.polygons):
            f.material_index=3 if i%2 else [0,1,2,2,1,2,0,2,1][(i//8+j*2)%9]
# An arched ridge above the junction.
for j in range(7):
    slab('Ridge cap',0,-3.31+(j+.5)*7.31/7,7.315,
         [((.192-.012*(j%2))*cos(i*pi/6),(.185-.012*(j%2))*sin(i*pi/6)) for i in range(7)],7.31/7,clay if j%2 else melon,Roof)
# Keep each assembly as one mesh with its own material slots. Bake
# modifiers before joining, preserving the seven independent pivot origins.
def batch_parts():
    bpy.ops.object.select_all(action='DESELECT')
    parts=[o for o in bpy.context.scene.objects if o.type=='MESH']
    for obj in parts:
        obj.select_set(True)
    bpy.context.view_layer.objects.active=parts[0]
    bpy.ops.object.convert(target='MESH')
    by_parent={}
    for obj in bpy.context.scene.objects:
        if obj.type=='MESH':
            by_parent.setdefault(obj.parent,[]).append(obj)
    for root,items in by_parent.items():
        bpy.ops.object.select_all(action='DESELECT')
        for obj in items:
            obj.select_set(True)
        combined=items[0]
        bpy.context.view_layer.objects.active=combined
        bpy.ops.object.join()
        # Use pivot-local coordinates, even if the first piece was rotated.
        combined.data.transform(combined.matrix_local.copy())
        combined.matrix_parent_inverse=Matrix.Identity(4)
        combined.matrix_basis=Matrix.Identity(4)
        combined.data.update()
        combined.name=combined.data.name=(root.name+' geometry' if root else 'Shop')
    bpy.ops.object.select_all(action='DESELECT')

batch_parts()
assert tris() <= 9000
done('shopfront', limit=9000)
