from kit import *
from math import sin, cos, pi, radians
start()

# Sun-bleached planks, bare oak edges, tarred seams and iron fasteners
milk, ash, fog, shadow = '#eee7d5', '#d5d0c1', '#bfbdb3', '#928979'
oak, end, heart, grain = '#b58154', '#876047', '#674839', '#d5a66d'
iron = '#39404a'
blue, red = '#3c99c3', '#e46250'
gold = '#efa641'
cord, flax = '#cb7430', '#f6ba55'
canvas, fold = '#212436', '#36394a'

def paint(o, colors, smooth=()):
    o.data.materials.clear()
    slots = {}
    for p,c in zip(o.data.polygons,colors):
        if c not in slots:
            slots[c]=len(slots)
            o.data.materials.append(mat(c) if isinstance(c,str) else c)
        p.material_index=slots[c]
        p.use_smooth=c in smooth
    return o

# Join successive cross sections. Closed sections can also wrap around a rim.
def loft(name, rows, bands, caps=None, wrap=False, parent=None, smooth=(), bridge=False):
    n=len(rows[0])
    assert len(bands)==len(rows)-1+int(wrap)
    faces=[]; colors=[]
    for i,c in enumerate(bands):
        a=i*n; b=((i+1)%len(rows))*n
        for j in range(n):
            k=(j+1)%n
            faces.append((a+j,a+k,b+k,b+j))
            colors.append(c if not isinstance(c,list) else c[j])
    if caps and bridge:
        # Bridge mirrored stations to keep the sole on its rocker curve.
        for offset,c in zip([0,(len(rows)-1)*n],caps):
            for j in range(n//2-1):
                faces.append(tuple(offset+i for i in (j,j+1,n-2-j,n-1-j)))
                colors.append(c)
    elif caps:
        faces += [tuple(reversed(range(n))),tuple(range((len(rows)-1)*n,len(rows)*n))]
        colors+=list(caps)
    return paint(mesh(name,sum(rows,[]),faces,colors[0],parent=parent),colors,smooth)

def plank(name,outline,bottom,top,c,edge=None,parent=None):
    return loft(name,[[(x,y,z) for x,y in outline] for z in (bottom,top)],
                [edge or c],(edge or c,c),parent=parent)

def rect(x,y,w,h,r):
    a=w/2; b=h/2
    return [(x+u,y+v) for u,v in [(-a+r,-b),(a-r,-b),(a,-b+r),(a,b-r),
                                   (a-r,b),(-a+r,b),(-a,b-r),(-a,-b+r)]]

def pin(name,p,normal,r=.026):
    p=Vector(p); d=Vector(normal).normalized()
    a=d.orthogonal().normalized()
    b=d.cross(a)
    circle=[a*cos(2*pi*j/6)+b*sin(2*pi*j/6) for j in range(6)]
    rows=[[p+d*h+w*u for u in circle] for h,w in [(-.014,r),(.012,r*.83)]]
    loft(name,rows,[iron],(iron,iron))

# Stations from stem to transom. The lower sections shorten toward the ends.
# y, half breadth, sheer, fore/aft rake at the sole
stations=[(-1.764,.044,.135,.312),(-1.49,.243,.085,.219),
          (-1.14,.422,.041,.123),(-.72,.557,.016,.063),
          (-.23,.646,.002,.019),(.30,.665,0,0),(.88,.638,.006,-.026),
          (1.39,.568,.026,-.075),(1.714,.503,.052,-.119),(1.764,.45,.058,-.135)]
def frame(st,k,w,extra,z,side=1):
    y,x,r,d=st
    return (side*(x*w+extra),y+d*k,z+r*(1+.46*k))
def contour(k,w,e,z):
    return [frame(st,k,w,e,z,s) for s,ss in [(1,stations),(-1,stations[::-1])] for st in ss]

# Rolled laps have a narrow exposed underside. The last rows return inside the boat.
profile=[
 (1,.50,0,-.216),(.86,.68,0,-.161),(.60,.827,0,-.047),
 (.58,.818,0,-.036),(.57,.85,.006,-.028),(.30,.927,0,.122),
 (.29,.92,0,.135),(.28,.943,.009,.144),(.02,1,0,.326),
 (0,1,0,.357),(0,.896,0,.354),(.26,.846,0,.15),(.56,.742,0,-.023),
 (.86,.571,0,-.139)]
sections=[contour(*p) for p in profile]
for row in sections[10:]:
    for i,(x,y,z) in enumerate(row):
        row[i]=(x,y+.078 if i in (0,19) else y-.065 if i in (8,9,10,11) else y,z)
hull=loft('Weathered clinker hull',sections,
          [shadow,fog,shadow,ash,ash,shadow,milk,milk,shadow,end,'#c8bbaa','#b3a391',shadow],
          (fog,end),smooth=(milk,ash,fog),bridge=True)
# Cap rail, with a rounded profile and flat sunlit top
def rail(e,z):
    return [(math.copysign(.044+e*.27,x) if y<-1.7 else x+math.copysign(1,x)*e,y+e*(1 if y>1.6 else -1 if y<-1.7 else 0),a)
            for x,y,a in contour(0,1,0,z)]
loft('Worn gunwale',[rail(e,z) for e,z in [(-.079,.332),(.017,.321),(.035,.337),
     (.035,.379),(.014,.400),(-.067,.400),(-.084,.381),(-.084,.348)]],
     [heart,end,oak,grain,'#e3bc86',grain,oak,end],wrap=True,smooth=(oak,))

# The keel follows the rake, turning up over both ends.
spine=[(-1.795,.48,.049),(-1.73,.335,.052),(-1.646,.13,.055),
       (-1.533,-.062,.054),(-1.426,-.142,.052),(-1.017,-.201,.050),
       (-.66,-.243,.05),(-.20,-.25,.05),(.30,-.25,.05),(.855,-.25,.05),
       (1.315,-.221,.05),(1.653,-.157,.055)]
rows=[]
for i,(y,z,w) in enumerate(spine):
    dy,dz= (.102,.03) if i<3 else ((.092,.123) if i<5 else (0,.092))
    rows.append([(-w*.75,y,z),(w*.75,y,z),(w,y+dy*.27,z+dz*.27),
                 (w,y+dy,z+dz),(-w,y+dy,z+dz),(-w,y+dy*.27,z+dz*.27)])
loft('Oak stem and keel',rows,[[oak,grain,oak,heart,oak,grain]]*(len(rows)-1),(oak,end))

# Narrow battens follow the planking across the underside, under the keel strip.
for i in range(1,8):
    y,x,h,d=stations[i]
    yc=y+d
    z=-.216+1.46*h
    w=.49*x
    outline=[(-w,yc-.017),(-w+.025,yc-.022),(w-.025,yc-.022),(w,yc-.017),
             (w,yc+.017),(w-.025,yc+.022),(-w+.025,yc+.022),(-w,yc+.017)]
    plank('Bottom batten',outline,z-.013,z+.014,ash,'#a59076')

# Floorboards cut to fit inside the narrowing bilge
for side in (-1,1):
    for i,(x0,x1,y0,y1,t0,t1) in enumerate([
            (.005,.132,-1.034,1.493,-1.034,1.493),
            (.14,.264,-1.034,1.493,-.776,1.493),
            (.272,.371,-.758,1.47,-.257,1.041)]):
        xy=[(side*x0,y0),(side*x1,t0),(side*x1,t1),(side*x0,y1)]
        plank('Sole board',xy,-.141,-.082,[oak,'#c79362',oak][i],end)
# Little triangular foredeck
plank('Breast hook',[(-.033,-1.678),(.033,-1.678),(.199,-1.478),(.294,-1.267),
                    (0,-1.324),(-.294,-1.267),(-.199,-1.478)],.367,.42,oak,end)
for y,w in [(-.61,.966),(.69,1.146)]:
    box('Thwart',(0,y,.237),(w,.316,.081),'#e0b57d',bevel=.023)
    for s in [-1,1]:
        box('Seat cleat',(s*(w/2-.076),y,.16),(.112,.369,.095),end,bevel=0)
        for dy in (-.085,.085):pin('Seat rivet',(s*(w/2-.114),y+dy,.277),(0,0,1),.021)

# Coordinates on the outer lapstrake surface, including its flare
def skin(y,z):
    for a,b in zip(stations,stations[1:]):
        if y<=b[0]:break
    f=(y-a[0])/(b[0]-a[0])
    x=a[1]+f*(b[1]-a[1]); h=a[2]+f*(b[2]-a[2])
    return x*(.941+.335*(z-h-.14))+.008
def repair(s,y,z,length,width,slope,c):
    # Boards are cut with a slight split in one end, and bent to follow the hull.
    def at(u,v,d):
        Y=y+u; Z=z+v+u*slope
        return (s*(skin(Y,Z)+d),Y,Z)
    a,b=length/2,width/2
    outline=[(-a,-b+.022),(-a+.013,-b),(0,-b),(a-.022,-b),(a,-b+.019),
             (a,.012),(a-.070,.028),(a,.045),(a-.013,b),(0,b),(-a+.032,b),(-a,b-.017)]
    rows=[[at(u,v,d) for u,v in outline] for d in (-.023,.038)]
    # Split both faces along the bend so the repair sits flat against each lap.
    n=len(outline)
    fs=[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    for k in (0,n):
        fs.extend(tuple(k+i for i in half) for half in [(9,10,11,0,1,2),(2,3,4,5,6,7,8,9)])
    paint(mesh('Nailed repair',sum(rows,[]),fs,end),[end]*(n+2)+[c,c])
    for u in (-a+.077,a-.077):
        for v in (-b+.048,b-.048):
            n=Vector(at(u+.01,v,0))-Vector(at(u-.01,v,0))
            pin('Clench nail',at(u,v,.038),(s,-s*n.x/.02,-.21),.023)

repair(1,-.692,.155,.735,.222,.144,blue)
repair(1,.79,.146,.602,.213,-.181,red)
repair(-1,-.32,.123,.61,.195,-.145,'#69a392')
repair(-1,1.13,.165,.48,.18,.195,grain)

# Spliced painter loop, large enough for the salvage hook
ringroot=pivot('Ring',(0,-1.491,.418))
az=radians(29)
def ropept(u,h):
    return Vector((u*cos(az),-1.491+u*sin(az)-h*.167,.418+h))
box('Stem bitt',(0,-1.491,.454),(.134,.126,.122),heart,bevel=.01)
loop=[(-.058,.094),(-.134,.201),(-.194,.296),(-.208,.39),(-.181,.477),
      (-.116,.542),(-.045,.567),(.045,.567),(.116,.542),(.181,.477),(.208,.39),
      (.194,.296),(.134,.201),(.058,.094)]
def cordmesh(name,pts,r,n,parent,color):
    # Twist the lobes of a three strand rope around the local tangent.
    # The two cut ends terminate inside the binding.
    ext=[2*pts[0]-pts[1]]+pts+[2*pts[-1]-pts[-2]]
    half=[(9*(b+c)-a-d)/16 for a,b,c,d in zip(ext,ext[1:],ext[2:],ext[3:])]
    pts=[p for pair in zip(pts,half) for p in pair]+pts[-1:]
    rows=[]
    for j,p in enumerate(pts):
        tangent=(pts[min(j+1,len(pts)-1)]-pts[max(j-1,0)]).normalized()
        a=tangent.cross(Vector((-sin(az),cos(az),.167*cos(az)))).normalized()
        b=tangent.cross(a)
        row=[]
        for i in range(n):
            angle=2*pi*(i+.5*j)/n
            radius=r*(.80 if i%3==0 else 1.09)
            row.append(p+radius*(cos(angle)*a+sin(angle)*b))
        rows.append(row)
    strand=[color,color,'#e3a048']*3
    loft(name,rows,[strand]*(len(rows)-1),(cord,cord),parent=parent,smooth=strand)
cordmesh('Heavy hemp eye',[ropept(u,h) for u,h in loop],.049,9,ringroot,flax)
for i in range(3):
    a=.051+i*.032
    tube('Whipping',ropept(0,a),ropept(0,a+.032),.096+.016*i,color=[cord,end,cord][i],parent=ringroot,seg=9)

# Short oar laid across the two thwarts
def oar(u,v,h=0):
    return (-.183+v*.1+u*.995,-.02+v*.995-u*.1,.3175+h)
tube('Ash loom',oar(0,-.99),oar(0,.522),.040,.040,oak,seg=10)
for a,b,r0,r1,c in [(-1.137,-1.108,.049,.058,grain),(-1.108,-.974,.058,.049,grain),
                  (.324,.415,.052,.052,blue),(.415,.451,.054,.054,milk)]:
    tube('Oar grip and collar',oar(0,a),oar(0,b),r0,r1,c,seg=9)
blade=[]
for v,w,h in [(.512,.040,.041),(.672,.116,.040),(.76,.132,.040),(.953,.139,.027),
              (1.031,.14,.026),(1.157,.137,.024),(1.198,.105,.022)]:
    blade.append([oar(u,v,d) for u,d in [(-w,-h*.45),(-w*.84,-h),(w*.84,-h),(w,-h*.45),
                       (w,h*.45),(w*.84,h),(-w*.84,h),(-w,h*.45)]])
loft('Paddle blade',blade,[gold,gold,gold,blue,gold,gold],(gold,grain))

# Open enamel lunch tin with matching hinged lid
def tin(x,y,z,w,h):
    return [(u,v,z) for u,v in rect(x,y,w,h,.038)]
loft('Empty lunch tin',[tin(.25,.69,z,w,h) for z,w,h in [
   (.277,.323,.219),(.301,.355,.25),(.414,.355,.25),(.433,.362,.257),
   (.433,.317,.212),(.309,.312,.207)]],[red,red,milk,milk,'#9bb4bd'],(end,'#c5d8d9'))
def lid(w,h,d):
    return [(u,.565-v*.34-d,.43+v*.94) for u,v in rect(.25,.121,w,h,.032)]
loft('Flipped lid',[lid(.354,.248,.025),lid(.358,.253,0),lid(.314,.209,0),
                   lid(.307,.201,.014)],[red,milk,'#9bb4bd'],(red,'#dce8e3'))
box('Lunchbox clasp',(.25,.821,.4),(.069,.024,.066),iron,bevel=0)

# A slack triangle of doubled black cloth secured along the underside
fin=pivot('Fin',(0,.91,-.22))
def finpos(u,t,side=0):
    # t down from the keel, u along each fold
    y=.364+.74*t+.135*t*t+.041*sin(2*pi*t)+(1.024*(1-t)+.04)*u
    z=-.207-.643*t+.035*u*(1-t)
    x=.027*sin(2*pi*u+.44)*(.8-.49*t)+.14*t**3-.044*sin(t*pi)
    return Vector((x+side*.022,y,z))
ts=[0,.127,.36,.60,.805,.938,1]
us=[0,.2,.48,.73,1]
cloth=[]
for t in ts:
    cloth.append([finpos(u,t,s) for s,seq in [(1,us),(-1,us[::-1])] for u in seq])
loft('Soggy false fin',cloth,[[canvas]*4+[fold]+[canvas]*4+[fold]]*(len(ts)-1),
     (fold,canvas),parent=fin,smooth=(canvas,))
for side in (-1,1):
    for edge,count in [(0,8),(1,6)]:
        for i in range(count):
            t=.142+i*(.77/count)
            u=edge+(1-2*edge)*.039/(1.045-t)
            p=finpos(u,t,side)
            d=Vector((.003,.024,-.021 if not edge else .024))
            tube('Sail twine',p-d,p+d,.014,color=C.white,seg=5,parent=fin)
assert tris()<=4000
done('dinghy', limit=4000)
