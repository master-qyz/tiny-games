from kit import *
from math import sin,cos,pi,radians
start()
navy='#253566'
lapel='#34487e'
pants='#243362'
black='#17192a'
hair='#201d30'
wave='#302941'
skin='#f9a270'
white=C.white
gold='#ffbd29'
red='#ec2835'
leather='#793d2a'
sole='#321f2a'
silver='#dae6f2'
darkmetal='#73869e'

# All lofts use world-space stations, so adjoining pieces share their seams.
def loft(name,rows,col,par,loop=True,caps=False,smooth=True,colors=None):
    n=len(rows[0])
    v=sum(rows,[])
    f=[]
    for k in range(len(rows)-1):
        for i in range(n if loop else n-1):
            a=k*n+i
            b=k*n+(i+1)%n
            f.append((a,b,b+n,a+n))
    if caps:
        f.extend([tuple(reversed(range(n))),tuple(range(len(v)-n,len(v)))])
    o=mesh(name,v,f,col,parent=par,smooth=smooth)
    if colors:
        for c in colors:
            o.data.materials.append(mat(c))
        for p in o.data.polygons:
            i=p.index//n
            if i<len(colors): p.material_index=i+1
    if caps:
        for p in list(o.data.polygons)[-2:]:p.use_smooth=False
    return o

def angles(n):
    return [i*2*pi/n for i in range(n)]
def oval(name,spec,col,par,n=12,caps=True,colors=None):
    return loft(name,[[(x+w*sin(a),y-d*cos(a),z) for a in angles(n)]
                 for z,x,y,w,d in spec],col,par,caps=caps,colors=colors)
def sweep(name,pts,col,par,n=8,axis=(0,1,0),caps=True):
    centers=[Vector(s[:3]) for s in pts]
    rows=[]
    for i,(p,s) in enumerate(zip(centers,pts)):
        t=(centers[min(i+1,len(pts)-1)]-centers[max(i-1,0)]).normalized()
        cross=t.cross(Vector(axis)).normalized()
        side=cross.cross(t)
        rows.append([tuple(p+side*(cos(a)*s[3])+cross*(sin(a)*s[-1])) for a in angles(n)])
    return loft(name,rows,col,par,caps=caps)
def band(name,pts,col,par):
    return loft(name,pts,col,par,loop=False)
def plate(name,pts,col,par):
    return mesh(name,pts,[tuple(range(len(pts)))],col,parent=par)
def hoop(name,at,rx,rz,r,col,par,n=10,m=5):
    x,y,z=at
    rows=[[(x+(rx+r*cos(b))*sin(a),y+r*sin(b),z+(rz+r*cos(b))*cos(a))
           for b in angles(m)] for a in angles(n)]
    return loft(name,rows+[rows[0]],col,par)
def dot(name,at,d,col,par,n=8):
    return ball(name,at,d,col,parent=par,seg=n)
hips=pivot('Hips',(0,0,.826))
head=pivot('Head',(0,0,1.238),hips)
# Wide stance and high-waisted sailor's trousers. Each inseam closes at the crotch.
for s,l in [(-1,'R'),(1,'L')]:
    leg=pivot('Leg'+l,(s*.098,0,.712))
    rows=[]
    for z,x,y,w,d in [(.085,.174,0,.079,.092),(.117,.173,0,.088,.098),
        (.39,.142,-.009,.08,.092),(.59,.112,0,.093,.111),
        (.673,.101,0,.098,.122)]:
        rows.append([(s*(x+w*sin(a-pi/6)),y-d*cos(a-pi/6),z) for a in angles(12)])
    # Match each outer arc to the half-ellipse at the waist.
    rows.append([(s*.2*sin(i*pi/8),-.13*cos(i*pi/8),.739) for i in range(9)]
                +[(0,y,.739) for y in (.065,0,-.065)])
    loft('Trouser '+l,rows,pants,leg)
    plate('Thigh seam '+l,rows[-1][:9],pants,leg)
    # leather deck shoes with rounded toes
    shoe=[]
    for z,y,w,d in [(0,-.043,.093,.146),(.034,-.043,.095,.148),
            (.07,-.044,.092,.144),(.093,-.035,.083,.128),(.123,.002,.068,.079)]:
        shoe.append([(s*(.176+w*sin(a)-.19*(y-d*cos(a))),y-d*cos(a),z) for a in angles(12)])
    loft('Deck shoe '+l,shoe,sole,leg,caps=True,colors=[sole,leather,leather,leather])
    oval('Cuff '+l,[(.093,s*.173,0,.089,.102),(.135,s*.17,0,.09,.1)],lapel,leg,12,False)
oval('Seat',[(.71,0,0,.165,.104),(.739,0,0,.2,.13),
             (.792,0,0,.185,.122),(.824,0,0,.164,.112)],pants,hips,16)
oval('Belt',[(.806,0,-.006,.178,.119),(.864,0,-.009,.165,.112)],leather,hips,20,False)
box('Buckle',(0,-.127,.834),(.091,.023,.062),gold,hips,bevel=0)
box('Inset',(0,-.14,.834),(.061,.006,.033),leather,hips,bevel=0)
# Fitted coat, open across the chest. Gold braid borders the lapels.
# z, radius, back depth, y origin, outer and inner points of lapel, shirt front
stations=[
 (.718,.222,.15,.012,.136,-.117,.136,-.117,0),
 (.771,.211,.14,.01,.115,-.121,.115,-.121,0),
 (.852,.18,.125,0,.106,-.112,.077,-.114,-.118),
 (.928,.177,.125,-.008,.126,-.122,.084,-.146,-.15),
 (1.018,.213,.164,-.021,.158,-.152,.113,-.179,-.194),
 (1.081,.221,.146,-.015,.183,-.126,.103,-.165,-.177),
 (1.095,.222,.14,-.013,.143,-.133,.096,-.154,-.167),
 (1.128,.224,.123,-.005,.168,-.099,.08,-.131,-.144),
 (1.168,.188,.099,0,.115,-.091,.062,-.105,-.111),
 (1.189,.101,.085,0,.084,-.059,.046,-.079,-.087)]
coat=[]
for z,w,d,y,h,k,*_ in stations:
    a=math.asin(h/w)
    row=[(w*sin(a+(2*pi-2*a)*i/14),y-d*cos(a+(2*pi-2*a)*i/14),z) for i in range(15)]
    row[0]=(h,k,z)
    row[-1]=(-h,k,z)
    coat.append(row)
band('Captain coat',coat,navy,hips)
band('Coat hem',[coat[0],[(x*.85,y*.77,.736) for x,y,z in coat[0]]],navy,hips)
plate('Shoulder seam',coat[-1],navy,hips)
shirt=[]
for z,w,d,y,h,k,u,v,f in stations[2:]:
    shirt.append([(t*u,f+(v-f)*t*t,z) for t in (-1,-.5,0,.5,1)])
band('Linen shirt',shirt,white,hips)
for s in (-1,1):
    def flip(p):return (s*p[0],*p[1:])
    edge=[]
    trim=[]
    for z,w,d,y,h,k,u,v,f in stations[2:]:
        seam=flip((h-.014,k-.007,z))
        edge.append([flip((u,v,z)),seam])
        trim.append([seam,flip((h,k,z))])
    band('Lapel',edge,lapel,hips)
    band('Gold facing',trim,gold,hips)
    band('Coat fold',[[flip((a[4],a[5],a[0])),flip((b,c,a[0]))]
                  for a,b,c in zip(stations,[.111,.093,.077],[-.085,-.09,-.114])],navy,hips)
    dot('Brass button',flip((.111,-.152,.955)),(.017,.011,.017),gold,hips,6)
    band('Collar',[[flip(a),flip(b)] for a,b in [
        ((.043,-.166,1.137),(.087,-.174,1.093)),
        ((.072,-.131,1.173),(.134,-.118,1.146)),
        ((.088,-.045,1.197),(.137,-.045,1.165))]] ,white,hips)
    sweep('Epaulette',[flip(p) for p in [(.117,-.009,1.174,.058,.015),
           (.178,-.009,1.168,.073,.02),(.245,-.012,1.14,.064,.027)]],gold,hips,7)
oval('Neck',[(1.156,0,0,.091,.079),(1.255,0,0,.081,.073),(1.302,0,0,.092,.085)],skin,hips,10,False)
oval('Neckerchief',[(1.135,0,-.037,.073,.118),(1.169,0,-.025,.103,.128),
                     (1.208,0,-.008,.1,.091)],red,hips,12,False)
sweep('Scarf tail',[(.031,-.165,1.132,.012,.024),(.068,-.191,1.095,.02,.035),
      (.105,-.212,1.053,.02,.042),(.172,-.208,1.032,.018,.037),
      (.226,-.188,1.011,.016,.034),(.261,-.17,.984,.011,.024),
      (.265,-.163,.953,.003,.006)],red,hips,7)
dot('Scarf knot',(.025,-.164,1.133),(.044,.036,.04),'#ff3940',hips)

# Shoulder, gathered sleeve, broad turned-back white cuff, elbow and hand.
for l,shoulder,elbow,wrist in [
 ('R',(-.202,0,1.105),(-.395,-.05,.922),(-.219,-.082,.81)),
 ('L',(.202,0,1.105),(.289,0,.877),(.295,-.077,.662))]:
    arm=pivot('Arm'+l,shoulder,hips)
    fore=pivot('Fore'+l,elbow,arm)
    a,b,c=map(Vector,[shoulder,elbow,wrist])
    def between(p,q,k,r):return (*p.lerp(q,k),r)
    sweep('Jacket sleeve '+l,[between(a,b,t,r) for t,r in
          [(-.22,.027),(-.126,.061),(.085,.084),(.31,.083),(.57,.073),(.75,.084),(.87,.068)]],navy,arm,9)
    sweep('Roll '+l,[between(a,b,t,r) for t,r in
          [(.686,.079),(.731,.094),(.926,.091),(.98,.075)]],white,arm,10)
    sweep('Forearm '+l,[between(b,c,t,r) for t,r in
          [(-.262,.019),(-.183,.048),(-.08,.059),(.066,.064),(.3,.058),(.89,.04),(1.02,.031)]],skin,fore,9)
    if l=='R':
        sweep('Palm R',[(-.24,-.078,.821,.037,.039),(-.213,-.082,.813,.042,.045),
            (-.18,-.101,.827,.044,.053),(-.153,-.116,.838,.038,.048),
            (-.134,-.117,.84,.025,.034)],skin,fore)
        for i in range(3):
            x=-.179-.005*i
            z=.866-.027*i
            sweep('Fingers',[(x,-.115,z-.012,.017),(x+.04,-.144,z+.003,.019),
                 (x+.063,-.14,z-.006,.016),(x+.069,-.128,z-.014,.011)],skin,fore,6)
        sweep('Thumb R',[(-.206,-.087,.839,.024),(-.178,-.085,.876,.025),(-.151,-.085,.882,.015)],skin,fore,6)
    else:
        sweep('Palm L',[(.296,-.074,.682,.036,.036),(.297,-.087,.64,.049,.042),
           (.299,-.09,.591,.044,.045),(.292,-.088,.559,.038,.037),(.282,-.088,.55,.023,.018)],skin,fore)
        sweep('Thumb L',[(.294,-.112,.644,.024),(.274,-.137,.61,.024),(.264,-.138,.595,.014)],skin,fore,6)
# Ticket punch hanging from a leather tab at the belt
clip=pivot('Clipper',(.14,-.147,.787),hips)
sweep('Tab',[(.132,-.073,.85,.019,.017),(.14,-.132,.805,.017,.017),
      (.14,-.147,.783,.015,.014)],leather,hips,6)
for s in (-1,1):
    sweep('Punch handle',[(.14+.008*s,-.148,.79,.012),(.14+.03*s,-.15,.765,.013),
          (.14+.028*s,-.155,.728,.012),(.14,-.158,.685,.013),
          (.14-.023*s,-.157,.643,.013),(.14-.005*s,-.158,.642,.011)],silver,clip,5)
tube('Rivet',(.14,-.179,.685),(.14,-.138,.685),.02,color=darkmetal,parent=clip,seg=8)

# Chin, cheeks and forehead
face=[(1.235,0,-.067,.049,.067),(1.25,0,-.057,.091,.105),
      (1.291,0,-.041,.142,.146),(1.35,0,-.034,.177,.166),
      (1.402,0,-.034,.181,.17),(1.468,0,-.026,.18,.167),
      (1.526,0,-.01,.177,.161),(1.58,0,0,.125,.13)]
cheeks=oval('Face',face,skin,head,20)
# Fit the graphic features to the facets of the cheeks and forehead.
bpy.context.view_layer.update()
def ink(name,pts,col,s=1):
    strip=[]
    for i,(x,z,r) in enumerate(pts):
        row=[]
        for h in (z-r,z+r):
            ok,p,_,_=cheeks.ray_cast((s*x,-.4,h),(0,1,0))
            assert ok
            depth=-.0003 if i in (0,len(pts)-1) else .0027
            row.append((s*x,p.y-depth,h))
        strip.append(row)
    band(name,strip,col,head)
for s in (-1,1):
    dot('Ear',(s*.177,-.047,1.347),(.044,.032,.051),skin,head)
    hoop('Gold earring',(s*.196,-.071,1.291),.025,.035,.01,gold,head)
    ink('Smile eyes',[(.035,1.39,.001),(.052,1.408,.007),(.076,1.416,.009),
          (.092,1.414,.01),(.11,1.404,.007),(.12,1.406,.005),(.134,1.413,.001)],'#291420',s)
    ink('Brow',[(.036,1.44,.005),(.058,1.451,.009),(.084,1.457,.009),(.102,1.458,.008),
          (.112,1.456,.006),(.13,1.444,.001)],hair,s)
    ink('Cheeks',[(.08,1.365,.001),(.095,1.368,.01),(.107,1.368,.011),(.119,1.369,.01),
                   (.135,1.372,.001)],'#f48765',s)
dot('Nose',(0,-.201,1.36),(.025,.022,.019),skin,head,7)
ink('Smile',[(-.089,1.331,.001),(-.07,1.318,.005),(-.046,1.309,.006),(-.023,1.304,.007),(0,1.303,.007),
             (.022,1.305,.007),(.045,1.312,.006),(.056,1.317,.005),(.071,1.326,.004),(.088,1.342,.001)],'#912c28')

# Hairline sweeps back towards the bun
rows=[]
for z,w,d,cut in [(1.237,.092,.114,117),(1.271,.169,.166,96),(1.34,.199,.193,78),
                  (1.416,.204,.2,53),(1.482,.204,.199,29),(1.544,.189,.178,0)]:
    rows.append([(w*sin(a),.016-d*cos(a),z) for a in
                 [radians(cut+(360-2*cut)*i/16) for i in range(17)]])
band('Hair',rows,hair,head)
for s in (-1,1):
    sweep('Side wave',[(.046,-.166,1.514,.021,.021),(.126*s,-.132,1.485,.03,.031),
        (.169*s,-.105,1.445,.039,.039),(.187*s,-.052,1.415,.034,.038),
        (.188*s,.042,1.385,.032,.038),(.151*s,.125,1.364,.024,.027),(.099*s,.15,1.36,.016,.015)],
        wave if s==-1 else hair,head,7,axis=(0,0,1))
    sweep('Curl',[(s*.155,-.119,1.452,.024),(s*.156,-.128,1.411,.021),
        (s*.166,-.114,1.383,.016),(s*.15,-.124,1.362,.004)],hair,head,6)
# A loose knot with broad locks folded around each other
dot('Chignon',(-.066,.25,1.316),(.159,.135,.141),hair,head,10)
ball('Bun twist',(-.159,.245,1.311),(.109,.116,.093),wave,head,rot=(-23,12,-18),seg=10)
ball('Bun loop',(-.019,.296,1.341),(.113,.098,.099),hair,head,rot=(23,-22,-21),seg=8)
ball('Loose lock',(-.116,.268,1.394),(.079,.091,.078),hair,head,seg=7)

# Peaked cap, tilted up above the eyebrows
def capPoint(x,y,z):
    ang=radians(-14)
    return (x*1.054,y*cos(ang)-z*sin(ang)-.017,1.468+y*sin(ang)+z*cos(ang))
hat=[]
for z,w,d,y in [(0,.201,.197,0),(.052,.208,.206,0),(.068,.231,.224,.012),
                (.109,.246,.24,.008),(.149,.231,.23,-.002),(.18,.178,.173,-.018),(.19,.097,.093,-.024)]:
    hat.append([capPoint(w*sin(a),y-d*cos(a),z) for a in angles(20)])
cap=loft('Captain cap',hat,black,head,caps=True,colors=[black,white,white,white,white,white])
cap.data.polygons[-1].material_index=2
visor=[]
for a in [radians(-76+i*152/14) for i in range(15)]:
    t=max(0,cos(a*90/76))
    x=.203*sin(a)
    y=-.198*cos(a)
    visor.append([capPoint(x,y+.016,.016),capPoint(x*1.08,y-.075*t,.004-.012*t),
                  capPoint(x*1.08,y-.075*t,-.017-.012*t),capPoint(x,y+.016,-.01)])
loft('Peak',visor,black,head,caps=True)
band('Gold band',[[capPoint((.208 if abs(a)<1.44 else .196)*sin(a),-.207*cos(a),z) for z in (.018,.037)]
       for a in [radians(i*12) for i in range(-8,9)]],gold,head)
tube('Badge',capPoint(0,-.238,.095),capPoint(0,-.202,.095),.053,color=black,parent=head,seg=12)
tube('Medallion',capPoint(0,-.249,.095),capPoint(0,-.235,.095),.044,color=gold,parent=head,seg=12)
plate('Compass star',[capPoint((.032 if i%2==0 else .012)*sin(a),-.2498 if i%2 else -.2489,
             .095+(.035 if i%2==0 else .012)*cos(a)) for i,a in enumerate(angles(8))],leather,head)
head.scale=(1.055,1.025,.98)
assert tris() <= 5000
done('achao', limit=5000)
