from kit import *
from math import pi, sin, cos, copysign

start()

# Sunlit colours shared by the four villagers.
ink='#301d2b'
hair='#392338'
shadow='#5a2030'
pearl='#fff8da'
skin=['#b9643d','#c46b44','#bf6339','#b66948']
flame='#f74c27'
mango='#ffb525'
jade='#079881'
sea='#095e6c'
denim='#293766'
grape='#913fbc'
cloud='#fff9ed'
silver='#d7d6e3'
straw='#f9bd44'
honey='#cb7735'
roots=['Dad','Mum','Kid','Gran']

def power(v,p):
    return copysign(abs(v)**p,v)

class Form:
    """A modelling frame in the current person's local coordinates."""
    def __init__(self, parent, at=(0,0,0), scale=1):
        self.parent=parent
        self.at=Vector(at)
        self.s=scale

    def pt(self,v):
        return self.at + Vector(v)*self.s

    def joint(self,name,v):
        return Form(pivot(name,self.pt(v),self.parent),self.at,self.s)

    def shape(self,name,c,v,f,soft=True):
        return mesh(name,[Vector(a)*self.s for a in v],f,c,self.at,self.parent,smooth=soft)

    def rings(self,name,c,rows,cap=True,close=False):
        n=len(rows[0])
        f=[]
        for j in range(len(rows)-1+close):
            for i in range(n):
                a=j*n+i
                b=j*n+(i+1)%n
                k=len(rows)*n
                f.append((a,b,(b+n)%k,(a+n)%k))
        if cap and not close:
            f += [tuple(reversed(range(n))),tuple(range(n*(len(rows)-1),n*len(rows)))]
        return self.shape(name,c,[v for row in rows for v in row],f)

    def form(self,name,c,levels,n=10,p=1,cap=True):
        # horizontal elliptical sections (height, half width, depth, x, y)
        rows=[]
        for level in levels:
            z,rx,ry,x,y=(*level,0,0)[:5]
            rows.append([(x+rx*power(sin(i*2*pi/n),p),y-ry*power(cos(i*2*pi/n),p),z) for i in range(n)])
        if isinstance(c,list):
            # A continuous cloth surface with contrasting colour bands.
            o=self.rings(name,c[0],rows,cap)
            for col in dict.fromkeys(c[1:]):
                if col!=c[0]: o.data.materials.append(mat(col))
            for j,poly in enumerate(o.data.polygons):
                band=min(j//n,len(c)-1)
                if j==n*len(c): band=0
                poly.material_index=o.data.materials.find(mat(c[band]).name)
            return o
        return self.rings(name,c,rows,cap)

    def orb(self,name,c,at,r,n=8,l=5,tilt=0,p=1):
        if isinstance(r,(float,int)): r=(r,r,r)
        x,y,z=at
        ca,sa=cos(tilt),sin(tilt)
        def V(a,b):
            X=r[0]*power(cos(a)*sin(b),p)
            Y=r[1]*power(cos(a)*cos(b),p)
            Z=r[2]*power(sin(a),p)
            return (x+ca*X+sa*Z, y-Y,z+ca*Z-sa*X)
        v=[V(-pi/2,0)]+[V((j/l-.5)*pi,2*pi*i/n) for j in range(1,l) for i in range(n)]+[V(pi/2,0)]
        f=[]
        for i in range(n):
            a=i+1
            b=(i+1)%n+1
            f.extend([(0,b,a),(len(v)-1,a+(l-2)*n,b+(l-2)*n)])
            for j in range(l-2):
                f.append((a,b,b+n,a+n))
                a+=n
                b+=n
        return self.shape(name,c,v,f)

    def line(self,name,c,points,n=7,cap=True,axis=None,flat=1,loop=False):
        # Smooth tapered limbs, folds, ropes and handles.
        pts=[Vector(q[:3]) for q in points]
        rows=[]
        for i,(pt,q) in enumerate(zip(pts,points)):
            tangent=(pts[(i+1)%len(pts) if loop else min(i+1,len(pts)-1)]-pts[i-1 if loop else max(i-1,0)]).normalized()
            if i==0:
                u=Vector(axis) if axis else tangent.orthogonal()
            v=tangent.cross(u).normalized()
            u=v.cross(tangent).normalized()
            rows.append([pt+q[3]*(u*cos(j*2*pi/n)+v*flat*sin(j*2*pi/n)) for j in range(n)])
        return self.rings(name,c,rows,cap,loop)


def person(i):
    at=((i-1.5)*.9,0,0)
    return Form(pivot(roots[i],at),at)

def face(b,i,z,y,s):
    neck=[1.257,1.181,.81,1.045][i]
    h=b.joint('Head_'+str(i+1),(0,y,neck))
    b.line('Neck',skin[i],[(0,0,neck-.117,.09*s),(0,y,neck+.079,.087*s)],10,False)
    h.at=b.pt((0,y,z))
    h.s=s
    c=skin[i]
    hc=silver if i==3 else hair
    shape=[(-.192,.063,.072,0,-.019),(-.165,.122,.117,0,-.014),(-.116,.174,.151,0,-.007),(-.055,.199,.173),( .019,.202,.175),(.100,.186,.164),(.153,.122,.108),(.175,.063,.052)]
    h.form('Cheeks',c,shape,16)
    for d in (-1,1):
        h.orb('Ear',c,(d*.198,-.001,-.044),(.047,.034,.059),7,4,d*.19)
    # Coloured strips follow the faceted cheek surface.
    def surface(x,z,depth):
        for a,b1 in zip(shape,shape[1:]):
            if a[0]<=z<=b1[0]:
                t=(z-a[0])/(b1[0]-a[0])
                rx,ry,xx,yy=[(1-t)*j+t*k for j,k in zip((*a,0,0)[1:5],(*b1,0,0)[1:5])]
                phi=math.asin(min(1,abs(x/rx)))
                r=pi/8
                return (x,yy-ry*cos(phi)*cos(.5*r)/cos(phi%r-.5*r)-depth,z)
    def patch(name,col,strip,depth=.004):
        v=[surface(x,z,depth) for x,a,b in strip for z in (a,b)]
        # The bevel closes inside the head, keeping the expression attached.
        n=len(v)
        border=list(range(0,n,2))+list(range(n-1,0,-2))
        f=[(k,k+1,k+3,k+2) for k in range(0,n-2,2)]
        v.append(sum(map(Vector,v),Vector())/n+Vector((0,.06,0)))
        f.extend((a,b,n) for a,b in zip(border,border[1:]+border[:1]))
        ob=h.shape(name,col,v,f)
        for poly in list(ob.data.polygons)[n//2-1:]:
            poly.use_smooth=False
    for d in (-1,1):
        patch('Joy',ink,[(d*x,z-w,z+w) for x,z,w in [(.037,-.025,.004),(.054,-.004,.011),(.077,.004,.012),(.097,-.001,.011),(.12,-.021,.004)]],.006)
        patch('Brow',hc,[(d*x,z-w,z+w) for x,z,w in [(.038,.047,.006),(.065,.059,.012 if i==0 else .008),(.094,.058,.009),(.12,.045,.002)]])
        patch('Sun blush','#e66246',[(d*x,z-w,z+w) for x,z,w in [(.099,-.054,.004),(.124,-.052,.015),(.144,-.049,.012),(.154,-.045,.003)]])
    h.orb('Nose','#df8051',(0,-.168,-.043),(.033,.032,.026),7,4)
    patch('Laugh',shadow,[(x,a,b) for x,a,b in [(-.093,-.071,-.066),(-.073,-.107,-.074),(-.044,-.135,-.079),(0,-.145,-.081),(.044,-.135,-.079),(.073,-.107,-.074),(.093,-.071,-.066)]],.007)
    patch('Smile',pearl,[(x,a,b) for x,a,b in [(-.084,-.074,-.069),(-.058,-.094,-.076),(0,-.104,-.081),(.058,-.094,-.076),(.084,-.074,-.069)]],.010)
    patch('Tongue','#ff7470',[(-.048,-.129,-.127),(-.025,-.137,-.118),(0,-.14,-.116),(.025,-.137,-.118),(.048,-.129,-.127)],.011)
    h.form('Hair',hc,[(-.139,.123,.093,0,.062),(-.059,.197,.142,0,.049),(.061,.211,.179,0,.017),(.137,.182,.169,0,.006),(.198 if i==3 else .187,.101,.098)],12)
    for d in (-1,1):
        h.orb('Temple',hc,(d*.173,-.077,.055),(.034,.051,.092),7,4,-d*.255)
    return h

def straw_hat(h):
    h.orb('Fringe',hair,(-.062,-.125,.108),(.113,.049,.043),8,4,-.24)
    # Rolled brim lifted above the eyebrows.
    brim=h.form('Sun hat',[straw,straw,straw,straw,flame,straw,straw,straw],[(.087,.206,.197),(.075,.331,.298),(.081,.35,.312),(.103,.345,.309),(.125,.217,.201),(.166,.196,.182),(.207,.17,.16),(.238,.121,.117),(.247,.069,.069)],18)
    brim.rotation_euler.x=-.17

def scarf(h):
    h.orb('Chignon',hair,(0,.164,-.018),(.121,.105,.109),9,5)
    for d in (-1,1):
        h.orb('Sweep',hair,(d*.121,-.108,.068),(.083,.046,.039),8,4,d*.33)
        h.line('Hoop',C.gold,[(d*.212+.033*cos(k*pi/5),-.028,-.123+.042*sin(k*pi/5),.009) for k in range(10)],4,loop=True,axis=(0,1,0))
    cap=h.form('Kerchief',['#51e0be',jade,jade,jade],[(.08,.239,.231,0,.024),(.113,.234,.228,0,.025),(.164,.199,.205,0,.034),(.211,.141,.153,0,.041),(.246,.046,.048,0,.053)],14)
    cap.rotation_euler.x=-.173
    h.orb('Scarf knot',jade,(.185,.138,.041),(.082,.077,.075),7,4)
    for u,v in ((.371,.106),(.313,-.106)):
        h.line('Kerchief bow',jade,[(.186,.134,.043,.033),(.26,.172,v*.48+.043,.059),(.28+(u-.31)*.67,.179,v*.75+.022,.053),(u,.189,v,.006)],7,axis=(0,0,1),flat=.55)

def tousle(h):
    h.orb('Thick curls',hair,(0,-.016,.134),(.228,.194,.108),12,5)
    for x,z,w,t in [(-.14,.114,.069,.58),(-.031,.123,.061,.57),(.083,.13,.078,.72),(.165,.118,.055,-.49)]:
        h.orb('Locks',hair,(x,-.152+abs(x)*.31,z),(w,.065,.091),7,4,t)
    for d in (1,-1):
        h.line('Cowlick',hair,[(d*.021,0,.171,.08),(d*.06,-.02,.228,.046),(d*.141,-.019,.267 if d==1 else .234,.005)],7)

def silver_hair(h):
    h.orb('Hair tie',grape,(0,.103,.182),(.095,.096,.033),9,4)
    h.orb('Topknot',cloud,(0,.102,.257),(.113,.113,.096),10,5)
    for d in (-1,1):
        h.orb('Waves',cloud,(d*.094,-.106,.118),(.13,.08,.072),9,5,d*.57)
        h.orb('Pearl',C.gold,(d*.212,-.029,-.086),.021,6,4)
        h.line('Round specs','#713328',[(d*(.079+.066*cos(k*pi/6)),-.19+.027*cos(k*pi/6),-.014+.06*sin(k*pi/6),.008) for k in range(12)],4,loop=True,axis=(0,1,0))
        h.line('Glasses arm','#713328',[(d*.14,-.164,.001,.006),(d*.212,-.004,.008,.007)],4,False)
    h.line('Bridge','#713328',[(-.018,-.215,-.006,.008),(0,-.217,.002,.008),(.018,-.215,-.006,.008)],5,False)

def feet(b,i):
    c=skin[i]
    size=[1,.86,.73,.88][i]
    for d in (-1,1):
        x=d*[.161,.107,.114,.119][i]
        y=d*[.045,-.04,-.042,.037][i]
        foot=Form(b.parent,b.pt((x,y,0)),size)
        if i==2:
            foot.form('Bare foot',c,[(0,.073,.122,0,-.054),(.035,.085,.139,0,-.062),(.077,.076,.129,0,-.055),(.118,.061,.072)],9,.84)
            for j in range(3):
                foot.orb('Toe',c,(d*(.044*j-.046),-.177+j*.009,.035),(.034-j*.003,.043-j*.004,.034-j*.003),5,3)
        elif i==3:
            foot.form('Slipper','#552e55',[(0,.083,.134,0,-.062),(.047,.094,.152,0,-.063),(.097,.086,.144,0,-.061),(.131,.059,.077)],10,.85)
        else:
            foot.form('Sole',C.darkwood,[(0,.089,.147,0,-.058),(.039,.095,.155,0,-.058)],10,.8)
            foot.form('Foot',c,[(.03,.081,.143,0,-.06),(.076,.084,.145,0,-.06),(.121,.064,.073)],9,.84)
            foot.line('Sandal strap',sea if i==0 else mango,[(-.083,-.106,.035,.033),(-.066,-.121,.089,.036),(0,-.121,.108,.038),(.066,-.121,.089,.036),(.083,-.106,.035,.033)],6,axis=(0,1,0),flat=.43)
        z=[.46,.291,.322,.24][i]
        b.line('Calf',c,[(x,y,.067*size,.065*size),(x,y,.185*size,.073*size),(x*.92,y*.78,z,.09*size)],8,False)
        if i==1: continue
        fabric=[denim,None,'#1687aa','#43366c'][i]
        r=[.124,0,.086,.119][i]
        top=[.76,0,.493,.649][i]
        hem=[.345,0,.213,.159][i]
        band=['#446198',None,'#40c8cd',fabric][i]
        high=[.689,0,.381,.429][i]
        b.form('Pants',[band,fabric,fabric,fabric],[(hem,r*.84,r*.91,x*.95,y*.83),(hem+.049,r,r*1.15,x*.94,y*.72),(high,r*1.055,r*1.21,x*.77,0),(top-.018,r*.79,r*.93,x*.628,0),(top,r*.58,r*.73,x*.6,0)],9,.9)

def arm(b,i,free,shoulder,elbow,hand,sleeve=None,thumb=None):
    a=b.joint('Arm_'+str(i+1),shoulder) if free else b
    P,E,H=map(Vector,(shoulder,elbow,hand))
    c=skin[i]
    r=[.079,.061,.046,.059][i]
    u=(E-P).normalized()
    v=(H-E).normalized()
    a.line('Arm',c,[(*(P-u*.85*r),r*.46),(*(P-u*.5*r),r*.85),(*(P+u*.23*r),r),(*(E-u*.55*r),r*.85),(*E,r*.85),(*(E+v*r*.73),r*.85),(*(H-v*.6*r),r*.614),(*H,r*.62)],7)
    if sleeve:
        length=(P-E).length*(.88 if i==3 else .69)
        w=r*1.44
        a.line('Sleeve',sleeve,[(*(P-u*r*.91),r*.71),(*P,w*.98),(*(P+u*length*.54),w*1.07),(*(P+u*length),w*.88)],9)
        a.line('Cuff',[C.green,mango,None,'#e789d7'][i],[(*(P+u*(length-.041)),w*1.01),(*(P+u*length),w*.925)],9,False)
    a.orb('Hand',c,H,(r*1.01,r*.953,r*1.108),8,4,p=.86)
    if thumb is None: thumb=(-.45*(1 if P.x>0 else -1),-.71,.11)
    a.orb('Thumb',c,H+Vector(thumb)*r,r*.49,6,3)

def dad():
    b=person(0)
    feet(b,0)
    h=face(b,0,1.45851,-.052,1.025)
    straw_hat(h)
    green='#159450'
    b.form('Linen shirt',[sea,sea,green,green,green,green],[(.637,.226,.178),(.667,.259,.194),(.747,.265,.202),(.852,.266,.201),(1.049,.252,.177),(1.152,.237,.15),(1.206,.146,.115)],14,.89)
    b.shape('Undershirt',pearl,[(-.1,-.127,1.195),(0,-.146,1.187),(.1,-.127,1.195),(-.059,-.16,1.134),(0,-.17,1.134),(.059,-.16,1.134),(0,-.192,1.026)],[(0,3,4,1),(1,4,5,2),(3,6,4),(4,6,5)])
    for d in (-1,1):
        b.shape('Point collar','#79cd52',[(d*.075,-.131,1.215),(d*.044,-.179,1.123),(d*.018,-.196,1.045),(d*.154,-.151,1.118),(d*.135,-.084,1.187),(d*.075,-.112,1.117)],[(0,1,3,4),(1,2,3),(0,5,1),(1,5,2),(2,5,3),(3,5,4),(4,5,0)])
    for z in (.822,.925):
        b.orb('Button',mango,(0,-.2,z),.017,6,3)
    arm(b,0,True,(-.233,0,1.116),(-.315,-.025,.88),(-.316,-.154,.671),'#159450')
    arm(b,0,False,(.233,0,1.105),(.38,-.096,.919),(.301,-.216,1.203),'#159450',(-.69,-.25,.46))
    p=b.joint('Pole',(.152,-.017,1.226))
    def rod(x):
        return x,.153-1.09*x,1.232-.235*(x+.077)**2
    p.line('Bamboo yoke',C.wood,[(*rod(x),.035) for x in (-.693,-.45,-.25,0,.227,.476,.538)],8,axis=(0,0,1),flat=.86)
    for x in (-.63,.476):
        X,Y,Z=rod(x)
        tub=Form(p.parent,b.pt((X,Y,Z-.635)),.92)
        for d in (-1,1):
            tub.line('Cord',C.rope,[(0,0,.71,.014),(d*.081,d*.03,.57,.012),(d*.211,d*.07,.244,.014)],6)
        tub.form('Market basket',[honey,'#db8738',straw,'#db8738',honey,'#ffbd51','#ffbd51'],[(0,.146,.146),(.042,.172,.172),(.112,.194,.194),(.149,.204,.204),(.211,.216,.216),(.221,.231,.231),(.251,.231,.231),(.262,.214,.214)],12)
        for j,(xx,yy,zz) in enumerate([(-.115,-.046,.269),(-.037,-.126,.274),(.092,-.112,.267),(.127,.015,.271),(.047,.116,.276),(-.082,.107,.27),(-.036,.003,.331),(.053,-.046,.314)]):
            tub.orb('Lime',['#86c923','#bedf24','#58b522'][j%3],(xx,yy,zz),.071,6,4)
        for xx,yy,z,d in ((-.117,-.126,.346,1),(.107,.019,.347,-1),(-.06,.082,.373,1)):
            tub.line('Chilli','#fa3020',[(xx,yy,z,.03),(xx+d*.032,yy-.015,z+.003,.042),(xx+d*.083,yy-.037,z-.014,.033),(xx+d*.12,yy-.041,z-.003,.021),(xx+d*.153,yy-.034,z+.023,.002)],6)
            tub.line('Stem',C.leaf,[(xx+.006*d,yy,z,.018),(xx-d*.025,yy,z+.034,.009)],4,False)

def mum():
    b=person(1)
    feet(b,1)
    scarf(face(b,1,1.38288,-.035,.982))
    rose='#bb2340'
    b.form('Dress',[flame,mango,flame,pearl,flame,flame,rose,flame,flame,flame,mango],[(.151,.27,.218),(.179,.295,.231),(.254,.296,.229),(.276,.294,.226),(.3,.291,.221),(.65,.222,.181),(.766,.191,.156),(.861,.166,.139),(.981,.19,.159,0,-.012),(1.072,.213,.159,0,-.009),(1.137,.17,.131),(1.17,.096,.097)],16)
    arm(b,1,True,(-.184,0,1.071),(-.274,-.038,.866),(-.141,-.18,.824),flame)
    arm(b,1,False,(.184,0,1.071),(.308,-.044,.844),(.169,-.228,.935),flame)
    bag=Form(b.parent,b.pt((.372,-.136,.323)))
    bag.form('Canvas tote',[jade,jade,pearl,pearl,pearl],[(0,.107,.081),(.041,.143,.11),(.115,.15,.119),(.179,.151,.121),(.336,.114,.091),(.36,.091,.071)],12,.73)
    bag.line('Handle',jade,[(-.075,.074,.309,.029),(-.174,.074,.481,.031),(-.182,.055,.558,.03),(-.151,.036,.601,.03),(-.11,.004,.628,.031),(-.058,-.029,.608,.031),(.032,-.061,.53,.03),(.077,-.079,.31,.031)],8,axis=(.6,.8,0),flat=.7)

def kid():
    b=person(2)
    feet(b,2)
    tousle(face(b,2,.94101,-.023,.771))
    b.form('Tank top',[C.orange,C.yellow,C.yellow,C.yellow,C.orange],[(.4,.178,.132),(.436,.184,.137),(.544,.15,.12),(.661,.138,.103),(.731,.155,.103),(.763,.087,.074)],12,.86)
    arm(b,2,True,(-.128,0,.699),(-.208,-.046,.568),(-.294,-.119,.478))
    arm(b,2,False,(.127,0,.7),(.282,-.05,.77),(.368,-.16,.935),thumb=(-.73,-.35,.24))
    crab=Form(b.joint('Crab',(.368,-.16,.967)).parent,b.pt((.368,-.16,1.01665)))
    crab.orb('Red crab','#f43124',(0,0,0),(.105,.062,.068),10,5)
    for d in (-1,1):
        for j in range(2):
            crab.line('Leg',flame,[(d*.054,0,-.022,.014),(d*(.098+j*.021),0,-.048+j*.019,.012),(d*(.11+j*.021),0,-.077+j*.021,.004)],5)
        crab.line('Pincher',C.red,[(d*.065,0,0,.019),(d*.126,0,.024,.016),(d*.132,0,.057,.02)],6)
        crab.orb('Claw',flame,(d*.133,0,.068),(.049,.039,.045),7,4)
        for f in (-1,1):
            crab.line('Pincer',flame,[(d*.133+f*.019,0,.08,.024),(d*.133+f*.03,0,.13,.002)],6)
        crab.orb('Eye',pearl,(d*.036,-.018,.057),.026,7,4)
        crab.orb('Pupil',ink,(d*.036,-.04,.057),.014,6,3)

def gran():
    b=person(3)
    feet(b,3)
    silver_hair(face(b,3,1.18795,-.083,.884))
    b.form('Blouse',[grape,grape,grape,grape,'#e789d7'],[(.469,.246,.188),(.514,.26,.203),(.703,.227,.186),(.892,.212,.173,0,-.026),(.993,.183,.145,0,-.022),(1.032,.104,.103,0,-.026)],14)
    arm(b,3,True,(-.173,0,.936),(-.27,-.019,.754),(-.232,-.17,.637),grape)
    arm(b,3,False,(.17,0,.938),(.279,-.075,.755),(.298,-.276,.783),grape)
    b.line('Walking stick',C.darkwood,[(.312,-.29,.000665,.025),(.298,-.276,.736,.023),(.286,-.276,.773,.027),(.245,-.276,.782,.029),(.199,-.276,.765,.024),(.186,-.276,.721,.018)],9)
    b.line('Ferrule',mango,[(.311,-.289,.028,.027),(.31,-.289,.063,.026)],8,False)
    for j,(x,y,z,a) in enumerate([(-.106,-.165,.631,-.39),(.093,-.166,.758,.396),(-.083,-.184,.905,-.35),(.134,.151,.597,2.6),(-.081,.156,.738,3.5),(.074,.126,.892,2.9)]):
        base=Vector((x,y,z))
        right=Vector((cos(a),sin(a),0))
        normal=Vector((sin(a),-cos(a),0))
        petal=('#ff9ac6',pearl)[j%2]
        for k in range(5):
            t=k*pi*.4
            b.orb('Petal',petal,base+(right*sin(t)+Vector((0,0,cos(t))))*.033,(.027,.022,.034),5,3,t)
        b.orb('Pollen',C.yellow,base+normal*.013,.024,5,3)

for build in (dad,mum,kid,gran):
    build()

def pack_rigid_parts():
    # Keep each pivot independent, batching same-material surfaces for export.
    for joint in [o for o in bpy.context.scene.objects if o.type=='EMPTY']:
        parts=[o for o in joint.children if o.type=='MESH']
        bpy.ops.object.select_all(action='DESELECT')
        for part in parts:
            part.select_set(True)
        active=next(o for o in parts if not any(o.rotation_euler))
        bpy.context.view_layer.objects.active=active
        bpy.ops.object.join()
        active.name=active.data.name=joint.name+' geometry'

pack_rigid_parts()
assert tris() <= 13000
done('family', limit=13000)
