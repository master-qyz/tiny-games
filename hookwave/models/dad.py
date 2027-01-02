from kit import *
from math import sin, cos, pi

start()
skin = '#ff9d5e'
blush = '#ef7644'
shirt = '#59b3e6'
roll = '#a1e0ff'
denim = '#70392e'
bib = '#854632'
edge = '#b66c44'
boot = '#693626'
toe = '#8e4a29'
sole = '#402630'
brass = '#ffb535'
straw = '#ffc458'
ink = '#361c23'

# Elliptical sections, ordered from the ground up. Each row can change
# both its centre and its radii, for sculpted silhouettes.
def loft(name,rows,color,parent,n=12,ends='bt',shape=None):
    v=[]; f=[]
    for j,(z,x,y,w,d) in enumerate(rows):
        for i in range(n):
            a=2*pi*i/n
            p=(x+w*sin(a),y-d*cos(a),z)
            v.append(shape(p,j,a) if shape else p)
            if j:
                k=(j-1)*n+i
                l=(j-1)*n+(i+1)%n
                f.append((k,l,l+n,k+n))
    if 'b' in ends:f.append(tuple(range(n))[::-1])
    if 't' in ends:f.append(tuple(range(len(v)-n,len(v))))
    o=mesh(name,v,f,color,parent=parent,smooth=True)
    for p in list(o.data.polygons)[(len(rows)-1)*n:]:p.use_smooth=False
    return o

def oval(name,pos,r,color,parent,n=8,m=5):
    x,y,z=pos; a,b,c=r
    rows=[]
    for i in range(1,m):
        t=pi*i/m
        rows.append((z-c*cos(t),x,y,a*sin(t),b*sin(t)))
    vs=[(x+w*sin(i*2*pi/n),y-d*cos(i*2*pi/n),z0) for z0,x,y,w,d in rows for i in range(n)]
    vs.extend([(x,y,z-c),(x,y,z+c)])
    fs=[]
    for i in range(n):
        l=(i+1)%n; k=(m-2)*n
        fs.extend([(i,len(vs)-2,l),(k+i,k+l,len(vs)-1)])
        for j in range(0,k,n):
            fs.append((i+j,l+j,l+j+n,i+j+n))
    o=mesh(name,vs,fs,color,parent=parent,smooth=True)
    return o

# Tapered locks and arches with an elliptical section in the plane of the face.
def stroke(name,rows,col,parent,n=6):
    vs=[];fs=[]
    for j,(x,y,z,r,d) in enumerate(rows):
        a=rows[max(j-1,0)];b=rows[min(j+1,len(rows)-1)]
        dx,dz=b[0]-a[0],b[2]-a[2]
        h=math.hypot(dx,dz)
        for i in range(n):
            t=2*pi*i/n
            vs.append((x-r*dz/h*cos(t),y+d*sin(t),z+r*dx/h*cos(t)))
            if j:
                k=n*(j-1)+i;l=n*(j-1)+(i+1)%n
                fs.append((k,l,l+n,k+n))
    fs+=[list(reversed(range(n))),list(range(len(vs)-n,len(vs)))]
    return mesh(name,vs,fs,col,parent=parent,smooth=True)

def panel(name,rows,col,parent,inset=None):
    n=len(rows[0]);f=[]
    for i in range(len(rows)-1):
        for j in range(n-1):
            k=i*n+j; f.append((k,k+1,k+n+1,k+n))
    vs=sum(rows,[])
    # Turn the perimeter inwards so the panels meet the supporting surface.
    if inset:
        end=len(vs)-n
        ids=list(range(n))+list(range(2*n-1,end,n))+list(range(end+n-1,end,-1))+list(range(end,0,-n))
        b=len(vs)
        for j,k in enumerate(ids):
            vs.append(inset(*vs[k]))
            f.append((k,ids[(j+1)%len(ids)],b+(j+1)%len(ids),b+j))
    return mesh(name,vs,f,col,parent=parent,smooth=True)

hips=pivot('Hips',(0,0,.87))
head=pivot('Head',(0,-.023,1.398),hips)
loft('Shirt',[
    (.944,0,-.016,.293,.221),(1.055,0,-.019,.318,.244),
    (1.214,0,0,.342,.222),(1.309,0,.012,.365,.188),
    (1.38,0,.021,.308,.153),(1.431,0,.018,.164,.121)
],shirt,hips,16,'')
loft('Neck',[(1.326,0,-.055,.124,.14),(1.472,0,-.024,.148,.14)],skin,head,10,'')
loft('Dungarees',[
    (.754,0,0,.166,.103),(.818,0,0,.273,.193),
    (.931,0,-.016,.314,.229),(1.01,0,-.025,.32,.247),
    (1.074,0,-.02,.30,.228)
],denim,hips,16,'b')
loft('Waistband',[(.916,0,-.017,.309,.226),(.938,0,-.017,.328,.248),
    (.963,0,-.024,.332,.257),(.971,0,-.024,.312,.24)],denim,hips,16,'')
# Curved bib with a scooped top edge under the arms
def bib_shape(p,j,a):
    x,y,z=p
    if j>=2:
        z-=.155*abs(sin(a))**6
    return x,y,z
loft('Bib',[(.952,0,-.025,.324,.245),(1.031,0,-.023,.333,.255),
    (1.202,0,-.005,.355,.239),(1.2,0,-.005,.307,.21)],bib,hips,16,'',bib_shape)
def pocket_row(w,z):
    return [(x,-.284+.92*x*x+.19*(z-1.033),z) for x in (-w,-w/2,0,w/2,w)]
pocket=panel('Chest pocket',[pocket_row(.076,1.014),pocket_row(.11,1.035),
    pocket_row(.11,1.112),pocket_row(.11,1.134)],denim,hips,lambda x,y,z:(x,y+.022,z))
pocket.data.materials.append(mat(edge))
for poly in list(pocket.data.polygons)[8:12]:poly.material_index=1
for s,side in [(1,'L'),(-1,'R')]:
    def strap_row(x,y,z,slope):
        return [(s*(x+u),y+u*slope,z) for u in (-.04,.04)]
    panel('Brace '+side,[strap_row(*r) for r in [
        (.179,-.222,1.158,.42),(.19,-.2,1.231,.42),
        (.214,-.149,1.335,.44),(.224,-.088,1.39,.32),(.215,.012,1.424,0),
        (.209,.121,1.397,-.27),(.176,.184,1.34,-.33),(.11,.226,1.253,-.20),
        (.03,.241,1.17,-.08)]],denim,hips,lambda x,y,z:(x*.95,y*.77,z-.034))
    oval('Button '+side,(s*.18,-.224,1.183),(.034,.022,.034),brass,hips,8,3)
    panel('Collar '+side, [[(s*.071,-.12,1.425),(s*.165,-.119,1.396)],
        [(s*.075,-.189,1.33),(s*.157,-.174,1.334)],
        [(s*.111,-.212,1.287),(s*.116,-.21,1.286)]],roll,hips,
        lambda x,y,z:(x,y+.045,z-.012))

    arm=pivot('Arm'+side,(s*.338,.005,1.287),hips)
    fore=pivot('Fore'+side,(s*.439,-.006,.984),arm)
    def limb(label,rows,c,p,n=10,ends='bt'):
        return loft(label+' '+side,[(z,s*x,y,w,d) for z,x,y,w,d in rows],c,p,n,ends)
    limb('Sleeve',[(1.068,.418,0,.116,.12),(1.178,.397,0,.132,.141),
        (1.295,.35,.008,.133,.148),(1.362,.318,.014,.095,.114),
        (1.386,.294,.013,.061,.072)],shirt,arm,10,'t')
    def slant(p,j,a):
        x,y,z=p
        return x,y,z-.255*(s*x-.42)
    loft('Turned sleeve '+side,[(1.01,.429*s,0,.12,.129),(1.024,.425*s,0,.138,.145),
        (1.099,.409*s,0,.144,.15),(1.113,.406*s,0,.122,.131)],roll,arm,10,'bt',slant)
    limb('Upper arm',[(.916,.439,0,.052,.054),(.978,.439,0,.099,.102),
        (1.115,.401,0,.109,.11)],skin,arm,8,'b')
    limb('Forearm',[(.726,.465,-.063,.072,.076),(.802,.466,-.044,.086,.091),
        (.932,.454,-.012,.111,.114),(1.008,.434,0,.103,.102),
        (1.051,.423,0,.074,.075) ],skin,fore,10,'t')
    limb('Hand',[(.559,.446,-.088,.028,.043),(.581,.46,-.093,.073,.085),
        (.648,.47,-.092,.083,.102),(.718,.465,-.074,.078,.088),
        (.774,.467,-.052,.071,.074) ],skin,fore,9)
    stroke('Thumb '+side,[(s*.453,-.126,.704,.039,.045),(s*.41,-.146,.679,.046,.05),
        (s*.389,-.154,.626,.033,.036),(s*.399,-.156,.61,.019,.022)],skin,fore,6)

    x=.186
    leg=pivot('Leg'+side,(s*x,0,.838))
    shin=pivot('Shin'+side,(s*x,0,.485),leg)
    shoe=pivot('Boot'+side,(s*x,0,.127),shin)
    foot=pivot('Foot'+side,(s*x,0,.127),shin)
    oval('Hip joint '+side,(s*x,0,.838),(.15,.179,.181),denim,leg,10,6)
    limb('Trouser leg',[(.495,x,0,.133,.147),(.564,x,-.003,.141,.156),
        (.778,x-.012,0,.161,.183),(.841,x,0,.136,.165)],denim,leg,10,'')
    oval('Knee '+side,(s*x,0,.485),(.14,.153,.154),denim,shin,10,6)
    limb('Turned trouser cuff',[(.357,x,0,.125,.131),(.368,x,0,.145,.152),
        (.438,x,0,.149,.16),(.456,x,0,.129,.141)],edge,shin,10)
    limb('Calf',[(.084,x,.005,.071,.075),(.284,x,0,.091,.093),
        (.402,x,0,.104,.111)],skin,shin,8,'')
    limb('Bare sole',[(.0002,x,-.035,.085,.147),(.029,x,-.042,.114,.145),
        (.076,x,-.028,.098,.132),(.133,x,.003,.065,.066)],skin,foot,8,'b')
    for i,r in enumerate([.031,.025,.022,.02,.016]):
        oval('Toe '+side+str(i+1),(s*(x+[-.064,-.015,.024,.056,.083][i]),
            -.185+i*i*.0034,r+.0002),(r*1.22,r*1.6,r),skin,foot,5,4)
    limb('Outsole',[(0,x,-.061,.134,.199),(.012,x,-.062,.15,.216),
        (.054,x,-.062,.15,.216)],sole,shoe,12,'b')
    limb('Leather',[(.053,x,-.062,.15,.216),(.102,x,-.059,.147,.211),
        (.155,x,-.041,.133,.183),(.195,x,.003,.115,.128),
        (.268,x,.006,.129,.136)],toe,shoe,12,'')
    limb('Boot rim',[(.249,x,.005,.132,.14),(.259,x,.005,.141,.149),
          (.296,x,.005,.14,.148),(.302,x,.005,.13,.134)],boot,shoe,10)
    for flip in [1,-1]:
        stroke('Lace '+side,[(s*x-.069*flip,-.12,.246,.009,.01),
            (s*x,-.136,.216,.01,.01),(s*x+.069*flip,-.127,.181,.009,.01)],'#ffbe65',shoe,5)

# Face
loft('Face',[(1.432,0,-.028,.111,.12),(1.504,0,-.038,.183,.169),
    (1.567,0,-.041,.199,.179),(1.633,0,-.034,.194,.176),
    (1.711,0,-.022,.18,.162),(1.773,0,-.005,.135,.131)],skin,head,16,'')
for s in [-1,1]:
    oval('Ear',(s*.202,-.034,1.572),(.045,.039,.059),skin,head,8,4)
    oval('Ear inset',(s*.211,-.062,1.572),(.024,.017,.034),blush,head,6,3)
    stroke('Happy eye',[(s*x,y,z,r,r) for x,y,z,r in [
        (.035,-.213,1.613,.002),(.053,-.209,1.63,.007),
        (.079,-.201,1.634,.009),(.103,-.191,1.626,.007),(.117,-.182,1.611,.002)]],ink,head,5)
oval('Nose',(0,-.22,1.577),(.055,.051,.04),'#ff8949',head,10,5)

def smile_row(w,z,rise,depth):
    return [(w*t,depth+1.84*(w*t)**2,z+rise*t*t) for t in [-1,-.67,-.33,0,.33,.67,1]]
grin=panel('Laugh',[smile_row(.052,1.449,.01,-.255),
    smile_row(.072,1.478,-.012,-.261),smile_row(.092,1.484,.008,-.264),
    smile_row(.101,1.501,.022,-.263),smile_row(.109,1.547,.006,-.25)],
    ink,head,lambda x,y,z:(x,y+.045,z))
grin.data.materials.append(mat(C.white))
grin.data.materials.append(mat(C.coral))
for i,p in enumerate(grin.data.polygons):
    if 18<=i<=23:p.material_index=1
    if 1<=i<=4:p.material_index=2

# Duplicate geometry for the age switch. The alternate set stays in the GLB.
for old in (False,True):
    hair=pivot('HairOld' if old else 'HairYoung',(0,-.023,1.57),head)
    base,light,dark=('#c3bcb6','#fff3dc','#807878') if old else ('#512922','#703a29','#341e23')
    def hairline(p,j,a):
        x,y,z=p
        wave=cos(6*a)
        if j in (0,1):
            x*=1+.043*wave
            y+=.014*wave
            z-=.018*wave
        return x,y,z
    loft('Mane',[(1.422,0,.057,.147,.116),(1.472,0,.056,.217,.157),
        (1.568,0,.053,.223,.165),(1.702,0,.033,.206,.163),
        (1.756,0,.021,.162,.15)],dark,hair,14,'b',hairline)
    def beard_shape(p,j,a):
        x,y,z=p
        if j>=3:z+= (.046 if j==3 else .115)*sin(a)**2
        return x,y,z
    loft('Beard',[(1.363,0,-.128,.087,.064),(1.385,0,-.123,.15,.101),
        (1.432,0,-.111,.195,.137),(1.487,0,-.104,.211,.146),
        (1.509,0,-.088,.197,.144)],base,hair,14,'bt',beard_shape)
    for s in [-1,1]:
        def lock(name,rows,col,n=5):
            stroke(name,[(s*x,y,z,r,d) for x,y,z,r,d in rows],col,hair,n)
        lock('Brow',[(.033,-.207,1.662,.011,.01),(.048,-.204,1.678,.018,.016),
            (.084,-.192,1.684,.019,.018),(.118,-.174,1.675,.015,.014),
            (.137,-.155,1.655,.004,.005)],dark)
        lock('Moustache',[(.0,-.256,1.555,.017,.021),(.044,-.256,1.556,.024,.034),
            (.094,-.238,1.56,.023,.029),(.135,-.197,1.538,.017,.027),
            (.166,-.16,1.532,.002,.005)],light,6)
        lock('Curl',[(.161,-.087,1.548,.041,.033),(.193,-.062,1.475,.044,.057),
            (.221,-.022,1.444,.029,.048),(.257,.003,1.458,.003,.007)],base)
        lock('Whisker',[(.175,-.138,1.545,.022,.03),(.166,-.161,1.47,.047,.053),
            (.136,-.182,1.41,.036,.049),(.096,-.192,1.362,.018,.022)],base)
        # Three overlapping, alternately angled lobes on each plait.
        lock('Plait top',[(.088,-.189,1.408,.022,.024),
            (.076,-.212,1.382,.039,.045),(.047,-.24,1.357,.022,.023)],base)
        lock('Plait middle',[(.045,-.202,1.38,.021,.022),
            (.055,-.229,1.352,.035,.038),(.087,-.247,1.33,.021,.025)],light)
        lock('Plait end',[(.089,-.222,1.349,.017,.022),
            (.075,-.237,1.326,.032,.038),(.062,-.238,1.29,.017,.019)],base)
        loft('Hair tie',[(1.28,s*.066,-.24,.028,.028),(1.302,s*.066,-.24,.028,.028)],brass,hair,6)
        lock('Tassel',[(.066,-.24,1.286,.017,.017),(.07,-.247,1.255,.032,.032),
            (.077,-.25,1.215,.005,.006)],base,6)
    if old:
        hair.hide_render=True
        for o in hair.children:o.hide_render=True

# Wavy straw brim, raised over his eyebrows
def brim_shape(p,j,a):
    x,y,z=p
    return x,y,z+(.043*cos(a)-.02*sin(a)**2)*((x*x+y*y)/.09)
loft('Sunhat brim',[(1.704,0,0,.175,.164),(1.689,0,0,.293,.274),
    (1.7,0,0,.305,.289),(1.714,0,0,.297,.28),(1.763,0,0,.177,.173)],
    straw,head,20,'',brim_shape)
loft('Sunhat crown',[(1.716,0,0,.218,.205),(1.792,0,0,.198,.19),
    (1.84,0,0,.149,.15),(1.86,0,0,.084,.09)],straw,head,16,'t')
loft('Hatband',[(1.73,0,0,.22,.208),(1.796,0,0,.204,.195),(1.796,0,0,.19,.18)],bib,head,16,'')
done('dad', limit=6000)
