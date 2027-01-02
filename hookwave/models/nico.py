from kit import *
from math import sin, cos, pi, radians, sqrt

start()
skin = '#ffa978'
hair = '#16244c'
lock = '#1e3162'
ink = '#151831'
navy = '#203466'
blue = '#31569c'
yellow = '#ffce0b'
gold = '#ffa813'
black = '#202435'
rubber = '#31394e'
ocean = '#1271cf'
cream = '#fffaf2'

# Sections run around Z from the front. Share vertices between colour bands.
def build(name, rings, color, par, caps=True, closed=True, paint=None, smooth=True):
    n=len(rings[0])
    fs=[]
    cols=[]
    for k in range(len(rings)-1):
        for j in range(n if closed else n-1):
            a,b=k*n+j,k*n+(j+1)%n
            fs.append((a,b,b+n,a+n))
            cols.append(paint(k,j) if paint else color)
    if caps:
        fs.extend([tuple(reversed(range(n))),tuple(range(len(rings)*n-n,len(rings)*n))])
        cols.extend([color,color])
    obj=mesh(name,sum(rings,[]),fs,color,parent=par,smooth=smooth)
    palette=[color]
    for p,c in zip(obj.data.polygons,cols):
        if c not in palette:
            obj.data.materials.append(mat(c))
            palette.append(c)
        p.material_index=palette.index(c)
    return obj

def oval(x,y,z,w,d,n,power=1,turn=0):
    def curve(x):
        return math.copysign(abs(x)**power,x)
    pts=[]
    for i in range(n):
        a=2*pi*i/n
        u,v=w*curve(sin(a)),-d*curve(cos(a))
        pts.append((x+u*cos(turn)-v*sin(turn),y+u*sin(turn)+v*cos(turn),z))
    return pts

def shape(name,rows,col,par,n=10,power=1,paint=None,caps=True):
    return build(name,[oval(x,y,z,w,d,n,power) for z,x,y,w,d in rows],col,par,caps,paint=paint)

def sweep(name,rows,col,par,n=7,axis=(1,0,0),paint=None):
    pts=[Vector(p[:3]) for p in rows]
    loops=[]
    for i,(x,y,z,w,d) in enumerate(rows):
        t=(pts[min(len(pts)-1,i+1)]-pts[max(i-1,0)]).normalized()
        v=t.cross(Vector(axis)).normalized()
        u=v.cross(t)
        loops.append([tuple(pts[i]+u*w*cos(2*pi*j/n)+v*d*sin(2*pi*j/n)) for j in range(n)])
    return build(name,loops,col,par,paint=paint)

def buckle(*args,**kwargs):
    o=box(*args,**kwargs)
    o.modifiers[0].segments=1
    return o

hips=pivot('Hips',(0,0,.831))
head=pivot('Head',(0,0,1.211),hips)

# Swimsuit, padded flotation panels and cinch strap
shape('Neck',[(1.098,0,0,.075,.071),(1.19,0,0,.064,.06),(1.272,0,0,.072,.07)],skin,hips,9,caps=False)
shape('Rash guard',[(.775,0,0,.139,.103),(.856,0,0,.134,.097),
    (.916,0,0,.123,.091),(1.114,0,0,.172,.096),
    (1.153,0,0,.08,.078),(1.166,0,0,.072,.069)],navy,hips,10,caps=False,paint=lambda k,j:blue if k==4 else navy)

def jacket():
    # Each section wraps from the front opening around to the spine.
    rows=[(.886,.143,.112,.012,.0),(.9,.16,.13,.009,.0),(.981,.158,.132,.009,.0),
          (1.031,.18,.153,.01,.0),(1.079,.18,.144,.018,.0),
          (1.131,.169,.115,.061,.0),(1.165,.147,.081,.083,.0),(1.172,.136,.047,.086,.0)]
    for s in (-1,1):
        loops=[]
        for z,w,d,gap,y in rows:
            h=sqrt(1-(gap/w)**2)
            section=[(gap,-d*h+.021),(gap+.003,-d*h+.005),(gap+.014,-d*h),
                 (gap+(w-gap)*.60,-d*h*.865),(w*.91,-d*.60),(w,-d*.24),
                 (w,d*.28),(w*.90,d*.66),(w*.61,d*.94),(0,d),(0,d*.63)]
            loops.append([(s*x,v+y,z) for x,v in section])
        def panel(k,j):
            if j==10:return black
            if j in (5,6) and k<5:return black
            if k==0 or j==0:return gold
            return yellow
        build('Flotation panel',loops,yellow,hips,paint=panel)
jacket()
shape('Zip',[(.888,0,-.105,.014,.009),(.914,0,-.124,.014,.012),(.958,0,-.127,.015,.012),
    (1.033,0,-.146,.015,.011),(1.08,0,-.129,.02,.013),(1.138,0,-.082,.06,.016)],black,hips,8,.55)
belt=[]
for z,pad in [(.921,-.004),(.923,.007),(.972,.007),(.974,-.004)]:
    w,d=.160+pad,.132+pad
    half=[(0,-d),(.023,-d),(.099+pad*.5,-d*.865),(w*.91,-d*.60),(w,-d*.24),
          (w,d*.28),(w*.90,d*.66),(w*.61,d*.94),(0,d)]
    belt.append([(x,y,z) for x,y in half]+[(-x,y,z) for x,y in half[-2:0:-1]])
build('Webbing',belt,black,hips,False)
buckle('Clasp',(0,-.148,.948),(.089,.032,.058),rubber,hips,bevel=.009)
box('Latch',(0,-.166,.949),(.044,.008,.029),gold,hips,bevel=0)
shape('Shorts',[(.687,0,0,.135,.083),(.746,0,.004,.177,.111),
    (.802,0,.002,.165,.11),(.855,0,0,.14,.105),(.867,0,0,.139,.103)],navy,hips,12,
    paint=lambda k,j:blue if k==3 else navy)

for s,side in [(1,'L'),(-1,'R')]:
    arm=pivot('Arm'+side,(s*.163,0,1.102),hips)
    fore=pivot('Fore'+side,(s*.234,.001,.891),arm)
    leg=pivot('Leg'+side,(s*.089,0,.749))
    shape('Sleeve',[(.976,s*.215,0,.059,.064),(.997,s*.211,0,.063,.068),
          (1.073,s*.181,0,.073,.077),(1.119,s*.157,0,.068,.067),
          (1.142,s*.15,0,.047,.046),(1.15,s*.142,0,.021,.026)],navy,arm,9,
          paint=lambda k,j:blue if k==0 else navy)
    shape('Upper arm',[(.865,s*.234,0,.034,.035),(.896,s*.233,0,.046,.046),
          (1.001,s*.21,0,.05,.056)],skin,arm,8)
    shape('Forearm and hand',[(.608,s*.24,-.045,.018,.023),(.623,s*.248,-.046,.032,.041),
          (.673,s*.252,-.045,.041,.052),(.704,s*.25,-.04,.038,.044),
          (.734,s*.247,-.031,.031,.033),(.769,s*.248,-.021,.034,.036),
          (.846,s*.242,-.003,.049,.048),(.89,s*.235,0,.047,.047),
          (.918,s*.228,0,.035,.035)],skin,fore,9)
    ball('Thumb',(s*.231,-.083,.678),(.022,.025,.045),skin,fore,rot=(-24,s*8,0),seg=7)

    def lower(name,rows,col,n=10,**kw):
        return shape(name,[(z,s*x,y,w,d) for z,x,y,w,d in rows],col,leg,n,**kw)
    lower('Shorts cuff',[(.61,.101,-.002,.094,.098),(.632,.100,-.002,.098,.101),
        (.732,.089,0,.099,.111),(.769,.085,0,.089,.104),(.81,.074,0,.07,.074)],navy,12,power=.91,
        paint=lambda k,j:blue if k==0 else (yellow if j==(3 if s>0 else 8) else navy))
    foot=[(.031,-.042,.059,.118),(.057,-.042,.061,.116),
          (.074,-.029,.055,.101),(.097,-.001,.045,.061),(.121,.007,.041,.043)]
    shin=[(.265,.117,.014,.062,.069),(.316,.115,.009,.064,.068),
          (.38,.113,-.006,.057,.058),(.421,.112,-.012,.063,.066),
          (.468,.109,-.006,.066,.068),(.604,.101,0,.084,.086),(.663,.096,0,.084,.089)]
    sole=[oval(s*(.123-.135*y),y,z,w,d,10,.8,s*.135) for z,y,w,d in foot]
    build('Leg',sole+[oval(s*x,y,z,w,d,10) for z,x,y,w,d in shin],skin,leg)
    def shoe(name,rows,col,n=12,power=.8,paint=None):
        loops=[oval(s*(.123-.135*y),y,z,w,d,n,power,s*.135) for z,y,w,d in rows]
        return build(name,loops,col,leg,paint=paint)
    shoe('Sandal sole',[(0,-.045,.069,.13),(.008,-.045,.077,.14),
          (.031,-.045,.077,.14),(.037,-.045,.074,.136)],blue,12,
          paint=lambda k,j:navy if k==0 else ocean)
    strap=[]
    for y,w,h in [(-.118,.055,.053),(-.119,.063,.063),(-.104,.068,.069),(-.045,.072,.087),(-.044,.063,.076)]:
        points=[]
        for j in range(9):
            a=j*pi/8
            dx=w*cos(a)
            points.append((s*(.123-.135*y)+dx,y+s*.135*dx,.025+h*sin(a)**.65))
        strap.append(points)
    build('Slide upper',strap,ocean,leg,False,False,paint=lambda k,j:'#57c6ff' if k==1 else ocean)

# Broad cheeks and a short chin
face=[(1.214,-.04,.044,.059),(1.233,-.038,.092,.105),
      (1.278,-.024,.143,.146),(1.343,-.012,.178,.177),
      (1.416,0,.187,.191),(1.498,.008,.186,.179),
      (1.575,.011,.151,.149),(1.61,.012,.096,.099)]
shape('Face',[(z,0,y,w,d) for z,y,w,d in face],skin,head,16)
# Lay facial features along the planes of the cheeks.
def surface(x,z):
    for (a,y0,w0,d0),(b,y1,w1,d1) in zip(face,face[1:]):
        if a<=z<=b:
            t=(z-a)/(b-a)
            w=w0+t*(w1-w0)
            d=d0+t*(d1-d0)
            for j in range(4):
                sa,sb=sin(j*pi/8),sin((j+1)*pi/8)
                if abs(x)<=w*sb:
                    u=(abs(x)/w-sa)/(sb-sa)
                    return y0+t*(y1-y0)-d*((1-u)*cos(j*pi/8)+u*cos((j+1)*pi/8))
    raise ValueError((x,z))
def eye_ring(x,z,rx,rz,depth,n=14):
    loop=[]
    for j in range(n):
        a=j*2*pi/n
        u,h=x+rx*cos(a),z+rz*sin(a)
        loop.append((u,surface(u,h)-depth,h))
    return loop
for s in [-1,1]:
    ball('Ear',(s*.18,-.011,1.35),(.038,.032,.054),skin,head,rot=(8,s*16,0),seg=8)
    eyes=[eye_ring(s*.077,1.365,.043,.046,d) for d in [-.007,.0035]]
    eyes.append(eye_ring(s*.072,1.367,.029,.043,.006))
    eyes.append(eye_ring(s*.072,1.367,.016,.022,.008))
    build('Eyes',eyes,ink,head,True,paint=lambda k,j:cream if k<2 else ink)
    glint=[eye_ring(s*.072-.008,1.386,.009,.011,d,7) for d in [.002,.010]]
    build('Catchlight',glint,cream,head)
    def stroke(name,rows,color,depth):
        lines=[[(s*x,surface(s*x,h)-d,h) for h,d in ((z,-.005),(z,depth),(z+r,depth),(z+r,-.005))] for x,z,r in rows]
        build(name,lines,color,head,True,False)
    stroke('Lashes',[(.036,1.372,.002),(.048,1.392,.008),(.074,1.403,.011),(.101,1.396,.013),
           (.114,1.38,.017),(.129,1.401,.001)],ink,.0075)
    h=.008 if s==1 else 0
    stroke('Brow',[(.034,1.425,.01),(.054,1.429+h,.016),(.072,1.436+h,.016),(.094,1.443+h,.013),(.123,1.441+h,.002)],hair,.004)
ball('Nose',(0,-.185,1.333),(.013,.015,.012),skin,head,seg=6)
stroke('Smile',[(-.035,1.295,.002),(-.016,1.286,.007),(0,1.285,.009),(.024,1.29,.008),(.044,1.305,.002)],'#772e2c',.005)

# Hair shell, dipping down behind the ears
def caprow(a,i):
    e=(1-cos(a))*.5
    base=1.508-.258*e**1.55
    rows=[(base, .186-.06*e**3,.185-.053*e**3),
          (base+.041,.201-.035*e**3,.205-.032*e**3),
          (1.544-.11*e,.214,.224),(1.59-.036*e,.2,.215),
          (1.628,.154,.162),(1.654,.082,.089),(1.66,.029,.034)]
    z,w,d=rows[i]
    return (sin(a)*w,.018-d*cos(a),z)
build('Midnight bob',[[caprow(j*pi/8,k) for j in range(16)] for k in range(7)],hair,head)
for s in [-1,1]:
    sweep('Temple lock',[(.134*s,-.071,1.569,.042,.04),(.168*s,-.098,1.494,.049,.04),
      (.181*s,-.093,1.413,.029,.027),(.161*s,-.108,1.333,.003,.003)],lock,head)
    sweep('Feather',[(s*.161,.065,1.52,.043,.055),(s*.17,.097,1.417,.043,.063),
        (s*.139,.133,1.328,.042,.058),(s*.126,.188,1.271,.004,.005)],hair,head)
sweep('Side sweep',[(.087,-.137,1.559,.044,.031),(.016,-.179,1.531,.039,.028),
    (-.082,-.17,1.509,.032,.028),(-.149,-.134,1.467,.024,.019),(-.141,-.129,1.409,.002,.002)],lock,head,8,(0,0,1))
sweep('Fringe',[(.045,-.169,1.557,.032,.021),(.097,-.158,1.517,.038,.032),
    (.146,-.135,1.487,.027,.023),(.182,-.115,1.433,.002,.002)],hair,head,7,(0,0,1))

# Short plait swept out from the nape
sweep('Gather',[(-.027,.144,1.407,.071,.078),(-.092,.205,1.368,.066,.062),
    (-.133,.238,1.345,.049,.05)],hair,head)
sweep('Scrunchie',[(-.107,.218,1.36,.061,.058),(-.144,.245,1.342,.06,.056)],yellow,head,9,(0,0,1))
# Plait three strands, crossing over and under in turn.
for i,col in enumerate([hair,lock,'#233968']):
    braid=[]
    across=Vector((.65,0,-.76))
    for j in range(10):
        t=j/9
        a=2*pi*(i/3+t)
        p=Vector((-.128-.19*t,.237+.047*sin(t*pi/2),1.357-.19*t))
        spread=[.24,.84,1,1,1,1,1,.88,.41,.1][j]
        p+=across*(spread*.036*sin(a)) + Vector((0,.021*spread*sin(2*a),0))
        r=.04-.012*t
        if j in (0,9):r=.016
        braid.append((*p,r,r))
    sweep('Plait',braid,col,head,5,(0,1,0))
sweep('Tie',[(-.291,.281,1.198,.052,.051),(-.322,.281,1.163,.046,.046)],yellow,head,8)
sweep('Tail',[(-.308,.282,1.173,.032,.032),(-.343,.278,1.137,.059,.049),
              (-.379,.266,1.08,.036,.029),(-.43,.258,1.073,.002,.002)],hair,head)

# Goggles follow the angle of the forehead
build('Elastic', [[(w*sin(a),.018-d*cos(a),1.49+cos(a)*.052+dz)
       for a in [j*pi/10 for j in range(20)]] for w,d,dz in [(.20,.21,-.023),(.228,.237,-.023),(.228,.237,.022),(.20,.21,.022)]],black,head,False)
buckle('Bridge',(0,-.222,1.553),(.078,.038,.032),gold,head,bevel=.006)
for s in [-1,1]:
    center=Vector((s*.086,-.194,1.552))
    normal=Vector((s*.373,-.823,.43)).normalized()
    right=Vector((-normal.y,normal.x,0)).normalized()
    up=normal.cross(right)
    def frame(x,z,d):
        return tuple(center+x*right+z*up+d*normal)
    profile=[(.077,.068,-.034),(.085,.076,.009),(.079,.072,.027),(.066,.059,.029),(.063,.056,.024)]
    loops=[[frame(w*cos(a),h*sin(a),d) for a in [j*pi/6 for j in range(12)]] for w,h,d in profile]
    build('Goggle rim',loops,gold,head,False,paint=lambda k,j:yellow if k in (1,2) else gold)
    # The diagonal glint shares edges with the glass.
    v=[Vector(p) for p in loops[-1]]
    v.extend([v[3].lerp(v[4],.28),v[6].lerp(v[7],.31)])
    glass=mesh('Lens',v,[(0,1,2,3,12,7),(12,4,13,7),(4,5,6,13),(7,8,9,10,11,0)],
          mat('#163557',.3),parent=head)
    glass.data.materials.append(mat('#a2ecff'))
    glass.data.materials.append(mat('#1b608e'))
    glass.data.polygons[1].material_index=1
    glass.data.polygons[3].material_index=2
    buckle('Goggle hinge',(s*.198,-.119,1.521),(.039,.057,.058),yellow,head,rot=(-12,0,-s*32),bevel=.005)

done('nico', limit=5000)
