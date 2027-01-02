from kit import *
from math import pi, sin, cos, radians
from mathutils import geometry

start()
# Local coordinates: X right, Z up, -Y towards the player.
walnut='#874127'
mahogany='#582a21'
cedar='#b95e2f'
caramel='#e68b41'
maple='#ffb958'
flax='#ffdb8a'
brass=mat('#e8a039',.35,.46)
gold=mat('#ffcc57',.26,.57)
iron=mat('#485065',.42,.47)
cord='#df994a'
straw='#ffdb86'
ink='#201c29'

def finish(p,x,z):
    p.location += Vector((x,0,z))
    bpy.context.view_layer.update()

def painted(name,v,f,colors,ids,parent,smooth=False):
    o=mesh(name,v,f,colors[0],parent=parent,smooth=smooth)
    for c in colors[1:]:
        o.data.materials.append(mat(c) if isinstance(c,str) else c)
    for face,k in zip(o.data.polygons,ids):
        face.material_index=k
    return o

# Skin successive rings, with independent colours for the bevels and returns.
def skin(name,rings,colors,ids,p,seal=False,loop=False,smooth=False):
    n=len(rings[0])
    vert=sum(rings,[])
    faces=[]; indices=[]
    for j in range(len(rings)-1+loop):
        for i in range(n):
            a=j*n; b=(a+n)%len(vert); k=(i+1)%n
            faces.append((a+i,a+k,b+k,b+i))
            indices.append(ids[j])
    if seal:
        faces.extend([tuple(reversed(range(n))),tuple(range(len(vert)-n,len(vert)))])
        indices.extend([ids[-2],ids[-1]])
    obj=painted(name,vert,faces,colors,indices,p,smooth)
    if smooth and seal:
        for face in list(obj.data.polygons)[-2:]:face.use_smooth=False
    return obj

def oval(x,z,rx,rz,n=16,offset=0):
    return [(x+rx*cos(offset+2*pi*i/n),z+rz*sin(offset+2*pi*i/n)) for i in range(n)]

def plane(coords,y):
    return [(x,y,z) for x,z in coords]

def rect(x,z,w,h,r,steps=2):
    out=[]
    for i,(sx,sz) in enumerate([(1,1),(-1,1),(-1,-1),(1,-1)]):
        for j in range(steps+1):
            a=(i+j/steps)*pi/2
            out.append((x+sx*(w/2-r)+r*cos(a),z+sz*(h/2-r)+r*sin(a)))
    return out

def slab(name,coords,back,front,c,p,bev=0):
    n=len(coords)
    v=plane(coords,back)+plane(coords,front)
    f=[tuple(range(n)),tuple(range(n,2*n))]
    f += [(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    o=mesh(name,v,f,c,parent=p,bevel=bev)
    if bev:o.modifiers['b'].segments=1
    return o

def disc(name,x,z,prof,col,p,n=12):
    return skin(name,[plane(oval(x,z,r,r,n),y) for r,y in prof],[col],[0]*(len(prof)+1),p,seal=True,smooth=True)

def tack(x,z,y,r,p,c=brass):
    disc('Stud',x,z,[(r,y+.002),(r,y-.003),(.74*r,y-.007)],c,p,8)

# Low subdivision sweep along an XZ curve. Depth offsets allow the cords to
# pass from the backs of the boards through their eyelets.
def sweep(name,pts,r,c,p,n=6,caps=True):
    rows=[]
    for i,b in enumerate(pts):
        d=Vector(pts[min(i+1,len(pts)-1)])-Vector(pts[max(i-1,0)])
        s=Vector((-d.z,0,d.x)).normalized()
        t=d.normalized().cross(s)
        rad=r[i] if isinstance(r,list) else r
        rows.append([tuple(Vector(b)+rad*(s*cos(j*2*pi/n)+t*sin(j*2*pi/n))) for j in range(n)])
    return skin(name,rows,[c],[0]*(len(rows)+1),p,seal=caps,smooth=True)

def hanging(name,empty,x):
    p=pivot(name,(0,0,.46))
    # Recessed moulding with a fine pale slip next to the picture.
    prof=[(.007,.023,.023),(.0,.017,.028),(.0,-.016,.028),(.007,-.024,.023),
          (.029,-.024,.016),(.034,-.019,.012),(.037,-.019,.010),(.041,-.013,.008),(.041,.023,.008)]
    rows=[plane(rect(0,.175,.5-2*d,.35-2*d,r),y) for d,y,r in prof]
    skin('Walnut moulding',rows,[mahogany,'#984221',caramel,mahogany,flax],[0,0,2,1,0,2,4,3,0],p,loop=True)
    if not empty:
        box('Picture backing',(0,.002,.175),(.431,.0218,.281),mahogany,p,bevel=0)
        face=mesh('PhotoFace',plane([(-.212,-.138),(.212,-.138),(.212,.138),(-.212,.138)],0),
                  [(0,1,2,3)],'#c9cbcd',at=(0,-.009,.175),parent=p)
        # Keep the four corners of the insert at (0,0) through (1,1).
        if face.data.polygons[0].normal.y>0:face.data.flip_normals()
        uv=face.data.uv_layers.new(name='UVMap')
        for l in face.data.loops:
            uv.data[l.index].uv=[(0,0),(1,0),(1,1),(0,1)][l.vertex_index]
    for sx in [-1,1]:
        for sz in [-1,1]:
            strap=[(.191,.174),(.231,.174),(.244,.168),(.249,.154),(.249,.116),(.229,.116),(.229,.143),(.218,.154),(.191,.154)]
            slab('Corner guard',[(sx*a,.175+sz*b) for a,b in strap],-.022,-.027,brass,p)
            tack(.236*sx,.175+.159*sz,-.027,.0075,p,gold)
    sweep('Hanging string',[(-.16,.011,.343),(-.009,.011,.47),(0,.011,.473),(.009,.011,.47),(.16,.011,.343)],.006,cord,p)
    tube('Nail shaft',(0,.029,.46),(0,-.01,.46),.01,color=iron,parent=p,seg=8)
    disc('Nail head',0,.46,[(.019,-.007),(.019,-.015),(.013,-.02)],iron,p,10)
    finish(p,x,1.165)

hanging('PhotoFrame',False,.266)
hanging('EmptyFrame',True,.841)

# A pierced board with bevelled outer edge, flat faces and true open holes.
def pierced(name,rims,holes,cols,ids,p,print_areas=()):
    v=[]; f=[]; idx=[]
    def side(a,b,n,k):
        for i in range(n):
            j=(i+1)%n
            f.append((a+i,a+j,b+j,b+i)); idx.append(k)
    for j,(coords,y) in enumerate(rims):
        n=len(coords)
        if j:side(len(v)-n,len(v),n,ids[j-1])
        v.extend(plane(coords,y))
    outlines=[[list(range(n))],[list(range(len(v)-n,len(v)))]]
    for hole in holes:
        m=len(hole); a=len(v)
        for j in range(2):
            outlines[j].append(list(range(len(v),len(v)+m)))
            v.extend(plane(hole,rims[-j][1]))
        side(a,a+m,m,ids[-3])
    # Inlays share boundary vertices with the front. No offset decals.
    for pts,k in print_areas:
        region=list(range(len(v),len(v)+len(pts)))
        outlines[1].append(region)
        v.extend(plane(pts,rims[-1][1]))
        f.append(tuple(region)); idx.append(k)
    for j,loops in enumerate(outlines):
        order=sum(loops,[])
        xy=[Vector((v[i][0],v[i][2])) for i in order]
        boundaries=[]
        start_idx=0
        for row in loops:
            boundaries.append(list(range(start_idx,start_idx+len(row))))
            start_idx+=len(row)
        # Constrain the triangulation to every edge, including collinear
        # graduations along the ruler. Only keep the base material here.
        _,_,faces,verts,_,sources=geometry.delaunay_2d_cdt(xy,[],boundaries,1,1e-7)
        for tri,src in zip(faces,sources):
            if src==[0]:
                f.append(tuple(order[verts[i][0]] for i in tri))
                idx.append(ids[-2+j])
    return painted(name,v,f,cols,idx,p)

def plank(p,w,h,r,holes,depth,palette):
    rims=[(rect(0,0,w-2*b,h-2*b,r-b),y) for b,y in [(.005,depth),(0,depth-.005),(0,-depth+.007),(.007,-depth)]]
    pierced('Timber',rims,[oval(x,z,s,s,10) for x,z,s in holes],palette,[1,0,1,0,2,2],p)

def smalltag(name,x,z,colors):
    p=pivot(name,(0,0,.158))
    holes=[(s*.106,.024,.011) for s in [-1,1]]
    plank(p,.3,.11,.023,holes,.015,colors)
    pts=[(-.106,-.029,.018),(-.106,.02,.024),(-.096,.025,.051),(-.021,.017,.148),
         (0,.016,.158),(.021,.017,.148),(.096,.025,.051),(.106,.02,.024),(.106,-.029,.018)]
    sweep('Twine loop',pts,.0075,cord,p)
    for a,b,r in holes:
        disc('Stopper knot',a,b,[(.012,-.015),(.014,-.025),(.009,-.034)],cord,p,8)
        sign=1 if a>0 else -1
        sweep('Cord end',[(a,-.026,b),(a+.005*sign,-.029,b-.015),
                         (a+.011*sign,-.026,b-.032)],.0065,straw,p,6,True)
    finish(p,x,z)
smalltag('Tag1',1.365,1.465,[walnut,maple,caramel])
smalltag('Tag2',1.365,1.196,[walnut,caramel,cedar])

def rental():
    p=pivot('RentSign',(0,0,.282))
    holes=[(s*.183,.082,.016) for s in [-1,1]]
    plank(p,.5,.25,.037,holes,.022,[walnut,caramel,cedar])
    slab('Blank inset',rect(0,-.022,.461,.158,.021),-.021,-.029,maple,p,.003)
    for s in [-1,1]:
        a=s*.183
        sweep('Hemp hanger',[(a,-.035,.077),(a,.024,.082),(a,.033,.131),(a,.033,.223),
            (a-.014,.033,.252),(a-.011,.033,.271),(a,.033,.277),(a+.011,.033,.271),
            (a+.014,.033,.252),(a,.033,.223)],.009,cord,p,7,True)
        tube('Seizing',(a,.033,.212),(a,.033,.232),.016,color=straw,parent=p,seg=8)
        disc('Hemp knot',a,.082,[(.018,-.022),(.022,-.034),(.014,-.047)],cord,p,8)
        sweep('Hanger end',[(a,-.035,.079),(a+.008*s,-.04,.053),(a+.003*s,-.04,.033)],.0085,straw,p,6,True)
        tack(s*.21,-.022,-.029,.009,p,brass)
    finish(p,1.252,.816)
rental()

def second():
    p=pivot('SecondSign',(0,0,0))
    # Sawn hardwood stake with a four-sided chisel point.
    rows=[]
    for z,x,w,d in [(0,0,.001,.001),(.183,0,.108,.083),(.697,.009,.128,.09),(1.063,.01,.122,.087)]:
        rows.append([(a,b+.061,z) for a,b in rect(x,0,w,d,min(.011,w/4),1)])
    post=skin('Pointed post',rows,[walnut,cedar,caramel],[2,0,0,2,1],p,seal=True)
    for i in (4,5,6,7,8,10,12,14,16,18,20,22):
        post.data.polygons[i].material_index=1
    plankshape=[(-.4,.766),(-.375,.744),(-.128,.751),(.17,.769),(.355,.762),(.397,.782),(.40,.821),
         (.366,.847),(.4,.851),(.392,.976),(.32,.998),(.395,1.006),(.4,1.079),(.378,1.1),
         (.119,1.091),(.077,1.067),(.064,1.089),(-.265,1.078),(-.373,1.084),(-.396,1.06),
         (-.385,.961),(-.284,.943),(-.396,.938),(-.4,.845),(-.37,.829),(-.4,.824)]
    o=slab('Weathered board',plankshape,.023,-.053,'#c37743',p,.012)
    o.data.materials.append(mat('#9c502f'))
    for face in o.data.polygons:
        if abs(face.normal.y)<.1:face.material_index=1
    o.data.materials.append(mat('#e39453'))
    o.modifiers['b'].material=2
    # Restore the exact silhouette after the bevel clips the saw cuts.
    bpy.context.view_layer.objects.active=o
    bpy.ops.object.modifier_apply(modifier='b')
    left=min(v.co.x for v in o.data.vertices)
    right=max(v.co.x for v in o.data.vertices)
    top=max(v.co.z for v in o.data.vertices)
    for v in o.data.vertices:
        v.co.x=(v.co.x-left)*.8/(right-left)-.4
        v.co.z*=1.1/top
    for a,b in [(-.018,.826),(.024,1.019)]:
        disc('Forged nail',a,b,[(.022,-.051),(.022,-.062),(.015,-.069)],iron,p,9)
    finish(p,.414,0)
second()

def price():
    p=pivot('PriceTag',(0,0,0))
    rows=[plane(oval(0,0,r,r,24),y) for r,y in [(.117,.02),(.125,.013),(.125,-.011),(.117,-.02),(.105,-.02),(.10,-.016)]]
    skin('Round plaque',rows,[walnut,caramel,cedar,maple],[2,0,1,3,1,2,0],p,seal=True)
    for i,(cx,cz,ang) in enumerate([(0,.047,0),(-.047,-.032,14),(.047,-.032,-14)]):
        q=pivot('Coin'+str(i+1),(cx,-.016,cz),p)
        # Curved fan with raised radial flutes, scalloped edge and small hinge.
        def point(x,y,z):
            a=radians(ang)
            return (cx+x*cos(a)-z*sin(a),-.016+y,cz+x*sin(a)+z*cos(a))
        v=[point(0,-.009,-.031)]; f=[]; idx=[]
        for t in [.52,1]:
            for j in range(13):
                a=radians((j-6)*9.9)
                r=t*(.064+.006*(j%2)-.019*(abs(j-6)/6)**2)
                v.append(point(r*sin(a),-.007-(.010 if t<1 else .002)*cos(a)-.005*(j%2),r*cos(a)-.026))
        for j in range(12):
            f.extend([(0,j+1,j+2),(j+1,j+14,j+15,j+2)]); idx.extend([j%2,j%2])
        border=[0,1]+list(range(14,27))+[13]
        for j,k in enumerate(border):
            x,y,z=v[k]
            v.append((x,-.015,z))
            b=27+(j-1)%len(border)
            f.append((k,border[j-1],b,27+j)); idx.append(2)
        f.append(tuple(range(27,len(v))));idx.append(2)
        painted('Scallop',v,f,['#fff8da','#ffdd9e','#edb578'],idx,q)
        base=[point(x,0,z) for x,z in [(-.014,-.032),(.014,-.032),(.009,-.017),(-.009,-.017)]]
        slab('Hinge',[(x,z) for x,y,z in base],-.015,-.024,'#fff1c8',q)
    finish(p,.161,.532)
price()

def sack():
    p=pivot('Coal',(0,0,0))
    n=20
    rows=[]
    for z,r,fold,wave in [(0,.137,0,0),(.012,.166,.009,.004),(.049,.19,.013,.008),(.101,.199,.013,.011),
            (.186,.186,.016,.009),(.26,.162,.019,.008),(.308,.117,.021,.004),(.327,.111,.017,.004),
            (.353,.104,.006,0),(.383,.126,.015,.009),(.415,.148,.020,.022),
            (.428,.139,.019,.022),(.409,.122,.013,.016),(.361,.097,.007,0)]:
        row=[]
        for i in range(n):
            a=2*pi*i/n
            r1=r+fold*(.58*(-1)**i+.52*cos(3*a+.6)+.28*sin(7*a))
            row.append((r1*cos(a)-.012*sin(z*10),.83*r1*sin(a),z+wave*(sin(3*a+.7)+.36*cos(5*a))))
        rows.append(row)
    skin('Canvas sack',rows,['#bf7033','#e19a51','#ffc473','#914623'],[1,1,1,1,1,1,1,0,0,1,2,2,0,1,3],p,seal=True,smooth=True)
    for z in [.337,.355]:
        rows=[]
        for a in [0,pi/2,pi,3*pi/2]:
            r=.117+.015*cos(a)
            rows.append([(.004+r*cos(t*pi/8),.84*r*sin(t*pi/8),z+.012*sin(a)+.004*cos(t*pi/8)) for t in range(16)])
        skin('Binding',rows,[straw],[0]*4,p,loop=True,smooth=True)
    ball('Knot',(.003,-.106,.347),(.029,.024,.024),cord,p,seg=8)
    for s in [-1,1]:
        sweep('Tie end',[(s*.009,-.112,.34),(s*.034,-.123,.303),(s*.04,-.144,.268+.019*s)],.01,straw,p,6,True)
    def lump(x,y,z,r,h,k):
        rows=[]
        for j,(t,w) in enumerate([(-1,.66),(.25,1),(1,.62)]):
            rows.append([(x+r*w*cos(a)+t*.008,y+r*.84*w*sin(a),
                           z+h*(t+.20*sin(2*a+k) if j!=2 else t)) for a in [i*pi/3+k+.29*j for i in range(6)]])
        rock=skin('Charcoal',rows,['#161927','#252938','#43485c'],[0,1,0,2],p,seal=True)
        for j in [6,9]:rock.data.polygons[j].material_index=0
    lump(.009,.021,.433,.072,.067,.28)
    lump(-.054,.008,.422,.056,.047,.7)
    lump(.078,.009,.414,.051,.051,.11)
    lump(-.027,-.041,.415,.056,.044,.9)
    lump(.054,-.038,.411,.045,.032,.6)
    finish(p,.736,.152)
sack()

def ruler():
    p=pivot('Ruler',(0,0,0))
    for j in range(5):
        x=-.4+j*.2; y=-.009*(j%2)
        a=x-.1-(.026 if j else 0)
        b=x+.1+(.026 if j<4 else 0)
        wood='#ffbf1e' if j%2==0 else '#ffda3e'
        rims=[(rect((a+b)/2,0,b-a-2*d,.064-2*d,.013-d),y+t)
              for d,t in [(0,.0045),(0,-.003),(.0015,-.0045)]]
        marks=[]
        for i in range(1,100):
            xx=-.5+.01*i
            if not a<xx<b or (j%2==0 and abs(xx-x)>.075 and abs(xx)<.4):
                continue
            h=.029 if i%10==0 else (.021 if i%5==0 else (.014 if i%2==0 else .009))
            w=.0021 if i%5==0 else .00125
            marks.append(([(xx-w,.024-h),(xx+w,.024-h),(xx+w,.024),(xx-w,.024)],1))
        pierced('Folding section',rims,[],[wood,ink],[0,0,0,0,0],p,marks)
    for x in [-.3,-.1,.1,.3]:
        disc('Hinge washer',x,-.005,[(.016,-.013),(.016,-.016)],walnut,p,10)
        disc('Hinge pin',x,-.005,[(.010,-.016),(.008,-.02)],gold,p,8)
    finish(p,1.055,.055)
ruler()

def horn():
    p=pivot('Horn',(0,0,0))
    old=mat('#ab582e',.39,.56)
    bronze=mat('#cf7936',.34,.57)
    dark=mat('#723825',.49,.41)
    lip=mat('#ffd475',.21,.75)
    def turned(name,prof,z,y,cols,ids,n=12,closed=False):
        rows=[[(x,y+r*cos(j*2*pi/n),z+r*sin(j*2*pi/n)) for j in range(n)] for x,r in prof]
        return skin(name,rows,cols,ids,p,seal=not closed,loop=closed,smooth=True)
    pts=[(-.183,.026,.089),(.035,.026,.089)]
    for i in range(1,8):
        a=pi/2-pi*i/7
        pts.append((.035+.085*cos(a),.026,.085*sin(a)+.004))
    pts.append((-.105,-.016,-.081))
    for i in range(1,8):
        a=-pi/2-pi*i/7
        pts.append((-.105+.059*cos(a),-.016,.059*sin(a)-.022))
    pts.append((.002,-.016,.037))
    sweep('Bent copper tubing',pts,[.011,.012]+[.013]*7+[.014]*8+[.015],old,p,10)
    turned('Mouthpiece',[(-.225,.02),(-.223,.025),(-.215,.025),(-.2,.012),(-.177,.009),(-.174,.014),(-.158,.014)],
           .089,.026,[lip,gold],[0,0,0,0,1,1,0,1])
    prof=[(-.004,.015),(.072,.018),(.12,.025),(.158,.038),(.19,.062),(.211,.093),(.216,.108),
          (.223,.11),(.225,.10),(.217,.094),(.198,.056),(.162,.03),(.117,.018),(.06,.011)]
    turned('Flared bell',prof,.037,-.016,[old,bronze,dark,gold,'#361d19'],[0,0,0,1,1,3,3,3,3,1,0,2,2,0,4],20)
    for x,r,y,z in [(-.116,.014,.026,.089),(-.066,.018,-.016,.037),(.06,.022,-.016,.037),(.129,.033,-.016,.037)]:
        turned('Ferrule',[(x-.008,r-.002),(x-.006,r),(x+.006,r),(x+.008,r-.001)],z,y,[brass],[0]*5,10)
    for x,z1,z2 in [(-.092,.038,.087),(.022,-.079,.035)]:
        y1=-.016 if x<0 else .022
        y2=.026 if x<0 else -.016
        tube('Brace',(x,y1,z1),(x,y2,z2),.007,color=brass,parent=p,seg=8)
    # Short leather hand grip, retained by brass bands.
    def along(x):return .026+(.042/.14)*(x-.035)
    def band(name,x,w,r,c):
        tube(name,(x,along(x),-.081),(x+w,along(x+w),-.081),r,color=c,parent=p,seg=10)
    band('Leather grip',-.091,.109,.019,'#8b3624')
    for x in [-.096,.011]:band('Grip end',x,.013,.021,brass)
    finish(p,1.277,.409)
horn()

def ticket():
    p=pivot('Ticket',(0,0,0))
    outline=[(-.08,-.044),(-.045,-.044),(-.04,-.037),(-.035,-.044),(.08,-.044),(.08,.023),
             (.057,.044),(-.035,.044),(-.04,.037),(-.045,.044),(-.08,.044)]
    areas=[]
    palette=['#ffdb89']
    def printshape(points,c):
        if c not in palette:palette.append(c)
        areas.append((points,palette.index(c)))
    teal='#146477'
    printshape([(-.079,-.043),(-.05,-.043),(-.05,.043),(-.079,.043)],teal)
    for i in range(5):
        z=-.031+.014*i
        printshape([(-.041,z),(-.039,z),(-.039,z+.008),(-.041,z+.008)],walnut)
    printshape([(-.006,-.023),(.04,-.023),(.052,-.011),(-.016,-.011)],teal)
    printshape([(-.011,-.006),(.017,-.006),(.017,.03)],'#e4512e')
    printshape([(.022,-.006),(.043,-.006),(.022,.02)],teal)
    pierced('Card stock',[(outline,.003),(outline,-.003)],[],palette,[0,0,0,0],p,areas)
    finish(p,.115,.247)
ticket()

def button():
    p=pivot('Button',(0,0,0))
    rims=[(oval(0,0,r,r,24),y) for y,r in [(.008,.045),(.004,.05),(-.007,.05),(-.011,.046),(-.011,.039),(-.005,.034)]]
    pierced('Ivory button',rims,[oval(s*.012,t*.012,.007,.007,10) for s in [-1,1] for t in [-1,1]],
        [C.white,'#e4e2dc','#c2bdba'],[1,0,0,0,1,2,0,0],p)
    finish(p,.269,.247)
button()
done('frames', limit=9000)
