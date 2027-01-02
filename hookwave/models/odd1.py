from kit import *
from math import sin, cos, pi, radians
from mathutils import Euler

start()
# Rebase parts built in local coordinates so the animation axes are neutral.
def joint_origin(joint,position):
    bpy.context.view_layer.update()
    poses=[(child,child.matrix_world.copy()) for child in joint.children]
    joint.rotation_euler=(0,0,0)
    joint.location=position
    bpy.context.view_layer.update()
    for child,pose in poses:
        child.matrix_parent_inverse.identity()
        child.matrix_world=pose
    bpy.context.view_layer.update()

# Cross sections are ordered from the soles towards the crown.
def skinmesh(name,rows,col,p,bands=None,caps=True):
    m,n=len(rows),len(rows[0])
    fs=[(i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j)
        for i in range(m-1) for j in range(n)]
    if caps:fs += [tuple(range(n))[::-1],tuple(range(n*(m-1),n*m))]
    o=mesh(name,sum(rows,[]),fs,col,parent=p,smooth=True)
    if bands:
        for i,c in bands.items():
            o.data.materials.append(mat(c))
            for f in o.data.polygons[i*n:(i+1)*n]:f.material_index=len(o.data.materials)-1
    if caps:
        for f in o.data.polygons[-2:]:f.use_smooth=False
    return o

def angles(n):return [2*pi*i/n for i in range(n)]
def oval(name,rs,col,p,n=12,bands=None,power=1):
    def shape(t):return math.copysign(abs(t)**power,t)
    return skinmesh(name,[[(x+a*shape(sin(t)),y-b*shape(cos(t)),z) for t in angles(n)]
                         for z,a,b,x,y in rs],col,p,bands)

def peb(name,xyz,r,col,p,n=8,h=5,rot=(0,0,0)):
    a,b,c=r
    M=Euler(tuple(map(radians,rot))).to_matrix()
    v=[(0,0,-c)]
    for i in range(1,h):
        z=-cos(pi*i/h); w=sin(pi*i/h)
        v.extend([(a*w*sin(t),-b*w*cos(t),c*z) for t in angles(n)])
    v.append((0,0,c))
    f=[]
    for i in range(n):
        j=(i+1)%n
        f.extend([(0,j+1,i+1),(-1+len(v),i+len(v)-1-n,j+len(v)-1-n)])
        for k in range(h-2):
            u=k*n+1
            f.append((u+i,u+j,u+j+n,u+i+n))
    return mesh(name,[M@Vector(pt)+Vector(xyz) for pt in v],f,col,parent=p,smooth=True)

def sweep(name,spine,col,p,n=8,bands=None,side=(1,0,0)):
    pts=[Vector(l[:3]) for l in spine]
    rows=[]
    for i,pt in enumerate(pts):
        d=(pts[min(i+1,len(pts)-1)]-pts[max(0,i-1)]).normalized()
        v=d.cross(Vector(side)).normalized()
        u=v.cross(d)
        r=spine[i][3]; s=spine[i][-1]
        rows.append([pt+u*(cos(t)*r)+v*(sin(t)*s) for t in angles(n)])
    return skinmesh(name,rows,col,p,bands)

def panel(name,outline,col,p,depth=.008):
    v=list(outline); n=len(v)
    v += [(x,y+depth,z) for x,y,z in outline]
    fs=[tuple(range(n)),tuple(range(n,2*n))[::-1]]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    return mesh(name,v,fs,col,parent=p)

def coin(name,x,y,z,r,col,p,depth=.013,n=8):
    return tube(name,(x,y,z),(x,y-depth,z),r,r*.90,col,p,seg=n)

def hat(p,blue,trim,peak,captain):
    # tilted fabric crown, a contrasting hatband, and a crescent bill
    oval('Crown',[(.103,.201,.195,0,0),(.148,.217,.205,0,-.004),
        *(([(.185,.252,.229,-.008,-.008),(.224,.255,.231,-.017,-.019),
        (.253,.222,.211,-.025,-.028),(.265,.154,.155,-.029,-.03)]) if captain else
        [(.174,.234,.222,0,-.01),(.218,.212,.205,.006,-.003),
        (.244,.163,.164,.01,0),(.26,.084,.091,.01,0)])],blue,p,14)
    oval('Hatband',[(.1,.205,.196,0,0),(.114,.221,.219,0,-.007),
        (.137,.224,.222,0,-.008),(.152,.227,.222,0,-.006)],peak,p,14,{1:trim})
    rows=[]
    for a,b,z in [(.212,.185,.104),(.231,.318,.093),(.231,.317,.111),(.214,.187,.121)]:
        rows.append([(a*sin(t),-b*cos(t)-.01,z+.011*(1-cos(t))) for t in [k*pi/12 for k in range(-6,7)]])
    v=sum(rows,[])
    f=[(j*13+i,j*13+i+1,(j+1)%4*13+i+1,(j+1)%4*13+i) for i in range(12) for j in range(4)]
    f += [(0,13,26,39),(12,25,38,51)]
    mesh('Sun visor',v,f,peak,parent=p,smooth=True)
    if captain:
        coin('Cockade',0,-.24,.199,.058,peak,p,.015,10)
        coin('Anchor eye',0,-.255,.23,.012,trim,p,.006)
        panel('Anchor',[(x,-.26,z+.197) for x,z in [
            (-.006,.03),(.006,.03),(.006,.014),(.025,.014),(.025,.005),(.006,.005),
            (.006,-.024),(.023,-.016),(.018,-.01),(.041,-.006),(.034,-.024),(.03,-.022),
            (0,-.041),(-.03,-.022),(-.034,-.024),(-.041,-.006),(-.018,-.01),(-.023,-.016),
            (-.006,-.024),(-.006,.005),(-.025,.005),(-.025,.014),(-.006,.014)]],trim,p,.005)
    else:
        letter('Postal badge',(0,-.235,.186),.125,.072,(-12,0,0),p,True)

def boot(p,x,y,tilt,runner=False):
    col,sole=('#e94434',C.white) if runner else ('#55322c','#302436')
    w=.084 if runner else .108
    o=oval('Trainer' if runner else 'Sea boot',[(0,w*.89,.155,0,-.044),
        (.03,w,.163,0,-.044),(.047,w,.162,0,-.044),(.089,w*.97,.15,0,-.04),
        (.118,w*.82,.11,0,-.007),(.158,w*.81,.087,0,.008)],col,p,10,{0:sole,1:sole},.76)
    if runner:
        for z,dy in [(.103,-.145),(.116,-.117)]:
            box('Lace',(0,dy,z),(.094,.016,.013),sole,o,rot=(32,0,0),bevel=0)
    o.location=(x,y,0);o.rotation_euler.z=radians(tilt)
    return o

navy='#192c56'; lapel='#344f85'; ink='#17203c'; gold='#ffbd32'
ivory='#fff6dc'; snow='#fff9ed'; silver='#d1dcec'; sc='#f39a64'; blush='#ed714e'
sam=pivot('Sam',(0,0,0))
for s in [-1,1]:
    boot(sam,s*.181,-.008,s*13)
    oval('Boot top',[(.118,.091,.099,s*.18,0),(.212,.103,.102,s*.176,0),
        (.229,.112,.112,s*.175,0),(.257,.112,.112,s*.175,0)],'#55322c',sam,10,{2:'#804130'})
    oval('Trousers',[(.234,.094,.096,s*.175,0),(.29,.125,.121,s*.17,0),
        (.38,.13,.128,s*.165,.005),(.61,.155,.154,s*.147,.017),
        (.707,.14,.142,s*.14,.017)],'#344163',sam,10)
oval('Peacoat',[(.518,.314,.239,0,0),(.544,.36,.27,0,-.006),
    (.675,.378,.302,0,-.019),(.814,.371,.314,0,-.024),
    (1.05,.341,.269,0,-.011),(1.201,.354,.225,0,0),
    (1.268,.294,.191,0,0),(1.283,.178,.143,0,0)],navy,sam,16,power=.91)
# broad notched lapels
for s in [-1,1]:
    panel('Revers',[(s*x,y,z) for x,y,z in [(.025,-.321,.946),(.212,-.234,1.11),
        (.167,-.241,1.14),(.259,-.194,1.211),(.149,-.182,1.286),
        (.05,-.265,1.168)]],lapel,sam,.023)
    for y,z in [(-.274,.957),(-.302,.805),(-.287,.655)]:
        coin('Brass button',s*.149,y,z,.033,gold,sam,.031,10)
    peb('Shoulder board',(s*.351,-.031,1.242),(.137,.164,.061),gold,sam,10,6,(0,s*18,0))
peb('Kerchief',(0,-.2,1.208),(.191,.09,.081),'#d63235',sam)
panel('Scarf tip',[(-.082,-.276,1.176),(.083,-.276,1.176),(.008,-.327,1.018)],'#e94132',sam,.027)
peb('Neck',(0,-.051,1.294),(.156,.15,.15),sc,sam)

hs=pivot('Head_Sam',(0,0,0),sam)
peb('White hair',(0,.039,-.012),(.236,.205,.205),silver,hs,12,7)
peb('Weathered face',(0,-.037,-.012),(.221,.203,.215),sc,hs,16,10)
for s in [-1,1]:
    peb('Ear',(s*.217,-.039,-.028),(.051,.042,.068),sc,hs)
    peb('Whisker',(s*.185,-.118,-.082),(.055,.066,.122),snow,hs,8,5,(0,-s*18,0))
oval('Broad white beard',[(-.281,.057,.066,0,-.106),(-.254,.137,.127,0,-.096),
    (-.2,.185,.158,0,-.078),(-.122,.211,.181,0,-.058),
    (-.079,.2,.167,0,-.062)],snow,hs,14)
for s in [-1,0,1]:
    peb('Beard curl',(.092*s,-.159,-.215+.021*abs(s)),(.083,.069,.08),snow,hs,8,4)
peb('Swollen cheek',(.163,-.195,-.103),(.125,.122,.12),'#ff7057',hs,12,8)
peb('Nose',(-.013,-.237,-.037),(.063,.065,.053),blush,hs,10,6)
for s in [-1,1]:
    sweep('Worried brow',[(s*.022,-.239,.081,.009),(s*.054,-.239,.078,.022),
        (s*.12,-.211,.061,.022),(s*.158,-.18,.046,.004)],snow,hs,6,side=(0,0,1))
    sweep('Wince',[(s*.127,-.207,.021,.007),(s*.084,-.235,.024,.014),
        (s*.046,-.242,.004,.011),(s*.123,-.222,-.006,.008)],'#411e25',hs,5,side=(0,1,0))
# clenched teeth under a drooping moustache
def grin(name,outline,y,col):
    panel(name,[(x,y+.98*x*x,z) for x,z in outline],col,hs,.033)
grin('Grimace',[(-.137,-.146),(-.118,-.105),(-.043,-.093),(.055,-.11),
    (.078,-.165),(.061,-.182),(-.026,-.154),(-.119,-.168)],-.252,'#52202b')
grin('Gritted teeth',[(-.128,-.142),(-.1,-.113),(-.02,-.104),(.042,-.118),
    (.062,-.162),(-.027,-.141),(-.118,-.155)],-.258,ivory)
grin('Bite',[(-.121,-.137),(-.027,-.123),(.055,-.144),(.054,-.149),(-.027,-.129)],-.262,'#99564a')
for s in [-1,1]:
    sweep('Moustache',[(-.016,-.257,-.069,.02),(-.016+s*.05,-.264,-.078,.036),
        (-.016+s*.099,-.249,-.091,.03),(-.016+s*.152,-.218,-.127,.006)],
        snow,hs,8,side=(0,0,1))
hat(hs,navy,gold,ink,True)
hs.location=(0,-.103,1.45483)
hs.rotation_euler=(radians(-4),radians(5),radians(-5))
ar=pivot('ArmR_Sam',(-.328,0,1.149),sam)
sweep('Right sleeve',[(-.312,0,1.208,.065),(-.37,0,1.16,.108),
    (-.435,-.013,1.03,.119),(-.47,-.049,.903,.105),
    (-.474,-.126,.81,.096),(-.47,-.141,.788,.096),
    (-.468,-.15,.771,.096),(-.465,-.167,.737,.096),(-.462,-.18,.71,.093)],navy,ar,10,{4:gold,6:gold})
peb('Fist',(-.457,-.212,.653),(.091,.092,.104),sc,ar,10,6)
peb('Thumb',(-.401,-.267,.68),(.042,.05,.067),sc,ar,7,4,(0,32,0))
al=pivot('ArmL_Sam',(.33,0,1.15),sam)
sweep('Raised sleeve',[(.31,0,1.206,.061),(.387,-.038,1.143,.112),
    (.454,-.11,1.039,.12),(.464,-.158,.989,.117),
    (.429,-.25,1.011,.12),(.375,-.305,1.108,.105),
    (.362,-.318,1.131,.104),(.353,-.326,1.147,.103),
    (.34,-.34,1.175,.102),(.327,-.352,1.202,.1)],navy,al,10,{5:gold,7:gold})
sweep('Palm',[(.328,-.346,1.174,.061),(.282,-.361,1.277,.076),
    (.229,-.382,1.332,.08,.056),(.214,-.392,1.361,.063,.043)],sc,al,9,side=(1,.3,.5))
for i in range(3):
    x=.145+.046*i
    sweep('Fingers',[(x+.057,-.412+i*.011,1.311,.026),(x+.012,-.428+i*.014,1.362,.028),
        (x,-.405+i*.016,1.415-i*.014,.023),(x,-.394+i*.016,1.429-i*.014,.012)],sc,al,6)
peb('Thumb',(.279,-.328,1.342),(.037,.046,.073),sc,al,8,5,(0,16,0))
joint_origin(hs,(0,-.069,1.295))
sam.location.x=-.7


blue='#1974cf'; darkblue='#214695'; sky='#309bef'; lc='#ffb278'
auburn='#8f3220'; curl='#b84220'; choc='#431f2c'
leather='#a34823'; tobacco='#d27730'; coffee='#673023'
lucy=pivot('Lucy',(0,0,0))
def letter(name,at,w,h,rotation,p,badge=False):
    m=Euler(tuple(map(radians,rotation))).to_matrix()
    def pt(x,y,z):return Vector(at)+m@Vector((x*w,y,z*h))
    col=gold if badge else snow
    thickness=.036 if badge else .009
    verts=[pt(x,y,z) for y in (0,thickness) for x,z in [(-.5,-.5),(.5,-.5),(.5,.5),(-.5,.5)]]
    verts.extend([pt(0,0,-.23),pt(0,0,-.09)])
    faces=[(0,1,8),(1,2,8),(0,8,3),(3,8,9),(9,8,2),(3,9,2),(7,6,5,4)]
    faces += [(i,i+4,(i+1)%4+4,(i+1)%4) for i in range(4)]
    obj=mesh(name,verts,faces,col,parent=p)
    obj.data.materials.append(mat(darkblue if badge else '#ba744d'))
    for i in (3,4):obj.data.polygons[i].material_index=1
    if not badge:
        tube('Wax seal',pt(0,.002,-.12),pt(0,-.005,-.12),h*.124,h*.118,C.red,p,seg=7)

# right leg reaching forward, left heel kicked high
sweep('Leading leg',[(-.137,-.129,.136,.051),(-.135,-.14,.253,.054),(-.131,-.144,.302,.066),
    (-.13,-.177,.398,.062),(-.115,-.168,.455,.073),
    (-.10,-.071,.637,.079)],lc,lucy,10)
oval('Sock',[(.108,.057,.061,-.137,-.128),(.218,.062,.064,-.135,-.138),
    (.246,.066,.068,-.134,-.141),(.268,.068,.068,-.133,-.143)],snow,lucy,9,{1:blue})
boot(lucy,-.137,-.132,-10,True)
# Keep the sock coaxial with the raised trainer.
foot=boot(lucy,0,0,0,True)
foot.rotation_euler=(radians(107),0,radians(-50))
axis=foot.rotation_euler.to_matrix()@Vector((0,0,-1))
ankle=Vector((.484,.29,.536))
foot.location=ankle+axis*.129
def shin(d,r):return (*(ankle-axis*d),r)
sweep('Kicking leg',[shin(0,.044),shin(.145,.054),shin(.201,.067),
    (.272,.092,.414,.066),(.233,.059,.408,.071),(.207,.033,.456,.076),(.124,.023,.646,.084)],lc,lucy,10)
sweep('Sock',[shin(-.015,.051),shin(.076,.061),shin(.103,.064),
    shin(.126,.066)],snow,lucy,9,{1:blue})
for s in [-1,1]:
    y=.03 if s>0 else -.13
    oval('Shorts',[(.536,.126,.132,s*(.166 if s>0 else .129),y),(.578,.122,.13,s*(.149 if s>0 else .122),y*.89),
        (.703,.113,.144,s*.099,y*.24),(.756,.098,.119,s*.084,-.004)],darkblue,lucy,10,{0:blue})
oval('High waist',[(.602,.193,.141,0,0),(.707,.213,.159,0,.006),
    (.799,.167,.129,0,-.014),(.842,.161,.122,0,-.024)],darkblue,lucy,12,{2:coffee})
oval('Blouse',[(.822,.153,.116,0,-.019),(.878,.171,.134,0,-.04),
    (.969,.155,.13,0,-.07),(1.091,.192,.156,0,-.111),
    (1.19,.214,.137,0,-.124),(1.227,.163,.112,0,-.133),
    (1.24,.091,.094,0,-.143)],sky,lucy,12)
sweep('Neck',[(0,-.139,1.185,.079),(0,-.18,1.34,.079)],lc,lucy)
for s in [-1,1]:
    panel('White collar',[(0,-.279,1.177),(.073*s,-.271,1.113),
        (.157*s,-.236,1.206),(.083*s,-.239,1.252)],snow,lucy,.017)
panel('Tie',[(-.013,-.284,1.169),(-.037,-.271,1.053),(-.002,-.257,1.023),
    (.033,-.269,1.057),(.013,-.284,1.169)],gold,lucy,.018)
peb('Tie knot',(0,-.28,1.179),(.038,.025,.035),gold,lucy,7,4)

hl=pivot('Head_Lucy',(0,0,0),lucy)
peb('Bob',(0,.048,-.018),(.241,.208,.205),auburn,hl,12,7)
oval('Face',[(-.202,.049,.071,0,-.082),(-.183,.114,.124,0,-.063),
    (-.131,.173,.164,0,-.048),(-.064,.194,.189,0,-.043),
    (.026,.19,.193,0,-.037),(.115,.178,.172,0,-.021),(.169,.139,.126,0,0)],lc,hl,16)
for s in [-1,1]:
    for i,(x,y,z,w) in enumerate([(.177,.09,-.12,.091),(.078,.158,-.134,.094),
        (.212,-.016,-.06,.082),(.182,-.121,.027,.065)]):
        peb('Curl',(s*x,y,z),(w,w,w*1.15),auburn if i<2 else curl,hl,8,5)
    peb('Ear',(s*.19,-.097,-.076),(.046,.042,.054),lc,hl,7,4)
    peb('Stud',(s*.207,-.124,-.111),(.019,.017,.019),gold,hl,6,4)
    # tilted big eyes with an upper lash line
    peb('Eye white',(s*.081,-.211,-.036),(.05,.025,.062),snow,hl,10,6,(0,0,s*25))
    peb('Iris',(s*.079-.009,-.234,-.04),(.029,.014,.043),choc,hl,8,6,(0,0,s*20))
    peb('Glint',(s*.079-.018,-.246,-.022),(.01,.006,.013),snow,hl,6,4)
    sweep('Lashes',[(s*.036,-.236,-.019,.004),(s*.06,-.23,.015,.007),
        (s*.096,-.217,.026,.01),(s*.124,-.201,.009,.009),
        (s*.148,-.187,.014,.002)],choc,hl,5,side=(0,0,1))
    sweep('Brow',[(s*.042,-.228,.045,.005),(s*.079,-.216,.064,.012),
        (s*.124,-.192,.048,.004)],auburn,hl,5,side=(0,0,1))
    peb('Rose',(s*.128,-.166,-.097),(.03,.018,.014),'#ff8165',hl,7,4,(0,0,s*40))
peb('Forelock',(-.118,-.166,.067),(.102,.054,.043),curl,hl,9,5,(0,-26,0))
peb('Fringe',(.13,-.16,.065),(.071,.055,.04),curl,hl,8,5,(0,31,0))
peb('Button nose',(0,-.225,-.079),(.027,.028,.021),'#fa9259',hl,7,4)
panel('Smile',[(x,y,z) for x,y,z in [(-.065,-.216,-.109),(0,-.226,-.12),
    (.065,-.216,-.107),(.035,-.215,-.154),(0,-.213,-.169),(-.035,-.215,-.155)]],choc,hl,.014)
panel('Tongue',[(-.032,-.218,-.151),(0,-.22,-.141),(.034,-.218,-.149),(0,-.216,-.164)],C.coral,hl)
hat(hl,blue,gold,darkblue,False)
hl.location=(0,-.237,1.391082)
hl.rotation_euler=(radians(-4),radians(-5),radians(-7))

a=pivot('ArmL_Lucy',(.192,-.119,1.143),lucy)
sweep('Puff sleeve',[(.15,-.103,1.198,.06),(.208,-.126,1.164,.102),
    (.257,-.158,1.06,.085),(.267,-.168,1.032,.085)],sky,a,9,{2:snow})
sweep('Bent arm',[(.247,-.144,1.077,.066),(.312,-.213,.966,.061),
    (.324,-.247,.957,.063),(.33,-.312,1.011,.065),
    (.32,-.455,1.178,.046)],lc,a,9)
peb('Fist',(.314,-.484,1.22),(.069,.068,.079),lc,a,9,6,(18,0,15))
for i in range(3):
    peb('Knuckle',(.306+.007*i,-.531,1.19+.033*i),(.051,.032,.026),lc,a,7,4,(0,-9,0))
peb('Thumb',(.264,-.525,1.239),(.033,.037,.055),lc,a,7,4,(-19,29,0))
a=pivot('ArmR_Lucy',(-.192,-.119,1.143),lucy)
sweep('Puff sleeve',[(-.148,-.11,1.187,.054),(-.206,-.066,1.17,.102),
    (-.255,.052,1.135,.084),(-.267,.084,1.127,.084)],sky,a,9,{2:snow})
sweep('Swinging arm',[(-.25,.054,1.137,.065),(-.33,.163,1.123,.061),
    (-.365,.189,1.102,.062),(-.543,.238,1.06,.042)],lc,a,9,side=(0,0,1))
peb('Hand',(-.587,.253,1.039),(.068,.063,.075),lc,a,8,5,(0,39,0))
peb('Thumb',(-.556,.209,.996),(.028,.031,.049),lc,a,6,4,(0,35,0))

sweep('Crossbody strap',[(-.228,-.272,.835,.036,.014),(-.119,-.206,.937,.036,.014),
    (.025,-.316,1.072,.036,.014),(.151,-.238,1.194,.036,.014),
    (.161,-.142,1.245,.036,.014),(.144,-.055,1.226,.036,.014),
    (.103,.018,1.157,.036,.014),(-.031,.057,1.012,.036,.014),(-.113,.094,.943,.036,.014),
    (-.281,-.104,.81,.036,.014)],coffee,lucy,6,side=(1,0,-.93))
bag=pivot('Bag',(0,0,0),lucy)
oval('Mailbag',[(-.17,.172,.086,0,0),(-.131,.213,.118,0,0),(.116,.222,.119,0,0),
    (.143,.219,.12,0,0)],leather,bag,10,{2:coffee},.48)
oval('Inside',[(.141,.204,.106,0,0),(.148,.204,.106,0,0)],coffee,bag,10,power=.48)
panel('Satchel flap',[(x,-.127,z) for x,z in [(-.206,.126),(.206,.126),
    (.2,-.004),(.156,-.054),(0,-.075),(-.158,-.054),(-.2,-.004)]],tobacco,bag,.049)
box('Tab',(0,-.147,-.018),(.074,.05,.196),coffee,bag,bevel=0)
box('Buckle',(0,-.168,-.046),(.096,.021,.069),gold,bag,bevel=0)
box('Clasp',(0,-.183,-.044),(.05,.013,.032),coffee,bag,bevel=0)
for i,(x,y,z,angle) in enumerate([(-.085,.055,.201,-23),(.056,.026,.202,16),
    (-.028,-.019,.161,-7),(.084,-.064,.138,21)]):
    letter('Post',(x,y,z),.21,.149,(0,angle,0),bag)
bag.location=(-.375,-.199,.758)
bag.rotation_euler=(radians(-7),radians(-14),radians(15))
letter('Air mail A',(-.523,.0,1.31),.209,.145,(9,-28,13),bag)
letter('Air mail B',(-.723,.115,1.524),.188,.125,(-15,21,-23),bag)
joint_origin(hl,(0,-.175,1.242))
joint_origin(bag,(-.218,-.192,.863))
lucy.location.x=.7

# Check the actual vertices rather than the corners of rotated bounding boxes.
bpy.context.view_layer.update()
for root,height in ((sam,1.74),(lucy,1.66)):
    levels=[(o.matrix_world@v.co).z for o in root.children_recursive
            if o.type=='MESH' for v in o.data.vertices]
    assert abs(min(levels))<.0001 and abs(max(levels)-height)<.0001
assert tris()<=9000
done('odd1', limit=9000)
