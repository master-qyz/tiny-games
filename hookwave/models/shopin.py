from kit import *
from math import sin, cos, pi, radians

start()
# The fittings are built locally at the origin, then spaced along X.
teak = '#a44e2e'
walnut = '#693326'
honey = '#ec9646'
oak = '#c96b34'
board = (teak,'#b95a30','#9c4529','#d07137','#b65a2b')
gold = mat('#ffb737',.31,.46)
brass = mat('#d47b24',.38,.45)
copper = mat('#e56b32',.35,.42)
bronze = mat('#9e412b',.42,.42)
iron = mat('#35405a',.5,.32)
steel = mat('#566583',.46,.3)
charcoal = '#1d1d33'
aqua = '#13858a'

def block(name,at,sz,c,p,b=.018,rot=(0,0,0)):
    obj=box(name,at,sz,c,p,bevel=b,rot=rot)
    if b:
        obj.modifiers['b'].segments=1
        obj.modifiers['b'].harden_normals=True
    return obj

def prism(name,outline,y0,y1,c,p):
    # Cross section in the xz plane.
    n=len(outline)
    faces=[tuple(range(n)),tuple(range(n,n*2))]
    faces.extend((i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n))
    return mesh(name,[(x,y,z) for y in (y0,y1) for x,z in outline],faces,c,parent=p)

def loft(name,sections,c,p,smooth=False):
    n=len(sections[0])
    f=[tuple(range(n)), tuple(range((len(sections)-1)*n,len(sections)*n))]
    for j in range(len(sections)-1):
        for i in range(n):
            a=j*n+i
            b=j*n+(i+1)%n
            f.append((a,b,b+n,a+n))
    return mesh(name,sum(sections,[]),f,c,parent=p,smooth=smooth)

def rim(name,x,y,levels,c,p):
    def corners(z,w,d,b):
        l,r=x-w/2,x+w/2
        a,h=y-d/2,y+d/2
        return [(u,v,z) for u,v in [(l+b,a),(r-b,a),(r,a+b),(r,h-b),
                                    (r-b,h),(l+b,h),(l,h-b),(l,a+b)]]
    return loft(name,[corners(*s) for s in levels],c,p)

def pin(p,x,y,z,r=.031,c=gold,depth=.022,n=8):
    return tube('Stud',(x,y+.004,z),(x,y-depth,z),r,r*.79,c,p,seg=n)

def glazed(c,a):
    m=mat(c,.2,.04)
    m.node_tree.nodes.get('Principled BSDF').inputs['Alpha'].default_value=a
    m.diffuse_color=(*m.diffuse_color[:3],a)
    m.surface_render_method='BLENDED'
    m.use_transparency_overlap=False
    return m

counts={}
def place(p,x,z=0):
    p.location=(x,0,z)
    bpy.context.view_layer.update()
    counts[p.name]=tris()-sum(counts.values())

# Paneled counter with a carved fish medallion and a press bell.
counter=pivot('Counter',(0,0,0))
block('Cabinet',(0,0,.475),(3.08,.69,.77),walnut,counter,.035)
for i in range(10):
    x=(i-4.5)*.28
    block('Stave',(x,-.363,.48),(.278,.07,.72),board[(3*i)%5],counter,.014)
for s in (-1,1):
    block('Corner post',(s*1.49,0,.47),(.18,.79,.82),teak,counter,.025)
    for z in (.24,.73):
        pin(counter,s*1.49,-.396,z)
block('Kickboard',(0,0,.085),(3.23,.85,.17),walnut,counter,.032)
block('Foot moulding',(0,0,.157),(3.19,.824,.052),honey,counter,.011)
block('Apron',(0,0,.813),(3.22,.846,.104),walnut,counter,.016)
block('Inlay',(0,0,.854),(3.28,.896,.042),gold,counter,.008)
box('Thick counter top',(0,0,.929),(3.4,.98,.142),oak,counter,bevel=.041)
lathe('Badge',(0,-.397,.478),[(.236,0),(.248,.027),(.232,.05),(.212,.055)],gold,counter,seg=22,rot=(90,0,0)).scale.x=1.58
lathe('Enamel',(0,-.45,.478),[(.213,0),(.21,.012)],aqua,counter,seg=20,rot=(90,0,0)).scale.x=1.57
prism('Fish carving',[(-.257,.481),(-.2,.544),(-.105,.576),(.005,.568),(.127,.504),(.244,.583),(.218,.48),(.244,.388),(.127,.455),(.018,.392),(-.083,.381),(-.176,.403)],-.482,-.459,gold,counter)
pin(counter,-.158,-.483,.501,.022,walnut,.008)
bell=pivot('Bell',(.86,-.117,1),counter)
def bellshape(name,profile,c,n=16):
    lathe(name,(.86,-.117,1),profile,c,bell,seg=n)
bellshape('Bell foot',[(.177,0),(.194,.014),(.19,.041),(.15,.059)],walnut)
bellshape('Brass reveal',[(.18,.03),(.184,.045),(.173,.058)],gold)
bellshape('Bell body',[(.161,.057),(.181,.071),(.181,.093),(.16,.108),(.144,.171),(.115,.218),(.065,.248),(.028,.251)],copper)
bellshape('Bell lip',[(.182,.072),(.187,.082),(.181,.097)],gold)
bellshape('Striker',[(.024,.244),(.024,.282),(.053,.293),(.048,.312),(.026,.32)],gold,12)
place(counter,-6.87)

# Cast-iron galley range. Five fireboxes, burners, and copper extractors.
stove=pivot('LongStove',(0,0,0))
fire=pivot('Fire',(0,0,.85),stove)
for x in (-1.73,0,1.73):
    for y in (-.344,.346):
        block('Cast foot',(x,y,.094),(.22,.209,.188),charcoal,stove,.036 if x else 0)
block('Hearth',(0,0,.434),(3.92,1.01,.612),iron,stove,.05)
block('Plinth',(0,0,.167),(3.99,1.075,.106),steel,stove,.024)
block('Hearth band',(0,0,.21),(3.955,1.04,.034),copper,stove,.006)
block('Stove top',(0,0,.735),(4,1.12,.124),steel,stove,.026)
block('Copper nosing',(0,-.552,.746),(3.98,.04,.063),copper,stove,.01)
block('Backguard',(0,.469,.964),(3.954,.156,.398),iron,stove,.025)
block('Back rail',(0,.469,1.152),(3.98,.189,.062),brass,stove,.012)
flame=mat('#136fff',.48,0,1.5)
hot=mat('#54eeff',.55,0,2.2)
ember=mat('#ff6921',.56,0,1.3)

def jets(x,y,i):
    # Closed ring of dancing blue flame tips around a hot core.
    n=16
    layers=[]
    for rad,h in [( .216,.817),(.219,.866),(.165,.955),(.125,.856)]:
        row=[]
        for j in range(n):
            a=j*2*pi/n
            z=h+((.047*cos(3*a+i*1.8)+.042 if j%2==0 else -.095) if h==.955 else 0)
            row.append((x+rad*cos(a),y+rad*sin(a),z))
        layers.append(row)
    loft('Blue flames',layers,flame,fire,True)
    lathe('Pilot',(x,y,.862),[(.134,0),(.097,.032),(.063,.069),(.009,.111)],hot,fire,seg=9)

for i in range(5):
    x=(i-2)*.78
    pivot('Pot'+str(i+1),(x,-.095,.85),stove)
    lathe('Burner',(x,-.095,.791),[(.29,0),(.309,.022),(.294,.059),(.248,.059),(.233,.036)],charcoal,stove,seg=16)
    jets(x,-.095,i)
    block('Fire door',(x,-.517,.439),(.693,.078,.395),steel,stove,.034)
    block('Firebox',(x,-.556,.407),(.535,.028,.212),charcoal,stove,.013)
    for k in (-1,0,1):
        block('Embers',(x+.122*k,-.575,.41),(.055,.017,.124),ember,fire,0)
    for k in (-1,1):
        block('Mount',(x+.186*k,-.589,.567),(.06,.096,.056),bronze,stove,0)
    tube('Oven handle',(x-.232,-.632,.568),(x+.232,-.632,.568),.033,color=gold,parent=stove,seg=8)
    # The flues support the canopies from behind, leaving room for a pot.
    block('Flue base',(x,.467,1.395),(.25,.154,.458),bronze,stove,.017)
    rim('Copper hood',x,.255,[(1.57,.714,.556,.062),(1.648,.735,.58,.06),
                  (1.814,.305,.278,.032),(1.87,.264,.244,.028)],copper,stove)
    rim('Hood hem',x,.255,[(1.541,.72,.565,.056),(1.558,.755,.6,.06),
                           (1.607,.755,.6,.06)],gold,stove)
    rim('Chimney',x,.255,[(1.854,.222,.216,.027),(2.109,.222,.216,.027)],bronze,stove)
    rim('Cowl',x,.255,[(2.042,.257,.257,.036),(2.106,.257,.257,.036),
                       (2.13,.23,.23,.031)],copper,stove)
place(stove,-2.79)

# Aquarium. Water and glazing use separate translucent materials.
tank=pivot('Tank',(0,0,0))
pivot('FishSpot',(0,0,.96),tank)
water=glazed('#00bcd5',.28)
glass=glazed('#99f8ff',.052)
surface=glazed('#2cebdd',.55)
shine=glazed('#dbffff',.69)
# Open tank, four glass walls. A single skin on each face keeps the contents clear.
for side in (-1,1):
    mesh('Glass front',[(x,side*.644,z) for x,z in [(-1.495,.22),(1.495,.22),(1.495,1.721),(-1.495,1.721)]],[(0,1,2,3)],glass,parent=tank)
    mesh('Glass end',[(side*1.495,y,z) for y,z in [(-.644,.22),(.644,.22),(.644,1.721),(-.644,1.721)]],[(0,1,2,3)],glass,parent=tank)
block('Lagoon',(0,0,.857),(2.969,1.267,1.35),water,tank,0)
block('Waterline',(0,0,1.52),(2.975,1.272,.038),surface,tank,0)
block('Aquarium base',(0,0,.114),(3.2,1.5,.228),teak,tank,.035)
block('Lower bead',(0,0,.211),(3.156,1.456,.069),honey,tank,.016)
block('Sand bed',(0,0,.296),(2.927,1.225,.193),C.sand,tank,.05)
for s in (-1,1):
    for d in (-1,1):
        block('Tank corner',(s*1.477,d*.63,.963),(.18,.176,1.615),teak,tank,.02)
        for z in (.32,1.61):
            block('Binding',(s*1.477,d*.63,z),(.205,.203,.123),brass,tank,.013)
            pin(tank,s*1.477,d*.733,z,.036,gold,.017)
    block('Top rail',(0,s*.627,1.794),(3.2,.223,.212),teak,tank,.029)
    block('End rail',(s*1.47,0,1.794),(.239,1.064,.212),teak,tank,.027)
    block('Top bead',(0,s*.739,1.845),(3.11,.022,.047),honey,tank,.006)

def glint(p,x,y,z,w,h,lean):
    mesh('Reflection',[(x-w/2,y,z),(x+w/2,y,z),(x+lean+w/2,y,z+h),(x+lean-w/2,y,z+h)],[(0,1,2,3)],shine,parent=p)
glint(tank,-1.205,-.6445,1.096,.073,.494,.309)
glint(tank,-1.026,-.6445,1.223,.028,.307,.191)
glint(tank,1.028,-.6445,.614,.067,.343,.216)

def kelp(x,y,h,lean,w,bend,c):
    # A pinched, curling leaf with a raised midrib on the front.
    rows=[]
    for t,width,sway in [(0,.18,0),(.28,.8,1),(.58,1,0),(.84,.66,-.54),(1,.024,0)]:
        X=x+lean*t+bend*sway
        Y=y+.071*sin(t*5+lean*8)
        Z=.37+h*t
        rows.append([(X-w*width,Y,Z),(X,Y-.058*width,Z+.009),(X+w*width,Y,Z),(X,Y+.028*width,Z)])
    loft('Sea grass',rows,c,tank,True)

for sign,height in [(-1,.87),(1,1.03)]:
    x=sign*.98
    for j,(dx,h,lean,wave,c) in enumerate([(-.1,.68,-.247,.081,'#159260'),(.08,.83,.25,-.092,'#64cd4b'),(0,1,.044,.084,'#21ab58'),(-.043,.52,-.135,-.06,'#88d838'),(.007,.435,.157,.055,'#40b741')]):
        kelp(x+dx,.162-.095*j,height*h,lean,.09,wave,c)
    for dx,y,r,c in [(-.23,-.132,.155,'#cc925b'),(.154,-.202,.196,'#e8ac61'),(.013,-.305,.129,'#ac7248')]:
        ball('Beach pebble',(x+dx,y,.394),(r,r*.68,r*.63),c,tank,seg=7)
    for dx,z,r in [(.644,.78,.061),(.565,.939,.037),(.657,1.126,.046)]:
        ball('Bubble',(sign*dx,.03,z+.123*sign),r,shine,tank,seg=6)
place(tank,1.18)

# Crockery rack. The seat of each wooden rest is the plate origin.
wall=pivot('PlateWall',(0,0,0))
block('Backing',(0,.094,.996),(2.85,.115,1.863),walnut,wall,.015)
for j in range(4):
    z=.11+j*.438
    block('Wall panel',(0,.023,z+.217),(2.79,.056,.428),[teak,'#94432b'][j%2],wall,.012)
    for i in range(5):
        x=.548*(i-2)
        pivot('Plate'+str(j*5+i+1),(x,-.112,z+.055),wall)
        prism('Corbel',[(x-.073,z+.006),(x+.073,z+.006),(x,z-.059)],-.068,.018,walnut,wall)
        prism('Wood cradle',[(x-.166,z+.055),(x-.166,z+.026),(x-.13,z-.006),
              (x+.13,z-.006),(x+.166,z+.026),(x+.166,z+.055)],-.189,.013,honey,wall)
        block('Retaining lip',(x,-.169,z+.062),(.254,.033,.034),oak,wall,0)
for s in (-1,1):
    block('Rack post',(s*1.397,.025,.99),(.142,.252,1.935),walnut,wall,.022)
    for z in (.215,1.782):
        pin(wall,s*1.397,-.102,z,.031)
block('Rack foot',(0,.016,.06),(2.987,.34,.12),oak,wall,.02)
block('Crown',(0,.014,1.937),(3,.355,.126),oak,wall,.024)
block('Crown moulding',(0,-.08,1.874),(2.926,.112,.054),honey,wall,.009)
place(wall,4.55)

# Small example dish. All the cobalt decoration follows the porcelain surface.
plate=pivot('PlateSample',(0,0,0))
porcelain=mat('#fffcf2',.25)
blue='#1846aa'
def dish(name,profile,c,n=24):
    return lathe(name,(0,0,.18),profile,c,plate,seg=n,rot=(90,0,0))
profile=[(.078,-.049),(.09,-.047),(.093,-.035),(.134,-.027),(.18,.003),
         (.18,.015),(.166,.011),(.126,-.011),(.12,-.013),(.104,-.016)]
china=dish('Porcelain',profile,porcelain)
china.data.materials.append(mat(blue,.25))
for f in china.data.polygons:
    if len(f.vertices)>4:
        f.use_smooth=False
    elif min(v%len(profile) for v in f.vertices) in (4,5,7):
        f.material_index=1
for j in range(6):
    a=pi*j/3
    verts=[(r*cos(a)-t*sin(a),.0157,.18+r*sin(a)+t*cos(a)) for r,t in
           [(.019,0),(.054,-.022),(.076,-.025),(.091,-.016),(.098,0),(.091,.016),(.076,.025),(.054,.022)]]
    mesh('Petal',verts,[tuple(range(6))],blue,parent=plate)
    a+=pi/6
    mesh('Leaf',[(r*cos(a)-t*sin(a),.0157,.18+r*sin(a)+t*cos(a)) for r,t in
                  [(.059,0),(.081,-.008),(.097,0),(.081,.008)]],[(0,1,2,3)],'#218dbf',parent=plate)
pin(plate,0,.015,.18,.016,blue,.002,10)
place(plate,6.48)

# A fisherman's glass float in a diamond sling. The origin is the hanging point.
lamp=pivot('HangLamp',(0,0,0))
cord='#92502a'
light=mat('#ffac21',.3,0,1.24)
globe=lathe('Sun globe',(0,0,-.75),[(.213*sin(pi*i/10),-.213*cos(pi*i/10)) for i in range(1,10)],light,lamp,seg=16)
globe.data.materials.append(mat('#ffd755',.26,0,1.58))
for f in globe.data.polygons:
    if abs(f.center.z)<.112:
        f.material_index=1

# Radial sections keep the rope a consistent width around the globe.
def lash(directions,halfwidth):
    rows=[]
    center=Vector((0,0,-.75))
    for j,radial in enumerate(directions):
        chord=directions[min(j+1,len(directions)-1)]-directions[max(0,j-1)]
        across=radial.cross(chord).normalized()*halfwidth
        base=center+.214*radial
        rows.append([tuple(base+across),tuple(center+.225*radial),tuple(base-across)])
    loft('Twine',rows,cord,lamp,True)
for j in range(8):
    route=[]
    for i in range(11):
        th=radians(23+13.4*i)
        a=j*pi/4+(-1)**j*cos(i*pi/2)*pi/8
        route.append(Vector((sin(th)*cos(a),sin(th)*sin(a),cos(th))))
    lash(route,.0135)
lash([Vector((cos(i*pi/8),sin(i*pi/8),0)) for i in range(17)],.014)
lathe('Heel',(0,0,0),[(.041,-1),(.089,-.978),(.1,-.95),(.09,-.941)],brass,lamp,seg=12)
lathe('Cap',(0,0,0),[(.098,-.559),(.102,-.538),(.046,-.513),(.04,-.48)],brass,lamp,seg=12)
ring('Eye',(0,0,-.451),.039,.011,cord,lamp,rot=(90,0,0),seg=12)
tube('Hanging rope',(0,0,-.415),(0,0,0),.016,color=cord,parent=lamp,seg=8)
lathe('Seizing',(0,0,0),[(.026,-.416),(.032,-.4),(.028,-.365),(.016,-.357)],gold,lamp,seg=10)
place(lamp,7.139,1)

# Hinges sit at the outer rear edges so both casements swing to +Y.
window=pivot('Window',(0,0,0))
sky=glazed('#49a8eb',.43)
block('Sill',(0,0,.071),(2,.372,.142),oak,window,.024)
block('Header',(0,0,1.425),(2,.282,.15),teak,window,.023)
for s,side in [(-1,'L'),(1,'R')]:
    x=.905*s
    block('Jamb',(x,0,.747),(.175,.254,1.27),teak,window,.019)
    nail=pivot('Nail'+side,(x,-.124,1.146),window)
    tube('Nail shank',(x,-.117,1.146),(x,-.206,1.146),.017,color=iron,parent=nail,seg=8)
    pin(nail,x,-.202,1.146,.046,gold,.028)
    wing=pivot('Win'+side,(s*.814,.07,.746),window)
    mid=s*.413
    for u in (-1,1):
        block('Stile',(mid+.355*u,.012,.746),(.092,.11,1.196),oak,wing,.012)
        block('Rail',(mid,.012,.746+u*.549),(.635,.11,.098),oak,wing,.01)
        block('Hinge',(s*.762,-.062,.746+u*.41),(.098,.047,.08),brass,wing,.008)
    block('Transom',(mid,.012,.949),(.635,.094,.051),teak,wing,.006)
    block('Pane',(mid,.026,.746),(.632,.013,1.026),sky,wing,0)
    glint(wing,mid-.2,.019,.362,.045,.432,.287)
    glint(wing,mid-.082,.019,.367,.021,.279,.182)
    pin(wing,s*.069,-.043,.629,.017,bronze,.035)
    pin(wing,s*.069,-.076,.629,.038,gold,.03)
place(window,8.66)
print('Triangles by fixture',counts)
done('shopin', limit=13000)
