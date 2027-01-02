from kit import *
from math import cos, sin, pi

start()
white = '#ffffff'
butter = '#ffcb12'
sun = '#ffde39'
orange = '#f28b0b'
cream = '#fff5d9'
oak = '#b66030'
teak = '#834125'
honey = '#e69a4e'
maple = '#ffca78'
cherry = '#ed3034'
iron = '#30304a'

paint = pivot('Paint', (-2,0,0))
hull = pivot('Hull', (-2,0,0), paint)
fries = pivot('Fries', (2,0,0))

# Sweep closed sections. Keep the break between the caps and sides crisp.
def sweep(name, rows, colors, parent, loop=False, creases=(), corners=(), smooth=True):
    n = len(rows[0])
    m = len(rows)
    faces = []
    bands = []
    for i in range(m if loop else m-1):
        for j in range(n):
            a,b = i*n, ((i+1)%m)*n
            k = (j+1)%n
            faces.append((a+j,a+k,b+k,b+j))
            bands.append(colors[i])
    if not loop:
        faces += [tuple(reversed(range(n))), tuple(range((m-1)*n,m*n))]
        bands.extend((colors[0],colors[-1]))
    o = mesh(name, sum(rows,[]), faces, colors[0], parent=parent, smooth=smooth)
    palette = list(dict.fromkeys(bands))
    for c in palette[1:]:
        o.data.materials.append(mat(c))
    for p,c in zip(o.data.polygons,bands):
        p.material_index = palette.index(c)
        if not loop and p.index>=len(faces)-2:
            p.use_smooth=False
    sharp = set(creases)
    if not loop: sharp.update((0,m-1))
    for e in o.data.edges:
        a,b = e.vertices
        if (a//n==b//n and a//n in sharp) or (a%n==b%n and a%n in corners):
            e.use_edge_sharp=True
    return o

def rounded(x,y,w,h,r,steps=3):
    return [(x+sx*(w/2-r)+r*cos((k+j/steps)*pi/2),
             y+sy*(h/2-r)+r*sin((k+j/steps)*pi/2))
            for k,(sx,sy) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1)))
            for j in range(steps+1)]

def slab(name,x,y,w,h,r,profile,colors,parent,steps=3):
    rows=[[(u,v,z) for u,v in rounded(x,y,w-2*d,h-2*d,r-d,steps)] for z,d in profile]
    return sweep(name,rows,colors,parent)

# Stations at the sheer, measured from the center line. Narrowing the lower
# sections towards the stern gives the bow its forward rake.
lines = [(0,-3,1.235),(.133,-2.849,1.103),(.405,-2.51,.925),
         (.666,-2.18,.826),(.829,-1.78,.75),(.94,-1.30,.70),
         (.99,-.74,.674),(1,-.12,.67),(.995,.58,.683),
         (.974,1.28,.71),(.934,2.05,.745),(.886,2.60,.78),
         (.858,2.80,.798),(.80,2.92,.81),(.69,2.974,.815),
         (.46,2.993,.818),(0,3,.82)]
outline = lines + [(-x,y,z) for x,y,z in lines[-2:0:-1]]
# Miters keep a constant rail width along the sides, stem and transom.
miters=[]
for i,(x,y,_) in enumerate(outline):
    p=Vector((x,y))
    u=(p-Vector(outline[i-1][:2])).normalized()
    v=(Vector(outline[(i+1)%len(outline)][:2])-p).normalized()
    bisect=(u+v)/(1+u.dot(v))
    miters.append((-bisect.y,bisect.x))

def boat(x0,parent):
    taxi = parent==paint
    shell = hull if taxi else parent
    color = white if taxi else butter
    def row(w,l,shift,z=None,dz=0):
        return [(x0+w*x,l*y+shift,(top+dz if z is None else z)) for x,y,top in outline]
    def inset(d,dz):
        return [(x0+x+d*dx,y+d*dy,top+dz-d*.57*max(0,(-y-2.50)*2)) for (x,y,top),(dx,dy) in zip(outline,miters)]
    deck = row(.776,.85,.065,.235)
    body = [row(.40,.685,.23,-.425),row(.645,.797,.15,-.32),
            row(.807,.859,.137,-.10),row(.897,.926,.09,.17),
            inset(.032,-.174),inset(.027,-.055),inset(.105,-.060),deck]
    sweep('Passenger shell' if taxi else 'Galley shell',body,
          [color]*7,shell,creases=(5,6),corners=(0,))
    # Rolled gunwale and a darker rubbing strake under the cap.
    rail = [inset(a,b) for a,b in [(.016,-.178),(.012,-.125),
            (0,-.105),(0,-.035),(.026,0),(.113,0),(.138,-.026),(.138,-.095)]]
    sweep('Gunwale',rail,[teak,oak,honey,honey,maple,honey,oak,oak]
          if taxi else [teak,honey,cream,cream,cream,cream,orange,orange],
          parent,True,(0,1,4,5,7),(0,))
    # A triangular breasthook joins the two rails at the stem.
    sweep('Bow cap',[[(x0+x,y,z+offset) for x,y,z in
                      [(0,-2.88,1.133),(.091,-2.691,.991),(.329,-2.41,.833),
                       (-.329,-2.41,.833),(-.091,-2.691,.991)]]
                      for offset in (-.066,0)],[honey if taxi else butter],parent,smooth=False)
    # Broad boards fitted to the inside floor.
    def width(y):
        for a,b in zip(deck[:16],deck[1:17]):
            if a[1]<=y<=b[1]:
                return (a[0]-x0)+(y-a[1])*(b[0]-a[0])/(b[1]-a[1])
        return 0
    for i in range(13):
        ya=-2.48+.3918*i
        yb=ya+.389
        ys=[ya]+[y for x,y,z in deck[1:16] if ya<y<yb]+[yb]
        edge=[(x0+width(y)+.004,y) for y in ys]+[(x0-width(y)-.004,y) for y in reversed(ys)]
        sweep('Floorboard',[[(x,y,z) for x,y in edge] for z in (.23,.249)],
              [('#ce8047','#e69e5d','#d78a4d')[i%3]],parent,smooth=False)

boat(-2,paint)
boat(2,fries)

def timber(name,a,b,r,c=oak,p=paint):
    o=tube(name,a,b,r,color=c,parent=p,seg=8)
    for f in o.data.polygons:
        if len(f.vertices)>4:f.use_smooth=False
    return o

for i,y in enumerate((-.69,.69)):
    box('Thwart',(-2,y,.62),(1.79,.445,.117),honey,paint,bevel=.035)
    box('Seat rail',(-2,y,.542),(1.69,.34,.086),oak,paint,bevel=0)
    for j,s in enumerate((-1,1)):
        box('Bench foot',(-2+s*.551,y,.38),(.109,.295,.30),teak,paint,bevel=0)
        pivot('Seat'+'ABCD'[i*2+j],(-2+s*.444,y,.6785),paint)

# Canvas roof. The fabric sags a little between the two bent rafters.
def height(x,y):
    return 2.49-.312*x*x-.055*(1-(y/1.26)**2) if abs(y)<1.26 else 2.49-.312*x*x-.16*(abs(y)-1.26)
for s in (-1,1):
    y=s*1.26
    for t in (-1,1):
        x=-2+(.86 if s<0 else .887)*t
        timber('Upright',(x,y,.612),(x,y,2.175),.057,oak)
        timber('Socket',(x,y,.675),(x,y,.817),.077,teak)
        timber('Socket band',(x,y,.785),(x,y,.833),.081,honey)
        timber('Capital',(x,y,2.022),(x,y,2.154),.073,honey)
        timber('Knee',(x,y,1.921),(x-.281*t,y,2.223),.046,oak)
    arch=[]
    for j in range(13):
        u=.93*(j-6)/6
        z=height(u,y)-.126
        arch.append([(-2+u,y+a,z+b) for a,b in ((-.057,-.073),(.057,-.073),(.057,.034),(-.057,.034))])
    sweep('Bent rafter',arch,[oak]*12,paint,corners=range(4))

canopy=[]
for y in (-1.56,-1.26,-.66,0,.66,1.26,1.56):
    cross=[]
    for i in range(13):
        u=(i-6)*.16
        cross.append((-2+u,y,height(u,y)))
    cross += [(-1.005,y,height(.96,y)-.031),(-1.005,y,height(.96,y)-.074)]
    cross += [(x,y,z-.104) for x,_,z in cross[:13][::-1]]
    cross += [(-2.995,y,height(.96,y)-.074),(-2.995,y,height(.96,y)-.031)]
    canopy.append(cross)
sweep('Canvas',canopy,[white]*6,hull)
for s in (-1,1):
    hem=[]
    for i in range(25):
        y=3.106*(i/24-.5)
        z=height(.96,y)-.05
        drop=.091+.131*abs(sin(i*pi/6))**.7
        hem.append([(-2+s*x,y,z-d) for x,d in ((.942,0),(.993,0),(.998,drop-.022),(.98,drop),(.945,drop-.007))])
    sweep('Scalloped hem',hem,[white]*24,hull,corners=(0,1,4))

# Galley. Leave a strip along the serving side for the food counter.
cx=1.925
slab('Cabin',cx,0,1.426,2.52,.143,[(.235,.124),(.62,0),(1.726,0)],[butter]*2,fries)
slab('Roof',cx,0,1.81,2.85,.185,
     [(1.70,.057),(1.745,0),(1.847,0),(1.895,.029),(1.92,.084)],
     [orange,butter,butter,sun],fries,4)
pivot('TopSpot',(cx,0,1.92),fries)
slab('Cornice',cx,0,1.485,2.589,.104,[(1.645,.024),(1.664,0),(1.708,0)],
     [orange,cream],fries)
# Each window has a deep blue gasket, two blue tones and a glint.
def window(x,y,dx,dy,w):
    def pt(u,v,d):
        return x+dx*u+dy*d,y+dy*u-dx*d,1.287+v
    h=.663
    def loop(d,b):
        return [pt(u,v,d) for u,v in rounded(0,0,w-2*b,h-2*b,.067-b,2)]
    # Split the pane into flat-colour regions so the highlights are part of
    # the glazing itself, with no superposed transparent or floating faces.
    serving=dy>0
    sweep('Window frame',[loop(-.024,0),loop(.020,0),loop(.032,.037),loop(.024,.045)],
              ['#995126',iron,iron,iron],fries,True,(0,1,2,3))
    pane=rounded(0,0,w-.09,h-.09,.022,2)
    def split(poly,slope,level):
        left,right=[],[]
        for (u,v),(a,b) in zip(poly,poly[1:]+poly[:1]):
            p=u-v*slope-level
            q=a-b*slope-level
            (left if p<0 else right).append((u,v))
            if p*q<0:
                t=p/(p-q)
                cut=(u+(a-u)*t,v+(b-v)*t)
                left.append(cut)
                right.append(cut)
        return left,right
    patches=[]
    def tint(poly):
        upper,lower=split(poly,6,-.19)
        patches.extend([(upper,'#1f4570'),(lower,'#367fba')])
    if serving:
        upper,lower=split(pane,6,-.26)
        patches.extend([(upper,'#193355'),(lower,'#28567a')])
    else:
        start,rest=split(pane,.755,-.151)
        flash,rest=split(rest,.755,-.034)
        mid,rest=split(rest,.755,.025)
        gleam,end=split(rest,.755,.054)
        patches.extend([(flash,'#88d5ff'),(gleam,'#c2f2ff')])
        for poly in (start,mid,end):tint(poly)
    verts=[]
    faces=[]
    colors=[]
    for poly,c in patches:
        if len(poly)<3:continue
        faces.append(tuple(range(len(verts),len(verts)+len(poly))))
        verts.extend(pt(u,v,.024) for u,v in poly)
        colors.append(c)
    glass=mesh('Glass',verts,faces,colors[0],parent=fries)
    for i,c in enumerate(colors[1:],1):
        glass.data.materials.append(mat(c))
        glass.data.polygons[i].material_index=i
for s in (-1,1):
    for u in (-.311,.311):
        window(cx+u,-s*1.26,s,0,.570)
    for y in (-.786,0,.786):
        window(cx+s*.713,y,0,s,.714)

slab('Serving board',2.802,0,.392,1.76,.078,
     [(.847,.031),(.87,0),(.942,0),(.968,.024)],[teak,cherry,cream],fries)
for s in (-1,1):
    yz=s*.61
    sweep('Bracket',[[(x,y,z) for x,z in [(2.625,.852),(2.938,.852),(2.625,.62)]]
          for y in (yz-.047,yz+.047)],[oak],fries,smooth=False)

def cup(y,idx):
    x=2.833
    z=.968
    n=12
    rows=[[(x+r*cos(i*2*pi/n),y+r*sin(i*2*pi/n),z+h) for i in range(n)]
          for r,h in ((.115,0),(.152,.29),(.153,.32))]
    o=sweep('Striped cup',rows,[cherry,cream],fries,creases=(1,))
    for face in list(o.data.polygons)[:n]:
        face.material_index=face.index%2
    for j in range(7):
        a=pi*j/3+.40+.22*idx
        r=.096 if j!=6 else 0
        top=.532+.041*((j+idx*2)%4) if r else .646
        # Square cut sticks with a bevel at the tips only.
        base=[]
        for height,size in [(.25,.036),(top-.014,.036),(top,.025)]:
            offset=r*(1+(height-.32)*.43)
            base.append([(x+cos(a)*(offset+u)-sin(a)*v,
                          y+sin(a)*(r*(1+(height-.32)*3.9)+u)+cos(a)*v,z+height)
                         for u,v in ((size,size),(-size,size),(-size,-size),(size,-size))])
        sweep('Fry',base,[[sun,'#ffad0c','#ffea60'][(j+idx)%3],'#ffea60'],fries,smooth=False)
for i,y in enumerate((-.538,0,.538)):cup(y,i)

# Round stove and shallow iron wok behind the cabin.
def vessel(name,section,c,seg=16):
    o=lathe(name,(2,2.073,0),[(r,z+(.128 if z>.5 else 0)) for r,z in section],c,fries,seg=seg)
    for f in o.data.polygons:
        if len(f.vertices)>4:f.use_smooth=False
    return o
vessel('Burner',[(.335,.235),(.376,.292),(.358,.593),(.309,.649)],cherry)
vessel('Foot',[(.375,.235),(.393,.283),(.393,.321)],iron)
vessel('Hot plate',[(.362,.582),(.384,.618),(.384,.683)],iron)
vessel('Oil pan',[(.265,.661),(.398,.752),(.48,.90),(.49,.983),(.467,1.013),(.435,.979),(.412,.873)],'#34334a',20)
vessel('Oil',[(.419,.88),(.429,.941)],'#ef830d',20)
for s in (-1,1):
    timber('Grip socket',(2+s*.456,2.073,1.04),(2+s*.57,2.073,1.073),.057,iron,fries)
    timber('Pan grip',(2+s*.539,2.073,1.064),(2+s*.725,2.073,1.12),.073,oak,fries)
for u,v,r in ((.135,.145,.078),(.256,.05,.042),(-.183,-.121,.065)):
    ball('Bubbling oil',(2+u,2.073+v,1.067),(r,r,r*.6),sun,fries,seg=6)

# Life ring mounted on the closed side of the wheelhouse.
sections=[]
for i in range(24):
    a=i*pi/12
    sections.append([(1.099+.074*cos(b*pi/4),(.217+.074*sin(b*pi/4))*cos(a),
                     .984+(.217+.074*sin(b*pi/4))*sin(a)) for b in range(8)])
sweep('Life ring',sections,[cream if i%6 in (2,3) else cherry for i in range(24)],fries,True)
box('Ring hanger',(1.168,0,1.201),(.132,.11,.091),oak,fries,bevel=.016)

# Batch static geometry for the game, keeping the dyeable meshes separate
# from the fittings and leaving all attachment points untouched.
def batch(parent,name,first):
    parts=[ob for ob in parent.children if ob.type=='MESH']
    bpy.ops.object.select_all(action='DESELECT')
    for ob in parts:
        ob.select_set(True)
        bpy.context.view_layer.objects.active=ob
        for mod in list(ob.modifiers):
            bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.context.view_layer.objects.active=bpy.data.objects[first]
    bpy.ops.object.join()
    ob=bpy.context.object
    ob.name=ob.data.name=name
    bpy.context.scene.cursor.location=parent.matrix_world.translation
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')

batch(paint,'Timber fittings','Gunwale')
batch(fries,'Galley boat','Galley shell')
done('paintboat', limit=9000)
