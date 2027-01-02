from kit import *
from math import sin, cos, pi, sqrt, radians

start()
skin = '#ffab70'
nose = '#ef8558'
hair = '#4e292a'
chestnut = '#663128'
toffee = '#7a402d'
brow = '#281827'
egg = '#ffbb21'
sun = '#ffda53'
ochre = '#e77c19'
vest = '#69373a'
edge = '#8c4b38'
pants = '#824639'
roll = '#b76b45'
leather = '#653332'
sole = '#452834'
clay = '#b44028'
lid = '#da5129'
rim = '#ff9848'
gold = '#ffbe34'
wine = '#76272a'

# Lofts with optional end caps and material bands between consecutive rows.
def loft(name, rows, color, parent, bands=None, cap=True):
    m = len(rows[0])
    v = [p for row in rows for p in row]
    f = []
    for i in range(len(rows)-1):
        for j in range(m):
            a, b = i*m+j, i*m+(j+1)%m
            f.append((a,b,b+m,a+m))
    if cap in (True, 'base'):
        f.append(tuple(range(m))[::-1])
    if cap in (True, 'end'):
        f.append(tuple(range(len(v)-m,len(v))))
    obj=mesh(name,v,f,color,parent=parent,smooth=True)
    if bands:
        for ids,c in bands:
            obj.data.materials.append(mat(c))
            for k in ids:
                for p in obj.data.polygons[k*m:(k+1)*m]:
                    p.material_index=len(obj.data.materials)-1
    if cap:
        for p in obj.data.polygons[(len(rows)-1)*m:]:
            p.use_smooth=False
    return obj

def signed(x,e):
    return math.copysign(abs(x)**e,x)

# A section is height, side radius, depth radius, fore/aft offset, lateral offset.
def oval(section,n,e=1):
    z,x,y,cy,cx=section
    return [(cx+x*signed(sin(i*2*pi/n),e),cy-y*signed(cos(i*2*pi/n),e),z)
            for i in range(n)]

def form(name, sections, color, parent, n=12, e=1, **kw):
    return loft(name,[oval(s,n,e) for s in sections],color,parent,**kw)

# Vary the thickness normal to a curved centre line. Each station also
# accepts an independent depth for flatter locks, straps and handles.
def sweep(name, stations, axis, color, parent, n=8, **kw):
    rows=[]
    pts=[Vector(p[:3]) for p in stations]
    for i,p in enumerate(pts):
        d=(pts[min(i+1,len(pts)-1)]-pts[max(0,i-1)]).normalized()
        b=d.cross(Vector(axis)).normalized()
        a=b.cross(d)
        u=stations[i][3]
        w=stations[i][4] if len(stations[i])>4 else u
        rows.append([p+a*u*cos(2*pi*j/n)+b*w*sin(2*pi*j/n) for j in range(n)])
    return loft(name,rows,color,parent,**kw)

hips=pivot('Hips',(0,0,.785))
head=pivot('Head',(0,-.067,1.397),hips)
py=-.61
pot=pivot('Pot',(0,py,1.03),hips)

# The shirt and vest are cut from concentric rings so the vest follows
# the belly as the two front edges part.
shirt=[
 (.726,.319,.273,-.044,0),(.749,.357,.296,-.05,0),
 (.795,.373,.305,-.051,0),(.93,.405,.338,-.049,0),
 (1.05,.402,.327,-.044,0),(1.21,.375,.278,-.024,0),
 (1.325,.368,.245,-.004,0),(1.391,.309,.194,-.002,0),
 (1.427,.19,.148,-.024,0)]
form('Sunflower tee',shirt,egg,hips,16,cap='base',bands=[([0],ochre)])
form('Neck',[(1.325,.18,.18,-.044,0),(1.46,.151,.143,-.066,0)],skin,hips,10,cap=False)
form('Rib collar',[(1.371,.234,.209,-.024,0),(1.411,.217,.181,-.027,0),
                    (1.429,.18,.151,-.033,0)],ochre,hips,10,bands=[([1],sun)])

def jerkin():
    rows=[]
    profile=[
        (.747,.421,.35,-.045,33),(.772,.419,.349,-.045,33),
        (.945,.438,.363,-.046,37),(1.095,.422,.338,-.035,33),
        (1.23,.401,.309,-.018,27),(1.363,.381,.259,0,26),
        (1.421,.299,.217,0,34),(1.441,.201,.159,-.026,56)]
    for k,(z,x,y,cy,gap) in enumerate(profile):
        row=[]
        for i in range(19):
            side=1 if i<=9 else -1
            j=min(i,18-i)
            a=radians(gap+(180-gap)*(0 if j==0 else .045+.955*(j-1)/8))
            dz=0
            if k<2: dz=.066*min(1,j*.42)
            if k==5: dz=-.034*sin(a)**2
            row.append((side*(x*sin(a)),cy-y*cos(a),z+dz))
        rows.append(row)
    v=sum(rows,[])
    f=[]
    for k in range(len(rows)-1):
        for j in range(18):
            a=19*k+j
            f.append((a,a+1,a+20,a+19))
    # Return the exposed edges into the shirt.
    border=list(range(19))+[19*k+18 for k in range(1,8)]+list(range(150,132,-1))+[19*k for k in range(6,0,-1)]
    l=len(v)
    for i,j in enumerate(border):
        x,y,z=v[j]
        v.append((x*.76,y*.74,z+(.04 if z<.85 else -.04 if z>1.32 else 0)))
        f.append((j,border[(i+1)%len(border)],l+(i+1)%len(border),l+i))
    o=mesh('Open waistcoat',v,f,vest,parent=hips,smooth=True)
    o.data.materials.append(mat(edge))
    for i,p in enumerate(o.data.polygons):
        if i<18 or (i<126 and i%18 in (0,17)):
            p.material_index=1
jerkin()

# Loose trousers and turned-up cuffs.
form('Trouser seat',[(.539,.236,.177,.005,0),(.612,.328,.226,0,0),
    (.697,.348,.227,-.009,0),(.773,.293,.212,-.032,0)],pants,hips,12,cap='base')
for s,side in [(1,'L'),(-1,'R')]:
    leg=pivot('Leg'+side,(s*.169,0,.673))
    form('Bloomers '+side,[
        (.324,.11,.115,.004,.22*s),(.383,.173,.183,0,.215*s),
        (.47,.19,.207,0,.202*s),(.604,.203,.234,-.003,.18*s),
        (.692,.177,.203,-.018,.166*s),(.737,.143,.176,-.026,.16*s)],pants,leg,12,cap='end')
    form('Cuff '+side,[(.255,.133,.138,0,.22*s),(.269,.154,.158,0,.22*s),
        (.336,.165,.172,0,.22*s),(.351,.152,.158,0,.22*s)],roll,leg,10)
    form('Calf '+side,[(.081,.084,.084,.019,.223*s),(.288,.107,.102,.014,.22*s)],skin,leg,9,cap=False)
    # Splay the sandals a little.
    def foot(p):
        x,y,z=p
        a=radians(12)
        return (s*(.223+x*cos(a)-y*sin(a)),x*sin(a)+y*cos(a),z)
    def shoe(name,sections,c):
        return loft(name+' '+side,[[foot(p) for p in oval((z,x,y,cy,0),12,.69)]
                                   for z,x,y,cy in sections],c,leg)
    shoe('Outsole',[(0,.122,.197,-.077),(.019,.135,.208,-.077),
                    (.058,.133,.208,-.077)],sole)
    shoe('Foot',[(.045,.119,.193,-.078),(.097,.118,.188,-.08),
                  (.136,.098,.131,-.025),(.151,.079,.086,-.003)],skin)
    for i,(y,z,w) in enumerate([(-.186,.143,.031),(-.112,.162,.023)]):
        # Broad leather arches seated in the sole on both sides.
        rows=[]
        arch=[(-.121,.042),(-.124,.101),(-.09,z-.009),(0,z),
               (.09,z-.009),(.124,.101),(.121,.042)]
        for off in [-w,w]:
            rows.append([foot((x,y+off,h+(off*.21 if h>.101 else 0))) for x,h in arch])
        mesh('Sandal band '+side,rows[0]+rows[1],
             [(j,j+1,j+8,j+7) for j in range(6)],leather if i else roll,
             parent=leg,smooth=True,thick=.017)

# Soft cheeks, little ears, raised brows and startled eyes.
form('Face',[
    (1.369,.091,.095,-.112,0),(1.391,.156,.161,-.116,0),
    (1.436,.211,.199,-.107,0),(1.503,.241,.223,-.092,0),
    (1.566,.236,.22,-.086,0),(1.652,.225,.211,-.078,0),
    (1.731,.206,.19,-.065,0),(1.793,.144,.141,-.059,0),
    (1.815,.067,.07,-.059,0)],skin,head,16,.89,cap='base')

def bead(name,at,r,c,par=head,n=8,rot=(0,0,0)):
    if name=='Ear':
        return ball(name,at,r,c,par,seg=7)
    x,y,z=r if isinstance(r,tuple) else (r,r,r)
    v=[(0,-y,0)]
    levels=[.54,.88,1] if name in ('Wide eye','Button nose') else [.77,1]
    if name in ('Tongue','Catchlight','Inner ear'):
        levels=[1]
    for k,h in enumerate(levels):
        for i in range(n):
            t=2*pi*i/n
            v.append((x*h*cos(t),-y*sqrt(1-h*h) if h<1 else .25*y,z*h*sin(t)))
    f=[(0,1+i,1+(i+1)%n) for i in range(n)]
    for k in range(len(levels)-1):
        for i in range(n):
            a,b=1+i+k*n,1+(i+1)%n+k*n
            f.append((a,a+n,b+n,b))
    return mesh(name,v,f,c,at,par,rot,True)

for s in [-1,1]:
    bead('Ear',(s*.232,-.058,1.522),(.052,.046,.067),skin)
    bead('Inner ear',(s*.25,-.082,1.525),(.024,.022,.033),nose,n=8,rot=(0,0,s*22))
    bead('Wide eye',(s*.087,-.284,1.573),(.063,.034,.075),C.white,n=14,rot=(-8,-s*6,s*15))
    bead('Pupil',(s*.076,-.309,1.564),(.03,.018,.041),brow,n=11,rot=(-8,0,s*13))
    bead('Catchlight',(s*.076-.008,-.32,1.578),(.012,.013,.012),C.white,n=7)
    sweep('Eyebrow',[(s*x,y,z+(.01 if s==1 else -.003),r) for x,y,z,r in [
        (.031,-.277,1.679,.008),(.052,-.279,1.694,.018),
        (.086,-.269,1.7,.02),(.123,-.253,1.683,.017),
        (.153,-.233,1.652,.004)]],(0,1,0),brow,head,6)
bead('Button nose',(0,-.311,1.515),(.042,.033,.028),nose,n=9)
bead('Oh',(0,-.304,1.456),(.033,.013,.023),brow,n=10,rot=(9,0,0))
bead('Tongue',(0,-.312,1.448),(.019,.008,.008),C.coral,n=6)

# The hair cap rises at the forehead and comes down to the nape.
rows=[]
for k in range(6):
    row=[]
    for i in range(16):
        t=2*pi*i/16
        h=max(cos(t),0)
        z=1.493+.218*h**.87+.05*cos(t)
        r=[.89,1,1.02,.92,.67,.32][k]
        row.append((.254*r*sin(t),-.057-.251*r*cos(t),
            [z,z+.035,1.663+.131*h,1.761+.049*h,1.813+.015*h,1.844][k]))
    rows.append(row)
rows.insert(0,[(x*.77,(y+.05)*.64-.064,1.55+(z-1.55)*.67) for x,y,z in rows[0]])
loft('Chocolate mop',rows,hair,head,cap='end')
def lock(name,pts,c=chestnut,axis=(0,1,0)):
    sweep(name,pts,axis,c,head,7)
lock('Cowlick', [(-.073,-.144,1.746,.062),(-.055,-.156,1.804,.072),
                 (-.002,-.136,1.837,.048),(.067,-.111,1.85,.028),
                 (.115,-.086,1.879,.002)],toffee)
lock('Quiff',[(.001,-.201,1.751,.049),(.074,-.188,1.795,.074),
              (.151,-.157,1.82,.057),(.223,-.124,1.808,.036),
              (.268,-.095,1.849,.002)])
lock('Fringe',[(-.008,-.207,1.747,.048),(-.076,-.202,1.792,.061),
               (-.152,-.169,1.803,.052),(-.207,-.15,1.8,.029),
               (-.24,-.096,1.844,.003)])
for s in [-1,1]:
    def tuft(points,c):
        lock('Tousled lock',[(s*x,y,z,r) for x,y,z,r in points],c)
    tuft([(.106,-.15,1.762,.072),(.185,-.143,1.74,.079),
          (.242,-.113,1.714,.055),(.285,-.09,1.718,.027),
          (.318,-.074,1.765,.002)],chestnut)
    tuft([(.125,.028,1.71,.092),(.201,.041,1.672,.091),
          (.254,.061,1.635,.057),(.298,.074,1.635,.024),(.331,.077,1.665,.002)],hair)
    tuft([(.024,.075,1.737,.072),(.111,.119,1.765,.087),
          (.179,.14,1.747,.064),(.244,.146,1.749,.034),(.28,.157,1.78,.002)],chestnut)
    tuft([(.169,-.117,1.731,.055),(.207,-.143,1.661,.044),
          (.215,-.13,1.59,.033),(.213,-.123,1.55,.004)],hair)

# Wide sleeves, elbows set out from the body and forearms coming in
# underneath the ear handles.
for s,side in [(1,'L'),(-1,'R')]:
    arm=pivot('Arm'+side,(s*.345,0,1.304),hips)
    fore=pivot('Fore'+side,(s*.45,-.254,1.023),arm)
    def limb(name,pts,c,par,n=10,**kw):
        return sweep(name+' '+side,[(s*x,y,z,*r) for x,y,z,*r in pts],(1,0,0),c,par,n,**kw)
    limb('Sleeve',[(.287,.044,1.37,.076),(.34,.007,1.337,.141),(.364,-.031,1.3,.16),
        (.395,-.081,1.238,.168),(.425,-.159,1.151,.148),
        (.429,-.17,1.136,.134)],egg,arm,12,bands=[([4],sun)])
    limb('Upper arm',[(.408,-.117,1.206,.117),(.445,-.218,1.066,.123),
        (.451,-.267,1.006,.113),(.452,-.297,.972,.077),
        (.453,-.31,.96,.043)],skin,arm,cap='end')
    limb('Forearm',[(.456,-.201,1.035,.077),(.447,-.263,1.014,.116),
        (.419,-.35,1.012,.118),(.369,-.458,1.021,.102),
        (.307,-.551,.998,.064)],skin,fore)
    limb('Palm',[(.343,-.494,1.015,.06),(.306,-.558,.997,.082),
        (.283,-.618,.99,.08),(.272,-.664,.991,.069),
        (.248,-.691,.992,.045)],skin,fore,9,cap='end')
    limb('Thumb',[(.31,-.523,1.025,.044),(.295,-.516,1.078,.041),
        (.275,-.533,1.127,.039),(.26,-.577,1.14,.032),(.254,-.595,1.137,.017)],skin,fore,7,cap='end')
    for i in range(3):
        z=1.043-.039*i
        sweep('Fingers '+side,[(s*.287,-.65,z,.031),(s*.262,-.695,z,.029),
              (s*(.219-.005*i),-.712,z+.003,.026),(s*(.19-.007*i),-.705,z+.007,.012)],
              (0,0,1),skin,fore,6)

# Red earthenware casserole.
def pottery(name,prof,c,bands=(),n=18):
    form(name,[(z,r,r,py,0) for r,z in prof],c,pot,n,bands=bands,cap='end' if c==gold else True)
pottery('Glazed bowl',[(.133,.89),(.151,.902),(.19,.942),(.211,1.005),
          (.216,1.074),(.225,1.086),(.225,1.107),(.211,1.114)],
         clay,[([0],wine),([4,5,6],rim)])
pottery('Domed lid',[(.209,1.108),(.221,1.125),(.213,1.136),
                (.166,1.165),(.095,1.184),(.028,1.19)],lid,[([0],wine)])
pottery('Lid grip',[(.031,1.18),(.029,1.204),(.054,1.218),
              (.05,1.241),(.032,1.248)],gold,[([0],wine)],10)
for s in [-1,1]:
    sweep('Pot ear',[(s*x,py+y,z,.023) for x,y,z in [
        (.183,.058,1.07),(.26,.059,1.095),(.327,.035,1.099),
        (.327,-.048,1.089),(.266,-.084,1.078),(.183,-.064,1.062)]],
        (0,0,1),clay,pot,6)

sweep('Steam',[(-.119,py,1.165,.006),(-.139,py,1.207,.017),
        (-.142,py,1.24,.02),(-.117,py,1.276,.016),
        (-.111,py,1.31,.01),(-.13,py,1.35,.001)],(0,1,0),'#fff4dc',pot,6)

done('barney', limit=5500)
