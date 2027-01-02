from kit import *
from math import sin, cos, pi, radians
from mathutils import Matrix
import random
start()

# Build each prop around its own origin, then arrange the row.
row=[]
def prop(name,x):
    p=pivot(name,(0,0,0))
    row.append((p,x))
    return p

def paint(o, palette, groups):
    for col in palette:
        o.data.materials.append(mat(col) if isinstance(col,str) else col)
    for face,i in zip(o.data.polygons,groups):
        face.material_index=i
    return o

def ellipse(rx,ry,z,n,x=0,y=0,phase=0):
    return [(x+rx*cos(a),y+ry*sin(a),z) for a in [2*pi*i/n+phase for i in range(n)]]

def loft(name,levels,color,parent,smooth=True,caps=True,bands=None):
    n=len(levels[0])
    faces=[]; ids=[]; end=(len(levels)-1)*n
    for j in range(len(levels)-1):
        for i in range(n):
            a=j*n+i; b=j*n+(i+1)%n
            faces.append((a,b,b+n,a+n))
            ids.append(bands.get(j,0) if bands else 0)
    if caps:
        faces.extend([tuple(reversed(range(n))),tuple(range(end,end+n))])
        ids.extend([0,bands.get(-1,0) if bands else 0])
    colors=color if isinstance(color,list) else [color]
    o=mesh(name,sum(levels,[]),faces,colors[0],parent=parent,smooth=smooth)
    if len(colors)>1: paint(o,colors[1:],ids)
    if caps:
        for f in list(o.data.polygons)[-2:]: f.use_smooth=False
    return o

def turn(name,profile,col,p,n=12,ratio=1,center=(0,0,0),bands=None):
    x,y,z=center
    return loft(name,[ellipse(r,r*ratio,z+h,n,x,y) for r,h in profile],col,p,bands=bands)

def stroke(name,points,r,color,p,n=6,closed=False,normal=None,smooth=True):
    # Low polygon tube, with the cross section following the bend.
    pts=list(map(Vector,points))
    rings=[]
    for i,v in enumerate(pts):
        prev=pts[i-1] if i or closed else v
        nex=pts[(i+1)%len(pts)] if i<len(pts)-1 or closed else v
        t=((nex-v).normalized()+(v-prev).normalized()).normalized()
        if normal is not None: u=Vector(normal)
        elif not i: u=t.orthogonal().normalized()
        u=(u-u.dot(t)*t).normalized()
        w=t.cross(u)
        rad=r[i] if isinstance(r,list) else r
        rings.append([tuple(v+rad*(cos(2*pi*k/n)*u+sin(2*pi*k/n)*w)) for k in range(n)])
    if not closed: return loft(name,rings,color,p,smooth)
    fs=[]
    for i in range(len(pts)):
        for j in range(n):
            a=i*n+j; b=i*n+(j+1)%n
            fs.append((a,b,(b+n)%(len(pts)*n),(a+n)%(len(pts)*n)))
    return mesh(name,sum(rings,[]),fs,color,parent=p,smooth=smooth)

def cutout(name,pts,y,col,p,depth=0):
    return mesh(name,[(x,y,z) for x,z in pts],[tuple(range(len(pts)))],col,parent=p,thick=depth)

def block(name,at,size,col,p,rot=(0,0,0),b=0):
    o=box(name,at,size,col,parent=p,rot=rot,bevel=b)
    if b:
        o.modifiers[0].segments=1
    return o

def glass(c,alpha):
    m=mat(c,.17,.12)
    m.node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value=alpha
    m.surface_render_method='BLENDED'
    m.use_transparency_overlap=False
    return m

honey=mat('#ffb51b',.3,.43)
lemon=mat('#ffe36a',.22,.4)
brass=mat('#cc6010',.35,.42)
wood='#d77934'; oak='#8d4021'; pine='#ffc065'
thread='#c52336'; scarlet='#ff4140'; paper='#ffe4a1'; ink='#242039'
snow=mat('#ccd2db',.76)
ice=mat('#b1cce4',.62)
flash=mat('#ffffff',.22,0,.55)

# A short blown-glass flask. The scroll is visible through both sides.
B=prop('Bottle',-2.01)
jade=glass('#00ae5c',.58)
edge=glass('#00845b',.83)
mint=glass('#42ee9c',.71)
flask=turn('Sea glass',[(.136,0),(.171,.012),(.187,.037),(.204,.108),(.205,.181),(.186,.25),(.146,.3),(.078,.331),(.071,.35),(.071,.393)],
     [jade,edge,mint],B,16,bands={0:1,1:1,2:2,7:1,8:1})
turn('Rolled lip',[(.073,.357),(.086,.363),(.087,.392),(.079,.4),(.06,.4)],
     [edge,mint],B,14,bands={2:1,3:1})
turn('Cork',[(.057,.368),(.062,.4),(.066,.436),(.057,.444)],[wood,pine],B,12,bands={2:1,-1:1})
turn('Neck cord',[(.073,.332),(.081,.338),(.08,.353),(.074,.357)],pine,B,12)
turn('Glass base',[(.167,.01),(.175,.03445)],jade,B,14)
rollA=Vector((-.089,-.027,.064)); rollB=Vector((.078,-.027,.253))
def letter(t): return rollA.lerp(rollB,t)
stroke('Letter',[rollA,letter(.04),letter(.96),rollB],[.045,.052,.052,.045],paper,B,10)
stroke('Letter seal',[letter(.418),letter(.57)],.054,thread,B,10)
stroke('Paper edge',[letter(.955),letter(.97)],.053,wood,B,10)
def on_front(obj,x,z):
    hit,point,normal,idx=obj.ray_cast((x,-2,z),(0,1,0))
    assert hit
    return point
def glint(name,obj,pts,widths,p):
    stroke(name,[on_front(obj,x,z) for x,z in pts],widths,flash,p,6)
glint('Window gleam',flask,[(-.134,.228),(-.122,.258),(-.095,.289),(-.079,.303)],[.004,.015,.014,.003],B)
ball('Glass glint',on_front(flask,-.143,.193),(.011,.01,.014),flash,B,seg=6)
glint('Glass glint',flask,[(.138,.058),(.151,.085),(.156,.13)],[.002,.008,.002],B)
F=pivot('BottleFlag',(0,0,.434),B)
stroke('Flagstaff',[(0,0,.435),(0,0,.587)],.0085,oak,F,8)
ball('Finial',(0,0,.587),.013,honey,F,seg=7)
# A gently rippled pennant with a black casserole on each face.
flag=[(.004,0,.454),(.065,-.013,.462),(.159,-.013,.455),(.224,.021,.462),(.197,.007,.521),(.225,.021,.578),(.159,-.013,.575),(.065,-.013,.58),(.004,0,.583)]
mesh('Saffron pennant',flag,[(0,1,7,8),(1,2,6,7),(2,3,4,5,6)],C.yellow,parent=F,thick=.003)
for y in [-.015,-.011]:
    cutout('Pot mark',[(.078,.517),(.068,.517),(.065,.529),(.079,.529),(.079,.532),(.146,.532),(.146,.529),(.158,.529),(.157,.517),(.146,.517),(.142,.502),(.134,.494),(.09,.494),(.082,.502)],y,ink,F,.00165)
    cutout('Lid mark',[(.076,.538),(.086,.545),(.104,.548),(.103,.556),(.122,.556),(.121,.548),(.139,.545),(.149,.538)],y,ink,F,.00165)

# Red folded bait packet
P=prop('RedPack',-1.47)
red='#ef2539'; fold='#af1431'; redlight='#ff5040'
def packet(w,d,z):
    return [(-w,0,z),(-w*.84,-d*.8,z),(-w*.69,-d,z),(w*.69,-d,z),(w*.84,-d*.8,z),(w,0,z),(w*.81,d*.8,z),(0,d,z),(-w*.81,d*.8,z)]
mouth=packet(.111,.035,.217)
mouth=[(x,y,z+dz) for (x,y,z),dz in zip(mouth,[.016,0,-.008,-.018,.004,.012,.004,.008,.003])]
crease=[(x*.986,y*1.09,z-.017) for x,y,z in mouth]
lip=[(x*1.008,y*1.064,z-.008) for x,y,z in mouth]
inside=[(x*.968,y*.877,z-.002) for x,y,z in mouth]
loft('Parcel',[packet(.096,.038,0),packet(.101,.042,.011),packet(.1035,.04445,.026),
     packet(.11,.051,.066),packet(.102,.043,.165),crease,lip,mouth,inside,packet(.091,.027,.2045)],
     [red,fold,redlight,C.yellow],P,False,bands={0:1,1:3,4:2,5:1,6:2,7:2,8:1,-1:1})
# Decal follows the broad front of the packet
def sail(pts):
    v=[(x+.025,-.05124+(.0808 if z>.066 else -.1636)*(z-.066),z) for x,z in pts]
    mesh('White sail',v,[tuple(range(len(v)))],C.white,parent=P,thick=.0008)
sail([(-.053,.065),(.042,.065),(.023,.046),(-.034,.046)])
sail([(-.052,.07),(-.021,.107),(.000,.151),(.000,.07)])
sail([(.007,.07),(.007,.14),(.029,.115),(.044,.078)])
rng=random.Random(33)
for k in range(12):
    x=-.069+.028*(k%6)+rng.uniform(-.005,.005)
    y=-.012+.024*(k//6)
    z=.215+.012*cos(x*27)+rng.uniform(-.003,.008)
    block('Bait crumb',(x,y,z),(.028,.024,.034),[C.orange,pine,'#fc9443',paper][k%4],P,tuple(rng.uniform(-38,38) for i in range(3)),.005 if k%2 else 0)
for x,y,s in [(.078,-.071,.018),(.103,-.079,.01),(.086,-.089,.012),(.117,-.056,.015)]:
    block('Spilled bait',(x,y,s*.5),(s*1.23,s,s),pine if x>.1 else C.orange,P,(0,0,x*2000),.003)

# Rolled parchment, with the rolled edge drawn by a single continuous spiral.
R=prop('Recipe',-1.096)
def along(name,xr,y,z,c,p,n=12):
    return loft(name,[[(x,y+r*cos(2*pi*i/n),z+r*sin(2*pi*i/n)) for i in range(n)] for x,r in xr],c,p)
along('Vellum',[(-.15,.05),(-.141,.061),(-.119,.061),(-.037,.053),(.038,.053),(.119,.061),(.141,.061),(.15,.05)],0,.061,paper,R,14)
for s in [1,-1]:
    stroke('Gilded edge',[(s*.118,0,.061),(s*.126,0,.061)],.0629,'#eb9f41',R,14)
    u=[i*.63 for i in range(18)]
    v=[(s*.15011,(.044-a*.0037+d)*cos(a),.061+(.044-a*.0037+d)*sin(a)) for a in u for d in [-.004,.004]]
    mesh('Rolled edge',v,[(i,i+1,i+3,i+2) for i in range(0,len(v)-2,2)],wood,parent=R,thick=.00064)
along('Red ribbon',[(-.028,.053),(-.023,.06),(.023,.06),(.028,.053)],0,.061,thread,R)
for s in [1,-1]:
    stroke('Bow',[(0,-.034,.111),(s*.034,-.03,.144),(s*.059,-.021,.152),(s*.071,-.02,.137),(s*.056,-.025,.121),(s*.025,-.032,.115),(0,-.034,.111)],.009,scarlet,R,6)
    stroke('Tie',[(0,-.039,.115),(s*.033,-.054,.098),(s*.044,-.059,.074),(s*.064,-.065,.059)],[.009,.009,.008,.004],thread,R,5)
ball('Bow knot',(0,-.04,.119),.019,thread,R,seg=7)


# Oval gold casserole, recessed ring, cast loop handles and rear hinge
G=prop('GoldPot',-.352)
pot=turn('Stockpot',[(.236,0),(.252,.008),(.275,.032),(.317,.094),(.347,.207),(.352,.283),(.343,.304),(.321,.304),(.309,.21),(.272,.099),(.23,.049)],
     [honey,brass,lemon],G,20,.716,bands={0:1,1:2,5:1,6:2,7:1,8:1,9:1,-1:1})
turn('Rolled gold rim',[(.347,.274),(.367,.282),(.37,.3),(.362,.315),(.32,.315),(.313,.298)],
    [lemon,honey,brass],G,20,.716,bands={0:2,1:1,4:2,-1:2})
turn('Polished band',[(.337,.164),(.348,.179),(.351,.196),(.345,.199)],lemon,G,20,.716)
for s in [-1,1]:
    stroke('Cast handle',[(s*x,y,z) for x,y,z in [(.311,-.107,.225),(.376,-.119,.243),(.416,-.09,.267),(.42624,0,.272),(.416,.09,.267),(.376,.119,.243),(.311,.107,.225)]],.024,honey,G,8)
    for y in [-.11,.11]:
        ball('Rivet',(s*.32,y,.226),(.025,.029,.03),brass,G,seg=6)
stroke('Hinge',[(-.083,.259,.31),(.083,.259,.31)],.026,brass,G,10)
L=pivot('GoldLid',(0,.259,.315),G)
turn('Domed lid',[(.055,.578),(.162,.555),(.242,.511),(.298,.428),(.319,.317),(.354,.317),(.364,.329),(.35,.345),(.336,.35),(.315,.441),(.258,.525),(.166,.578),(.08,.598),(.04,.601)],
    [honey,lemon,brass],L,24,.716,bands={0:2,1:0,2:0,3:2,4:1,5:2,6:1,7:1,11:1})
turn('Knob pedestal',[(.071,.594),(.074,.608),(.038,.62),(.037,.642)],lemon,L,12)
turn('Cherry knob',[(.043,.626),(.073,.64),(.071,.668),(.048,.679)],mat('#9c2e21',.3),L,12,.83)
L.rotation_euler.x=radians(-74)
turn('Salt crust',[(.31,.3),(.305,.329),(.272,.367),(.196,.398),(.107,.425),(.05,.432)],snow,G,16,.698,(-.006,0,0))
# A dorsally shaded fish tapering into a broad fork.
finBlue=mat('#12649d',.36)
aqua=mat('#0abcbd',.29)
fish=stroke('Fish',[(.028,-.051,.345),(.074,-.054,.386),(.102,-.055,.434),(.107,-.055,.45)],
            [.08,.069,.044,.029],finBlue,G,10)
paint(fish,[aqua,C.fishsilver],[1 if f.normal.x>.12 else 2 if f.normal.x<-.76 else 0 for f in fish.data.polygons])
def fluke(points,widths):
    levels=[]
    for i,((x,z),w) in enumerate(zip(points,widths)):
        v=Vector(points[min(i+1,len(points)-1)])-Vector(points[max(0,i-1)])
        u=Vector((-v.y,v.x)).normalized()
        levels.append([(x+u.x*w*cos(j*pi/3),-.055+.52*w*sin(j*pi/3),z+u.y*w*cos(j*pi/3)) for j in range(6)])
    loft('Tail fluke',levels,[aqua,finBlue],G,bands={0:1})
fluke([(.107,.427),(.081,.46),(.036,.507),(-.052,.551)],[.025,.051,.038,.003])
fluke([(.107,.427),(.143,.453),(.189,.479),(.232,.478)],[.025,.047,.038,.004])
glint('Gold gleam',pot,[(-.195,.075),(-.213,.095),(-.222,.122),(-.231,.157)],[.002,.011,.012,.003],G)

# Wooden salt mallet, resting across the two ends of its barrel.
H=prop('Hammer',.413)
along('Mallet head',[(-.107,.052),(-.1,.066),(-.08,.066),(0,.06),(.08,.066),(.1,.066),(.107,.052)],.104,.066,wood,H,12)
for s in [-1,1]:
    along('Head binding',[(s*.062,.066),(s*.067,.07),(s*.085,.07),(s*.088,.066)],.104,.066,oak,H,12)
    along('End grain',[(s*.105,.049),(s*.108,.047)],.104,.066,pine,H,12)
stroke('Haft',[(0,.093,.066),(0,.011,.056),(0,-.089,.043),(0,-.155,.034),(0,-.171,.032)],[.029,.021,.019,.032,.027],pine,H,10)
stroke('Grip',[(0,-.07,.045),(0,-.084,.044),(0,-.141,.037),(0,-.15,.035)],[.021,.025,.033,.031],oak,H,10)
stroke('Lanyard band',[(0,-.13,.039),(0,-.143,.037)],.034,scarlet,H,10)
block('Wedge',(0,.107,.126),(.029,.039,.012),oak,H,b=.004)
H.rotation_euler=(radians(1.44),0,radians(-77))

# A broad wind-swept cone of crystals. Keep the profile noisy but the
# individual planes large enough to catch light at game scale.
S=prop('SaltPile',1.43)
N=18
levels=[]
for j,(w,h,x) in enumerate([(.693,0,0),(.641,.087,0),(.53,.231,.01),(.385,.413,-.004),(.247,.604,-.038),(.132,.742,-.084),(.06,.79292,-.105)]):
    level=[]
    for i in range(N):
        a=(i+.25*(j%2))*2*pi/N
        r=w*(1+.056*sin(5*a+.9*j)+rng.uniform(-.044,.044))
        z=h+(rng.uniform(-.025,.025) if 0<j<6 else rng.uniform(-.006,.008) if j else 0)
        level.append((min(.7,max(-.7,x+r*cos(a))),.785*r*sin(a),z))
    levels.append(level)
pile=loft('Sea salt',levels,[snow,ice],S,False)
for f in pile.data.polygons:
    if f.normal.z<.43 or (f.index%9==1 and f.normal.z<.62): f.material_index=1
for x,y,s,angle in [(-.503,-.317,.157,-24),(-.59,-.273,.099,16),(-.406,-.398,.081,20),(.317,-.434,.152,-20),(.43,-.39,.093,4),(.545,.201,.17,34),(.404,.346,.113,5),(-.346,.392,.127,34),(-.434,.35,.086,12)]:
    block('Rock salt',(x,y,s*.45),(s,s*.91,s*.9),ice if s<.11 else snow,S,(0,0,angle),s*.21)
# Star-like white highlights inset into the sloping surface
def sparkle(x,y,z,size,a):
    u=Vector((cos(a),sin(a),0))
    v=Vector((-.6*sin(a),.6*cos(a),.8))
    p=Vector((x,y,z))
    norm=u.cross(v)
    hit,point,no,idx=pile.ray_cast(p+norm,-norm)
    assert hit
    p=point+norm*.013
    points=[tuple(p+size*(u*dx+v*dz)) for dx,dz in [(0,1),(.21,.2),(.75,0),(.21,-.2),(0,-1),(-.21,-.2),(-.75,0),(-.21,.2)]]
    o=mesh('Sparkle',points+[tuple(p+norm*.035),tuple(p-norm*.067)],[(i,(i+1)%8,8) for i in range(8)]+[(i,9,(i+1)%8) for i in range(8)],flash,parent=S)
    paint(o,[mat('#46c6fa',.36,0,.15)],[int(i in [2,3,6,7] or i>7) for i in range(16)])
sparkle(-.255,-.177,.572,.087,-.58)
sparkle(.206,-.306,.349,.075,.49)
sparkle(-.156,-.423,.22,.054,-.22)
sparkle(.17,.287,.425,.082,2.66)
sparkle(-.364,.215,.374,.068,3.94)
# The rake is planted handle-first.
up=Vector((.465,.06,.883)).normalized()
cross=Vector((up.z,0,-up.x)).normalized()
forward=Vector((0,-1,0))
c=Vector((.428,.067,1.143))
def rake(x,h=0,d=0):
    return c+cross*x+up*h+forward*d
stroke('Rake handle',[rake(0,-.882),rake(0,-.104),rake(0,0)],[.029,.037,.04],wood,S,10)
stroke('Socket',[rake(0,-.13),rake(0,-.064),rake(0,-.01)],[.04,.045,.053],oak,S,10)
for h in [-.128,-.096]:
    stroke('Twine',[rake(0,h),rake(0,h+.022)],.045,pine,S,10)
block('Rake crossbar',c,(.569,.092,.091),wood,S,(0,27.77,0),.014)
for i in range(-3,4):
    x=i*.08
    stroke('Tooth',[rake(x,0,0),rake(x,-.053,.096),rake(x,-.121,.167)],[.029,.025,.014],pine,S,6,normal=cross,smooth=False)

# Salvaged chrome toaster
T=prop('Toaster',2.515)
silver=mat('#ccddea',.24,.64)
silverlit=mat('#f4fbff',.2,.46)
steel=mat('#8295aa',.27,.57)
dark=mat('#303349',.37,.28)
def rect(w,d,r,z,x=0,y=0,k=3):
    pts=[]
    for j,(sx,sy) in enumerate([(1,1),(-1,1),(-1,-1),(1,-1)]):
        for i in range(k+1):
            a=(j+i/k)*pi/2
            pts.append((x+sx*(w-r)+r*cos(a),y+sy*(d-r)+r*sin(a),z))
    return pts
for x in [-.146,.146]:
    block('Rubber foot',(x,0,.02),(.069,.19,.04),dark,T,b=.01)
loft('Plinth',[rect(.193,.125,.036,.024),rect(.21,.139,.044,.035),rect(.209,.139,.044,.054),rect(.2,.13,.04,.061)],[dark,steel],T,bands={2:1})
loft('Chrome shell',[rect(w,d,r,z) for w,d,r,z in [(.197,.125,.04,.05),(.211,.139,.045,.067),(.211,.139,.045,.201),(.206,.135,.045,.236),(.189,.124,.042,.265),(.162,.11,.034,.281),(.146,.1,.027,.285)]],
     [silver,silverlit,steel],T,bands={0:2,3:1,5:1,-1:2})
for y in [-.051,.051]:
    loft('Slot',[rect(.139,.037,.022,.284,0,y,2),rect(.135,.034,.019,.291,0,y,2),rect(.129,.028,.016,.291,0,y,2)],
         [silverlit,dark],T,bands={-1:1})
A=pivot('Toast',(0,0,.281),T)
bread=[(-.102,-.155),(.102,-.155),(.102,-.063),(.12,-.052),(.123,-.027),(.108,-.01),(.07,.003),(0,.009),(-.07,.003),(-.108,-.01),(-.123,-.027),(-.12,-.052),(-.102,-.063)]
for y,z in [(-.051,.377),(.051,.421)]:
    def slice_layer(t,s):
        return [(x*s,y+t,z+(h+.076)*s-.076) for x,h in bread]
    loft('Toast slice',[slice_layer(-.021,.84),slice_layer(-.02,.949),slice_layer(-.014,1),slice_layer(.014,1),slice_layer(.02,.949),slice_layer(.021,.84)],
         [paper,'#e47b23',pine],A,False,bands={0:2,1:1,2:1,3:1,4:2})
block('Lever track',(.21,0,.152),(.008,.026,.149),dark,T,b=.004)
V=pivot('Lever',(.212,0,.195),T)
block('Lever stem',(.229,0,.195),(.049,.02,.016),steel,V,b=.004)
box('Lever button',(.255,0,.195),(.057,.092,.041),scarlet,V,bevel=.017)
# Front timer
for name,y,r,col in [('Bezel',-.143,.049,dark),('Dial',-.155,.04,silverlit)]:
    stroke(name,[(.066,y+.007,.137),(.066,y-.009,.137)],r,col,T,14)
block('Tick',(.076,-.165,.153),(.009,.004,.029),thread,T,(0,31,0))
for x in [-.028,-.054,-.08]:
    block('Vent',(x,-.139,.109),(.011,.003,.055),dark,T,b=.001)
# Worn enamel and brass showing through at the lower corner
for a in [-90,-45,0,45,90]:
    ang=radians(a)
    block('Timer mark',(.066+.059*sin(ang),-.139,.137+.059*cos(ang)),(.006,.003,.011),steel,T,(0,a,0))
oxide='#aa5936'
cutout('Patina',[(.132,.068),(.155,.068),(.163,.079),(.161,.095),(.151,.094),(.146,.083),(.139,.084)],-.1391,oxide,T,.001)
cutout('Patina',[(.13,.09),(.136,.098),(.128,.104),(.124,.096)],-.1391,wood,T,.001)
# Wet kelp, draped over the curved shoulder
def kelp(pts,widths,col,axis):
    rings=[]
    for i,v in enumerate(pts):
        p=Vector(v)
        t=(Vector(pts[min(i+1,len(pts)-1)])-Vector(pts[max(0,i-1)])).normalized()
        u=Vector(axis)
        w=t.cross(u).normalized()
        u=w.cross(t)
        rings.append([tuple(p+u*widths[i]),tuple(p+.008*w),tuple(p-u*widths[i]),tuple(p-.008*w)])
    loft('Kelp',rings,col,T)
kelp([(-.168,.031,.28),(-.168,-.066,.287),(-.147,-.123,.264),(-.14,-.147,.223),(-.165,-.154,.178),(-.167,-.151,.142),(-.141,-.151,.107),(-.132,-.148,.077)],[.006,.026,.022,.03,.024,.023,.014,.002],'#50b435',(1,0,0))
kelp([(-.154,-.111,.266),(-.113,-.126,.26),(-.083,-.144,.224),(-.089,-.151,.19),(-.07,-.153,.162)],[.008,.022,.019,.015,.002],'#93d73b',(1,0,0))
kelp([(-.158,-.062,.285),(-.199,-.065,.261),(-.216,-.054,.226),(-.221,-.029,.183),(-.223,-.045,.14),(-.219,-.052,.101)],[.011,.023,.029,.023,.017,.002],'#228e55',(0,1,0))

# The quoted lengths include the projecting handles, crumbs and lever.
# Keep the pivot scales unitary so rotations and vertical travel stay in metres.
def fit(p,axis,length):
    bpy.context.view_layer.update()
    g=bpy.context.evaluated_depsgraph_get()
    geo=[o.evaluated_get(g) for o in p.children_recursive if o.type=='MESH']
    extent=[(o.matrix_world@v.co)[axis] for o in geo for v in o.data.vertices]
    scale=length/(max(extent)-min(extent))
    for o in p.children_recursive:
        o.location*=scale
        o.matrix_parent_inverse.translation*=scale
        if o.type=='MESH':
            o.data.transform(Matrix.Scale(scale,4))
            for m in o.modifiers:
                if m.type=='BEVEL': m.width*=scale
                if m.type=='SOLIDIFY': m.thickness*=scale
fit(P,2,.25)
fit(R,0,.30)
fit(G,0,.90)
fit(H,0,.35)
fit(T,0,.45)
for p,x in row:
    # Seat the exact mesh on the floor, including the mallet bindings.
    bpy.context.view_layer.update()
    g=bpy.context.evaluated_depsgraph_get()
    geo=[o.evaluated_get(g) for o in p.children_recursive if o.type=='MESH']
    foot=min((o.matrix_world@v.co).z for o in geo for v in o.data.vertices)
    for o in p.children:
        o.location.z-=foot
    p.location=(x,-.76*x,0)
bpy.context.view_layer.update()
done('finds', limit=9000)
