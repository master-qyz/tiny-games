from kit import *
from math import sin, cos, pi, radians
from mathutils import Euler

start()
def surface(c,r=.36,m=.12):
    return mat(c,rough=r,metal=m)

cream='#fff1c8'
sun='#ffca38'
brass=surface('#f5a32a',.28,.42)
steel=surface('#b7c8d9',.28,.56)
silver=surface('#ecf4ff',.24,.46)
pewter=surface('#576582',.31,.46)
iron=surface('#212338',.24,.48)
onyx=surface('#101122',.28,.26)
rim=surface('#454964',.21,.56)
copper=surface('#f36826',.28,.42)
cu_edge=surface('#ffac56',.24,.39)
cu_dark=surface('#a63c20')
chestnut=surface('#a63a24',.34,0)
clay=surface('#d6512a',.36,0)
umber=surface('#73251d')
biscuit=surface('#ffad53')
jade=surface('#00ac77',.26,.14)
pine=surface('#00614c')
oil=surface('#c76a10',.39,0)
chilli=surface('#bb2920',.29,0)
tomato=surface('#f63611',.29,0)
green='#69bd26'
lime='#b9ea32'
wood=surface('#a84b26',.48,0)
honey='#e58b3d'
ink='#151626'
def vessel(name,prof,col,p,n=28,bands=None,at=(0,0,0),rot=(0,0,0)):
    o=lathe(name,at,prof,col,p,seg=n,rot=rot)
    # Different glazes on consecutive bands of one continuous turned surface.
    if bands:
        k=len(prof)
        for jlist,c in bands:
            o.data.materials.append(mat(c) if isinstance(c,str) else c)
            for f in o.data.polygons:
                if len(f.vertices)==4 and min(i%k for i in f.vertices) in jlist:
                    f.material_index=len(o.data.materials)-1
    for f in o.data.polygons:
        if len(f.vertices)>4: f.use_smooth=False
    return o

def sweep(name,points,r,col,p,n=6,normal=(0,0,1),radii=None,aspect=1,bands=None,loop=False):
    # Rings perpendicular to the centre line with a fixed reference normal.
    q=list(map(Vector,points))
    v=[]; f=[]
    for i,pos in enumerate(q):
        t=((q[(i+1)%len(q)]-q[i-1]) if loop else (q[min(i+1,len(q)-1)]-q[max(0,i-1)])).normalized()
        a=t.cross(Vector(normal)).normalized()
        b=t.cross(a)
        rr=r if radii is None else radii[i]
        for j in range(n):
            angle=2*pi*j/n
            v.append(pos+rr*(cos(angle)*a+sin(angle)*aspect*b))
        if i:
            for j in range(n):
                u=i*n+j; w=i*n+(j+1)%n
                f.append((u-n,w-n,w,u))
    if loop:
        k=len(v)-n
        f.extend((k+j,k+(j+1)%n,(j+1)%n,j) for j in range(n))
    else:
        f+=[tuple(reversed(range(n))),tuple(range(len(v)-n,len(v)))]
    o=mesh(name,v,f,col,parent=p,smooth=True)
    if bands:
        for indices,c in bands:
            o.data.materials.append(mat(c) if isinstance(c,str) else c)
            for face in o.data.polygons:
                if min(face.vertices)//n in indices and len(face.vertices)==4:
                    face.material_index=len(o.data.materials)-1
    return o

def ears(p,r,h,w,reach,rise,t,col,edge):
    for s in [-1,1]:
        points=[(s*(r+reach*a),w*b,h+rise*a) for a,b in
                [(-.16,-.86),(.58,-1),(.91,-.82),(1,-.48),(1,.48),(.91,.82),(.58,1),(-.16,.86)]]
        sweep('Ear',points,t,col,p,7,radii=[t*x for x in [1.25,1,.98,1,1,.98,1,1.25]],bands=[([2,3,4],edge)] if edge else None)

def lid(p,name,R,ceramic):
    # Stand the lid on its rolled edge. The underside touches the pot at a tangent.
    angle,az=(67,-173) if ceramic else (71,-170)
    theta=radians(angle); phi=radians(az)
    normal=Vector((sin(theta)*cos(phi),sin(theta)*sin(phi),cos(theta)))
    bpy.context.view_layer.update()
    offset=max((o.matrix_world@v.co).dot(normal) for o in p.children if o.type=='MESH' for v in o.data.vertices)
    z=.99*R*sin(theta)
    d=(offset-z*normal.z-.00045)/sin(theta)
    org=Vector((d*cos(phi),d*sin(phi),z))
    hinge=pivot(name,org,p)
    rot=(0,angle,az)
    hinge.rotation_euler=[radians(a) for a in rot]
    prof=[(.70,0),(.99,0),(1,.048),(.97,.095),(.89,.11),(.825,.17),(.63,.30),(.38,.38),(.16,.40)]
    if ceramic:
        base=clay; trim=biscuit; lip=chestnut; knob=umber
    else:
        base=steel; trim=silver; lip=pewter; knob=iron
    vessel('Dome',[(R*a,R*b) for a,b in prof],base,hinge,24,
        [([0,1,4],lip),([2,3],trim)],org,rot)
    vessel('Button',[(R*a,R*b) for a,b in [(.15,.38),(.14,.43),(.10,.46),(.19,.53),(.19,.60),(.14,.645)]],
        knob,hinge,12,[([0,1],brass)],org,rot)

def long_handle(p,r,z,angle,rise,italy):
    a=radians(angle)
    if italy:
        prof=[(.047,0),(.044,.017),(.028,.062),(.024,.132),(.034,.144),(.034,.176),(.031,.18),(.04,.406),(.04,.43),(.033,.451),(.022,.458)]
        vessel('Turned oak handle',prof,wood,p,12,[([0,1,2],pewter),([3,4,5,7],brass),([8,9],honey)],(r*cos(a),r*sin(a),z),(0,90-rise,angle))
    else:
        prof=[(.039,-.009),(.034,.018),(.023,.082),(.022,.13),(.035,.409),(.036,.439),(.027,.459),(.012,.468)]
        vessel('Forged handle',prof,copper,p,12,[([0,1,5,6],cu_edge),([2],cu_dark)],(r*cos(a),r*sin(a),z),(0,90-rise,angle))

def flat(name,p,xy,z,col,thick=0):
    return mesh(name,[(a,b,z) for a,b in xy],[tuple(range(len(xy)))],col,parent=p,thick=thick)
def ellipse(name,p,x,y,z,rx,ry,col,n=10):
    return flat(name,p,[(x+rx*cos(2*pi*j/n),y+ry*sin(2*pi*j/n)) for j in range(n)],z,col)

def fish(p,x,y,z,size,az,gold=False):
    a=radians(az)
    def pt(u,v,w):
        return (x+size*(u*cos(a)-v*sin(a)),y+size*(u*sin(a)+v*cos(a)),z+size*w)
    back,belly,fins=('#ff9911','#ffcd50','#c94d12') if gold else ('#2998b5','#b3e6e8','#14617f')
    # A silhouette in plan view, with broad forked tail and a lighter belly.
    rings=[(-.49,.027),(-.425,.104),(-.30,.162),(-.14,.178),(.06,.154),(.24,.07),(.306,.044)]
    verts=[]; faces=[]
    for i,(u,r) in enumerate(rings):
        for j in range(8):
            b=j*pi/4
            verts.append(pt(u,r*cos(b),.69*r*sin(b)))
            if i:
                k=i*8+j; l=i*8+(j+1)%8
                faces.append((k-8,l-8,l,k))
    faces.extend([tuple(range(7,-1,-1)),tuple(range(len(verts)-8,len(verts)))])
    f=mesh('Golden bream' if gold else 'Sardine',verts,faces,back,parent=p,smooth=True)
    f.data.materials.append(mat(belly))
    for poly in f.data.polygons:
        if poly.index%8 in (2,3,4): poly.material_index=1
    def fin(points,h):
        v=[pt(u,w,h) for u,w in points]
        return mesh('Fin',v,[tuple(range(len(v)))],fins,parent=p,thick=.055*size)
    fin([(.24,.00),(.33,.085),(.50,.154),(.45,.016),(.50,-.14),(.33,-.08)],.01)
    fin([(-.21,.11),(-.06,.222),(.093,.143),(.16,.08)],.012)
    fin([(-.12,-.015),(.064,-.080),(.018,.039)],.097)
    for u,v,r,h,c in [(-.324,-.024,.076,.101,cream),(-.334,-.027,.048,.129,ink)]:
        ball('Eye',pt(u,v,h),(r*size,r*size,.036*size),c,p,seg=7)
    for u in [-.167,-.057,.057]:
        h=.118-(u+.16)*.066
        sweep('Sear' if gold else 'Stripe',[pt(u,.123,h-.063),pt(u+.038,.074,h-.022),pt(u+.053,.013,h-.004)],.012*size,fins,p,4)
def drop(name,p,xyz,radii,col,rot=(0,0,0),n=7):
    # Two low pyramids sharing an elliptical base.
    x,y,z=radii
    v=[(x*cos(2*pi*i/n),y*sin(2*pi*i/n),0) for i in range(n)]+[(0,0,-z),(0,0,z)]
    f=[tri for i in range(n) for tri in [(n,(i+1)%n,i),(n+1,i,(i+1)%n)]]
    return mesh(name,v,f,col,at=xyz,parent=p,rot=rot,smooth=True)

def leaves(p,x,y,z,ang=0):
    for i,a in enumerate([ang,ang+68]):
        t=radians(a)
        drop('Basil',p,(x+.026*cos(t),y+.026*sin(t),z+.006),(.039,.019,.014),green if i else lime,(0,-14,a))

sp=pivot('PotSpain',(0,0,0))
vessel('Cazuela',[(.166,0),(.19,.008),(.223,.032),(.246,.074),(.249,.108),(.237,.134),(.236,.148),(.25,.156),(.25,.174),(.238,.183),(.219,.18),(.213,.166),(.208,.110)],chestnut,sp,28,
       [([1,2,3,6,7],clay),([5,8],biscuit),([10,11],umber)])
ears(sp,.232,.13,.088,.104,.053,.024,chestnut,clay)
lid(sp,'LidSpain',.243,True)
tube('Sofrito',(0,0,.13),(0,0,.158),.212,.213,chilli,sp,seg=28)
fish(sp,-.018,-.069,.169,.321,4)
fish(sp,.024,.068,.168,.316,184)
for x,y,a in [(-.173,-.005,64),(-.081,.15,32),(.164,.005,104),(.082,-.145,34)]:
    sweep('Garlic clove',[(x+.001*u*cos(radians(a)),y+.001*u*sin(radians(a)),.171+.001*v) for u,v in [(-27,2),(-19,2),(0,0),(18,3),(35,14)]],.02,cream,sp,7, radii=[.009,.021,.024,.016,.002])
leaves(sp,-.031,.132,.16,57)

it=pivot('PotItaly',(0,0,0))
vessel('Stocky steel pan',[(.166,0),(.204,.01),(.239,.041),(.255,.083),(.263,.268),(.275,.28),(.275,.303),(.265,.31),(.252,.306),(.248,.29),(.242,.216)],steel,it,28,
       [([0,1,4,9],pewter),([5,6,7],silver)])
long_handle(it,.259,.235,18,14,True)
lid(it,'LidItaly',.269,False)
tube('Pasta base',(0,0,.239),(0,0,.291),.246,.248,oil,it,seg=26)
ball('Spaghetti mound',(0,0,.282),(.215,.201,.088),'#f9a100',it,seg=12)
for j in range(7):
    t=j/6
    rr=.202-.154*t*t
    pts=[]
    for i in range(16):
        a=i*2*pi/16
        d=rr*(1+.139*sin(3*a+2*j))
        pts.append((d*cos(a)+.012*sin(j)+.026*t,d*sin(a)+.03*t*cos(j),.307+.083*t+.024*sin(2*a+j*1.35)))
    sweep('Spaghetti',pts,.0175,[sun,'#ffe254','#ffae08'][j%3],it,5,loop=True)
def fork(x,y,length,tilt):
    # Embedded at the end of the stem, three visible tines above a flared neck.
    rot=(0,tilt,0)
    def point(u,v,h):
        return (x+u*cos(radians(tilt))+h*sin(radians(tilt)),y+v,.32+h*cos(radians(tilt))-u*sin(radians(tilt)))
    vessel('Fork stem',[(.014,-.044),(.017,.04),(.012,length-.14),(.018,length-.114)],pewter,it,8,[([1,2],steel)],point(0,0,0),rot)
    sweep('Fork shoulder',[point(0,0,length-h) for h in [.136,.107,.085]],.04,steel,it,6,normal=(0,1,0),radii=[.016,.046,.05],aspect=.33)
    for u in (-.033,0,.033):
        tube('Tine',point(u,0,length-.095),point(u,0,length),.012,.007,steel,it,seg=6)
fork(-.062,.036,.44,-22)
fork(.08,.037,.315,23)

fr=pivot('PotFrance',(0,0,0))
vessel('Copper skillet',[(.185,0),(.202,.005),(.218,.02),(.24,.079),(.25,.088),(.25,.10),(.238,.11),(.227,.104),(.219,.085),(.196,.032)],copper,fr,28,
       [([0,1],cu_dark),([4,5,6],cu_edge),([7,8],cu_dark)])
long_handle(fr,.237,.063,18,20,False)
tube('Brown butter',(0,0,.041),(0,0,.068),.2,.213,oil,fr,seg=26)
fish(fr,-.005,.03,.094,.391,-9,True)
ellipse('Melting edge',fr,-.042,-.116,.069,.092,.058,'#ffe44b')
box('Butter',(-.05,-.118,.094),(.105,.081,.056),'#ffef80',fr,(0,0,-16),bevel=.012)
leaves(fr,.099,-.124,.071,14)

cn=pivot('PotChina',(0,0,0))
vessel('Iron trivet',[(.177,0),(.184,.01),(.184,.032),(.15,.047),(.15,.083),(.17,.106),(.166,.113),(.14,.113)],iron,cn,20,[([0,1,5,6],rim)])
vessel('Wok',[(.044,.062),(.118,.08),(.182,.122),(.242,.176),(.29,.236),(.31,.276),(.31,.291),(.299,.297),(.287,.286),(.258,.23),(.21,.17),(.14,.118)],onyx,cn,28,
       [([2,3,4,8,9],iron),([5,6,7],rim)])
ears(cn,.288,.257,.092,.099,.093,.019,iron,rim)
tube('Sweet and sour sauce',(0,0,.201),(0,0,.242),.242,.269,chilli,cn,seg=28)
for j,(x,y,z,w,d,a) in enumerate([(-.161,-.061,.259,.122,.104,-30),(-.04,-.147,.266,.137,.096,-23),(.111,-.118,.259,.134,.115,24),(.167,.023,.264,.1,.124,-17),(.065,.145,.258,.143,.101,-11),(-.099,.119,.263,.143,.124,26),(-.052,-.02,.314,.14,.116,-14),(.063,.02,.305,.121,.109,22)]):
    rot=(13*(-1)**j,9,a)
    origin=Vector((x,y,z-.011))
    verts=[]
    for h,k in [(-.055,.76),(-.034,1),(.029,1),(.05,.73)]:
        verts.extend((w*u*k,d*v*k,h) for u,v in [(-.52,-.3),(-.32,-.5),(.36,-.5),(.51,-.32),(.42,.47),(-.3,.53),(-.51,.27)])
    faces=[(7*r+i,7*r+(i+1)%7,7*r+(i+1)%7+7,7*r+i+7) for r in range(3) for i in range(7)]
    faces.extend([tuple(range(6,-1,-1)),tuple(range(21,28))])
    bite=mesh('Glazed fish bite',verts,faces,tomato if j%3 else surface('#de2110'),origin,cn,rot,smooth=True)
    bite.data.materials.append(surface('#ff6420'))
    for f in bite.data.polygons:
        if 14<=f.index<21:f.material_index=1
        if f.index>=21:f.use_smooth=False
    spec=origin+Euler([radians(v) for v in rot]).to_matrix()@Vector((-.009,-.014,.05))
    drop('Glaze glint',cn,spec,(.025,.009,.004),'#ffbb64',rot)
for x,y,z,a in [(-.1,-.095,.321,42),(.123,-.062,.31,-33),(.005,.108,.316,36),(-.15,.045,.314,-32),(.014,.005,.367,65)]:
    tube('Scallion',(x-.041*cos(radians(a)),y-.041*sin(radians(a)),z-.018),(x+.041*cos(radians(a)),y+.041*sin(radians(a)),z-.006),.015,.015,lime,cn,seg=6)

asia=pivot('PotAsia',(0,0,0))
vessel('Enamel soup pot',[(.165,0),(.191,.008),(.21,.029),(.216,.063),(.216,.36),(.225,.37),(.225,.39),(.216,.4),(.203,.396),(.198,.384),(.197,.307)],jade,asia,32,
       [([0,1,4,5,9],pine),([6,7,8],cream)])
ears(asia,.215,.323,.071,.108,.035,.019,pine,jade)
# Each spot straddles a vertical edge. Follow the two adjoining flats exactly.
for row in range(3):
    for i in range(8):
        a=2*pi*(i+.5*(row%2))/8
        v=[]
        for k in range(10):
            u=2*pi*k/10
            b=a+.126*sin(u)
            r=.216*cos(pi/32)/cos(abs(b-a)-pi/32)+.00055
            v.append((r*cos(b),r*sin(b),.104+.095*row+.027*cos(u)))
        v.append((.209*cos(a),.209*sin(a),.104+.095*row))
        faces=[(0,1,2,3,4,5),(5,6,7,8,9,0)]+[(10,(k+1)%10,k) for k in range(10)]
        mesh('Enamel dot',v,faces,C.white,parent=asia)
tube('Tom yum',(0,0,.34),(0,0,.378),.198,.199,surface('#f34813',.25,0),asia,seg=30)
def shrimp(x,y,a):
    def pos(u,v,z):
        return (x+cos(a)*u-sin(a)*v,y+sin(a)*u+cos(a)*v,.389+z)
    pts=[pos(.065*cos(radians(b)),.065*sin(radians(b)),.01+.018*sin(radians(b))) for b in [5,30,44,62,90,102,126,149,163,190,213,225,251,275]]
    sweep('Curled prawn',pts,.029,'#ff682b',asia,8,radii=[.017,.036,.04,.039,.037,.037,.035,.032,.031,.026,.023,.021,.016,.013],bands=[([1,4,7,10],'#ffe2ab'),([0,11,12],'#ee3414')])
    for b in [20,-26]:
        drop('Tail fan',asia,pos(.029,-.066+.00055*b,0),(.033,.022,.017),'#ec3a0b',(0,0,math.degrees(a)+b))
    ball('Prawn eye',pos(.065,.022,.05),.011,ink,asia,seg=6)
shrimp(-.081,.039,radians(7))
shrimp(.079,-.041,radians(-173))
def citrus(x,y,z):
    # One solid slice with a continuous peel, pith and juicy centre.
    v=[(x,y,z)]
    f=[]
    for r,h in [(.049,0),(.056,0),(.063,-.002),(.063,-.028)]:
        v.extend((x+r*cos(pi*k/7),y+r*sin(pi*k/7),z+h) for k in range(14))
    for j in range(14):
        a=1+j
        b=1+(j+1)%14
        f.append((0,a,b))
        for k in range(3):
            f.append((a+k*14,a+k*14+14,b+k*14+14,b+k*14))
    f.append(tuple(range(56,42,-1)))
    o=mesh('Lime slice',v,f,green,parent=asia)
    o.data.materials.append(mat(cream))
    o.data.materials.append(mat(lime))
    for face in o.data.polygons:
        if face.index<56:
            face.material_index=[2,1,0,0][face.index%4]
    for j in range(7):
        a=2*j*pi/7
        def pip(t,b,h):return (x+t*cos(a)-b*sin(a),y+t*sin(a)+b*cos(a),z+h)
        mesh('Pith',[pip(0,0,.0005),pip(.05,-.0026,-.0002),pip(.05,.0026,-.0002),pip(.05,0,.001)],[(0,1,3),(0,3,2)],cream,parent=asia)
citrus(.083,.096,.398)
citrus(-.071,-.109,.398)

flag=pivot('Flag',(0,0,0))
vessel('Wooden flagstaff',[(.029,0),(.029,.065),(.024,.08),(.022,1.48),(.026,1.502),(.026,1.516),(.015,1.524)],wood,flag,10,[([0,1,3,4,5],brass)])
vessel('Finial',[(.016,1.512),(.035,1.532),(.041,1.559),(.033,1.584),(.01,1.60)],brass,flag,10)
cloth=pivot('FlagCloth',(0,0,1.48),flag)
for z in (1.08,1.46):
    tube('Bindings',(0,0,z-.024),(0,0,z+.024),.027,.027,'#ec5427',cloth,seg=10)
# The applique follows the same fold as the cloth.
def sail(x,z,delta=0):
    u=(x-.1)/.41
    return (x,.04-.077*u+delta,1.278+z-.022*u)
xs=[.012,.062,.10,.51,.55,.69]
wave=[(-.001,1.27),(.026,1.273),(.04,1.278),(-.037,1.256),(-.01,1.281),(.04,1.318)]
v=[(x,y,z+h) for x,(y,z) in zip(xs,wave) for h in (-.224,0,.224)]
v[-2]=(.567,-.007,1.282)
f=[(i,i+3,i+4,i+1) for i in range(len(v)-3) if i%3<2]
clothmesh=mesh('Swallowtail',v,f,sun,parent=cloth,thick=.004,smooth=True)
clothmesh.data.materials.append(mat('#e44418'))
for i in [0,1]:clothmesh.data.polygons[i].material_index=1
def badge(name,pts,col):
    for s in (-1,1):
        mesh(name,[sail(x+.302,z,.0029*s) for x,z in pts],[tuple(range(len(pts)))],col,parent=cloth,thick=.002)
badge('Pot badge',[(-.14,.037),(.14,.037),(.139,.028),(.188,.044),(.197,.014),(.133,-.024),(.129,-.064),(.099,-.107),(.07,-.116),(-.07,-.116),(-.099,-.107),(-.129,-.064),(-.133,-.024),(-.197,.014),(-.188,.044),(-.139,.028)],ink)
badge('Cover badge',[(-.15,.053),(-.143,.072),(-.102,.077),(-.055,.103),(-.021,.11),(-.03,.143),(.03,.143),(.021,.11),(.055,.103),(.102,.077),(.143,.072),(.15,.053)],ink)
for sign in [-1,1]:
    mesh('Badge shine',[sail(.302+u,h,.0044*sign) for u,h in [(-.11,.015),(-.084,.015),(-.08,-.041),(-.097,-.055),(-.108,-.037)]],[(0,1,2,3,4)],cream,parent=cloth,thick=.0014)

# Place the six independent roots only after finishing their local geometry.
sp.location.x=-2.076
it.location.x=-1.08
fr.location.x=-.073
cn.location.x=1.091
asia.location.x=1.91
flag.location.x=2.342
assert tris() <= 12000
done('pots', limit=12000)
