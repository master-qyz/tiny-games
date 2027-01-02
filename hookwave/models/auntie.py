from kit import *
from math import sin, cos, pi, radians, sqrt
from mathutils.geometry import delaunay_2d_cdt
start()

skin='#ffaf7b'
cheek='#fa7862'
rose='#ed1765'
raspberry='#bc0d50'
ivory='#fff9e7'
butter='#ffc32c'
ginger='#a63d24'
auburn='#8b2a20'
chestnut='#75231c'
espresso='#40191c'
green='#0eb652'
leaf='#078049'
straw='#f5b649'
toast='#cb792d'
honey='#ffda78'
pearl=mat('#fff7dc',rough=.25)
hip=pivot('Hips',(0,0,.81))
head=pivot('Head',(0,-.023,1.158),hip)

# Horizontal sections run from the front around the wearer's left.
def bands(o,cols,n,closed=True):
    for c in dict.fromkeys(cols):
        m=mat(c) if isinstance(c,str) else c
        if m.name not in o.data.materials: o.data.materials.append(m)
    for p in o.data.polygons:
        if p.index<n*len(cols):
            c=cols[p.index//n]
            p.material_index=o.data.materials.find((mat(c) if isinstance(c,str) else c).name)
        elif closed:
            p.use_smooth=False
            if p.index==n*len(cols)+1: p.material_index=o.data.polygons[p.index-2].material_index
    return o

def loft(name,rows,col,parent,n=12,at=(0,0,0),rot=(0,0,0),closed=True):
    v=[]; f=[]
    for k,row in enumerate(rows):
        z,x,y,*offset=row
        dy,dx=(offset+[0,0])[:2]
        for j in range(n):
            a=j*2*pi/n
            v.append((dx+x*sin(a),dy-y*cos(a),z))
            if k:
                i=(k-1)*n+j; h=(k-1)*n+(j+1)%n
                f.append((i,h,h+n,i+n))
    if closed:f.extend([tuple(reversed(range(n))),tuple(range(len(v)-n,len(v)))])
    cols=col if type(col)==list else [col]*(len(rows)-1)
    return bands(mesh(name,v,f,cols[0],at,parent,rot,True),cols,n,closed)

def oval(name,at,r,col,parent,n=8,m=4,rot=(0,0,0)):
    x,y,z=r
    v=[(0,0,-z)]; f=[]
    for k in range(m):
        b=pi*((k+1)/(m+1)-.5)
        for j in range(n):
            a=2*pi*j/n; v.append((x*sin(a)*cos(b),-y*cos(a)*cos(b),z*sin(b)))
            i=k*n+1+j; h=k*n+1+(j+1)%n
            if k==0:f.append((0,h,i))
            else:f.append((i-n,h-n,h,i))
            if k==m-1:f.append((i,h,n*m+1))
    v.append((0,0,z))
    # Bake the tilt of each curl so the preview bounds fit the actual silhouette.
    if any(rot):
        from mathutils import Euler
        rotation=Euler(tuple(map(radians,rot))).to_matrix()
        v=[tuple(rotation@Vector(p)) for p in v]
    return mesh(name,v,f,col,at,parent,smooth=True)

# A polygonal sweep for slender curved details and straps.
def cord(name,pts,r,col,parent,n=5,side=(0,1,0),cap=True):
    v=[]; f=[]; p=list(map(Vector,pts))
    for i,q in enumerate(p):
        d=(p[min(len(p)-1,i+1)]-p[max(0,i-1)]).normalized()
        a=d.cross(Vector(side)).normalized(); b=d.cross(a)
        for j in range(n):
            t=2*pi*j/n
            v.append(tuple(q+(r[i] if type(r)==list else r)*(a*cos(t)+b*sin(t))))
            if i:
                u=(i-1)*n+j; w=(i-1)*n+(j+1)%n
                f.append((u,w,w+n,u+n))
    if cap:f.extend([tuple(reversed(range(n))),tuple(range(len(v)-n,len(v)))])
    return mesh(name,v,f,col,parent=parent,smooth=True)

# Cut the petal shapes into the fabric in unwrapped coordinates, then
# tailor the resulting triangles to the rounded silhouette.
def printed(name,rows,flowers,n,seam,portrait=False):
    verts=[]; outlines=[]; colors=[]
    scale=.18 if portrait else .30
    for z,x,y,dy in rows:
        for i in range(n+1): verts.append(Vector((scale*2*pi*i/n,z)))
    def outline(poly,color):
        outlines.append(list(range(len(verts),len(verts)+len(poly))))
        colors.append(color)
        verts.extend(Vector(p) for p in poly)
    def section(z):
        for a,b in zip(rows,rows[1:]):
            if z<=b[0]+1e-6:
                t=(z-a[0])/(b[0]-a[0])
                return tuple(u+(v-u)*t for u,v in zip(a[1:],b[1:]))
    for angle,z,r,twist in flowers:
        a=radians(angle)
        u=scale*((a-seam)%(2*pi))
        x,y,_=section(z)
        stretch=scale/sqrt((x*cos(a))**2+(y*sin(a))**2)
        def point(theta,radius):
            t=radians(twist+theta)
            return (u+stretch*radius*cos(t),z+radius*sin(t))
        petal=[(-36,.46),(-25,.81),(-11,1),(11,1),(25,.81)]
        if abs(angle)<50:
            petal=[(-36,.46),(-27,.76),(-16,.947),(0,1.02),(16,.947),(27,.76)]
        outline([point(k*72+t,r*length) for k in range(5) for t,length in petal],ivory)
        outline([point(360*i/7,.27*r) for i in range(7)],butter)
    if portrait:
        def fp(x,z):
            return scale*(math.asin(x/section(z)[0])-seam),z
        for side in [-1,1]:
            outline([fp(side*.12+.035*cos(i*pi/5),1.266+.018*sin(i*pi/5))
                     for i in range(10)],cheek)
        lines=[]
        for k in range(4):
            line=[]
            for i in range(11):
                t=i/5-1
                z=1.258-(1-t*t)*[.01,.029,.055+.022*t*t,.078][k]
                line.append(fp(.091*t,z))
            lines.append(line)
        for i,color in enumerate([ivory,'#70192a','#f64b59']):
            outline(lines[i+1]+lines[i][-2:0:-1],color)
    pts,_,faces,_,_,ids=delaunay_2d_cdt(verts,[],outlines,0,.000001)
    v=[]; lookup={}; remap=[]
    for u,z in pts:
        a=seam+u/scale
        # Keep adjoining rows coincident all the way around.
        step=2*pi/n
        if abs(a-round(a/step)*step)<1e-6:a=(round(a/step)%n)*step
        if abs(z-rows[0][0])<1e-6:z=rows[0][0]
        if abs(z-rows[-1][0])<1e-6:z=rows[-1][0]
        x,y,dy=section(z)
        xyz=(x*sin(a),dy-y*cos(a),z)
        if xyz not in lookup:lookup[xyz]=len(v);v.append(xyz)
        remap.append(lookup[xyz])
    cells=[tuple(remap[i] for i in f) for f in faces]
    if portrait:
        for z in (rows[0][0],rows[-1][0]):
            rim=[i for i,p in enumerate(v) if p[2]==z]
            cells.append(tuple(sorted(rim,key=lambda i:math.atan2(v[i][1],v[i][0]))))
    o=mesh(name,v,cells,
           skin if portrait else rose,parent=head if portrait else hip,smooth=True)
    palette=list(dict.fromkeys(colors))
    for color in palette:o.data.materials.append(mat(color))
    for poly,idx in zip(o.data.polygons,ids):
        if idx:poly.material_index=1+palette.index(colors[max(idx)])
    return o

skirt=[(.338,.346,.279,0),(.435,.346,.283,-.006),(.546,.345,.286,-.014),
       (.635,.338,.283,-.019),(.722,.313,.261,-.022),(.795,.272,.228,-.022)]
blooms=[(-42,.49,.123,21),(4,.63,.122,11),(44,.464,.102,30),(-91,.65,.101,4),
        (94,.618,.115,25),(134,.461,.097,1),(180,.603,.135,28),(-140,.49,.107,-6)]
seam=radians(-67.5)
printed('Garden skirt',skirt,blooms,16,seam)
mesh('Hem lining',[(.346*sin(-i*pi/8),-.279*cos(-i*pi/8),.338) for i in range(16)],
     [tuple(range(16))],raspberry,parent=hip)
bodice=[(.849,.268,.228,-.022),(.896,.28,.242,-.031),(.956,.287,.248,-.033),
        (1.019,.269,.22,-.025),(1.074,.227,.161,-.009)]
printed('Bodice',bodice,[(-25,.954,.084,12),(33,.969,.087,26),(151,.964,.087,5),(-151,.949,.078,25)],16,radians(-90))
loft('Sash',[skirt[-1],(.819,.27,.227,-.022),bodice[0]],raspberry,hip,16,closed=False)
# Soft scoop neck
def neckline():
    v=[]; f=[]; n=16
    for k,(x,y,z,drop) in enumerate([(.227,.161,1.074,0),(.16,.12,1.108,.025),
                                    (.125,.095,1.12,.02),(.09,.083,1.14,.005),(.09,.08,1.203,0)]):
        for i in range(n):
            a=2*pi*i/n; c=max(0,cos(a))**2
            v.append((x*sin(a),-y*cos(a)-.009-(drop*.92)*c,z-drop*c))
            if k:
                u=(k-1)*n+i;h=(k-1)*n+(i+1)%n
                f.append((u,h,h+n,u+n))
    bands(mesh('Scoop collar',v,f,rose,parent=hip,smooth=True),[rose,ivory,skin,skin],n)
neckline()

for s,tag in [(1,'L'),(-1,'R')]:
    arm=pivot('Arm'+tag,(s*.247,0,1.031),hip)
    fore=pivot('Fore'+tag,(s*.37,-.012,.798),arm)
    loft('Puff sleeve',[(.894,.089,.09,0,s*.336),(.921,.092,.094,0,s*.333),
          (.949,.112,.117,0,s*.326),(1.012,.122,.131,0,s*.30),(1.073,.102,.112,0,s*.276),
          (1.109,.066,.068,0,s*.253),(1.118,.025,.032,0,s*.248)],[ivory,rose,rose,rose,rose,rose],arm,10)
    loft('Upper arm',[(.749,.034,.029,-.018,s*.375),(.785,.07,.065,-.011,s*.371),
          (.858,.082,.082,-.006,s*.35),(.93,.085,.086,0,s*.325)],skin,arm,8)
    reach=1.16 if s>0 else .48
    loft('Forearm and hand',[(.528,.018,.025,-.193*reach,s*.401),(.54,.042,.051,-.19*reach,s*.406),
         (.584,.05,.063,-.181*reach,s*.412),(.633,.042,.046,-.159*reach,s*.415),
         (.681,.056,.064,-.122*reach,s*.406),(.761,.071,.084,-.048*reach,s*.384),
         (.804,.070,.068,-.012,s*.369),(.843,.042,.045,-.009,s*.364)],skin,fore,8)
    oval('Thumb',(s*.389,-.184*reach-.049,.591),(.024,.026,.046),skin,fore,7,3,(24,s*11,0))
    leg=pivot('Leg'+tag,(s*.134,0,.662))
    x=s*.136
    loft('Calf',[(.067,.05,.047,0,x),(.112,.055,.057,.003,x),(.143,.057,.06,.005,x),
         (.268,.081,.081,.012,x),(.38,.079,.08,0,x),(.657,.098,.091,0,x)],
         [skin,green,skin,skin,skin],leg,9,closed=False)
    at=(x,0,0); rot=(0,0,8*s)
    loft('Sandal sole',[(0,.073,.131,-.04),(.028,.085,.146,-.04),
          (.042,.079,.138,-.04)],[leaf,green],leg,12,at,rot)
    # The toe band follows the same sections as the foot.
    v=[]; f=[]
    for k,(y,w,h) in enumerate([(-.168,.015,.02),(-.151,.041,.039),
          (-.121,.058,.059),(-.061,.074,.074),(-.017,.074,.082),
          (.034,.054,.064),(.064,.02,.026)]):
        for i in range(7):
            a=i*pi/6
            v.append((-w*cos(a),y,.033+h*sin(a)))
            if k and i:
                j=k*7+i
                f.append((j-8,j-7,j,j-1))
    f.extend([tuple(range(7)),tuple(range(48,41,-1))])
    bands(mesh('Foot and sandal',v,f,skin,at,leg,rot,True),
          [skin,skin,green,skin,skin,skin],6)
    # A continuous heel strap connects the sole to the ankle band.
    v=[]; f=[]
    for i in range(7):
        a=pi*i/6
        v.extend([(.068*cos(a),.007+.081*sin(a),.033),
                  (.056*cos(a),.004+.062*sin(a),.128)])
        if i:f.append((2*i-2,2*i,2*i+1,2*i-1))
    mesh('Heel strap',v,f,green,at,leg,rot,True)
    oval('Buckle',(x+s*.013,-.09,.1),(.024,.023,.011),butter,leg,6,2)
    if s>0:bag_parent=fore


# Rounded cheeks and a chin just clear of the neckline
face=printed('Face',[(1.154,.056,.074,-.065),(1.169,.107,.114,-.058),
    (1.21,.168,.145,-.048),(1.265,.198,.167,-.033),
    (1.315,.195,.167,-.026),(1.389,.184,.164,-.019),
    (1.46,.155,.149,-.009),(1.506,.098,.103,-.003)],[],16,-pi,portrait=True)
bpy.context.view_layer.update()
def front(x,z,d=.002):
    ok,pt,_,_=face.ray_cast(Vector((x,-.5,z)),Vector((0,1,0)))
    assert ok,(x,z)
    return x,pt.y-d,z

for s in [-1,1]:
    for name,z,x,w,bow,color,thick in [('Laughing eye',1.305,.084,.045,.023,espresso,.0105),
                                        ('Brow',1.36,.083,.047,.015,chestnut,.007)]:
        pts=[front(s*(x+w*t),z+bow*(1-t*t)-(.008 if name=='Brow' else .003)*t,.003)
             for t in [-1,-.55,0,.55,1]]
        cord(name,pts,[.003,thick,thick,thick*.92,.002],color,head,4)
    oval('Ear',(s*.196,-.036,1.274),(.037,.029,.048),skin,head,6,3)
    oval('Gold stud',(s*.213,-.062,1.252),(.016,.015,.016),butter,head,6,2)
    oval('Pearl',(s*.22,-.066,1.215),(.039,.039,.041),pearl,head,8,4)
oval('Button nose',(0,-.201,1.282),(.03,.024,.022),'#ff9462',head,8,3)


# The perm is arranged in two tiers, with a swept fringe.
oval('Hair cap',(0,.023,1.403),(.216,.187,.159),chestnut,head,8,3)
oval('Roll',(-.047,-.018,1.491),(.136,.124,.089),auburn,head,8,4)
for i in range(-3,4):
    a=radians(i*35)
    oval('Curl',(sin(a)*.17,.052+cos(a)*.126,1.341+.018*cos(i*4)),
         (.108,.103,.106),auburn if i%2 else ginger,head,8,4,(0,0,-i*35))
for i in range(-2,2):
    a=radians((i+.5)*47)
    oval('Crown',(sin(a)*.135,.022+cos(a)*.094,1.442+.03*cos(a)),
         (.119,.122,.102),ginger if i%2 else auburn,head,8,4,(0,0,-(i+.5)*47))
for i,(x,y,z,rx,ry,rz,tilt) in enumerate([
    (-.171,-.058,1.391,.07,.087,.086,24),(.17,-.062,1.396,.068,.088,.09,-28),
    (.123,-.106,1.445,.088,.086,.078,31),(-.118,-.106,1.438,.085,.087,.067,-39),
    (-.018,-.129,1.483,.131,.096,.081,-20)]):
    oval('Fringe',(x,y,z),(rx,ry,rz),ginger if i%2==0 else auburn,head,8,4,(0,tilt,0))


# A flared woven basket. The long handle drapes across the left forearm.
origin=(.512,-.2,0)
bag=loft('Market bag',[(.218,.145,.072),(.232,.163,.089),(.255,.17,.094),
          (.306,.181,.1),(.327,.185,.102),(.39,.198,.11),(.411,.202,.112),
          (.452,.211,.117),(.457,.218,.121),(.484,.218,.121),(.49,.198,.105),(.415,.179,.091)],
          [toast,straw,straw,honey,straw,honey,straw,toast,honey,toast,'#975124'],bag_parent,14,origin,(0,0,32))
# Wicker panels with alternating warm straw strips
bag.data.materials.append(mat('#e9a03e'))
for poly in bag.data.polygons:
    k,j=divmod(poly.index,14)
    if k in (2,4,6) and (j+k//2)%2:poly.material_index=len(bag.data.materials)-1
handle=[(.343,-.306,.474),(.316,-.257,.586),(.315,-.213,.668),(.333,-.19,.718),
        (.373,-.164,.751),(.422,-.161,.753),(.466,-.155,.723),(.519,-.146,.658),
        (.594,-.122,.564),(.681,-.094,.474)]
cord('Wicker handle',handle,.0165,toast,bag_parent,6)
done('auntie',limit=5000)
