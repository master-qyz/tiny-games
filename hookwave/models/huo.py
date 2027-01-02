from kit import *
from math import cos, sin, pi, copysign
start()

# Low-poly tailoring. Each section follows the same winding and vertex order.
def sections(name, rings, col, parent, caps=True, smooth=True, loop=False):
    n, m = len(rings[0]), len(rings)
    fs = []
    for j in range(m if loop else m-1):
        for i in range(n):
            a, b = j*n, ((j+1)%m)*n
            k = (i+1)%n
            fs.append((a+i,a+k,b+k,b+i))
    if caps:
        fs += [tuple(range(n))[::-1], tuple(range(n*(m-1),n*m))]
    ob = mesh(name,sum(rings,[]),fs,col,parent=parent,smooth=smooth)
    if caps:
        for f in ob.data.polygons[-2:]:
            f.use_smooth=False
    return ob

def power(x, p):
    return copysign(abs(x)**p,x)

def oval(x,y,z,w,d,n,p=1):
    return [(x+w*power(sin(i*2*pi/n),p),y-d*power(cos(i*2*pi/n),p),z) for i in range(n)]

def cut(name,rows,col,par,n=12,p=1):
    return sections(name,[oval(x,y,z,w,d,n,p) for z,x,y,w,d in rows],col,par)

def sweep(name,rows,col,par,n=7,axis=(0,1,0),loop=False):
    pts=[Vector(r[:3]) for r in rows]
    rings=[]
    for j,(pt,row) in enumerate(zip(pts,rows)):
        tangent=(pts[(j+1)%len(pts) if loop else min(j+1,len(pts)-1)]-
                 pts[j-1 if (j or loop) else 0]).normalized()
        v=tangent.cross(Vector(axis)).normalized()
        u=v.cross(tangent).normalized()
        rings.append([pt+u*(row[3]*cos(2*pi*i/n))+v*(row[-1]*sin(2*pi*i/n)) for i in range(n)])
    return sections(name,rings,col,par,caps=not loop,loop=loop)

def panel(name,pts,col,par,depth=.006):
    return mesh(name,pts,[tuple(range(len(pts)))],col,parent=par,thick=depth)
def dot(name,pt,r,col,par,rot=(0,0,0),n=8):
    return ball(name,pt,r,col,par,rot=rot,seg=n)

ivory='#fff9ee'
white='#fffdf7'
shade='#d1d6e3'
trim='#ebeaf1'
skin='#f4aa70'
rose='#e98957'
brow='#68321d'
hair='#ad5920'
honey='#d17a22'
espresso='#40201d'
vest='#934523'
leather='#75391f'
sole='#3e2523'
navy='#24263f'
brass=mat('#f7b438',.35,.36)
hips=pivot('Hips',(0,0,.905))
head=pivot('Head',(0,-.01,1.35),hips)
cut('Neck',[(1.21,0,.008,.105,.093),(1.388,0,.008,.099,.092)],skin,hips)
face=cut('Cheeks',[
 (1.321,0,-.055,.061,.072),(1.335,0,-.049,.101,.104),
 (1.373,0,-.036,.141,.13),(1.448,0,-.026,.176,.157),
 (1.50,0,-.022,.18,.163),(1.565,0,-.018,.177,.161),
 (1.64,0,-.009,.171,.157),(1.703,0,0,.125,.118),
 (1.726,0,0,.07,.072)],skin,head,18,.87)
for s in [-1,1]:
    dot('Ear',(.174*s,-.005,1.488),(.046,.036,.059),skin,head,(0,s*11,0),10)
    dot('Concha',(.191*s,-.034,1.489),(.021,.010,.033),rose,head)
    def feature(name,rows,col,n=6):
        return sweep(name,[(s*x,y,z,*r) for x,y,z,*r in rows],col,head,n)
    feature('Happy eye',[(.033,-.18,1.5,.002),(.052,-.178,1.515,.008),
            (.077,-.171,1.52,.009),(.1,-.158,1.514,.007),(.121,-.145,1.50,.001)],'#342129')
    feature('Brow',[(.029,-.177,1.552,.007),(.052,-.176,1.564,.015),
            (.082,-.165,1.568,.014),(.112,-.149,1.56,.008),(.134,-.131,1.546,.002)],brow)
    feature('Waxed moustache',[(.001,-.195,1.458,.011,.014),(.026,-.197,1.459,.017,.020),
            (.058,-.188,1.455,.014,.015),(.091,-.17,1.455,.01,.011),
            (.115,-.157,1.46,.006,.007),(.139,-.144,1.478,.0008,.0008)],brow,7)

# A curved smile with a tooth band and a little tongue.
def smile():
    # Use one continuous surface for the smile, following the cheek profile.
    rows=[(0,1.432,1.409,1.39,1.374),(.032,1.432,1.41,1.387,1.378),
          (.051,1.433,1.414,1.388,1.387),(.074,1.436,1.422,1.407,1.406),
          (.101,1.443,1.442,1.441,1.44)]
    rings=[]
    for x,*heights in [(-x,*z) for x,*z in rows[:0:-1]]+rows:
        row=[]
        for z in heights:
            skin_y=face.ray_cast((x,-.4,z),(0,1,0))[1].y
            row.append((x,skin_y-.005,z))
        for i in (3,0):
            u,v,w=row[i]
            row.append((u,v+.014,w))
        rings.append(row)
    obj=sections('Smile',rings,'#612023',head,smooth=False)
    obj.data.materials.append(mat(white))
    obj.data.materials.append(mat('#fc7763'))
    for f in obj.data.polygons:
        j,i=divmod(f.index,6)
        if j<8 and i==0: f.material_index=1
        if 2<=j<6 and i==2: f.material_index=2
smile()
dot('Nose',(0,-.186,1.481),(.043,.048,.036),'#fa995f',head,n=10)

# Hair line rises steeply above the temples and dips at the nape.
rings=[]
for w,d,y,z,h in [(.173,.174,.003,1.421,.198),
                   (.188,.174,.004,1.452,.191),(.19,.18,.005,1.52,.136),
                   (.191,.187,.008,1.608,.087),(.166,.158,.018,1.704,.015),(.119,.121,.019,1.743,.006),(.055,.062,.018,1.756,0)]:
    row=[]
    for i in range(16):
        a=i*2*pi/16
        rise=max(0,(cos(a)+.25)/1.25)**1.4
        t=max(0,-cos(a))
        row.append((w*sin(a),y-d*cos(a)-([.067,.037,.01,0,0,0,0][len(rings)]*t),z+h*rise))
    rings.append(row)
sections('Slicked back',rings,hair,head)
for s in [-1,1]:
    cut('Sideburn',[(1.503,.17*s,-.067,.009,.013),(1.578,.168*s,-.055,.022,.043),
            (1.652,.144*s,-.046,.038,.061)],hair,head,8)
sweep('Pompadour',[(-.184,-.069,1.624,.021,.024),(-.16,-.115,1.666,.056,.048),
    (-.103,-.128,1.689,.081,.078),(-.039,-.12,1.702,.085,.082),
    (.043,-.114,1.702,.069,.076),(.104,-.092,1.702,.04,.034),(.142,-.05,1.692,.012,.016)],honey,head,10)
sweep('Parting',[(.084,-.119,1.656,.014),(.139,-.11,1.672,.047),
    (.172,-.07,1.645,.035),(.182,-.019,1.612,.012)],'#b96424',head,8)
sweep('Comb wave',[(-.146,-.17,1.677,.002),(-.11,-.201,1.692,.007),
    (-.067,-.204,1.711,.012),(-.025,-.2,1.726,.011),(.019,-.184,1.74,.008),(.059,-.15,1.749,.001)],'#ffb639',head,6)


# The fronts meet at the waist button and fall away in two cutaway tails.
def jacket():
    rows=[(.691,.232,.153,.093),(.718,.247,.162,.056),(.84,.232,.17,.002),
        (.939,.221,.166,.03),(1.076,.246,.17,.094),(1.19,.27,.151,.115),
        (1.231,.244,.127,.111),(1.276,.11,.103,.088)]
    rings=[]
    for z,w,d,g in rows:
        a=math.asin((g/w)**(1/.82))
        row=[(w*power(sin(t),.82),-d*power(cos(t),.82),z)
             for t in [a+(2*pi-2*a)*i/16 for i in range(17)]]
        row += [(-g,-d*.68,z),(0,-d*.62,z),(g,-d*.68,z)]
        rings.append(row)
    ob=sections('Dinner jacket',rings,ivory,hips)
    for p in ob.data.polygons:
        if p.index%20>=16: p.use_smooth=False
jacket()
cut('Waistcoat',[(.759,0,-.021,.075,.124),(.849,0,-.012,.151,.153),
    (.966,0,-.012,.166,.148),(1.08,0,-.013,.185,.15),
    (1.186,0,-.012,.179,.137),(1.227,0,-.008,.109,.1)],vest,hips,12,.8)
panel('Shirt',[(0,-.17,1.085),(-.111,-.13,1.241),(0,-.143,1.264),(.111,-.13,1.241)],white,hips)
cut('Collar',[(1.218,0,-.006,.134,.122),(1.294,0,0,.11,.101)],trim,hips,12)
for s in [-1,1]:
    def flap(name,pts,col,depth=.009):
        return panel(name,[(x*s,y,z) for x,y,z in pts],col,hips,depth)
    flap('Notched lapel',[(.009,-.18,.907),(.196,-.129,1.143),(.15,-.144,1.156),
        (.179,-.124,1.19),(.105,-.122,1.277),(.104,-.154,1.167)],'#d4d3dc',.016)
    flap('Collar point',[(0,-.159,1.23),(.074,-.162,1.168),(.106,-.127,1.279)],white)
    sweep('Silk bow',[(s*.012,-.183,1.219,.024,.021),(s*.066,-.177,1.224,.033,.045),
                  (s*.083,-.173,1.225,.02,.035)],navy,hips,8)
    # Welt pockets with visible sides, a folded lip, and slips of paper.
    def pocket(x,y,z,angle,w,side):
        def place(u,v,h):
            return (s*(x+cos(angle)*u-sin(angle)*v),y+sin(angle)*u+cos(angle)*v,z+h+.12*u)
        rings=[]
        for h,a,b in [(-.081,.72,.014),(-.06,.96,.035),(-.022,1,.037),(0,1,.024)]:
            rings.append([place(w*a*power(sin(i*pi/4),.55),-b*power(cos(i*pi/4),.55),h) for i in range(8)])
        sections('Full pocket',rings,ivory,hips)
        def patch(name,pts,col):
            panel(name,[place(*p) for p in pts],col,hips,.009)
        patch('Welt', [(-w,-.022,.004),(-w,-.029,-.015),(0,-.042,-.018),
                       (w,-.029,-.015),(w,-.022,.004),(0,-.03,.005)],'#b4bac9')
        k=side*w
        patch('Paper', [(-.62*k,-.016,-.008),(.56*k,-.018,-.008),
                       (.75*k,-.016,.03),(-.36*k,-.016,.055)],'#f7bf58')
        patch('Fold', [(-.36*k,-.022,.055),(-.46*k,-.022,.033),(-.16*k,-.022,.038)],white)
    pocket(.151,-.136,.806,.41,.075,s)
    pocket(.157,-.124,.943,.49,.061,-s)
dot('Tie knot',(0,-.199,1.22),(.029,.028,.032),'#363751',hips)
for z,y,r in [(.878,-.174,.022),(.975,-.166,.011),(1.041,-.17,.011)]:
    tube('Gilt button',(0,y+.011,z),(0,y-.007,z),r,color=brass,parent=hips,seg=10)


for s,label in [(-1,'R'),(1,'L')]:
    leg=pivot('Leg'+label,(s*.112,0,.747))
    cut('Pressed trouser',[(.125,.131*s,.0,.093,.105),(.159,.131*s,0,.095,.106),
        (.346,.122*s,.009,.085,.087),(.42,.12*s,0,.09,.104),
        (.635,.111*s,.001,.111,.131),(.757,.102*s,0,.112,.135)],'#e5dfdc',leg,12,.83)
    cut('Trouser hem',[(.118,.131*s,.0,.098,.114),(.153,.131*s,.0,.098,.114)],'#d5d0ce',leg,12,.83)
    def shoe(name,rows,col):
        a=.117*s
        rings=[]
        for z,y,w,d in rows:
            rings.append([(.132*s+u*cos(a)-v*sin(a),u*sin(a)+v*cos(a),z)
                     for u,v,_ in oval(0,y,z,w,d,12,.75)])
        sections(name,rings,col,leg)
    shoe('Stacked sole',[(0,-.062,.098,.172),(.033,-.062,.101,.174)],sole)
    shoe('Oxford',[(.028,-.062,.099,.174),(.061,-.064,.098,.17),
        (.092,-.055,.089,.155),(.117,-.014,.08,.101),(.167,.002,.074,.083)],leather)
    arm=pivot('Arm'+label,(.25*s,0,1.182),hips)
    fore=pivot('Fore'+label,(.319*s,-.01,.962),arm)
    cut('Shoulder',[(.941,.318*s,-.01,.071,.08),(1.004,.312*s,0,.075,.083),
        (1.155,.269*s,0,.092,.108),(1.211,.244*s,0,.087,.099),
        (1.24,.225*s,0,.053,.072)],ivory,arm,10)
    cut('Sleeve',[(.766,.34*s,-.079,.068,.074),(.815,.337*s,-.063,.072,.078),
        (.942,.322*s,-.016,.079,.084),(.977,.317*s,-.008,.069,.076),
        (1.006,.313*s,-.005,.054,.056)],ivory,fore,10)
    cut('Shirt cuff',[(.741,.34*s,-.088,.06,.066),(.78,.34*s,-.078,.061,.068)],shade,fore,10)
    cut('Hand',[(.614,.335*s,-.098,.027,.039),(.634,.345*s,-.105,.05,.061),
        (.697,.345*s,-.11,.056,.069),(.753,.34*s,-.092,.043,.048)],skin,fore,10)
    dot('Thumb',(.303*s,-.17 if s<0 else -.161,.687),(.03,.037,.051),skin,fore,(-33,s*23,0))
    if s<0:
        dot('Crooked finger',(-.36,-.164,.649),(.029,.039,.029),skin,fore,(0,0,-26))
        candy=pivot('Candy',(-.354,-.213,.654),fore)
        foil=mat('#ffbf10',.25,.48)
        origin=Vector(candy.matrix_world.translation)
        axis=Vector((.93,.16,.37)).normalized()
        dot('Bonbon',origin,(.052,.045,.045),foil,candy,(0,-22,10),10)
        for j in [-1,1]:
            tube('Twisted foil',origin+axis*.041*j,origin+axis*.093*j,.014,.037,foil,candy,seg=7)
            tube('Twist',origin+axis*.04*j,origin+axis*.054*j,.019,.017,'#e68712',candy,seg=7)
character=tris()
print('HUO',character)

# Handcart, facing forward with its two handles trailing behind.
X=2
cart=pivot('Cart',(X,0,.36))
ice=pivot('Ice',(X,0,.724),cart)
rope=pivot('IceRope',(X,0,1.15),cart)
bit=pivot('IceBit',(.899,-.45,0))
blue='#1771bb'
lightblue='#3aa6de'
darkblue='#214571'
wood='#b4632d'
oak='#e9a755'
hemp='#df9c46'
def plank(name,x,y,z,w,d,h,col,rot=(0,0,0),bev=0,par=cart):
    ob=box(name,(X+x,y,z),(w,d,h),col,par,rot,bev)
    if bev: ob.modifiers['b'].segments=1
    return ob
def rod(name,a,b,r,col,n=10,par=cart):
    ob=tube(name,(X+a[0],*a[1:]),(X+b[0],*b[1:]),r,color=col,parent=par,seg=n)
    for p in ob.data.polygons:
        if len(p.vertices)>4:p.use_smooth=False
    return ob

plank('Chassis',0,0,.523,1.18,1.18,.106,wood,bev=.021)
plank('Blue box',0,0,.621,1.226,1.21,.176,blue,bev=.018)
plank('Gunwale',0,0,.711,1.262,1.238,.059,white,bev=.014)
plank('Paint stripe',0,0,.55,1.235,1.218,.032,lightblue)
rod('Axle',(-.71,0,.36),(.71,0,.36),.061,darkblue)
for s in [-1,1]:
    for j in [-1,1]:
        plank('Post',s*.565,j*.572,.616,.086,.096,.187,white)
    plank('Shaft',s*.448,.502,.483,.086,2.03,.108,oak,(8,0,0),.012)
    rod('Grip',(s*.448,1.359,.607),(s*.448,1.61,.64),.073,darkblue)
    plank('Prop',s*.448,.515,.24,.09,.096,.47,wood,(10,0,0))
    plank('Foot',s*.448,.553,.031,.103,.12,.062,darkblue)
    # Turned rims with a rubber tyre, a wooden felloe and six stout spokes
    def rim(name,profile,col):
        rows=[]
        for i in range(16):
            t=2*pi*i/16
            rows.append([(X+s*(.7+dx),r*sin(t),.36+r*cos(t)) for dx,r in profile])
        sections(name,rows,col,cart,False,False,True)
    rim('Tyre',[(-.056,.32),(-.056,.36),(.056,.36),(.056,.32)],darkblue)
    rim('Felloe',[(-.047,.269),(-.047,.321),(.047,.321),(.047,.269)],oak)
    for i in range(3):
        plank('Spoke',.7*s,0,.36,.068,.058,.566,wood,(i*60+15,0,0))
    rod('Nave',(.633*s,0,.36),(.782*s,0,.36),.108,blue,12)
    rod('Hubcap',(.779*s,0,.36),(.81*s,0,.36),.067,brass,10)
for sign in [-1,1]:
    rod('Brass stud',(.435*sign,-.604,.624),(.435*sign,-.621,.624),.025,brass,8)
    rod('Brass stud',(.435*sign,.604,.624),(.435*sign,.621,.624),.025,brass,8)


# Bevelled translucent ice. Light catches along the facets.
frost=mat('#55d9ff',.24)
frost.node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value=.76
frost.diffuse_color=(.1,.72,1,.76)
frost.surface_render_method='DITHERED'
edge='#a3f4ff'
snow='#edffff'
def block(name,rows,par):
    rings=[]
    for z,x,y,w,d,c in rows:
        rings.append([(x+sx*a,y+sy*b,z) for sx,sy,a,b in
            [(1,-1,w-c,d),(1,-1,w,d-c),(1,1,w,d-c),(1,1,w-c,d),
             (-1,1,w-c,d),(-1,1,w,d-c),(-1,-1,w,d-c),(-1,-1,w-c,d)]])
    ob=sections(name,rings,frost,par,smooth=False)
    ob.data.materials.append(mat(edge))
    for f in ob.data.polygons:
        if f.index<24 and (f.index<8 or f.index>=16): f.material_index=1
    return ob
block('Clear ice',[(.74,X,0,.503,.427,.062),(.789,X,0,.559,.483,.069),
    (1.535,X,0,.559,.483,.069),(1.6,X,0,.50,.424,.056)],ice)
def sparkle(x,y,z,r,par):
    return panel('Glint',[(x+u*r,y,z+v*r) for u,v in [(0,1),(.174,.21),(.75,0),
            (.174,-.21),(0,-1),(-.174,-.21),(-.75,0),(-.174,.21)]],snow,par,.005)
sparkle(X,-.606,.622,.048,cart)
sparkle(X-.104,-.484,1.38,.093,ice)
sparkle(X+.021,-.484,1.457,.039,ice)
for s in [-1,1]:
    x=X+s*.56
    for y,k in [(-.29,1),(-.13,.55)]:
        panel('Reflection',[(x,y,1.215),(x,y+.068*k,1.215),(x,y+.296*k,1.215+.269*k),
                        (x,y+.224*k,1.215+.269*k)],snow,ice,.004)
chip=block('Chip',[(0,.89,-.45,.131,.112,.045),(.037,.89,-.45,.148,.126,.054),
    (.144,.899,-.44,.122,.097,.056),(.206,.935,-.415,.064,.059,.037)],bit)
for v in chip.data.vertices:
    if v.co.z>.18: v.co.z+=.56*(v.co.x-.92)+.24*(v.co.y+.42)
glint_y=-.576+.039*(.109-.037)/.107
chip_light=sparkle(.859,glint_y-.001,.109,.032,bit)
for v in chip_light.data.vertices:
    v.co.y+=.039*(v.co.z-.109)/.107


for s in [-1,1]:
    x=X+s*.282
    sweep('Lashing',[(x,y,z,.035) for y,z in [(0,.762),(-.411,.762),(-.464,.758),
          (-.511,.794),(-.511,1.53),(-.49,1.576),(-.435,1.621),(-.389,1.63),
          (.389,1.63),(.435,1.621),(.49,1.576),(.511,1.53),(.511,.794),
          (.464,.758),(.411,.762)]],hemp,rope,7,(1,0,0),True)
x=X+.282
sweep('Bight',[(x+u,-.573-.015*cos(t),1.15+.168*cos(t),.026)
    for t in (i*2*pi/16 for i in range(16)) for u in [.103*sin(t)*(1-.32*cos(t))]],
    hemp,rope,7,loop=True)
for i in [-1,1]:
    rod('Binding',(.282,-.547,1.309+i*.021),(.282,-.547,1.354+i*.021),.061,'#bf7935',9,rope)
# Two collars of dark whipping secure the loop at the throat.
for z in [1.29,1.374]:
    rod('Seizing',(.282,-.547,z-.009),(.282,-.547,z+.009),.065,'#935028',10,rope)
print('CART',tris()-character)
assert character <= 5000 and tris()-character <= 2500
# Space the two assets two metres apart, leaving the chip between them.
cart.location.x=-1.6
cart.location.y=1.2
cart.rotation_euler.z=.304
bit.location.x=-.619
bit.location.y=.322
done('huo', limit=7500)
