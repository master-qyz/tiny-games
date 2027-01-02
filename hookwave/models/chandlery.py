from kit import *
from math import sin, cos, pi, radians, sqrt

start()
# Sunlit cedar, tarred oak, enamel and brass
oak='#b8592d'; cedar='#d97c39'; honey='#f29a46'; cut='#ffca71'; bark='#713730'
deep='#172c4b'; blue='#215679'; plank='#287198'; teal='#039cab'; aqua='#20cdca'
snow='#fff6d7'; cherry='#ee3932'
gold=mat('#ffb72b',.34,.35); brass=mat('#e48727',.33,.45)
iron=mat('#344866',.39,.48); steel=mat('#7996ac',.36,.55); silver=mat('#c9e6ef',.26,.6)
lit=mat('#fff18a',.25,.08,1.3)
roots=[]
def root(name):
    global group
    group=pivot(name,(0,0,0))
    roots.append(group)
    return group
def block(n,p,s,c,b=0,rot=(0,0,0),par=None,steps=1):
    o=box(n,p,s,c,par or group,rot,bevel=b)
    if b:
        o.modifiers[0].segments=steps
        o.modifiers[0].harden_normals=True
    return o
def rod(n,a,b,r,c,k=10,r2=None,par=None):
    o=tube(n,a,b,r,r2,c,par or group,seg=k)
    for f in o.data.polygons:
        if len(f.vertices)>4: f.use_smooth=False
    return o
def turn(n,p,prof,c,k=16,rot=(0,0,0),par=None):
    o=lathe(n,p,prof,c,par or group,k,rot)
    for f in o.data.polygons:
        if len(f.vertices)>4: f.use_smooth=False
    return o
def form(n,loops,c,par=None,soft=False,close=False,caps=True):
    # Equal sized sections along a rail or around a closed loop
    m=len(loops[0]); h=len(loops)
    faces=[]
    for j in range(h if close else h-1):
        for i in range(m):
            a=j*m; b=(j+1)%h*m; l=(i+1)%m
            faces.append((a+i,a+l,b+l,b+i))
    if caps and not close: faces.extend([tuple(range(m)),tuple(range((h-1)*m,h*m))])
    o=mesh(n,[v for row in loops for v in row],faces,c,parent=par or group,smooth=soft)
    if caps and not close:
        for f in list(o.data.polygons)[-2:]: f.use_smooth=False
    return o
def plate(n,xy,y,d,c,par=None):
    return form(n,[[(x,t,z) for x,z in xy] for t in [y-d/2,y+d/2]],c,par)
def hoop(n,p,r,w,c,N=20,K=6,par=None,ang=0,extent=360):
    x,y,z=p
    loops=[]
    for i in range(N+(extent<360)):
        a=radians(ang+i*extent/N)
        loops.append([(x+(r+w*cos(t))*cos(a),y+w*sin(t),z+(r+w*cos(t))*sin(a)) for t in (j*2*pi/K for j in range(K))])
    return form(n,loops,c,par,True,extent==360)
def bar(n,a,b,w,d,c,par=None):
    # Sawn rectangular timber spanning two points in the XZ plane
    x,y,z=a; X,Y,Z=b
    q=math.degrees(math.atan2(X-x,Z-z))
    return block(n,((x+X)/2,y,(z+Z)/2),(w,d,math.hypot(X-x,Z-z)),c,rot=(0,q,0),par=par)
def beam(n,x,y,z,Y,Z,w,c):
    block(n,(x,(y+Y)/2,(z+Z)/2),(w,w,math.hypot(Y-y,Z-z)),c,rot=(math.degrees(math.atan2(y-Y,Z-z)),0,0))
front=(90,0,0)
shop=root('Shop')
# Pier
for y in [-1.10,0,1.10]:
    block('Stringer',(0,y,.066),(4.36,.21,.132),bark,.018)
for i in range(10):
    block('Deck plank',(-2.025+.45*i,0,.186),(.45 if i in [0,9] else .443,2.6,.126),[cedar,'#e18a43','#d57837',honey,cedar][i%5],.016)
for s in [-1,1]:
    x=s*2.02
    turn('Mooring bitt',(x,-1.066,0),[(.164,0),(.164,.45),(.18,.475),(.18,.55),(.155,.575)],oak,10)
    turn('Bitt cap',(x,-1.066,0),[(.185,.49),(.185,.554),(.155,.589)],iron,10)
    rod('Bronze stud',(x,-1.066,.575),(x,-1.066,.604),.087,gold)
    turn('Hawser',(x,-1.066,0),[(.166,.28),(.188,.3),(.188,.326),(.17,.343),(.188,.36),(.188,.385),(.17,.403)],cut,10)
# Blue ship-lap back wall, 2.4 above deck
for i in range(8):
    block('Painted board',(0,1.104,.399+.3*i),(4.05,.135,.3 if i in [0,7] else .297),[blue,'#22648b',plank,'#236992'][i%4],.012)
for z in [.37,2.54]:
    block('Wall rail',(0,1.098,z),(4.08,.22,.16),cedar,.018)
for s in [-1,1]:
    x=2.02*s
    for z in [.395,2.54]:
        rod('Tie bolt',(s*1.85,1.19,z),(s*1.85,1.266,z),.053,gold,8)
    bar('Rear crossbrace',(s*.04,1.197,.42),(s*2,1.197,2.53),.155,.086,oak)
    for y,h in [(1.086,3.24),(-.61,2.81)]:
        block('King post',(x,y,(h+.245)/2),(.224,.235,h-.245),cedar,.02)
        block('Post shoe',(x,y,.39),(.249,.262,.282),iron)
        for z in [.531,h-.31]:
            block('Post band',(x,y,z),(.257,.258,.082),gold)
        beam('Knee',x,y,h-.71,y+(.5 if y<0 else -.5),h-(.075 if y<0 else .31),.125,oak)
    beam('Awning rafter',x,-.91,2.647,1.24,3.21,.15,oak)
    bar('Knee brace',(s*2.02,-.61,2.14),(s*1.46,-.61,2.7),.13,.16,oak)
    bar('Knee brace',(s*2.02,1.08,2.42),(s*1.42,1.08,3.17),.13,.16,oak)
block('Ridge timber',(0,1.085,3.153),(4.45,.178,.18),cedar,.025)
for x in [-1.37,1.37]:
    beam('Sail batten',x,-.94,2.737,1.16,3.224,.093,oak)
block('Eave timber',(0,-.78,2.685),(4.55,.16,.145),oak,.018)
# Curved striped canvas with scalloped drop
for i in range(9):
    x=(i-4)*.52
    col=[teal,aqua,'#fdf4cd',aqua,teal,aqua,'#fdf4cd',aqua,teal][i]
    sections=[]
    for y,z in [(1.335,3.29),(1.24,3.36),(.92,3.35),(.32,3.22),(-.35,3.015),(-.88,2.85),(-1.015,2.77)]:
        sections.append([(x+u,y,z+dz) for u,dz in [(-.26,-.048),(-.26,0),(-.17,.035),(.17,.035),(.26,0),(.26,-.048)]])
    form('Sailcloth',sections,col,soft=True)
    edge=[(x+u,2.48+dz) for u,dz in [(-.26,.12),(-.21,.056),(-.116,.012),(0,0),(.116,.012),(.21,.056),(.26,.12)]]
    plate('Scallop',[(x-.26,2.753)]+edge+[(x+.26,2.753)],-1.006,.054,col)
    form('Canvas hem',[[(u,-1.04,z+.03),(u,-1.04,z-.008),(u,-.97,z-.008),(u,-.97,z+.03)] for u,z in edge],snow if i not in [2,6] else gold)
rod('Valance roll',(-2.36,-1.009,2.765),(2.36,-1.009,2.765),.049,gold,8)
# Heraldic anchor mounted in front of the awning
Z=3.085
rod('Sign rim',(0,-.97,Z),(0,-1.113,Z),.664,gold,32)
rod('Enamel',(0,-1.111,Z),(0,-1.146,Z),.603,deep,32)
def badge(n,points,col,y=-1.183):
    return plate(n,[(x,Z+z) for x,z in points],y,.083,col)
badge('Shank',[(-.065,.305),(-.083,-.36),(0,-.493),(.083,-.36),(.065,.305)],snow)
for s in [-1,1]:
    badge('Fluke',[(s*x,z) for x,z in [(0,-.47),(.258,-.341),(.391,-.199),(.482,-.226),(.438,.043),(.21,-.079),(.294,-.135),(.19,-.231),(0,-.292)]],snow,-1.185)
    rod('Rivet',(s*.524,-1.144,Z+.112),(s*.524,-1.18,Z+.112),.031,gold,8)
hoop('Anchor eye',(0,-1.196,Z+.386),.105,.047,snow,16)
block('Anchor stock',(0,-1.228,Z+.153),(.591,.087,.114),gold,.024)
# Six hooks with seat pivots and unmarked maple price tablets
for i in range(6):
    x=(i-2.5)*.637
    block('Hanger plate',(x,.997,2.039),(.268,.104,.34),deep,.033)
    rod('Pin',(x,.958,2.118),(x,.93,2.118),.042,gold,8)
    # Curl toward the viewer, with the mouth turned to the right
    rings=[]
    for u,y,z,nx,nz in [(-.065,.989,2.069,1,0),(-.065,.88,2.034,1,0),(-.065,.824,1.888,1,0),
                           (-.034,.79,1.816,.707,.707),(.049,.744,1.786,0,1),
                           (.131,.698,1.815,-.707,.707),(.164,.667,1.893,-1,0),(.164,.645,1.948,-1,0)]:
        rings.append([(x+u+nx*.047*cos(a),y+.053*sin(a),z+nz*.047*cos(a)) for a in (j*pi/3 for j in range(6))])
    form('Forged hook',rings,mat('#c6e6ee',.41,.25,.29),soft=True)
    rod('Hook tip',(x+.164,.651,1.921),(x+.164,.638,1.973),.056,gold,8)
    pivot('Slot'+str(i+1),(x+.049,.744,1.827),shop)
    block('Tablet edge',(x,.988,1.485),(.51,.113,.277),oak)
    block('Blank tablet',(x,.934,1.485),(.46,.053,.227),mat('#ffce72',glow=.24),.018)
# A rescue float on the left post and a sun-yellow harbour lantern at right
rod('Buoy peg',(-2.02,-.71,1.607),(-2.02,-.851,1.607),.047,brass)
for j in range(4):
    hoop('Life buoy',(-2.02,-.815,1.37),.267,.09,cherry,5,7,ang=90*j+14,extent=62)
    hoop('Binding',(-2.02,-.815,1.37),.267,.094,snow,2,7,ang=90*j-14,extent=28)
rod('Bracket',(2.02,-.688,2.344),(2.02,-1.09,2.344),.054,iron,8)
rod('Suspension',(2.02,-1.04,2.36),(2.02,-1.04,2.158),.031,gold,8)
turn('Glow',(2.02,-1.04,1.944),[(.122,-.201),(.174,-.099),(.174,.084),(.13,.176)],mat('#ffbe39',glow=1.1),10)
turn('Lantern cap',(2.02,-1.04,1.944),[(.196,.127),(.196,.154),(.087,.24),(.051,.254)],cherry,10)
for s in [-1,1]:
    rod('Lamp guard',(2.02+.16*s,-1.07,1.775),(2.02+.16*s,-1.07,2.104),.019,iron,6)
rod('Lantern foot',(2.02,-1.04,1.711),(2.02,-1.04,1.79),.158,iron,10)
# Workbench
for s in [-1,1]:
    for y in [-.822,-.275]:
        block('Bench leg',(s*1.411,y,.63),(.175,.17,.78),oak)
        block('Leg boot',(s*1.411,y,.342),(.196,.192,.18),bark)
    block('End apron',(s*1.407,-.54,.92),(.15,.742,.195),bark)
    block('Trestle',(s*1.411,-.54,.472),(.173,.78,.098),cedar)
    for y in [-.917,-.19]:
        rod('Bench bolt',(s*1.411,y+.04,.9),(s*1.411,y-.032,.9),.049,gold,8)
for y in [-.826,-.272]:
    block('Apron',(0,y,.917),(2.69,.145,.181),bark,.014)
block('Under shelf',(0,-.55,.549),(3.135,.37,.09),cedar,.016)
for y in [-.768,-.329]:
    block('Countertop',(0,y,1.078),(3.376,.43,.155),honey,.032)
# Trawl mouth, tapering diamond mesh and bound tail
net=root('ShrimpNet')
for z in [.048,.453]:
    block('Oak spreader',(0,-.332,z),(1.4,.088,.084),honey,.014)
    for s in [-1,1]:
        block('Corner wrapping',(s*.56,-.332,z),(.087,.099,.096),teal)
for s in [-1,1]:
    block('Frame upright',(s*.653,-.332,.245),(.083,.08,.353),oak,.01)
# Progressively smaller rounded rectangular sections
def netpoint(i,j):
    t=j/7
    a=2*pi*(i%24)/24
    u,v=cos(a),sin(a)
    k=max(abs(u),abs(v))
    x=(1-t)*.63*u/k+t*.102*u
    z=(1-t)*.204*v/k+t*.098*v
    return Vector((x,-.333+t*.776,.251-.117*t+z))
for i in range(0,24,2):
    for s in [1,-1]:
        loops=[]
        for j in range(8):
            p=netpoint(i+s*j,j); v=(netpoint(i+s*j+1,j)-netpoint(i+s*j-1,j)).normalized()
            w=v.cross(Vector((0,1,0)))
            loops.append([p+.019*(v*cos(a)+w*sin(a)) for a in (0,2*pi/3,4*pi/3)])
        form('Orange seine',loops,'#ff7112' if s>0 else '#ff9416',soft=True,caps=False)
turn('Cod end',(0,.414,.136),[(.087,0),(.136,.055),(.108,.135),(.058,.175)],C.orange,10,(-90,0,0))
rod('Knot',(0,.418,.136),(0,.472,.136),.126,teal,10)
# Brass search lamp on a swivel cradle
lamp=root('Lamp')
turn('Lamp stand',(0,0,0),[(.156,0),(.166,.042),(.105,.075),(.073,.11)],iron,12)
turn('Copper shell',(0,0,.229),[(.074,-.213),(.143,-.153),(.189,-.054),(.195,.064),(.221,.106),(.221,.142),(.191,.155)],brass,16,front)
rod('Gasket',(0,-.151,.229),(0,-.164,.229),.186,bark,18)
turn('Lit lens',(0,0,.229),[(.163,.163),(.153,.182),(.098,.21),(.035,.218)],lit,16,front)
for s in [-1,1]:
    block('Yoke',(s*.19,0,.149),(.041,.071,.238),iron,.009)
    rod('Knob',(s*.171,0,.229),(s*.225,0,.229),.049,gold,8)
block('Cradle',(0,0,.066),(.39,.07,.051),iron)
# Silver line wound on a timber bobbin
wire=root('WireLine')
for z in [0,.34]:
    turn('Bobbin cheek',(0,0,z),[(.174,0),(.20,.013),(.20,.052),(.179,.058)],honey,12)
rod('Spindle',(0,0,.053),(0,0,.398),.086,oak,12)
rod('Bore',(0,0,.391),(0,0,.40),.048,deep,10)
turn('Wire coils',(0,0,0),[(r,.053+.049*i+h) for i in range(6) for r,h in [(.145,0),(.171,.014),(.171,.031)]]+[(.145,.347)],silver,12)
# Lobster pot with D-shaped swing gate in the port end
cage=root('Cage')
door=pivot('CageDoor',(-.426,0,.105),cage)
def arch(r):
    return [(-r,.063)]+[(-r*cos(i*pi/8),.224+r*sin(i*pi/8)) for i in range(9)]+[(r,.063)]
for x in [-.408,0,.408]:
    form('Bent oak hoop',[[(x+u,y,z) for u,(y,z) in [(-.028,p),(.028,p),(.028,q),(-.028,q)]] for p,q in zip(arch(.301),arch(.229))],bark)
for i,(y,z) in enumerate(arch(.272)[1:-1]):
    block('Lath',(0,y,z),(.896,.034,.056),[honey,cut][i%2],rot=(-i*22.5,0,0))
for s in [-1,1]:
    block('Side lath',(0,.27*s,.117),(.9,.037,.063),honey)
    block('Runner',(0,.228*s,.038),(.9,.102,.076),oak)
block('Pot floor',(0,0,.064),(.889,.534,.057),cedar)
for x,par in [(-.41,door),(.41,cage)]:
    bottom,radius=(.099,.221) if par==door else (.079,.25)
    for i in [-2,-1,0,1,2]:
        h=.224+sqrt(radius**2-(abs(.087*i)+.025)**2)
        block('Gate slat',(x,i*.087,(bottom+h)/2),(.036,.049,h-bottom),honey,par=par)
    block('Gate tie',(x*1.049,0,.242),(.031,.438,.063),oak,par=par)
for s in [-1,1]:
    rod('Gate knuckle',(-.426,s*.068,.105),(-.426,s*.168,.105),.024,iron,8)
block('Pot catch',(-.435,0,.393),(.03,.091,.091),iron,par=door)
# Galvanized trap and side hinged front gate
big=root('BigCage')
gate=pivot('BigCageDoor',(-.552,-.394,.427),big)
block('Steel tray',(0,0,.055),(1.3,.764,.11),iron,.025)
for side in [-1,1]:
    block('Cage lintel',(0,side*.33,.797),(1.289,.104,.11),iron,.015)
    block('Cage top end',(side*.59,0,.797),(.114,.605,.107),iron)
for i in range(-4,5):
    rod('Top rail',(i*.128,-.31,.8),(i*.128,.31,.8),.023,steel,6)
for s in [-1,1]:
    for h in [-1,1]:
        block('Corner stanchion',(s*.593,h*.324,.427),(.096,.096,.68),iron,.015)
        for z in [.065,.787]:
            block('Corner guard',(s*.584,h*.316,z),(.132,.148,.115),gold)
    for i in [-1,0,1]:
        rod('End bar',(s*.593,i*.16,.093),(s*.593,i*.16,.759),.023,steel,6)
    block('Gate stile',(s*.497,-.353,.427),(.06,.063,.558),steel,par=gate)
for i in range(-3,4):
    rod('Back bar',(i*.149,.321,.095),(i*.149,.321,.759),.023,steel,6)
    rod('Gate bar',(i*.128,-.346,.164),(i*.128,-.346,.69),.024,silver,6,par=gate)
for z in [.168,.686]:
    block('Gate frame',(0,-.35,z),(1.052,.068,.063),steel,par=gate)
    rod('Gate hinge',(-.552,-.394,z-.062),(-.552,-.394,z+.062),.047,iron,8)
block('Latch',(.511,-.398,.429),(.175,.046,.131),gold,.015,par=gate)
# Insulated box, hinge just behind the lip
hold=root('IceHold')
lid=pivot('HoldLid',(0,.371,.633),hold)
def corners(x,y,r,z):
    return [(x-r,y,z),(-x+r,y,z),(-x,y-r,z),(-x,-y+r,z),(-x+r,-y,z),(x-r,-y,z),(x,-y+r,z),(x,y-r,z)]
form('Ice well',[corners(.62,.355,.065,.072),corners(.62,.355,.065,.632),
                 corners(.55,.285,.04,.632),corners(.55,.285,.04,.15)],teal)

block('Base moulding',(0,0,.0725),(1.277,.743,.145),'#146594',.039)
block('Lid seal',(0,0,.647),(1.267,.731,.03),deep,.009,par=lid)
block('Lid',(0,0,.739),(1.30,.778,.191),C.white,.058,par=lid,steps=2)
for s in [-1,1]:
    block('End grip',(s*.6155,0,.468),(.069,.331,.102),snow,.029)
    block('Buckle',(s*.44,-.388,.602),(.127,.059,.226),deep,.022,par=lid)
    block('Clasp',(s*.44,-.43,.561),(.108,.03,.078),gold,par=lid)
    rod('Hinge',(s*.456,.365,.628),(s*.251,.365,.628),.051,steel,8)
frost=[]
for j in range(6):
    a=j*pi/3
    for x,z in [(-.021,.086),(-.066,.131),(-.047,.153),(-.021,.131),
                (-.021,.187),(.021,.187),(.021,.131),(.047,.153),(.066,.131),
                (.021,.086),(.021,.0364)]:
        frost.append((x*cos(a)+z*sin(a),.389+z*cos(a)-x*sin(a)))
plate('Snowflake',frost,-.363,.024,C.white)
# Helm
wheel=root('Wheel')
helmpivot=pivot('WheelTurn',(0,-.115,.552),wheel)
block('Pedestal foot',(0,.024,.042),(.467,.426,.084),bark,.034)
block('Pedestal',(0,.035,.348),(.169,.193,.631),cedar,.025)
block('Ferrule',(0,.035,.152),(.196,.217,.084),gold)
rod('Shaft',(0,.16,.552),(0,-.092,.552),.091,iron,12)
hoop('Wheel rim',(0,-.137,.552),.298,.044,oak,24,6,helmpivot)
for i in range(8):
    t=pi*i/4
    def spoke(r): return (sin(t)*r,-.137,.552+cos(t)*r)
    rod('Spoke',spoke(.068),spoke(.364),.035,honey,6,.025,helmpivot)
    rod('Grip',spoke(.342),spoke(.433),.026,oak,6,.042,helmpivot)
    rod('Grip tip',spoke(.424),spoke(.448),.042,gold,6,.035,helmpivot)
turn('Hub',(0,-.138,.552),[(.103,-.057),(.112,.04),(.089,.076)],gold,12,front,helmpivot)
rod('Hub cap',(0,-.21,.552),(0,-.238,.552),.058,deep,10,par=helmpivot)
# Pair of outboards
motors=root('TwinMotor')
for s in [-1,1]:
    x=.286*s
    block('Power head',(x,0,.784),(.524,.618,.432),cherry,.105,steps=2)
    block('Cowling stripe',(x,0,.705),(.536,.631,.083),snow,.036)
    block('Skirt',(x,0,.572),(.462,.529,.118),deep,.042)
    block('Intake',(x,-.309,.842),(.327,.023,.088),deep,.01)
    block('Vent rib',(x,-.323,.842),(.326,.016,.015),cherry)
    block('Lower unit',(x,.023,.395),(.178,.251,.334),iron,.034)
    block('Cavitation plate',(x,.019,.308),(.343,.318,.04),steel,.015)
    block('Skeg',(x,.029,.104),(.062,.185,.208),iron,.024)
    rod('Gearcase',(x,-.19,.176),(x,.204,.176),.083,iron,10,.069)
    for i in range(3):
        a=i*2*pi/3
        plate('Prop blade',[(x+u*cos(a)+v*sin(a),.176+v*cos(a)-u*sin(a)) for u,v in [(-.022,0),(-.038,.103),(-.008,.161),(.068,.14),(.04,.059),(.008,0)]],-.207,.036,steel)
    rod('Prop nut',(x,-.222,.176),(x,-.259,.176),.047,gold,8,.032)
block('Mount rail',(0,.114,.448),(.823,.096,.096),iron)
# Local opening axes in Blender coordinates: -Y for CageDoor, -Z for
# BigCageDoor, -X for HoldLid. WheelTurn spins around the Y axis.
# Independent, grounded props, arranged across the pier frontage
lineup=[(cage,.91),(wheel,.92),(hold,1.31),(wire,.4),(lamp,.47),(net,1.4),(big,1.317),(motors,1.1)]
gap=.16
cursor=-(sum(w for prop,w in lineup)+gap*(len(lineup)-1))/2
for prop,width in lineup:
    prop.location=(cursor+width/2,-2.17,0)
    cursor+=width+gap
bpy.context.view_layer.update()
def check_asset():
    assert tris() <= 15000
    for name,owner in [('CageDoor',cage), ('BigCageDoor',big), ('HoldLid',hold), ('WheelTurn',wheel)]:
        assert bpy.data.objects[name].parent == owner
    for i in range(1,7):
        slot=bpy.data.objects[f'Slot{i}']
        assert slot.parent == shop and not slot.children
    graph=bpy.context.evaluated_depsgraph_get()
    for top in roots:
        parts = [o.evaluated_get(graph) for o in top.children_recursive if o.type=='MESH']
        bottom = min((o.matrix_world @ v.co).z for o in parts for v in o.data.vertices)
        assert abs(bottom)<.0001, (top.name,bottom)
check_asset()
done('chandlery', limit=15000)
