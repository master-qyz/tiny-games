"""Harbour grouper. The fish faces -Y, with anatomical left on +X."""
from kit import *
from math import sin, cos, pi

start()
body = pivot('Body',(0,0,0))
cream='#ffe0a0'
gold='#f7b354'
chocolate='#683839'
spot='#894332'
tangerine='#f28a38'
copper='#d65b28'
rust='#ab3b23'
lip='#cb604f'
liplight='#eb846a'
brow='#522834'
ink='#341b29'

def paint(obj, palette, indices):
    for col in palette[1:]:
        obj.data.materials.append(mat(col))
    for p,idx in zip(obj.data.polygons,indices):
        p.material_index=idx
    return obj

def sculpt(name, v, f, palette, colors, parent):
    return paint(mesh(name,v,f,palette[0],parent=parent,smooth=True),palette,colors)

# Width, height and centre of cross sections along the curved back.
stations=[
    (-1.125,0,0,.072),(-1.095,.204,.188,.071),
    (-1.04,.324,.303,.059),(-.96,.426,.407,.047),
    (-.86,.51,.488,.033),(-.74,.586,.558,.017),
    (-.61,.647,.615,.006),(-.47,.686,.651,0),
    (-.32,.702,.668,0),(-.17,.702,.668,0),
    (-.02,.686,.651,0),(.126,.651,.614,.003),
    (.267,.594,.557,.01),(.402,.516,.48,.02),
    (.526,.42,.393,.034),(.64,.31,.295,.046),
    (.732,.222,.222,.051),(.813,.153,.168,.053),
    (.877,.102,.124,.055),(.913,.028,.052,.055)]
def sample(t):
    j=min(int(t),len(stations)-2)
    u=t-j
    a,b,c,d=[stations[max(0,min(j+k,len(stations)-1))] for k in (-1,0,1,2)]
    return [q+.5*u*((r-p)+u*((2*p-5*q+4*r-s)+u*(3*(q-r)+s-p))) for p,q,r,s in zip(a,b,c,d)]

# Each half has a wavy coffee saddle, a honey band and a butter belly.
ridge=[3,3,3,3,3.4,3.8,4,3.25,3.4,4.4,4.15,3.05,3.75,4.6,3.8,3.25,4.25,3.85,3.9,4]
def surface(t,k,s):
    y,rx,rz,z=sample(t)
    j=min(int(t),18)
    dark=ridge[j]+(ridge[j+1]-ridge[j])*(t-j)
    belt=8.45+.2*cos(t*1.52)
    if k<=4: a=k*dark/4
    elif k<=9: a=dark+(belt-dark)*(k-4)/5
    else: a=belt+(16-belt)*(k-9)/7
    return (s*rx*sin(a*pi/16),y,z+rz*cos(a*pi/16))

def make_body():
    v,f,colors=[],[],[]
    registry={}
    def point(t,k,s):
        key=(t,k,s if k not in (0,16) and t else 0)
        if not t: key=(0,)
        if key not in registry:
            registry[key]=len(v)
            v.append(surface(t,k,s))
        return registry[key]
    def face(indices,col):
        f.append(indices)
        colors.append(col)
    for sign in (-1,1):
        # Rounded blotches are inset into the surface, sharing their boundary vertices.
        patches=[(5,4,2,3,2),(7,5,2,2,3),(9,4,2,2,2),
                 (10,6,2,3,3),(12,4,2,3,2),(14,6,2,2,3),
                 (15,4,2,2,2),(16,7,2,2,3),(8,7,2,2,3),
                 (12,7,2,2,3),(17,5,1,2,3)]
        skip=set()
        for x,y,w,h,colour in patches:
            skip.update((i,j) for i in range(x,x+w) for j in range(y,y+h))
            edge=([(x+i,y) for i in range(w)]+[(x+w,y+i) for i in range(h)]
                 +[(x+w-i,y+h) for i in range(w)]+[(x,y+h-i) for i in range(h)])
            outer=[]; inner=[]
            for i,j in edge:
                u=(i-x)*2/w-1
                a=(j-y)*2/h-1
                fac=(.9+.085*sin(4*i+3*j))/(u*u+a*a)**.5
                outer.append(point(i,j,sign))
                inner.append(point(x+w*.5*(1+fac*u), y+h*.5*(1+fac*a),sign))
            for l in range(len(edge)):
                face([outer[l-1],outer[l],inner[l],inner[l-1]],2 if y==4 and edge[l][1]==edge[l-1][1]==4 else 1)
            m=point(x+w*.5,y+h*.5,sign)
            for l in range(len(edge)): face([inner[l-1],inner[l],m],colour)
        for i in range(19):
            for j in range(16):
                if (i,j) in skip: continue
                ids=[point(i,j,sign),point(i+1,j,sign),point(i+1,j+1,sign)]
                if i: ids.append(point(i,j+1,sign))
                face(ids,2 if j<4 else 1 if j<9 else 0)
    face([point(19,k,1) for k in range(17)]+[point(19,k,-1) for k in range(15,0,-1)],1)
    sculpt('Butter belly',v,f,[cream,gold,chocolate,spot],colors,body)

make_body()


# Variable elliptical sections following a gesture, with rounded, closed ends.
def stroke(name, sections, col, parent, seg=9, guide=(0,1,0)):
    v=[]; f=[]
    for i,(pos,depth,height) in enumerate(sections):
        direction=(Vector(sections[min(i+1,len(sections)-1)][0])-Vector(sections[max(i-1,0)][0])).normalized()
        up=direction.cross(Vector(guide)).normalized()
        across=up.cross(direction)
        for j in range(seg):
            a=j*2*pi/seg
            v.append(Vector(pos)+across*(depth*cos(a))+up*(height*sin(a)))
            if i:
                k=i*seg+j; l=i*seg+(j+1)%seg
                f.append([k-seg,l-seg,l,k])
    f.extend([list(range(seg))[::-1],list(range(len(v)-seg,len(v)))])
    return mesh(name,v,f,col,parent=parent,smooth=True)

jaw=pivot('Jaw',(0,-1.017,.007),body)
def pout(name,half,col,parent):
    pts=[((-x,y,z),a,b) for x,y,z,a,b in half[:0:-1]]+[((x,y,z),a,b) for x,y,z,a,b in half]
    stroke(name,[((x*1.08,y+.025*(x/.32)**2,z),a,b) for (x,y,z),a,b in pts],col,parent,8 if name=="Scowl" else 10)
pout('Scowl',[(0,-1.158,.05,.07,.094),(.09,-1.15,.052,.074,.088),
    (.188,-1.128,.017,.071,.067),(.258,-1.107,-.045,.057,.053),(.29,-1.09,-.087,.021,.019)],ink,body)
pout('Upper lip',[(0,-1.175,.142,.072,.056),(.067,-1.172,.16,.076,.069),
    (.136,-1.163,.132,.076,.07),(.211,-1.139,.086,.071,.069),(.274,-1.111,.022,.068,.066),
    (.316,-1.083,-.047,.06,.058),(.325,-1.07,-.087,.044,.04),(.325,-1.065,-.104,.016,.015)],lip,body)
pout('Lower lip',[(0,-1.183,.029,.077,.066),(.075,-1.173,.023,.077,.067),
    (.151,-1.157,-.004,.074,.064),(.21,-1.13,-.049,.071,.059),(.253,-1.106,-.099,.06,.056),
    (.275,-1.087,-.119,.042,.04),(.284,-1.065,-.122,.014,.014)],liplight,jaw)


def expression(s,side):
    cheek=pivot('Cheek'+side,(s*.375,-.79,.048),body)
    ball('Puffed gill '+side,(s*.411,-.76,.061),(.27,.375,.267),'#ffa654',cheek,(0,0,34*s),seg=16)
    center=Vector((s*.251,-.934,.31))
    eye=pivot('Eye'+side,center,body)
    # Map concentric rings from the pupil to the far pole of the eyeball.
    def gaze(a,b):
        u=sin(a)*cos(b)
        z=sin(a)*sin(b)
        w=cos(a)
        sweep=-.565*s
        x=.206*(cos(sweep)*u+sin(sweep)*w)
        d=.155*(cos(sweep)*w-sin(sweep)*u)
        return center+Vector((.766*x+s*.643*d,s*.643*x-.766*d,.167*z))
    ev=[gaze(0,0)]
    ef=[]; ec=[]
    n=16
    for i,a in enumerate((.341,.46,.85,1.21,1.62,2.09,2.59)):
        for j in range(n):
            ev.append(gaze(a,j*2*pi/n))
            l=i*n+j+1
            r=i*n+(j+1)%n+1
            ef.append([0,l,r] if i==0 else [l-n,l,r,r-n])
            ec.append(min(i,2))
    ev.append(gaze(pi,0))
    for j in range(n):
        ef.append([len(ev)-1,len(ev)-n-1+j,len(ev)-n-1+(j+1)%n]); ec.append(2)
    sculpt('Glare '+side,ev,ef,[ink,'#944421',C.white],ec,eye)
    ball('Catchlight '+side,gaze(.22,2.04),(.019,.009,.019),C.white,eye,seg=7)
    arch=[(.018,-1.026,.333,.033,.03),(.056,-1.04,.323,.081,.066),
          (.126,-1.027,.372,.115,.08),(.229,-.969,.445,.136,.083),
          (.324,-.87,.49,.128,.077),(.391,-.792,.486,.102,.067),
          (.416,-.716,.445,.071,.048),(.38,-.628,.392,.03,.023)]
    stroke('Thunder brow '+side,[((s*x,y,z),a,b) for x,y,z,a,b in arch],brow,body,11,guide=(s*.45,-1,-.12))


expression(1,'L')
expression(-1,'R')

# Soft fluted fans, ridged on both faces. Each ray runs from the socket to the rim.
def fan(name,parent,base,outline,axis,thickness):
    def face(ids,idx): f.append(ids); colors.append(idx)
    axis=Vector(axis).normalized()
    v=[]; f=[]; colors=[]
    n=len(outline)
    steps=[0,.32,.84,.962,1.]
    for side in (1,-1):
        for i,u in enumerate(steps):
            for j,end in enumerate(outline):
                t=j/(n-1)
                root=Vector(base[0]).lerp(Vector(base[1]),t)
                h=thickness*[.64,1,.69,.45,.15][i]*(.81+.19*(j%2))*(.6+.4*sin(t*pi))
                v.append(root.lerp(Vector(end),u)+axis*side*h)
                if i and j:
                    a=len(v)-1
                    face([a-n-1,a-n,a,a-1], 2 if i>=4 or j==1 else (1 if ((j-1)//2)%2 else 0))
    m=len(steps)*n
    edge=list(range(n))+list(range(2*n-1,m,n))+list(range(m-2,m-n-1,-1))+list(range(m-2*n,0,-n))
    for i,a in enumerate(edge):
        b=edge[i-1]
        face([a,b,b+m,a+m],2)
    sculpt(name,v,f,[copper,rust,tangerine],colors,parent)

tail=pivot('Tail',(0,.842,.055),body)
fan('Broom tail',tail,[(0,.81,.171),(0,.81,-.065)],
    [(0,y,.055+1.12*(z-.055)) for y,z in [(1.117,.37),(1.222,.407),(1.286,.389),(1.329,.344),
     (1.332,.261),(1.34,.19),(1.32,.117),(1.327,.047),(1.308,-.031),
     (1.315,-.105),(1.292,-.20),(1.26,-.264),(1.192,-.286),(1.111,-.26),(.998,-.197)]],
    (1,0,0),.085)
for s,side in ((1,'L'),(-1,'R')):
    fin=pivot('Fin'+side,(s*.62,-.529,.022),body)
    fan('Paddle '+side,fin,[(s*.578,-.558,.093),(s*.578,-.56,-.049)],
        [(s*(x-.021),y+.011,1.13*z-.028) for x,y,z in [(.844,-.166,.16),(.928,-.026,.17),(.968,.043,.137),
        (.996,.076,.067),(.996,.071,.001),(.99,.065,-.065),(.967,.022,-.132),
        (.941,-.011,-.191),(.899,-.089,-.222),(.849,-.169,-.212),(.784,-.268,-.175)]],
        (s,-.64,0),.055)
fan('Keel fin',body,[(0,.393,-.359),(0,.534,-.282)],
    [(0,y,z) for y,z in [(.471,-.46),(.527,-.502),(.59,-.51),(.661,-.476),(.706,-.438),
                            (.725,-.37),(.701,-.337),(.683,-.29),(.628,-.238)]],
    (1,0,0),.052)

# A continuous swept, spiny dorsal.
def crest():
    profile=[(-.524,.63),(-.32,.801),(-.24,.837),(-.28,.753),
             (-.19,.782),(-.064,.853),(-.105,.754),(.017,.798),(.113,.816),(.074,.719),
             (.202,.754),(.295,.75),(.248,.669),(.37,.665),(.46,.655),(.413,.569),
             (.517,.56),(.589,.522),(.535,.42),(.626,.398),(.665,.344),(.629,.27)]
    v=[]; f=[]; colors=[]
    n=len(profile)
    for s in (-1,1):
        for i,(y,z) in enumerate(profile):
            t=i/(n-1)
            low=-.64+t*1.23
            ground=.56-.51*(low+.27)**2
            for j,a in enumerate((0,.84,1)):
                v.append((s*[.081,.033,.009][j],low*(1-a)+y*a,ground*(1-a)+z*a))
                k=len(v)-1
                if i and j:
                    f.append([k-4,k-3,k,k-1])
                    colors.append(2 if j==2 else 1 if i%3==0 else 0)
    edge=list(range(0,n*3,3))+[n*3-2]+list(range(n*3-1,0,-3))+[1]
    m=3*n
    for i,a in enumerate(edge):
        b=edge[i-1]
        f.append([a,b,b+m,a+m]); colors.append(2)
    sculpt('Serrated crest',v,f,[copper,rust,tangerine],colors,body)
crest()

assert tris() <= 5000
done('grouper', limit=5000)
