from kit import *
from math import cos, sin, pi

start()
brown='#78402c'
dark='#512b24'
paw='#633126'
honey='#bd7240'
sand='#f2b579'
ink='#211d29'
visor='#252337'
scarlet='#f6191f'
ruby='#ab0d1d'
flame='#ff5504'
hem='#d94209'
lemon='#ffcc0b'
gold='#fa9806'
milk='#fff1d2'

hips=pivot('Hips',(0,.015,.258))
head=pivot('Head',(0,-.02,.564),hips)
hat=pivot('Hat',(0,-.032,.778),head)
tail=pivot('Tail',(0,.158,.113))
foot=pivot('FootR',(-.163,-.182,.102))

# Closed surfaces through a succession of cross sections.
def skin(name,rows,col,par=None,paint=None,at=(0,0,0),rot=(0,0,0)):
    n=len(rows[0])
    v=sum(rows,[])
    f=[]
    for j in range(len(rows)-1):
        for i in range(n):
            a=j*n+i
            b=j*n+(i+1)%n
            f.append((a,b,b+n,a+n))
    f.extend([tuple(reversed(range(n))), tuple(range(len(v)-n,len(v)))])
    o=mesh(name,v,f,col,at=at,parent=par,rot=rot,smooth=True)
    for k,c in (paint or {}).items():
        if isinstance(c,str): c=mat(c)
        if c not in list(o.data.materials): o.data.materials.append(c)
        idx=list(o.data.materials).index(c)
        for p in o.data.polygons[k*n:(k+1)*n]: p.material_index=idx
    return o

def angles(n): return [i*2*pi/n for i in range(n)]
def hull(name,prof,col,par=None,n=18,paint=None,warp=None,**kw):
    rows=[]
    for j,(z,rx,ry,y0) in enumerate(prof):
        row=[]
        for a in angles(n):
            x,y=rx*sin(a),y0-ry*cos(a)
            row.append(warp(j,a,x,y,z) if warp else (x,y,z))
        rows.append(row)
    return skin(name,rows,col,par,paint,**kw)

hull('Rump',[(0,.156,.135,.045),(.019,.206,.174,.041),(.067,.248,.209,.036),
    (.145,.266,.22,.028),(.216,.257,.206,.017),(.302,.216,.18,.008),
    (.357,.142,.132,.006),(.372,.073,.08,0)],brown,n=18)

# The tail lies flat, curving from the rump to a rounded tip.
trail=[(0,.117,.132,.114,.086),(0,.226,.103,.113,.092),
       (-.021,.322,.085,.105,.085),(-.08,.393,.069,.096,.068),
       (-.17,.437,.062,.096,.062),(-.28,.45,.057,.088,.057),
       (-.39,.439,.05,.075,.048),(-.482,.407,.042,.048,.032),
       (-.537,.382,.044,.023,.019),(-.551,.375,.044,.009,.009)]
sections=[]
for j,(x,y,z,r,h) in enumerate(trail):
    p,q=trail[max(0,j-1)],trail[min(len(trail)-1,j+1)]
    u=Vector((q[1]-p[1],p[0]-q[0])).normalized()
    sections.append([(x+r*cos(a)*u.x,y+r*cos(a)*u.y,z+h*sin(a)) for a in angles(12)])
skin('Tail fur',sections,brown,tail)

for s,side in [(-1,'R'),(1,'L')]:
    par=foot if s<0 else None
    ball('Haunch'+side,(s*.156,-.14,.114),(.117,.175,.112),brown,rot=(0,0,s*10),seg=10)
    # Local sole faces forwards, with toes up and out.
    def sole(j,a,x,y,z):
        if y>0:
            y+=.01*cos(8*a)*(y/.117)**2
        return (x*(1+.16*y/.117),y,z)
    loc=(s*.177,-.279,.108)
    tilt=(76,s*10,s*13)
    flipper=hull('Flipper'+side,[(-.079,.049,.063,0),(-.04,.083,.097,0),(.016,.093,.117,0),
        (.044,.084,.106,0),(.056,.066,.077,-.016)],paw,par,n=16,warp=sole,at=loc,rot=tilt)
    # Pads are on the flat part of each sole.
    for i,(x,y,w,h) in enumerate([(0,-.029,.05,.04),(-.04,.03,.018,.024),
                                 (0,.048,.019,.024),(.04,.03,.018,.024)]):
        hull('Pad'+side+str(i),[(.043,w,h,y),(.06,w*.92,h*.92,y)],'#432329',par,n=10 if not i else 7,
             warp=lambda j,a,u,v,z:(x+u,v,z),at=loc,rot=tilt)
    for obj in [flipper]+[bpy.data.objects['Pad'+side+str(i)] for i in range(4)]:
        obj.data.transform(obj.rotation_euler.to_matrix().to_4x4())
        obj.rotation_euler=(0,0,0)

# Wrap the jacket and both stripes in a single surface.
def jacket(j,a,x,y,z):
    return (x,y,z-(.022 if j<9 else .03)*cos(a)**2-.006*cos(a))
hull('Life jacket',[(.226,.221,.188,.013),(.235,.261,.223,.01),(.254,.277,.23,.01),
    (.30,.275,.235,.009),(.352,.267,.227,.008),(.403,.254,.215,.006),
    (.452,.242,.207,.004),(.504,.239,.197,.002),(.53,.223,.188,.001),
    (.564,.205,.176,0),(.597,.176,.161,0)],flame,hips,20,
    {0:hem,3:milk,6:milk},jacket)
def collar(j,a,x,y,z):
    return (x,y,z-.074*max(0,cos(a))**5)
hull('Padded collar',[(.536,.209,.189,0),(.558,.236,.213,-.001),
    (.588,.24,.22,-.003),(.618,.222,.207,-.002),(.626,.194,.183,-.002),
    (.61,.166,.16,0)],flame,hips,20,{0:hem},collar)
# A narrow contrasting zip follows the changing girth of the jacket.
skin('Zip',[[(.0055*sin(a),y-.005*cos(a),z) for a in angles(5)]
     for y,z in [(-.216,.22),(-.22,.233),(-.227,.278),(-.218,.33),(-.209,.381),(-.203,.432),(-.193,.488)]],hem,hips)
for name,at,size,c,b in [
    ('Buckle backing',(0,-.232,.304),(.134,.03,.072),visor,.011),
    ('Clasp',(0,-.254,.304),(.1,.029,.066),lemon,.012),
    ('Catch',(0,-.271,.304),(.045,.014,.041),gold,.006)]:
    box(name,at,size,c,hips,bevel=b).modifiers[0].segments=1
for s,side in [(-1,'R'),(1,'L')]:
    arm=pivot('Arm'+side,(s*.207,-.004,.485),hips)
    rows=[]
    for x,y,z,rx,ry in [(.232,-.181,.238,.025,.023),(.248,-.174,.249,.052,.049),
            (.262,-.148,.282,.07,.07),(.274,-.107,.342,.079,.084),
            (.262,-.057,.412,.085,.089),(.235,-.027,.476,.078,.074),
            (.211,-.018,.519,.058,.052),(.20,-.015,.532,.028,.028)]:
        rows.append([(s*x+rx*sin(a),y-ry*cos(a),z) for a in angles(12)])
    skin('Forepaw'+side,rows,brown,arm,{0:paw,1:paw})
    hull('Thumb'+side,[(.263,.011,.012,0),(.278,.027,.025,0),(.303,.026,.027,0),
                       (.328,.014,.012,0)],paw,arm,n=8,at=(s*.219,-.191,0))

# A broad cheek line and a short, projecting muzzle.
cheeks=hull('Cheeks',[(.536,.088,.089,-.048),(.555,.154,.147,-.056),
    (.592,.211,.19,-.056),(.64,.248,.217,-.052),(.694,.263,.225,-.043),
    (.747,.252,.213,-.035),(.796,.225,.195,-.029),(.838,.186,.16,-.026),
    (.856,.116,.117,-.02)],brown,head,20)
blaze=hull('Face blaze',[(.582,.086,.067,-.174),(.617,.152,.083,-.178),(.665,.201,.111,-.181),
    (.717,.19,.109,-.177),(.762,.158,.095,-.172),(.792,.098,.075,-.157)],
    honey,head,18)
muzzle=hull('Muzzle',[(.566,.056,.05,-.197),(.583,.107,.072,-.214),(.613,.15,.086,-.226),
    (.647,.161,.086,-.236),(.677,.133,.075,-.236),(.701,.063,.043,-.236)],
    sand,head,20)
hull('Nose',[(.653,.012,.016,-.319),(.66,.028,.022,-.321),(.678,.049,.029,-.322),
    (.695,.051,.028,-.32),(.706,.036,.021,-.318),(.71,.016,.012,-.315)],
    mat('#211923',.32),head,12)
bpy.context.view_layer.update()
def surface(x,z,objects):
    hits=[o.ray_cast((x,-.5,z),(0,1,0)) for o in objects]
    return min(p.y for hit,p,_,_ in hits if hit)
skin('Mouth', [[(x,surface(x,.613,[muzzle])+.006*cos(a),.613+.006*sin(a))
    for a in angles(6)] for x in [-.06,-.045,0,.045,.06]],ink,head)
tube('Philtrum',(0,-.312,.615),(0,-.325,.661),.0037,.004,ink,head,seg=6)

# Eye outlines, pupils and lids share the same half-closed upper edge.
for s,side in [(-1,'R'),(1,'L')]:
    def eye(u,v,d=0):
        x,z=s*(.105+u),.719+v+.061*u
        return (x,surface(x,z,[blaze,cheeks])-d,z)
    def patch(name,w,h,off,base,depth,c):
        pts=[eye(off-w*cos(i*pi/10),base-h*sin(i*pi/10),depth) for i in range(11)]
        pts+=[eye(off+w*.55,base,depth),eye(off,base,depth),eye(off-w*.55,base,depth)]
        pts.append(eye(off,base-h*.44,depth+.001))
        fs=[(14,i,(i+1)%14) for i in range(14)]
        if s<0: fs=[f[::-1] for f in fs]
        mesh(name+side,pts,fs,c,parent=head,smooth=True)
    patch('Eye rim',.056,.038,0,.001,.003,dark)
    patch('Sclera',.049,.031,0,0,.005,milk)
    patch('Iris',.027,.029,-.006,0,.009,'#8b451d')
    patch('Pupil',.019,.024,-.006,0,.012,ink)
    hull('Gleam'+side,[(-.006,.003,.003,0),(0,.007,.007,0),(.006,.003,.003,0)],milk,
            head,5,at=eye(-.012,-.011,.014))
    path('Lid'+side,[eye(-.057,0,.004),eye(0,.002,.014),eye(.061,0,.004)],.008,dark,head,seg=4)
    for j,(z,end) in enumerate([(.651,.676),(.641,.631),(.63,.586)]):
        path('Whisker'+side+str(j),[(s*.087,-.277,z),(s*.173,-.309,(z+end)/2+.009),
              (s*(.242-.009*j),-.305,end)],.0042,milk,head,seg=4,taper=.36)

# Cap, with a sweeping bill under the gold cord.
def rake(j,a,x,y,z):
    return (x,y,z-.107*(y+.028))
def crown(j,a,x,y,z):
    return (x,y,z-(.107 if j<3 else .158)*(y+.028))
hull('Cap band',[(.748,.222,.205,-.028),(.76,.253,.23,-.028),(.818,.268,.236,-.028),
     (.845,.252,.222,-.028)],visor,hat,20,warp=rake)
hull('Crown',[(.807,.241,.207,-.022),(.82,.286,.261,-.017),
    (.856,.323,.293,-.022),(.9,.333,.304,-.026),(.944,.305,.284,-.04),
    (.982,.248,.23,-.052),(1.004,.163,.16,-.056),(1.019,.079,.079,-.056)],
    C.white,hat,22,warp=crown)
bill=[]
for a in [i*pi/36 for i in range(-16,17,2)]:
    edge=cos(a)**1.4
    row=[]
    for t,h in [(0,0),(.89,0),(1,.005),(1,.015),(.94,.02),(0,.02)]:
        row.append(((.237+.048*t)*sin(a),-.038-(.204+.121*t)*cos(a),
            .728+.052*edge-.017*t*edge+h))
    bill.append(row)
skin('Peak',bill,ink,hat)
skin('Gold braid',[[((.263+.017*cos(b))*sin(a),-.028-(.236+.017*cos(b))*cos(a),
    .8+.025*cos(a)+.017*sin(b)) for b in angles(6)] for a in
    [i*pi/20 for i in range(-6,7)]],lemon,hat)
for s,side in [(-1,'R'),(1,'L')]:
    ball('Cap stud'+side,(s*.213,-.168,.809),.022,gold,hat,seg=6)

# Over-the-cap padded headphone band. Soft rectangular section.
arch=[]
arc=[(-.283,.766),(-.309,.81),(-.335,.858),(-.343,.899),(-.337,.93),(-.321,.959),
    (-.276,.997),(-.196,1.02),(-.102,1.032),(0,1.036)]
arc+= [(-x,z) for x,z in arc[-2::-1]]
for j,(x,z) in enumerate(arc):
    p,q=arc[max(0,j-1)],arc[min(len(arc)-1,j+1)]
    u=Vector((p[1]-q[1],q[0]-p[0])).normalized()
    arch.append([(x+r*u.x,y-.056+.235*(z-.75),z+r*u.y) for r,y in
        [(-.018,-.045),(-.01,-.054),(.009,-.054),(.018,-.045),
         (.018,.045),(.009,.054),(-.01,.054),(-.018,.045)]])
skin('Headband',arch,scarlet,head)
for s,side in [(-1,'R'),(1,'L')]:
    hull('Headphone'+side,[(-.058,.087,.087,0),(-.046,.108,.108,0),(-.018,.115,.115,0),
        (.002,.114,.114,0),(.012,.12,.12,0),(.047,.118,.118,0),
        (.061,.103,.103,0),(.064,.091,.091,0),(.078,.084,.084,0)],
        scarlet,head,18,{0:ink,1:ink,2:ink,3:ruby,6:ruby},
        at=(s*.281,-.071,.733),rot=(0,s*90,-s*29))

assert tris() <= 6000
done('dongci', limit=6000)
