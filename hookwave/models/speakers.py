from kit import *
from math import pi, sin, cos, radians
from mathutils import Matrix

start()
ink = '#20233c'
panel = '#292c46'
rubber = '#14182e'
tangerine = '#ff7916'
apricot = '#ffa22e'
brass = '#ffbd31'
ivory = '#fff0c6'
cherry = '#ee283b'
lashing = '#ffda88'
blue = '#1376e2'
rim = '#1253ac'
azure = '#37acf9'
timber = ['#d59555','#edaf67','#da9050','#eaa461']

def block(name, p, xyz, col, par, bevel=.02, steps=1, rot=(0,0,0)):
    o = box(name,p,xyz,col,par,rot=rot,bevel=bevel)
    if bevel:
        o.modifiers['b'].segments=steps
        if steps>1:
            for f in o.data.polygons: f.use_smooth=True
            o.modifiers.new('Normals','WEIGHTED_NORMAL')
    return o

def paint(o, colors, indices):
    for c in colors[1:]: o.data.materials.append(mat(c))
    for poly,i in zip(o.data.polygons,indices): poly.material_index=i
    return o

# Join consecutive loops of equal length. Each interval gets a colour.
def bands(name,loops,colors,stripes,par,cap=False,close=False,smooth=True):
    n=len(loops[0])
    faces=[]; indices=[]
    for j in range(len(loops)-1+int(close)):
        a=j*n; b=((j+1)%len(loops))*n
        for i in range(n):
            k=(i+1)%n
            faces.append((a+i,a+k,b+k,b+i))
            indices.append(stripes[j])
    if cap:
        faces.extend([tuple(reversed(range(n))),tuple(range(b,b+n))])
        indices.extend([stripes[-2],stripes[-1]])
    obj=mesh(name,[v for loop in loops for v in loop],faces,colors[0],parent=par,smooth=smooth)
    if cap:
        for f in obj.data.polygons[-2:]: f.use_smooth=False
    return paint(obj,colors,indices)

def barrel(x,y,parent):
    # Sealed drums with a rolled rim at either end
    n=14
    section=[(-.525,.294),(-.489,.346),(-.42,.346),(-.385,.326),
             (.385,.326),(.42,.346),(.489,.346),(.525,.294)]
    loops=[[(x+u,y+r*cos(i*2*pi/n),r*sin(i*2*pi/n)) for i in range(n)]
           for u,r in section]
    bands('Blue float',loops,[blue,rim,azure],[2,1,1,0,1,1,2,0,0],parent,cap=True)
    s=1 if x>0 else -1
    tube('Bung',(x+s*.517,y,.156),(x+s*.552,y,.156),.068,color=ink,parent=parent,seg=8)
    # Ropes pass over the drum and return under the crossbeam.
    for u in [-.27,.27]:
        wrap=[(.83,.374),(1.36,.359),(1.585,.31),(1.72,.155),(1.746,-.068),
              (1.633,-.265),(1.409,-.368),(1.18,-.312),(.83,-.135)]
        pts=[Vector((x+u,(1 if y>0 else -1)*v,w)) for v,w in wrap]
        loops=[]
        for j,p in enumerate(pts):
            tangent=(pts[(j+1)%len(pts)]-pts[j-1]).normalized()
            across=tangent.cross(Vector((1,0,0)))
            loops.append([p+.053*(Vector((cos(i*2*pi/5),0,0))+across*sin(i*2*pi/5)) for i in range(5)])
        bands('Hemp tie',loops,[lashing],[0]*len(pts),parent,close=True)

def bollard(x,y,par):
    shape=[(.109,.313),(.109,.38),(.134,.399),(.134,.458),(.108,.473),(.108,.545),(.09,.567)]
    loops=[[(x+r*cos(i*pi/4),y+r*sin(i*pi/4),z) for i in range(8)] for r,z in shape]
    bands('Mooring post',loops,['#99512b',lashing,timber[1]],[0,1,1,1,0,2,0,2],par,cap=True,smooth=False)

def platform(parent,broken):
    for i in range(6):
        length=[2.96,3,2.975,2.94,2.99,2.97][i]
        block('Deck plank',(0,(i-2.5)*.355,.245),(length,.349,.21),timber[i%4],parent,.026)
    for side in [-1,1]:
        block('End plank',(0,side*1.282,.245),(1.018,.435,.21),timber[2],parent,.03)
        block('Deck bearer',(side*1.045,0,.009),(.748,2.08,.27),'#9b552e',parent,.035)
        block('Keel rail',(side*.341,0,.004),(.246,2.96,.28),'#a96234',parent,.03)
        for end in [-1,1]:
            if broken and side==1 and end==-1:continue
            barrel(side*1.05,end*1.38,parent)
            bollard(side*.955,end*.896,parent)

def shell(at,scale,angle,par,tilt=0):
    # Fan of flutes from a scallop's hinge to its scalloped lip
    v=[]; f=[]
    for radius,h in [(.13,.012),(.66,.054),(1,.014)]:
        for i in range(11):
            a=radians(-68+13.6*i)
            r=radius*(.132+.038*cos(a))*(1. if i%2 else .93)
            v.append((r*sin(a)*scale,(r*cos(a)-.075)*scale,(h+(.028 if i%2 else 0)*radius)*scale))
    for j in [0,11]:
        for i in range(j,j+10): f.append((i,i+1,i+12,i+11))
    v.append((0,0,-.004))
    edge=list(range(11))+[21]+list(range(32,21,-1))+[11]
    for i,a in enumerate(edge): f.append((a,edge[(i+1)%len(edge)],33))
    scallop=mesh('Scallop',v,f,'#fff2d6',at,par,rot=(tilt,0,angle))
    paint(scallop,['#fff2d6','#efcc9f','#ffd097'],[0,1]*10+[2]*len(edge))

def coffer(par):
    x,y,z=-1.014,-.318,.35
    sections=[(.229,.214,0),(.249,.232,.019),(.249,.232,.319),(.234,.217,.334),
              (.201,.188,.334),(.201,.188,.061)]
    walls=[[(x+u*a,y+v*b,z+c) for u,v in [(-1,-1),(1,-1),(1,1),(-1,1)]] for a,b,c in sections]
    bands('Chest',walls,['#ab5726',timber[1],C.darkwood],[0,0,0,1,2,0,2],par,cap=True,smooth=False)
    for i in range(2):
        block('Inset board',(x,y-.232,z+.099+i*.142),(.428,.022,.129),timber[i],par,.0)
    lid=pivot('ChestLid',(x,y+.233,z+.334),par)
    block('Wood lid',(x,y,z+.42),(.514,.49,.166),'#e69440',lid,.04)
    for side in [-1,1]:
        block('Chest strap',(x+side*.174,y,z+.166),(.056,.512,.331),ink,par,0)
        block('Lid strap',(x+side*.174,y,z+.425),(.058,.512,.166),ink,lid,.016)
    block('Latch',(x,y-.268,z+.318),(.116,.046,.143),brass,lid,.014)
    block('Keyhole',(x,y-.293,z+.306),(.035,.009,.044),ink,lid,0)
    tube('Hinge',(x-.198,y+.231,z+.334),(x+.198,y+.231,z+.334),.029,color=brass,parent=par,seg=8)
    shell((x-.109,y+.04,z+.501),1.10,60,lid)
    shell((x+.111,y+.04,z+.501),1.07,-60,lid)
    shell((x,y-.092,z+.532),1.32,5,lid,34)

# Revolve profiles in the front plane. Depth increases towards the listener.
def sound(name,z,section,colors,stripes,par,n=24,cap=False):
    loops=[[(r*cos(i*2*pi/n),-d,z+r*sin(i*2*pi/n)) for i in range(n)] for r,d in section]
    return bands(name,loops,colors,stripes,par,cap=cap)

def woofer(z,par,broken):
    sound('Bass surround',z,[(.436,.376),(.432,.451),(.409,.49),(.38,.488),(.352,.459),(.352,.364)],
          [rubber,ink,'#484967'],[0,1,2,0,0],par)
    if not broken:
        cone=pivot('Cone',(0,-.45,z),par)
        sound('Paper',z,[(.35,.29),(.35,.472),(.31,.455),(.14,.405)],
              ['#d89b52',ivory,'#fbd996'],[0,2,1,0,1],cone,cap=True)
        sound('Red dust cap',z,[(.155,.401),(.153,.453),(.11,.494),(.056,.509)],
              ['#ac2130',cherry],[0,1,1,0,1],cone,n=18,cap=True)
    else:
        # Torn paper with a dark recessed cavity
        n=24
        ragged=[.19,.24,.21,.33,.224,.265,.16,.186,.131,.215,.14,.145,
                .226,.135,.19,.155,.252,.21,.27,.194,.305,.205,.282,.22]
        loops=[]
        for j in range(4):
            loop=[]
            for i,r in enumerate(ragged):
                a=i*2*pi/n
                rad=[.36,.34,r*.92,(r-.02)*.92][j]
                d=[.46,.457,.43+(.06 if i%2 else 0),.392][j]
                loop.append((rad*cos(a),-d,z+rad*sin(a)))
            loops.append(loop)
        bands('Ripped paper',loops,['#f4c174',ivory,'#bd743d'],[0,1,2],par,smooth=False)
        tube('Hollow',(0,-.381,z),(0,-.4,z),.36,color='#080d1e',parent=par,seg=24)

def kelp(par):
    # Broad folded blade with two little side leaves.
    def blade(pts):
        loops=[]
        for x,d,z,w in pts:
            loops.append([(x-w,-d,z),(x,-d-.032,z+.012),(x+w,-d,z)])
        faces=[]
        for j in range(len(pts)-1):
            for k in [0,1]:
                i=j*3+k
                faces.append((i,i+3,i+4,i+1))
        o=mesh('Kelp',sum(loops,[]),faces,'#46bd43',parent=par,smooth=True,thick=.013)
        paint(o,['#46bd43','#91d932'],[0,1]*len(pts))
    blade([(.31,.01,1.82,.05),(.34,.28,1.88,.118),(.352,.427,1.795,.114),
           (.302,.497,1.64,.122),(.366,.516,1.461,.099),(.337,.532,1.294,.071),
           (.243,.54,1.168,.053),(.259,.54,1.065,.004)])
    blade([(.304,.501,1.61,.025),(.194,.512,1.54,.066),(.13,.518,1.4,.004)])
    blade([(.36,.507,1.49,.02),(.464,.523,1.365,.066),(.478,.515,1.23,.002)])

def speaker(par,broken):
    for x in [-.393,.393]:
        block('Rubber foot',(x,0,.396),(.211,.523,.092),ink,par,.018)
    block('Orange cabinet',(0,0,1.13),(1.1,.726,1.44),tangerine,par,.116,3)
    block('Baffle',(0,-.349,1.117),(.92,.092,1.247),panel,par,.043,2)
    woofer(.951,par,broken)
    sound('Tweeter',1.564,[(.156,.381),(.154,.44),(.142,.462),(.126,.451),(.063,.425),(.054,.462)],
          [rubber,ink,ivory,brass,cherry],[0,1,0,2,4,0,4],par,n=16,cap=True)
    for s in [-1,1]:
        for h in [.579,1.645]:
            tube('Stud',(s*.37,-.39,h),(s*.37,-.413,h),.033,color=brass,parent=par,seg=8)
        # Short splayed antennae with rounded golden tips
        a=Vector((s*.334,0,1.814)); b=Vector((s*.478,0,2.126))
        if broken and s==1: b=Vector((.658,0,1.95))
        tube('Antenna base',a,a.lerp(b,.37),.098,.082,ink,par,seg=10)
        tube('Horn',a.lerp(b,.32),b,.069,.04,brass,par,seg=10)
        ball('Tip',b,.066,apricot,par,seg=8)
        for i in range(3):
            block('Side vent',(s*.549,-.02,1.31+i*.109),(.017,.381,.049),ink,par,.0)
    profile=[(-.233,1.84),(-.233,1.97),(-.177,2.021),(.177,2.021),
             (.233,1.97),(.233,1.84),(.157,1.84),(.157,1.923),(.132,1.946),
             (-.132,1.946),(-.157,1.923),(-.157,1.84)]
    bands('Carry handle',[[(x,y,z) for x,z in profile] for y in (-.048,.048)],
          [ink],[0,0,0],par,cap=True,smooth=False)
    block('Rear cover',(0,.354,1.105),(.778,.044,.91),'#d74b18',par,.018)
    for j in range(4):
        block('Rear vent',(0,.378,1.214+j*.078),(.526,.018,.039),ink,par,0)
    if broken: kelp(par)

def build(broken):
    root=pivot('DockBroken' if broken else 'Dock',(0,0,0))
    platform(root,broken)
    if not broken:
        coffer(root)
    else:
        # Wreckage chocks the lifted foot of the tilted cabinet.
        section=[(-.484,.346),(-.484,.647),(-.158,.548),(-.158,.346)]
        bands('Wedge',[[(x,y,z) for x,z in section] for y in (-.217,.217)],
              [C.darkwood,timber[0]],[0,1,0,0,0,0],root,cap=True,smooth=False)
    before=set(root.children)
    speaker(root,broken)
    bpy.context.view_layer.update()
    if broken:
        point=Vector((.476,0,.35))
        lean=Matrix.Translation(point) @ Matrix.Rotation(radians(17),4,'Y') @ Matrix.Translation(-point)
        heel=Matrix.Translation((0,0,-.295)) @ Matrix.Rotation(radians(10),4,'X') @ Matrix.Rotation(radians(13),4,'Y')
        for o in root.children:
            o.matrix_world=heel @ (Matrix.Identity(4) if o in before else lean) @ o.matrix_world
    root.location.x=2.5 if broken else -2.5

build(False)
build(True)
done('speakers', limit=9000)
