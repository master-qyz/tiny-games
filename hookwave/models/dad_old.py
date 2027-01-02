from kit import *
from math import sin, cos, pi

start()
skin='#ed925c'
nose='#f77b51'
blue='#2557a0'
trim='#ffe2ae'
denim='#614039'
hem='#bd8963'
leather='#93472a'
sole='#46272a'
strap='#b26331'
iron='#514650'
silver='#afa9ae'
grey='#817985'
white='#ffefd7'
pearl='#e1d8cf'
brass='#ffbc34'

# Build cross sections in world space, keeping only the rings needed by the silhouette.
def shell(name,rows,col,par=None):
    n=len(rows[0])
    v=[tuple(a) for row in rows for a in row]
    f=[tuple(range(n))[::-1]]
    for k in range(len(rows)-1):
        for i in range(n):
            a=k*n+i
            b=k*n+(i+1)%n
            f.append((a,b,b+n,a+n))
    f.append(tuple(range(len(v)-n,len(v))))
    return mesh(name,v,f,col,parent=par,smooth=True)

def oval(name,sections,col,par=None,n=12,warp=None):
    rows=[]
    for x,y,z,w,d in sections:
        row=[]
        for i in range(n):
            a=2*pi*i/n
            row.append((x+w*cos(a),y+d*sin(a),z+(warp(a,w,d) if warp else 0)))
        rows.append(row)
    return shell(name,rows,col,par)

# Oriented elliptical section, with the second radius in the 'up' direction.
def sweep(name,sections,col,par=None,n=8,up=(0,0,1)):
    rows=[]
    points=[Vector(p[:3]) for p in sections]
    for i,(p,s) in enumerate(zip(points,sections)):
        t=(points[min(i+1,len(points)-1)]-points[max(i-1,0)]).normalized()
        u=Vector(up).cross(t).normalized()
        v=t.cross(u)
        w,h=s[3],s[-1]
        rows.append([p+w*cos(2*pi*j/n)*u+h*sin(2*pi*j/n)*v for j in range(n)])
    return shell(name,rows,col,par)

def plum(name,p,r,col,par=None,n=8,rot=(0,0,0)):
    # Small rounded details only need three or four intermediate rings.
    m=3 if n<8 else 4
    if name.startswith('Glint'): m=2
    if n<=6: n=5
    elif n==7: n=6
    axis=max(range(3),key=lambda j:r[j])
    def point(z,x=0,y=0):
        return tuple(r[i]*(z,x,y)[(i-axis)%3] for i in range(3))
    v=[point(-1)]
    f=[]
    for i in range(m):
        a=pi*((i+1)/(m+1)-.5)
        for j in range(n):
            b=2*pi*j/n
            v.append(point(sin(a),cos(a)*cos(b),cos(a)*sin(b)))
            l=1+i*n+j
            k=1+i*n+(j+1)%n
            if i: f.append((l-n,k-n,k,l))
            else: f.append((0,k,l))
    v.append(point(1))
    for i in range(n):
        f.append((1+(m-1)*n+i,1+(m-1)*n+(i+1)%n,len(v)-1))
    return mesh(name,v,f,col,p,par,rot,True)

hips=pivot('Hips',(0,.03,.233))
head=pivot('Head',(0,-.075,.652),hips)
arms={}
for s,k in [(-1,'R'),(1,'L')]:
    arm=pivot('Arm'+k,(s*.297,.002,.598),hips)
    fore=pivot('Fore'+k,(s*.398,-.17,.42),arm)
    arms[k]=(arm,fore)
right=arms['R'][1]
left=arms['L'][1]

# Seat, flared knees and folded shins.
oval('Seat',[(0,.083,0,.177,.142),(0,.062,.043,.264,.212),
    (0,.05,.151,.326,.246),(0,.033,.263,.323,.238)],denim,n=12)
for s,k in [(-1,'R'),(1,'L')]:
    sweep('Knee.'+k,[(s*.09,.054,.15,.144,.136),(s*.25,.016,.167,.183,.161),
       (s*.364,-.098,.206,.169,.160),(s*.394,-.185,.211,.148,.153),
       (s*.362,-.247,.19,.134,.135),(s*.279,-.27,.178,.112,.11),
       (s*.178,-(.345 if s<0 else .262),(.213 if s<0 else .12),.092,.095)],denim,n=10)
    a=Vector((s*.212,-(.322 if s<0 else .265),(.201 if s<0 else .133)))
    b=Vector((-s,-(.76 if s<0 else .07),(.28 if s<0 else -.38))).normalized()
    sweep('Trouser roll.'+k,[(*(a+b*t),r,r) for t,r in
        [(-.048,.104),(-.034,.12),(.034,.11),(.046,.095)]],hem,n=9)

sweep('Shin and bare foot.R',[(-.195,-.334,.208,.083),(-.123,-.403,.222,.076),
    (-.012,-.458,.181,.074),(.064,-.462,.122,.064,.074),
    (.116,-.455,.072,.069,.080),(.169,-.472,.066,.078,.066),
    (.237,-.501,.051,.096,.051),(.258,-.509,.044,.072,.037)],skin,n=10)
for i in range(4):
    r=.038-i*.003
    plum('Toe %d'%i,(.226+.022*i,-.589+.044*i,r*sin(pi/3)),(.057-.005*i,r,r),skin,n=7,rot=(0,0,-39))

sweep('Boot shaft',[(.188,-.264,.13,.078),(.11,-.25,.096,.082),
   (-.035,-.267,.085,.078),(-.166,-.338,.078,.073),(-.221,-.438,.08,.068)],leather,n=8)
sweep('Boot welt',[(.155,-.26,.116,.084),(.136,-.258,.111,.096),
    (.084,-.255,.1,.094),(.071,-.256,.098,.085)],strap,n=8)
# Broad toe, raised instep and flat sole.
def shoe(name,sections,col):
    rows=[]
    for x,y,z,w,d in sections:
        row=[]
        for j in range(12):
            a=2*pi*j/12
            row.append((x-.073+.94*w*cos(a),y-.103+1.03*d*sin(a)+.50*w*cos(a),z*.92))
        rows.append(row)
    return shell(name,rows,col)
shoe('Boot sole',[(-.221,-.373,0,.16,.094),(-.221,-.373,.012,.17,.104),
     (-.221,-.373,.052,.165,.101)],sole)
boot=shoe('Boot',[(-.221,-.373,.04,.162,.097),(-.224,-.376,.09,.166,.099),
     (-.238,-.382,.145,.149,.096),(-.207,-.373,.181,.098,.079),
     (-.169,-.359,.204,.061,.06)],leather)
for i in range(2):
    lace=[]
    for j in range(4):
        x=-.221-.043*i-.023*j
        z=.083+.025*j-.006*i
        hit,p,_,_=boot.ray_cast((x,-1,z),(0,1,0))
        assert hit
        lace.append((x,p.y+(.004 if j in [0,3] else -.005),z,.011))
    sweep('Lace',lace,brass,n=5)

# Round belly and high-waisted dungarees
shirt=oval('Shirt',[(0,.026,.222,.263,.191),(0,.02,.326,.317,.249),
    (0,.006,.485,.347,.262),(0,.012,.599,.345,.237),
    (0,.018,.662,.269,.194),(0,0,.692,.145,.136)],blue,hips,12)
oval('Overalls',[(0,.035,.183,.306,.224),
     (0,.015,.331,.334,.258),
     (0,.013,.391,.327,.256)],denim,hips,12)
# Suspenders follow the curve of the shirt over both shoulders.
for s,k in [(-1,'R'),(1,'L')]:
    rows=[]
    for x,degrees in [(.155,-32),(.18,0),(.189,22),(.19,39),(.183,57),
                      (.178,78),(.169,103),(.16,119),(.146,134),(.142,144),(.119,158),(.08,181),(.043,207)]:
        a=math.radians(degrees)
        normal=Vector((0,-cos(a),sin(a)))
        row=[]
        for t,h in [(-.03,.015),(.03,.015),(.03,-.012),(-.03,-.012)]:
            ray=Vector((s*(x+t),.008,.49))+normal
            hit,p,_,_=shirt.ray_cast(ray,-normal)
            assert hit
            row.append(p+(h+(.006 if 103<=degrees<=144 else 0))*normal)
        rows.append(row)
    shell('Suspender.'+k,rows,strap,hips)
    box('Buckle.'+k,(s*.182,-.222,.492),(.076,.025,.046),brass,hips,
         rot=(-8,0,s*27),bevel=0)
    box('Buckle inset.'+k,(s*.182,-.236,.493),(.047,.011,.019),leather,hips,
         rot=(-8,0,s*27),bevel=0)

# Heavy arms with turned-back shirt cuffs
for s,k in [(-1,'R'),(1,'L')]:
    arm,fore=arms[k]
    sweep('Sleeve.'+k,[(s*.222,.023,.571,.11,.107),(s*.285,.019,.581,.146,.145),
          (s*.332,-.001,.576,.15,.154),
          (s*.364,-.029,.554,.144,.149),(s*.397,-.092,.496,.127,.131),
          (s*.408,-.139,.46,.127,.116)],blue,arm,10,(0,-1,1))
    sweep('Rolled linen.'+k,[(s*.398,-.099,.49,.12),(s*.4,-.11,.48,.137),
          (s*.407,-.165,.442,.133),(s*.408,-.175,.432,.115)],trim,arm,10,(0,-1,1))
    if s<0:
        section=[(-.397,-.132,.456,.105),(-.398,-.204,.412,.111),
            (-.363,-.269,.396,.109),(-.298,-.349,.404,.096),(-.219,-.414,.406,.06)]
    else:
        section=[(.397,-.133,.455,.103),(.393,-.21,.412,.112),
            (.328,-.289,.375,.11),(.235,-.351,.354,.096),(.066,-.43,.358,.058)]
    sweep('Forearm.'+k,section,skin,fore,10,(0,-1,1))
# Right index and thumb pinch the ball. Left palm cups it from below.
plum('Palm.R',(-.207,-.425,.404),(.093,.077,.082),skin,right,8)
sweep('Index.R',[(-.231,-.456,.426,.037),(-.177,-.47,.475,.036),
    (-.139,-.476,.502,.03),(-.10,-.476,.501,.024),(-.092,-.476,.498,.016)],skin,right)
for i in range(3):
    plum('Finger.R'+str(i),(-.19-.024*i,-.488+.009*i,.427-.033*i),
          (.059-.005*i,.033,.027),skin,right,6,(0,-12,0))
plum('Thumb.R',(-.144,-.423,.415),(.065,.038,.038),skin,right,7,(0,-18,0))
plum('Palm.L',(.047,-.43,.357),(.101,.081,.071),skin,left,8)
for i in range(3):
    plum('Finger.L'+str(i),(-.036+.021*i,-.482+.008*i,.380-.032*i),
         (.076-.007*i,.036,.027),skin,left,7,(0,12,0))
plum('Thumb.L',(.001,-.449,.422),(.071,.041,.035),skin,left,8,(0,25,0))
ball('Bait',(-.082,-.479,.447),.049,'#ffdb09',parent=right,seg=10)

# Hair mass behind the ears, face and sweeping sideburns
oval('Hair',[(0,-.004,.627,.151,.114),(0,-.024,.684,.21,.152),
    (0,-.042,.797,.235,.183),(0,-.055,.885,.216,.17),(0,-.05,.934,.147,.13)],grey,head)
oval('Face',[(0,-.115,.628,.121,.119),(0,-.126,.688,.185,.155),
    (0,-.123,.751,.203,.173),(0,-.116,.84,.193,.166),
    (0,-.099,.903,.172,.152),(0,-.095,.943,.104,.089)],skin,head,12)

for s,k in [(-1,'R'),(1,'L')]:
    plum('Ear.'+k,(s*.201,-.114,.738),(.057,.044,.066),skin,head,7)
    plum('Ear fold.'+k,(s*.219,-.148,.739),(.029,.016,.037),'#c36042',head,6)
    sweep('Wave.'+k,[(s*.129,-.214,.88,.036),(s*.186,-.173,.854,.051),
        (s*.224,-.087,.818,.048),(s*.22,.018,.796,.043),
        (s*.185,.107,.824,.005)],silver,head,7)
    sweep('Curl.'+k,[(s*.21,-.065,.79,.024),(s*.211,.015,.753,.041),
        (s*.158,.089,.736,.038),(s*.075,.148,.761,.006)],silver,head,6)
    sweep('Sideburn.'+k,[(s*.171,-.196,.824,.025),(s*.176,-.199,.767,.034),
        (s*.16,-.215,.687,.046)],pearl,head,7,(0,-1,0))
    # Eyes looking down towards the bait
    plum('Eye.'+k,(s*.071,-.275,.784),(.051,.025,.054),C.white,head,8,(0,0,19*s))
    plum('Pupil.'+k,(s*.070-.007,-.297,.779),(.024,.014,.031),'#302435',head,8,(0,0,15*s))
    plum('Glint.'+k,(s*.070-.011,-.309,.79),(.008,.005,.008),C.white,head,6)
    h=.008 if s<0 else 0
    sweep('Brow.'+k,[(s*.015,-.276,.829+h,.01),(s*.042,-.282,.852+h,.022),
        (s*.08,-.265,.863+h,.022),(s*.113,-.236,.853+h,.016),
        (s*.137,-.219,.826+h,.003)],iron,head,6)
plum('Nose',(0,-.312,.739),(.065,.054,.046),nose,head,9)
oval('Beard',[(.025,-.285,.529,.05,.049),(.016,-.247,.563,.117,.091),
    (0,-.195,.613,.183,.143),(0,-.178,.67,.21,.155),
    (0,-.171,.721,.184,.115)],pearl,head,12)
plum('Smile',(0,-.331,.65),(.055,.016,.031),'#612e2b',head,7)
plum('Tongue',(0,-.34,.633),(.031,.009,.011),'#ee7771',head,6)
for s,k in [(-1,'R'),(1,'L')]:
    sweep('Whisker.'+k,[(s*.002,-.318,.71,.023,.026),(s*.052,-.33,.694,.04,.042),
        (s*.114,-.312,.671,.041,.045),(s*.176,-.267,.677,.036,.033),
        (s*.219,-.22,.72,.005,.005)],white,head,8)
    sweep('Beard lock.'+k,[(s*.165,-.216,.671,.037),(s*.149,-.231,.624,.048),
        (s*.116,-.234,.58,.036),(s*.08,-.266,.551,.007)],silver,head,6,(0,-1,0))

for i in range(3):
    s=(-1)**i
    plum('Plait '+str(i),(.04+.015*i,-.318-.004*i,.553-.036*i),
         (.036-.003*i,.034,.056-.004*i),[white,silver,white][i],head,7,(0,s*47,0))
tube('Beard tie',(.08,-.326,.433),(.069,-.326,.458),.034,color=brass,parent=head,seg=9)
oval('Tassel',[(.099,-.294,.391,.028,.019),(.089,-.307,.413,.038,.027),
      (.074,-.321,.442,.019,.02)],white,head,8)

# Straw sunhat, brim lifted at the front.
def bend(a,w,d):
    return -.185*d*sin(a)+.033*(w/.355*cos(a))**2
oval('Brim',[(0,-.078,.878,.198,.18),(0,-.078,.861,.344,.305),
    (0,-.078,.872,.363,.322),(0,-.078,.888,.354,.312),
    (0,-.078,.912,.19,.169)],'#ffbf46',head,20,bend)
oval('Straw crown',[(0,-.078,.88,.231,.207),(0,-.078,.975,.217,.19),
    (0,-.079,1.019,.193,.168),(0,-.08,1.031,.141,.128)],
    '#ffcf62',head,16,lambda a,w,d:-.15*d*sin(a))
oval('Hatband',[(0,-.078,.891,.237,.212),(0,-.078,.956,.229,.203)],
     '#94452b',head,16,lambda a,w,d:-.15*d*sin(a))
assert tris() <= 5000
done('dad_old', limit=5000)
