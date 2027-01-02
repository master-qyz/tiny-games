from kit import *
from math import sin,cos,pi,exp
start()
tau=2*pi

# Build in the local coordinates of each rig, then move the whole rig into the row.
def bounds(p):
    bpy.context.view_layer.update()
    pts=[o.matrix_world@v.co for o in p.children for v in o.data.vertices]
    return [Vector(map(op,zip(*pts))) for op in (min,max)]

def place(p,x,fit=None,top=None):
    lo,hi=bounds(p)
    scale=Vector([f/d if f else 1 for f,d in zip(fit or (None,)*3,hi-lo)])
    offset=Vector((-(lo.x+hi.x)*.5,0,-lo.z))
    if top: offset.z=top-hi.z
    for o in p.children:
        inv=o.matrix_world.inverted()
        for v in o.data.vertices:
            v.co=inv@((o.matrix_world@v.co+offset)*scale)
        o.data.update()
    p.location.x=x
    print('Stage',p.name,tris(), 'size',tuple(round(n,3) for n in (hi-lo)*scale),flush=True)

def paint(o,col,faces):
    o.data.materials.append(mat(col))
    for i in faces:o.data.polygons[i].material_index=len(o.data.materials)-1
    return o

# A batch of low-poly rope runs. Each ring is perpendicular to the local tangent.
def cords(name,parent,col,runs,n=6,caps=False,closed=False):
    verts=[]; faces=[]
    for pts,rad in runs:
        pts=list(map(Vector,pts)); count=len(pts)
        first=len(verts)
        for i,p in enumerate(pts):
            prev=pts[i-1] if i or closed else p
            nex=pts[(i+1)%count] if i<count-1 or closed else p
            d=((nex-p).normalized()+(p-prev).normalized()).normalized()
            if i==0:
                side=(p-prev).cross(nex-p).normalized() if closed else d.orthogonal().normalized()
            side=(side-side.dot(d)*d).normalized()
            up=d.cross(side)
            radius=rad if isinstance(rad,(float,int)) else rad[i]
            for j in range(n):
                a=tau*j/n
                verts.append(p+radius*(side*cos(a)+up*sin(a)))
            if i or closed:
                a=first+((i-1)%count)*n; b=first+i*n
                for j in range(n):
                    k=(j+1)%n
                    faces.append((a+j,a+k,b+k,b+j))
        if caps and not closed:
            faces.extend([tuple(range(first,first+n))[::-1],tuple(range(b,b+n))])
    return mesh(name,verts,faces,col,parent=parent,smooth=True)

def grid(name,parent,col,nx,ny,point,r,n=5,flat=False):
    # Opposing diagonals meet exactly at lattice intersections. The half-step
    # samples let the mesh follow the billow and the curved edges of the cloth.
    runs=[]
    for reverse in (False,True):
        for k in range(1,nx+ny):
            line=[]
            for i in range(max(0,k-ny)*2,min(nx,k)*2+1):
                u=i/(2*nx); v=(k-i*.5)/ny
                line.append(point(1-u if reverse else u,v))
            if flat:
                a,b=line[0],line[-1]
                if k in (nx,ny):
                    for pt,other in [(a,b),(b,a)]:
                        if abs(pt.x)>1.4 and abs(pt.y)>.94:
                            pt+=(other-pt).normalized()*.036
                line=[a,b]
            runs.append((line,r))
    return cords(name,parent,col,runs,n)

def buoy(parent,at,r,c,rot=(0,90,0)):
    # Turned cork with an ivory equatorial band.
    prof=[(.42,-.98),(.82,-.68),(1,-.21),(1,.21),(.82,.68),(.42,.98)]
    o=lathe('Striped float',at,[(r*a,r*b) for a,b in prof],c,parent,10,rot,rough=.38)
    paint(o,C.white,range(2,50,5))
    return o

# Net laid on the roof pitch. All distances along v are measured on the slope.
roof=pivot('RoofNet',(0,0,0))
ca,sa=cos(pi/6),sin(pi/6)
def slope(u,v):
    x=(u-.5)*2.888
    y=(v-.5)*2.23484
    return Vector((x,y*ca,y*sa))

grid('Hemp diamonds',roof,'#e4ba76',7,5,slope,.026,7,True)
rim=[slope(u,v) for u,v in [(.018,0),(.982,0),(1,.022),(1,.978),(.982,1),(.018,1),(0,.978),(0,.022)]]
cords('Boltrope',roof,'#be8044',[(rim,.043)],8,closed=True)
for k,u in enumerate([.065,.234,.412,.589,.766,.935]):
    buoy(roof,slope(u,1),.128,C.red if k%2==0 else C.yellow)
for u in (0,1):
    for v in (0,1):
        tube('Corner seizing',slope(u,.055 if v==0 else .945),slope(u,.103 if v==0 else .897),.056,color=C.sand,parent=roof,seg=8)
place(roof,-4.64)

# Gathered tarpaulin. Rings progress from the rolled-under edge to the crown.
tarp=pivot('Tarp',(0,0,0))
teal='#006961'
canvas=mat(teal,rough=.39)
levels=[(.72,0),(.954,.014),(1,.082),(1,.153),(.982,.242),(.947,.362),(.885,.49),(.784,.579),(.642,.63),(.475,.66),(.31,.686),(.15,.69)]
verts=[];faces=[]
N=64
for i,(r,z) in enumerate(levels):
    for j in range(N):
        # A pair of fan pleats each side of a gathered corner. The same
        # vertices run along the ridges all the way to the top.
        b=j%16-8
        k=abs(b)
        h=z/.69
        fan=sin(pi*k/8)
        a=tau*j/N+(-.182+.305*h)*fan*(1 if b>0 else -1)
        a+=.088*sin(3*a+2*h)*h**2
        c,s=cos(a),sin(a)
        square=(abs(c)**3.8+abs(s)**3.8)**(-1/3.8)
        depth=[0,.044,-.064,.014,.073,.032,-.097,-.016,.016][k]
        depth*= [0,.33,.55,.74,.96,1,1,.98,.79,.52,.18,0][i]
        depth*=1+.34*cos(3*a+1)
        gather=exp(-((k/2.36)**2))
        wav=.034*sin(5*a+4*h)+.037*cos(3*a-4*h)
        rad=r*square*(1+wav)
        x=.682*rad*c-.02*h
        y=.562*rad*s+.02*h
        height=z*(1-.26*gather*r**2)+.069*r*h*sin(3*a+.6)
        height-=.052*h**3*exp(-((x+.46*y+.036)/.107)**2)
        if i in (1,2,3,4,5):
            pinch=gather*[0,.71,1,.96,.67,.22][i]
            tip=[0,.579,.632,.63,.591,.555][i]
            x=x*(1-pinch)+pinch*(tip/.707)*c
            y=y*(1-pinch)+pinch*(tip/.707)*s*.83
            height+=pinch*[0,.026,.032,.051,.045,.02][i]
        x+=c*depth*(1-.85*h**4)
        y+=s*depth*(1-.85*h**4)
        height+=.86*h**3*depth
        verts.append((x,y,height))
        if i:
            q=(j+1)%N
            faces.append(((i-1)*N+j,(i-1)*N+q,i*N+q,i*N+j))
faces.append(tuple(reversed(range(N))))
centre=len(verts)
verts.append((-.02,.02,.638))
for j in range(N):
    faces.append((centre-N+j,centre-N+(j+1)%N,centre))
mesh('Oilcloth • gathered folds',verts,faces,canvas,parent=tarp,smooth=True)

gold='#ffbe17'
for sx in (-1,1):
    for sy in (-1,1):
        d=Vector((sx*.77,sy*.638,-.23)).normalized()
        side=Vector((-sx*.638,sy*.77,0)).normalized()
        up=d.cross(side)*sx*sy
        base=Vector((sx*.65,sy*.54,.126))
        def local(l,y=0,z=0):return base+l*d+y*side+z*up
        def loop(l,r,n):return [local(l,r*cos(tau*j/n),r*sin(tau*j/n)) for j in range(n)]
        # Ruffled fan of cloth on the outside of the binding.
        vs=[];fs=[]
        for i,(l,r) in enumerate([(-.165,.109),(-.091,.102),(-.023,.073),(.039,.071),(.125,.122),(.139,.083)]):
            for j in range(12):
                a=tau*j/12
                rr=r*(1+(.23 if i>=4 else .08)*sin(4*a+.6))
                vs.append(local(l+.014*cos(3*a)*(i>=4),rr*cos(a)*1.16,rr*sin(a)*.77))
                if i:
                    b=i*12+j;c=i*12+(j+1)%12
                    fs.append((b-12,c-12,c,b))
        fs.append(tuple(range(60,72)))
        mesh('Gathered corner',vs,fs,canvas,parent=tarp,smooth=True)
        cords('Yellow turns',tarp,gold,[(loop(l,.076,10),.029) for l in (-.030,.025)],5,closed=True)
        knot=local(.001,.05,.074)
        ball('Stopper',knot,.056,C.yellow,parent=tarp,seg=7)
        cords('Knot ends',tarp,gold,[([knot,local(-.01,.12,.079),local(-.042,.188,-.002),local(-.087,.206,-.107)],[.029,.029,.025,.019]),
                                    ([knot,local(.058,.11,.046),local(.08,.153,-.025)],[.029,.026,.021])],5,True)
place(tarp,-2.08,(1.5,1.3,.7))

# Drying line
line=pivot('NetLine',(0,0,0))
def lineheight(x):return 1.753-.126*(1-(x/1.412)**2)
def onrope(x):return Vector((x,0,lineheight(x)))
cords('Hanging line',line,C.rope,[([onrope(i*1.412/6) for i in range(-6,7)],.022)],6)
for s in (-1,1):
    x=s*1.412
    post=lathe('Cedar pole',(x,0,0),[(.071,0),(.071,.11),(.06,1.861),(.058,1.885),(.047,1.9)],C.wood,line,10)
    paint(post,C.darkwood,range(0,40,4))
    paint(post,C.sand,[*range(3,40,4),41])
    for i in (-1,0,1):
        tube('Lashing',(x,0,1.753+.034*i-.017),(x,0,1.753+.034*i+.017),.084 if i==0 else .079,color=C.rope if i else C.gold,parent=line,seg=9)
    tube('Heel',(x,0,.104),(x,0,.158),.075,color=C.darkwood,parent=line,seg=10)
def drying(u,v):
    # v=0 at the headline. Curl the corners in and let the centre hang lower.
    x=-1.264+1.413*u
    z=lineheight(x)-v*(1.19+.196*sin(pi*u)+.053*u)
    x+=.062*v*sin(2*pi*u)+.038*sin(pi*v)*cos(pi*u)
    y=-.018-.099*sin(pi*v)+(.104*sin(3*pi*u+.7*v)+.064*cos(5*pi*u))*v
    return (x,y,z)

grid('Hanging diamonds',line,'#18777a',5,5,drying,.02,5)
cords('Net edges',line,'#135363',[([drying(i/10,1) for i in range(11)],.028),
      *[([drying(u,i/5) for i in range(6)],.026) for u in (0,1)]],5)
cords('Headline',line,'#1b7277',[([drying(i/5,0) for i in range(6)],.037)],6,True)
for u in (0,1):
    ball('Sinker',drying(u,1),(.052,.052,.068),C.navy,parent=line,seg=8)
for u in [0,.5,1]:
    ball('Cork',drying(u,0),(.074,.057,.057),C.yellow,parent=line,seg=7)

# The two singlets have cut-out necks, rolled straps, curved armholes
# and bands knitted into their hems.
def singlet(cx,width,L,c,trim,stripes,wind):
    vs=[];fs=[]; accent=[]
    def vertex(u,t,back=0):
        x=cx+width*u*.5+wind*t**2
        y=-.025-.07*t+.065*sin(pi*u+.5)*t+.045*cos(5*u-.5)*t+.065*sin(4*t)*t+back
        z=lineheight(x)-L*t+.035*t*t*sin(3*u+.45)+wind*t*u*.4
        vs.append((x,y,z))
        return len(vs)-1
    def panel(a,b,border=False):
        for j in range(len(a)-1):
            if border:accent.append(len(fs))
            fs.append((a[j],a[j+1],b[j+1],b[j]))
    # Front, from centre of neckline to lower edge
    front=[]
    for i,(t,w) in enumerate([(.237,.754),(.274,.77),(.348,.94),(.412,.97),(.68,.92),(.785,.965),(.844,.987),(.887,1),(.947,1.011),(1,1.016)]):
        row=[]
        for j,f in enumerate([-1,-.84,-.495,-.297,0,.297,.495,.84,1]):
            h=t
            if i<2 and j in (2,6):h-=.064
            if i<2 and j in (3,5):h-=.018
            row.append(vertex(w*f,h))
        if i:
            panel(front[-1],row, i in stripes)
            if i==1: accent.extend([len(fs)-6,len(fs)-5,len(fs)-4,len(fs)-3])
        front.append(row)
    for s in (-1,1):
        prev=None
        for t,w,inner,back in [(.07,.778,.494,.068),(-.014,.858,.446,.055),(-.043,.857,.44,.026),(.009,.855,.44,-.010),(.096,.762,.424,0)]:
            row=[vertex(s*f,t,back) for f in [w,(w+inner)/2,inner]]
            if prev:panel(prev,row)
            prev=row
        panel(prev,front[0][:3] if s<0 else front[0][6:][::-1])
        x=cx+s*.323*width
        box('Wooden peg',(x,-.031,lineheight(x)+.007),(.032,.042,.112),C.gold,line,rot=(0,s*11,0),bevel=0)
    o=mesh('Seaside vest',vs,fs,c,parent=line,smooth=True,thick=.009)
    paint(o,trim,accent)
singlet(.485,.504,.842,C.white,'#2176be',(6,8),.025)
singlet(1.036,.468,.74,'#f54539',C.white,(8,),.026)
place(line,.47,(3,None,1.9))

# Festival bunting. Each pennant rolls over the rope and turns in the breeze.
flags=pivot('Bunting',(0,0,0))
def festoon(x):return 2.98-.346*(1-x*x/4)
cords('Flag cord',flags,'#b17a43',[([(i*.2,0,festoon(i*.2)) for i in range(-10,11)],.019)],6,True)
for i in range(10):
    x=-1.782+i*.396
    col=[C.red,C.yellow,'#218de7','#26b667','#954cdb'][i%5]
    vs=[];fs=[]
    for k,(t,w,dy) in enumerate([(.1,1,.022),(-.043,1,.018),(-.045,1,-.009),(.014,1,-.039),(.35,.70,-.028),(.74,.303,-.02)]):
        for j in range(3):
            u=j-1
            X=x+.174*u*w+.044*t*t*(1+.6*sin(5*i))
            Y=dy+.079*max(0,t-.1)*sin(4*i+.4)+.047*max(0,t-.1)*cos(4*t+u*1.8+i)
            vs.append((X,Y,festoon(X)-.46*t))
            if k and j:
                b=k*3+j
                fs.append((b-4,b-3,b,b-1))
    X=x+.061+.025*sin(5*i)
    vs.append((X,.097*sin(4*i+.7),festoon(X)-.48-.024*cos(2*i)))
    fs.extend([(15,16,18),(16,17,18)])
    mesh('Pennant',vs,fs,col,parent=flags,smooth=True,thick=.008)
place(flags,4.36,(4,None,None),top=3)
done('cloths', limit=9000)
