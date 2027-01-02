from kit import *
from math import sin,cos,pi
from mathutils import Matrix

start()
ivory=C.white
ink='#301e2b'
russet='#a94435'
peach='#ffb07c'
coal='#212035'
cloud='#d4e1ef'
tomato='#ef3039'
wine='#a41c36'
denim='#2061ac'
sea='#30a4e0'
gold='#ffb629'
nut='#84432a'

def at(v):
    return Vector(v)+offset
def part(name,v,parent=None):
    return pivot(name,at(v),parent or root)
def worker(i,name,shoulder,neck):
    global root,head,arm,offset
    offset=Vector(((i-2.5)*1.1,0,0))
    root=pivot(name,offset)
    arm=part('Arm_'+str(i),shoulder)
    head=part('Head_'+str(i),neck)

def geo(name,vs,fs,c,p=None,soft=True,colors=None):
    o=mesh(name,vs,fs,c,offset,p or root,smooth=soft)
    if colors:
        for i,col in colors.items():
            if not col:continue
            m=mat(col) if isinstance(col,str) else col
            if m.name not in o.data.materials:o.data.materials.append(m)
            o.data.polygons[i].material_index=o.data.materials.find(m.name)
    return o
def B(name,xyz,r,c,p=None,rot=(0,0,0),n=8):
    return ball(name,at(xyz),r,c,p or root,rot,seg=n)
def T(name,a,b,r,s,c,p=None,n=9):
    return tube(name,at(a),at(b),r,s,c,p or root,seg=n)
def Q(name,v,size,c,p=None,rot=(0,0,0),bevel=0):
    return box(name,at(v),size,c,p or root,rot,bevel)
# Rings can change their centres as well as their cross sections.
def shell(name,rows,c,p=None,bands=None,cap=True,soft=True):
    n=len(rows[0])
    vs=[v for row in rows for v in row]
    fs=[]; cols={}
    for j in range(len(rows)-1):
        for i in range(n):
            a=j*n+i; b=j*n+(i+1)%n
            if bands and j in bands:cols[len(fs)]=bands[j]
            fs.append((a,b,b+n,a+n))
    if cap:
        fs.extend([tuple(range(n))[::-1],tuple(range(len(vs)-n,len(vs)))])
    return geo(name,vs,fs,c,p,soft,cols)
def L(name,prof,c,p=None,n=12,bands=None,cap=True):
    rows=[]
    for z,x,y,w,d,*adjust in prof:
        row=[]
        for i in range(n):
            a=2*pi*i/n
            row.append((x+w*sin(a),y-d*cos(a),z+(adjust[0](a) if adjust else 0)))
        rows.append(row)
    return shell(name,rows,c,p,bands,cap)

def E(name,v,r,c,p=None,n=8,tilt=0):
    x,y,z=v; w,d,h=r
    return L(name,[(z+h*a,x+tilt*a,y,w*b,d*b) for a,b in [(-.91,.43),(0,1),(.91,.43)]],c,p,n)
def sweep(name,pts,c,p=None,n=8,bands=None,axis=(0,1,0),cap=True):
    vs=[Vector(a[:3]) for a in pts]; rows=[]
    for i,v in enumerate(vs):
        dif=(vs[min(i+1,len(vs)-1)]-vs[max(i-1,0)]).normalized()
        u=dif.cross(Vector(axis)).normalized(); w=dif.cross(u)
        rows.append([v+u*(cos(2*pi*j/n)*pts[i][3])+w*(sin(2*pi*j/n)*pts[i][-1]) for j in range(n)])
    return shell(name,rows,c,p,bands,cap)
def loop(name,pos,r,t,c,p,normal=(0,-1,0),n=14,m=5):
    mid=Vector(pos); norm=Vector(normal).normalized()
    x=norm.cross(Vector((0,0,1))).normalized(); y=norm.cross(x)
    vs=[]; fs=[]
    for j in range(n):
        d=x*cos(2*pi*j/n)+y*sin(2*pi*j/n)
        for k in range(m):
            a=2*pi*k/m; vs.append(mid+d*(r+t*cos(a))+norm*(t*sin(a)))
            a=j*m+k;b=j*m+(k+1)%m
            fs.append((a,b,(b+m)%(n*m),(a+m)%(n*m)))
    return geo(name,vs,fs,c,p)
def patch(name,pts,c,p=None):
    return geo(name,pts,[tuple(range(len(pts)))],c,p,False)
def hand(v,r,c,p=None,side=1):
    x,y,z=v
    B('Mitten',v,(r,.92*r,1.14*r),c,p)
    E('Thumb',(x-side*.63*r,y-.48*r,z+.22*r),(.51*r,.53*r,.68*r),c,p,6,side*.013)
def shoe(x,z,w,c,sole,angle=0):
    o=L('Shoe',[(0,x,-.054,w*.95,z*1.4),(.03,x,-.054,w,z*1.44),(.078,x,-.055,w,z*1.43),(z,x,-.034,w*.92,z*1.14),(z*1.25,x,.004,w*.66,z*.72)],c,n=10,bands={0:sole})
    if angle:
        M=Matrix.Rotation(angle,3,'Z')
        for v in o.data.vertices:v.co=M@(v.co-Vector((x,0,0)))+Vector((x,0,0))
def trouser(x,k,h,w,c):
    L('Trouser',[(k,x,0,w*.83,w*.86),(k+.045,x,0,w,w),(h*.55+k*.45,x*.93,-.023,w*.97,w*1.08),(h,x*.76,.01,w*1.24,w*1.35)],c,n=9)
# All local face coordinates use eye level as the origin.
def face(y,z,w,d,h,skin,ear,kind):
    global Y,Z,W,D,H,profile
    Y,Z,W,D,H=y,z,w,d,h
    profile=[(z+h*a,0,y+d*b,w*u,d*v) for a,b,u,v in
      [(-1,-.15,.38,.49),(-.82,-.11,.76,.77),(-.46,-.04,.98,.93),(.06,0,1,1),(.55,.04,.95,.94),(.89,.065,.68,.69),(1.04,.065,.29,.34)]]
    L('Cheeks',profile,skin,head,16)
    for s in [-1,1]:
        B('Ear',(s*.99*w,y,z-.032),(.049,.046,.067),skin,head,n=6)
        E('Ear rose',(s*1.06*w,y-.034,z-.033),(.025,.014,.034),ear,head,4)
def front(x,z=0):
    # Interpolate the front of the polygonal cheek at this height.
    for lo,hi in zip(profile,profile[1:]):
        if Z+z<=hi[0]:break
    f=(Z+z-lo[0])/(hi[0]-lo[0])
    _,_,yc,w,d=[a+(b-a)*f for a,b in zip(lo,hi)]
    xx=abs(x/w)
    for i in range(4):
        a,b=i*pi/8,(i+1)*pi/8
        if xx<=sin(b):break
    return yc-d*(cos(a)+(cos(b)-cos(a))*(xx-sin(a))/(sin(b)-sin(a)))
def eyes(x,w,h,brow,kind):
    for s in [-1,1]:
        a=s*x; y=front(a)+.001
        norm=Vector((s*.31,-1,0)).normalized()
        u=Vector((-norm.y,norm.x,0)); up=Vector((0,0,1))
        rows=[]
        for dep,k,l,shift in [(-.009,1,1,0),(.007,1,.98,0),(.017,.54,.69,-.11),(.021,.49,.62,-.11)]:
            rows.append([Vector((a,y,Z))+norm*dep+u*w*(k*cos(j*pi/5)+s*shift)+up*h*l*sin(j*pi/5) for j in range(10)])
        o=shell('Bright eye',rows,ivory,head,{2:ink})
        o.data.polygons[-1].material_index=1
        v=Vector((a,y,Z))+norm*.022+u*w*(-s*.11-.14)+up*h*.28
        E('Spark',v,(.007,.004,.009),ivory,head,4)
        zh=h+{1:.029,2:.012,3:.026,4:.047}[kind]
        q={1:.009,2:-.004,3:.013,4:-.011}[kind]
        if kind==1 and s>0:zh+=.018
        pts=[]
        for xx,zz,rr in [(x-w,zh-q,.010),(x,zh+.011,.018),(x+w*.86,zh+.006+q*.4,.014),(x+w*1.42,zh-.01+q,.003)]:
            pts.append((s*xx,front(xx,zz)-.002,Z+zz,rr if kind!=2 else rr*.63,.014))
        sweep('Brow',pts,brow,head,5)
def smile(w,z,c,deep=.014,teeth=False):
    rows=[]
    for i in range(7):
        a=(i-3)/3; x=a*w; lift=a*a
        base=z+lift*deep
        y=front(x,base)+(.004 if i in [0,6] else -.005)
        rows.append([(x,y,Z+base+.005),(x,y+.003,Z+base-.009-(.029 if teeth else 0)*(1-lift))])
    fs=[(i,i+1,i+3,i+2) for i in range(0,12,2)]
    geo('Smile',sum(rows,[]),fs,c,head)

# Dock barber
worker(1,'Barber',(-.225,0,1.295),(0,-.025,1.495))
for s in [-1,1]:
    shoe(s*.132,.117,.101,'#4a3032',coal,s*.16)
    trouser(s*.132,.119,.86,.092,'#2c3952')
T('Neck',(0,0,1.29),(0,-.03,1.57),.093,.087,peach)
L('Shop coat',[(.615,0,.01,.266,.181),(.65,0,.01,.273,.187),(.89,0,.008,.231,.164),(1.04,0,0,.202,.148),(1.27,0,0,.248,.166),(1.347,0,0,.226,.136),(1.39,0,0,.103,.10)],ivory,n=14)
for s in [-1,1]:
    patch('Lapel',[(0,-.166,1.14),(.169*s,-.13,1.303),(.109*s,-.103,1.39),(.024*s,-.175,1.312)],cloud)
    E('Bow',(s*.05,-.174,1.34),(.049,.034,.044),wine,n=7,tilt=s*.011)
E('Bow knot',(0,-.198,1.34),(.031,.029,.032),tomato,n=5)
for z,y in [(1.125,-.15),(.975,-.144),(.825,-.153)]:
    E('Stud',(-.04,y,z),(.017,.017,.017),coal,n=5)
sweep('Free sleeve',[(-.179,0,1.31,.061),(-.222,0,1.299,.08),(-.254,0,1.259,.094),(-.277,0,1.198,.09),(-.296,-.005,1.08,.079),(-.31,-.034,1.005,.084),(-.302,-.078,.93,.081)],ivory,arm,10,{5:cloud})
T('Free wrist',(-.305,-.057,.967),(-.283,-.133,.776),.067,.049,peach,arm)
hand((-.282,-.142,.736),.074,peach,arm,-1)
sweep('Bent sleeve',[(.182,0,1.31,.063),(.226,0,1.289,.087),(.26,0,1.259,.092),(.309,0,1.196,.085),(.367,.01,1.112,.077),(.379,-.002,1.04,.083),(.35,-.034,.994,.087)],ivory,n=10,bands={5:cloud})
T('Wrist',(.366,-.016,1.02),(.235,-.14,.89),.068,.052,peach)
hand((.229,-.144,.883),.072,peach)
face(-.042,1.71,.199,.187,.231,peach,'#e6805e',1)
eyes(.075,.039,.050,coal,1)
B('Nose',(0,-.237,1.655),(.052,.069,.066),'#fa8a61',head)
smile(.048,-.142,russet,.006)
for s in [-1,1]:
    sweep('Waxed moustache',[(0,-.24,1.604,.01),(.042*s,-.245,1.61,.027),(.09*s,-.225,1.593,.022),(.127*s,-.197,1.596,.012),(.151*s,-.172,1.621,.003)],coal,head,6)
# His own right side (image left) keeps the curls.
for j,(x,y,z,r) in enumerate([(-.10,.012,1.91,.144),(-.21,.007,1.855,.119),(-.089,-.122,1.941,.112),(-.202,-.116,1.912,.101),(-.171,-.139,1.827,.077),(-.047,-.164,1.882,.067),(-.188,.113,1.824,.104),(-.079,.123,1.888,.091),(-.141,.103,1.722,.086),(-.06,.145,1.753,.076)]):
    shape=[(-.94,.35),(-.34,.96),(.34,.96),(.94,.35)]
    if r>=.1:
        shape=[(-.966,.26),(-.62,.8),(0,1),(.62,.8),(.966,.26)]
    L('Curl',[(z+r*k,x,y,min(-x+.009,r)*l,r*l) for k,l in shape],coal,head,8)
E('Sideburn',(-.179,-.126,1.748),(.036,.047,.085),coal,head)
# Tall comb with open teeth, and shears tucked inside the chest pocket
tools_before=set(root.children)
Q('Comb spine',(.058,-.175,1.176),(.028,.023,.215),C.navy,rot=(0,-10,0))
for j in range(6):
    Q('Comb tooth',(.086-j*.004,-.176,1.156+j*.023),(.062,.018,.012),C.navy,rot=(0,-10,0))
for s in [-1,1]:
    T('Shears',(.146-.036*s,-.196,1.079),(.157+.03*s,-.196,1.212),.011,.009,C.metal,n=6)
    loop('Red handle',(.158+.037*s,-.197,1.237),.028,.009,tomato,root,n=9,m=4)
E('Pin',(.153,-.21,1.159),(.014,.009,.014),gold,n=5)
Q('Patch pocket',(.124,-.166,1.04),(.174,.087,.158),cloud)
Q('Welt',(.124,-.211,1.113),(.18,.015,.024),denim)
for i in range(3):
    Q('Barber stripe',(.075+.049*i,-.212,1.035),(.025,.01,.112),tomato,rot=(0,19,0))
# Follow the curve of the breast with the pocket and its contents.
bpy.context.view_layer.update()
origin=at((.04,-.162,1.08))
for o in set(root.children)-tools_before:
    o.matrix_world=Matrix.Translation(origin)@Matrix.Rotation(.304,4,'Z')@Matrix.Translation(-origin)@o.matrix_world

# Salt pan worker
worker(2,'SaltGirl',(-.205,0,1.167),(0,-.029,1.302))
sun='#e58b5c'; boot='#e52b36'
for s in [-1,1]:
    x=s*.132
    shoe(x,.111,.099,boot,wine,s*.22)
    L('Rubber boot',[(.083,x,.003,.079,.089),(.177,x,0,.081,.085),(.347,x,0,.096,.098),(.354,x,0,.11,.108),(.409,x,0,.11,.108)],boot,n=10,bands={3:'#ff4543'})
    trouser(x,.36,.763,.092,C.navy)
T('Neck',(0,0,1.15),(0,-.025,1.393),.089,.08,sun)
L('Cotton blouse',[(.85,0,.012,.2,.157),(1.09,0,0,.238,.17),(1.188,0,0,.224,.138),(1.235,0,0,.13,.104)],ivory)
L('Flared skirt',[(.502,0,.015,.312,.223),(.555,0,.015,.311,.226),(.794,0,.01,.246,.183),(.94,0,.005,.204,.159)],denim,n=16,bands={0:'#193d80'})
L('Apron sash',[(.881,0,0,.235,.192),(.949,0,0,.224,.185)],sea)
for s in [-1,1]:
    sweep('Apron strap',[(.135*s,-.164,1.098,.015,.032),(.143*s,-.117,1.189,.022,.033),(.149*s,0,1.232,.021,.033),(.14*s,.111,1.189,.022,.033),(.103*s,.165,1.09,.019,.032),(.049*s,.177,.93,.018,.031)],denim,n=6,axis=(1,0,0))
    E('Knot bow',(.066*s,.2,.912),(.077,.045,.048),sea,n=6,tilt=.024*s)
    E('Brass button',(.124*s,-.18,1.105),(.017,.01,.017),gold,n=5)
L('Apron bib',[(.919,0,-.111,.186,.075),(1.069,0,-.108,.18,.09),(1.15,0,-.11,.165,.063)],denim,n=10)
L('Apron pouch',[(.626,0,-.193,.088,.042),(.681,0,-.18,.166,.062),(.784,0,-.169,.151,.054),(.803,0,-.166,.155,.058)],sea,n=10,bands={2:'#91ddff'})
sweep('Blouse sleeve',[(-.175,0,1.169,.059),(-.222,0,1.156,.086),(-.252,0,1.119,.096),(-.27,0,1.068,.1),(-.292,.003,.967,.082),(-.321,-.065,.842,.084),(-.32,-.095,.789,.054),(-.317,-.12,.735,.054)],ivory,arm,9,{6:cloud})
hand((-.318,-.136,.685),.068,sun,arm,-1)
sweep('Rake sleeve',[(.162,0,1.17,.055),(.238,-.029,1.166,.096),(.285,-.048,1.157,.107),(.308,-.052,1.122,.112),(.321,-.037,1.052,.09),(.34,-.087,.971,.083),(.344,-.164,.983,.079),(.344,-.213,1.024,.06),(.344,-.239,1.069,.056)],ivory,n=9,bands={7:cloud})
hand((.347,-.268,1.102),.082,sun)
rake=part('Rake',(.347,-.268,1.102))
handle=(.457,.761,1.947)
T('Ash pole',(.309,-.626,.807),handle,.029,.032,'#b7682b',rake,10)
T('Ferrule',(.435,.557,1.78),handle,.041,.047,nut,rake)
T('Handle grip',(.306,-.655,.784),(.317,-.549,.871),.036,.036,nut,rake)
Q('Rake beam',handle,(.574,.08,.086),'#9d5127',rake,(0,0,-27))
for j in range(-3,4):
    x=.457+.075*j;y=.761-.038*j
    T('Tooth',(x,y,1.961),(x-.037,y-.112,2.134),.025,.017,'#d88c3d',rake,6)
face(-.03,1.475,.211,.186,.197,sun,'#d26646',2)
hair='#502336'
B('Twist',(0,.16,1.393),(.166,.145,.143),hair,head,n=10)
L('Hair',[(1.366,0,.082,.181,.112),(1.491,0,.061,.232,.174),(1.607,0,0,.237,.207),(1.698,0,0,.172,.169)],hair,head)
for s in [-1,1]:
    E('Lock',(s*.194,-.115,1.503),(.04,.055,.132),hair,head,8,.014*s)
    E('Earring',(s*.225,-.063,1.386),(.025,.025,.032),gold,head,6)
B('Fringe',(-.079,-.173,1.623),(.149,.067,.072),hair,head,(0,-21,0))
B('Fringe',(.119,-.159,1.614),(.101,.068,.066),hair,head,(0,27,0))
eyes(.082,.047,.054,hair,2)
E('Nose',(0,-.221,1.431),(.031,.03,.024),'#e37450',head)
smile(.085,-.079,'#872c31',.028)
for s in [-1,1]:
    sweep('Lash',[(s*.105,-.198,1.507,.008),(s*.129,-.185,1.504,.009),(s*.154,-.174,1.524,.002)],hair,head,5)
    B('Blush',(s*.137,-.172,1.419),(.038,.011,.018),'#ef7158',head,(0,0,s*35),6)
# Slight uptilt at the front of the sun hat
def tilt(r):
    return lambda a:.134*r*cos(a)
L('Straw sunhat',[(1.59,0,.007,.442,.42,tilt(.42)),(1.631,0,.007,.451,.428,tilt(.428)),(1.689,0,.007,.258,.253,tilt(.253)),(1.749,0,.007,.247,.24,tilt(.24)),(1.842,0,.008,.188,.185,tilt(.185)),(1.856,0,.008,.135,.13,tilt(.13))],'#ffbc35',head,22,{0:'#e48521',2:tomato})
L('Crust of salt',[(1.628,0,.007,.449,.427,tilt(.427)),(1.659,0,.007,.444,.422,lambda a:tilt(.422)(a)+.007*cos(11*a)),(1.665,0,.007,.399,.381,lambda a:tilt(.381)(a)+.008*sin(9*a)),(1.649,0,.007,.363,.349,tilt(.349))],'#fffefd',head,26,cap=False)
for a in [.27,.48,1.47,2.5,3.2,4.4,5.5,5.68]:
    Q('Salt crystal',(.41*sin(a),.007-.392*cos(a),1.661+.052*cos(a)),(.037,.039,.034),ivory,head,(17,24,math.degrees(a)))

# Beach patrol
worker(3,'Lifeguard',(-.303,0,1.318),(0,-.015,1.491))
bronze='#a84c30'; shade='#803422'; flame='#f32a34'
for s in [-1,1]:
    x=s*.195
    L('Bare foot',[(0,x,-.059,.12,.174),(.044,x,-.061,.128,.174),(.095,x,-.035,.115,.144),(.14,x,.005,.081,.096)],bronze,n=10)
    for i,r in enumerate([.045,.038,.032]):
        E('Toe',(x+s*(-.061+i*.069),-.221+i*.014,.044),(r,r*1.35,.043),bronze,n=5)
    L('Calf',[(.08,x,0,.08,.089),(.198,x,0,.079,.085),(.35,x*.945,.018,.105,.109),(.477,x*.932,-.022,.097,.11),(.697,x*.85,0,.128,.144)],bronze,n=10)
# A continuous pair of trunks, two leg openings sharing one crotch seam.
def trunks():
    verts=[]; faces=[]; accents={}; indices={}
    def idx(x,y,z):
        k=tuple(round(t,6) for t in (x,y,z))
        if k not in indices:
            indices[k]=len(verts);verts.append(k)
        return indices[k]
    for s in [-1,1]:
        rows=[]
        for z,w,d,cx in [(.548,.156,.183,.174),(.578,.159,.186,.172),(.643,.156,.188,.16)]:
            rows.append([idx(s*(cx+w*sin(pi*(i-1.0)/9)), -d*cos(pi*(i-1.0)/9),z) for i in range(18)])
        for z,w,d in [(.721,.303,.196),(.84,.288,.193),(.891,.277,.191)]:
            rows.append([idx(s*w*sin(i*pi/11),-d*cos(i*pi/11),z) for i in range(12)])
        rows[3].extend([idx(0,.196*cos(i*pi/7),.721-.048*sin(i*pi/7)) for i in range(1,7)])
        faces.append(rows[0])
        for j,(a,b) in enumerate(zip(rows,rows[1:])):
            for i in range(18 if j<3 else 11):
                k=(i+1)%18
                if j==4:accents[len(faces)]=wine
                elif j==0 or i==5:accents[len(faces)]=ivory
                faces.append((a[i],a[k],b[k],b[i]))
        faces.append(rows[-1])
    geo('Trunks',verts,faces,flame,colors=accents)
trunks()
T('Throat',(0,0,1.338),(0,-.014,1.601),.162,.13,bronze)
def scoop(a):return -.15*max(0,cos(a))**7-.062*max(0,-cos(a))**4
L('Singlet',[(.862,0,0,.272,.184),(.991,0,.004,.264,.184),(1.13,0,.006,.302,.201),(1.367,0,0,.34,.225,scoop),(1.39,0,0,.321,.22,scoop),(1.417,0,0,.244,.173),(1.446,0,0,.139,.133)],flame,n=20,bands={3:ivory,4:bronze,5:bronze})
sweep('Biceps',[(-.246,.002,1.36,.065,.086),(-.287,.002,1.362,.08,.108),(-.323,0,1.317,.118,.143),(-.361,-.003,1.247,.129,.149),(-.394,-.01,1.153,.114,.115),(-.405,-.016,1.052,.086),(-.419,-.057,.957,.101),(-.414,-.119,.803,.063)],bronze,arm,10)
hand((-.405,-.141,.746),.093,bronze,arm,-1)
sweep('Flex',[(.246,.002,1.36,.065,.086),(.287,.002,1.362,.08,.108),(.323,0,1.317,.118,.145),(.388,.003,1.226,.13,.143),(.464,.012,1.116,.096),(.486,-.006,1.054,.091),(.463,-.065,1.003,.092),(.398,-.123,.964,.098),(.313,-.17,.909,.064)],bronze,n=10)
hand((.277,-.181,.889),.086,bronze)
face(-.027,1.696,.245,.206,.229,bronze,shade,3)
eyes(.088,.044,.052,ink,3)
B('Zinc sunscreen',(0,-.249,1.652),(.065,.06,.049),ivory,head)
smile(.133,-.111,ivory,.037,True)
# Golden wave
honey='#ffb321'
L('Crop',[(1.663,0,.067,.213,.14),(1.8,0,.018,.259,.205),(1.909,0,-.003,.245,.209),(1.965,0,.016,.142,.134)],'#e4771b',head)
for s in [-1,1]:
    E('Temple',(s*.213,-.107,1.799),(.041,.063,.109),'#ee8419',head,7,.008*s)
sweep('Quiff',[(-.21,-.078,1.857,.038,.06),(-.115,-.131,1.91,.079,.113),(.061,-.118,1.941,.114,.14),(.193,-.104,1.952,.09,.111),(.266,-.087,2.007,.018,.032)],honey,head,10)
sweep('Cowlick',[(-.07,-.119,1.957,.058),(.073,-.055,2.013,.077),(.179,-.025,2.082,.005)],'#ffd144',head,8)
for s in [-1,1]:
    sweep('Lanyard',[(s*.121,.042,1.446,.014),(s*.147,-.075,1.45,.016),(s*.151,-.155,1.416,.016),(s*.138,-.214,1.353,.017),(s*.012,-.236,1.115,.016)],C.navy,n=6)
silver=mat('#eff9ff',.21,.57)
loop('Whistle loop',(0,-.24,1.119),.029,.01,silver,root,n=9,m=4)
whistle_before=set(root.children)
T('Whistle drum',(-.072,-.254,1.028),(.072,-.254,1.028),.068,.068,silver,n=12)
Q('Mouthpiece',(0,-.304,1.007),(.099,.156,.056),silver,rot=(28,0,0))
Q('Whistle vent',(0,-.35,1.017),(.072,.037,.008),C.navy,rot=(28,0,0))
for s in [-1,1]:
    T('Cap',(s*.068,-.254,1.028),(s*.077,-.254,1.028),.048,.048,cloud,n=9)

bpy.context.view_layer.update()
origin=at((0,-.254,1.028))
for o in set(root.children)-whistle_before:
    o.matrix_world=Matrix.Translation(origin)@Matrix.Rotation(.58,4,'Z')@Matrix.Translation(-origin)@o.matrix_world

# A regular at the chess tables
worker(4,'ChessMan',(-.186,-.045,1.033),(0,-.174,1.144))
old='#efa26a'; oat='#ebc78d'; tea='#ab6534'; grey='#afbed3'
for s in [-1,1]:
    x=s*.103
    shoe(x,.101,.093,nut,coal,s*.227)
    L('Slacks',[(.101,x,0,.066,.068),(.115,x,0,.088,.086),(.146,x,0,.088,.086),(.344,x,-.052,.084,.096),(.64,x*.85,.04,.107,.123)],'#55404a',n=9)
L('Knitted waistcoat',[(.562,0,.035,.213,.161),(.629,0,.034,.224,.172),(.805,0,.06,.197,.168),(.978,0,.036,.224,.196),(1.095,0,-.026,.228,.182),(1.177,0,-.081,.173,.145),(1.201,0,-.115,.102,.111)],oat,n=14,bands={0:tea})
T('Nape',(0,-.105,1.087),(0,-.194,1.253),.079,.083,old)
for s in [-1,1]:
    sweep('V neck',[(0,-.143,.855,.022),(s*.096,-.202,1.044,.024),(s*.131,-.216,1.136,.023),(s*.136,-.031,1.164,.019)],tea,n=6)
patch('Shirt front',[(-.126,-.231,1.14),(0,-.139,.879),(.126,-.231,1.14)],ivory)
for j in range(2):
    E('Button',(0,-.126+.016*j,.684+.098*j),(.017,.018,.017),tea,n=5)
sweep('Shirt sleeve',[(-.158,-.015,1.075,.062),(-.225,-.031,1.026,.086),(-.285,-.052,.827,.07),(-.301,-.098,.765,.077),(-.287,-.197,.746,.07),(-.264,-.26,.778,.054),(-.249,-.305,.8,.056)],ivory,arm,9,{5:cloud})
hand((-.225,-.336,.826),.067,old,arm,-1)
# Chessboard, turned towards the viewer and tucked against the hip.
az=.55; u=Vector((cos(az),sin(az),0)); v=Vector((-sin(az),cos(az),0))
center=Vector((.241,-.097,.637))
def square(x,z,y=0):
    return center+u*x+v*y+Vector((0,0,z))
board=part('Board',square(.245,.108))
Q('Walnut frame',center,(.57,.056,.57),nut,board,(0,0,math.degrees(az)))
Q('Inlay',square(0,0,-.028),(.53,.006,.53),gold,board,(0,0,math.degrees(az)))
grid=[square((i-4)*.063,(j-4)*.063,-.032) for j in range(9) for i in range(9)]
cells=[(j*9+i,j*9+i+1,j*9+i+10,j*9+i+9) for j in range(8) for i in range(8)]
geo('Chess squares',grid,cells,ivory,board,False,{i:coal for i in range(64) if (i//8+i%8)%2==0})
sweep('Carrying arm',[(.145,-.03,1.057,.067),(.235,.023,1.02,.086),(.337,.155,.944,.076),(.46,.173,.818,.073),(.523,.123,.742,.07),(.506,.05,.694,.074),(.451,-.026,.693,.053),(.415,-.072,.711,.054)],ivory,n=9,bands={6:cloud})
hand((.367,-.089,.728),.068,old)
face(-.235,1.291,.192,.184,.184,old,'#d57b57',4)
for s in [-1,1]:
    B('Fluff',(s*.184,-.177,1.333),(.067,.11,.089),grey,head)
    E('Whisker',(s*.177,-.275,1.286),(.037,.053,.076),grey,head)
E('Silver hair',(0,-.101,1.313),(.196,.093,.134),grey,head,10)
eyes(.079,.031,.038,ivory,4)
for s in [-1,1]:
    loop('Spectacles',(s*.084,-.426,1.29),.07,.012,coal,head,normal=(s*.19,-1,0),n=16,m=4)
    T('Temple arm',(s*.149,-.412,1.314),(s*.207,-.24,1.309),.011,.011,coal,head,6)
T('Bridge',(-.023,-.444,1.294),(.023,-.444,1.294),.011,.011,coal,head,6)
B('Nose',(0,-.445,1.241),(.062,.061,.052),'#ef815d',head)
for s in [-1,1]:
    sweep('Moustache',[(0,-.422,1.21,.018),(.047*s,-.426,1.198,.039),(.101*s,-.389,1.18,.027),(.145*s,-.35,1.16,.004)],ivory,head,7)

# Batch rigid geometry only within each pivot. Keep the axes of each
# joined mesh aligned to its pivot, including the two detachable props.
def batch_parts():
    bpy.context.view_layer.update()
    for p in [o for o in bpy.data.objects if o.type=='EMPTY']:
        group=[o for o in p.children if o.type=='MESH']
        bpy.ops.object.select_all(action='DESELECT')
        for o in group:
            o.select_set(True)
        active=group[0]
        bpy.context.view_layer.objects.active=active
        bpy.ops.object.join()
        active.data.transform(p.matrix_world.inverted() @ active.matrix_world)
        if p.parent is None:
            for vertex in active.data.vertices:
                if abs(vertex.co.z)<1e-6:
                    vertex.co.z=0
        active.matrix_world=p.matrix_world
        active.name=active.data.name=p.name+'_mesh'

batch_parts()
done('workers', limit=13000)
