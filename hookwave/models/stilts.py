from kit import *
from math import sin, cos, pi, atan2, degrees, sqrt

start()
# All dimensions are in metres, measured from each part's own waterline.
cedar = '#99502b'
bark = '#693727'
beam = '#854327'
plank = '#d08746'
oak = '#b76835'
honey = '#f3ae57'
cream = '#fff0bd'
lash = '#f6d68c'
blue = '#0e6cdd'
indigo = '#153762'
lagoon = '#249ba6'
lemon = '#ffd027'
red = '#df3825'

def begin(name, x):
    global root, origin
    origin = Vector((x, 0, 0))
    root = pivot(name, origin)

def pos(p):
    return origin + Vector(p)

def block(name, p, size, col, angle=(0,0,0), edge=0):
    return box(name,pos(p),size,col,root,rot=angle,bevel=edge)

def rod(name,a,b,r,col,end=None,n=8):
    o=tube(name,pos(a),pos(b),r,end,col,root,seg=n)
    for f in o.data.polygons:
        if len(f.vertices)>4: f.use_smooth=False
    return o

def orb(name, p, size, col, n=7, angle=(0,0,0)):
    return ball(name,pos(p),size,col,root,seg=n,rot=angle)

def solid(name, v, f, col, colors=None):
    ob=mesh(name,v,f,col,at=origin,parent=root)
    if colors:
        palette=[col]
        for i,c in colors.items():
            if c not in palette:
                ob.data.materials.append(mat(c))
                palette.append(c)
            ob.data.polygons[i].material_index=palette.index(c)
    return ob

def cutout(name, outline, y, d, col, axis=1):
    # Extrude a shaped board. The default drafting plane is XZ.
    n=len(outline)
    v=[]
    for k in (y-d/2,y+d/2):
        for a,b in outline:
            v.append(((k,a,b),(a,k,b),(a,b,k))[axis])
    f=[list(range(n)),list(range(n,2*n))]
    f.extend((i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n))
    return solid(name,v,f,col)

def timber(name,a,b,w,d,c):
    a,b=Vector(a),Vector(b)
    x,y,z=b-a
    return block(name,(a+b)/2,((b-a).length,d,w),c,
                 (0,-degrees(atan2(z,sqrt(x*x+y*y))),degrees(atan2(y,x))))

def band(x,y,z,r,h=.105):
    rod('Coir binding',(x,y,z-h/2),(x,y,z+h/2),r,lash,n=8)

def wooden_post(name,x,y,profile,base,accent,upper):
    # Adjacent rings share their vertices across changes in wood colour.
    o=lathe(name,pos((x,y,0)),profile,base,root,seg=8)
    o.data.materials.append(mat(accent))
    for face in o.data.polygons:
        if face.center.z>upper: face.material_index=1
        if len(face.vertices)>4: face.use_smooth=False

def pile(x,y,r):
    wooden_post('Ironwood pile',x,y,[(r*.86,-3),(r,0),(r*1.05,1.55)],
                '#593432',cedar,0)
    band(x,y,1.11,r*1.125,.135)

def foundation(xs,ys,r,x0,x1,y0,y1):
    for x in xs:
        block('Stringer',(x,(y0+y1)/2,1.43),(.29,y1-y0-.09,.25),bark)
        for y in ys:
            pile(x,y,r)
    for y in ys:
        block('Crossbeam',((x0+x1)/2,y,1.56),(x1-x0-.06,.27,.21),beam)
        for s,x in ((1,xs[0]),(-1,xs[-1])):
            timber('Knee brace',(x,y,.41),(x+s*.94,y,1.48),.165,.19,oak)
    for x in (xs[0],xs[-1]):
        for y,s in ((ys[0],1),(ys[-1],-1)):
            timber('Knee brace',(x,y,.46),(x,y+s*.75,1.4),.16,.17,oak)

def deck(x0,x1,y0,y1,n,across=False):
    colors=('#da904a','#eda55b','#e6984e','#d98740','#eda55b')
    dx,dy=x1-x0,y1-y0
    for j in range(n):
        t=(j+.5)/n
        if across: p,size=(x0+t*(dx+.014)-.007,(y0+y1)/2,1.71),((dx-.014*(n-1))/n,dy,.18)
        else: p,size=((x0+x1)/2,y0+t*dy,1.71),(dx,dy/n-.014,.18)
        block('Deck plank',p,size,colors[j%len(colors)])

def bollard(x,y,h=.98,r=.118):
    top=1.8+h
    wooden_post('Post',x,y,[(r,1.78),(r,top-.069),(r*1.04,top-.046),(r*.85,top+.01)],
                oak,honey,top-.07)
    band(x,y,top-.185,r*1.13)

def handrail(a,b):
    timber('Porch rail',(*a,2.55),(*b,2.55),.125,.15,plank)

def porch():
    foundation([-2.2,2.2],[-2.94,-.48,1.93],.19,-2.53,2.53,-3.28,2.25)
    deck(-2.53,2.53,-3.28,2.25,15)
    for x in (-2.35,-.86,.43,1.92,2.35): bollard(x,-3.1)
    for x in (-2.35,2.35):
        bollard(x,-1.19)
        handrail((x,-1.19),(x,-3.1))
    handrail((-2.35,-3.1),(.43,-3.1))
    handrail((1.92,-3.1),(2.35,-3.1))
    for x in (.65,1.70):
        timber('Ladder stile',(x,-3.97,0.0),(x,-3.21,2.14),.179,.196,cedar)
    for i in range(5):
        z=.18+i*.365
        block('Ladder step',(1.175,-3.97+z*.76/2.14,z),(1.04,.263,.134),plank)

def walls(w, eave, peak, wall, trim, gable):
    cutout('Gabled cabin',[(-w,1.8),(w,1.8),(w,eave),(0,peak),(-w,eave)],0,2*w,wall)
    for s in (-1,1):
        for t in (-1,1):
            block('Corner post',(s*(w-.044),t*(w-.044),(1.8+eave)/2),
                  (.172,.172,eave-1.8),trim)
        block('Side sill',(s*w,0,1.925),(.115,2*w,.23),trim)
        block('Side header',(s*w,0,eave-.105),(.115,2*w,.19),beam)
        block('Lintel beam',(0,s*w,eave-.065),(2*w+.12,.15,.14),trim)
        cutout('Gable panel',[(-w,eave),(w,eave),(0,peak)],s*w,.045,gable)
        # Round loft vent with contrasting wooden slats
        z=eave+(peak-eave)*.414
        rod('Vent rim',(0,s*(w+.018),z),(0,s*(w+.115),z),.325,cream,n=10)
        rod('Vent shadow',(0,s*(w+.115),z),(0,s*(w+.13),z),.245,indigo,n=10)
        for dz in (-.077,.077):
            block('Vent slat',(0,s*(w+.15),z+dz),(.48,.052,.052),trim)
    block('Rear sill',(0,w,1.925),(2*w,.115,.23),trim)

def window(x,y,z,width,height,c,front=True):
    s=-1 if front else 1
    def pane(name,u,v,w,h,d,col,offset):
        if name.endswith('shelf'):
            # Wide painted ledges with clipped corners.
            a,b=w/2,d/2
            shape=[(-a,-b+.074),(-a+.074,-b),(a-.074,-b),(a,-b+.074),
                   (a,b-.074),(a-.074,b),(-a+.074,b),(-a,b-.074)]
            cutout(name,[(x+u+i,y+s*offset+j) for i,j in shape],z+v,h,col,2)
        else:
            block(name,(x+u,y+s*offset,z+v),(w,d,h),col)
    pane('Window casing',0,0,width+.15,height+.14,.125,cream,.056)
    pane('Painted frame',0,0,width,height,.095,c,.13)
    pane('Deep blue glass',0,0,width-.21,height-.2,.026,indigo,.19)
    pane('Sky reflection',0,height*.21,width-.22,height*.4,.018,'#235187',.211)
    pane('Mullion',0,0,.094,height-.05,.072,'#68c9fc' if c==blue else cream,.233)
    pane('Transom',0,.063,width-.07,.093,.08,'#68c9fc' if c==blue else cream,.233)
    if y==-2:
        pane('Flower shelf',0,-height/2-.048,width+.29,.112,.711,cream,.345)
    else:
        pane('Window shelf',0,-height/2-.048,width+.29,.112,.47,cream,.218)

def shutter(x,base,w,c):
    # A pair of closed, louvred shutters on the side of the cabin.
    s=1 if x>0 else -1
    block('Shutter surround',(x+s*.055,base,3.17),(.12,w+.18,1.32),cream)
    block('Shutter recess',(x+s*.12,base,3.17),(.05,w,1.16),indigo)
    for i in (-1,1):
        y=base+i*w*.25
        block('Shutter',(x+s*.163,y,3.17),(.08,w*.46,1.095),c)
        for j in (-1,1):
            block('Shutter batten',(x+s*.217,y,3.17+j*.34),(.04,w*.465,.093),cream)
    block('Drip cap',(x+s*.13,base,3.855),(.29,w+.32,.104),oak)

def door(x,y,w,c,light):
    block('Door casing',(x,y-.062,2.903),(w+.22,.16,2.206),cream)
    block('Door shadow',(x,y-.148,2.848),(w+.036,.036,2.096),bark)
    for j in range(4):
        block('Door plank',(x+w*(j-1.5)/4,y-.185,2.844),(w/4-.012,.068,2.073),c)
    for z in (2.02,3.685):
        block('Door batten',(x,y-.232,z),(w+.015,.085,.128),light)
    rod('Knob base',(x-w*.31,y-.212,2.775),(x-w*.31,y-.272,2.775),.11,bark)
    orb('Brass doorknob',(x-w*.31,y-.305,2.775),.082,C.gold,n=6)
    block('Threshold',(x,y-.18,1.843),(w+.24,.43,.086),oak)

def roof(half, depth, peak, pitch, straw):
    # Continuous roof boards support stepped courses. The exposed end of
    # each course has a scalloped edge, with longer points for the thatch.
    if straw:
        tops=['#efa23f','#ffcb5c','#ffdb72','#ffbd45']
        lips=['#c17323','#f19e25','#f6b436','#ec982b']
        rows,count=2,11
    else:
        tops=['#c52521','#f53b25','#ff5632','#f53b25']
        lips=['#96201b','#bc2921','#db3b28','#bc2921']
        rows,count=4,8
    run=half/rows
    for s in (-1,1):
        u=half-.125
        z=peak-pitch*u
        cutout('Roof boards',[(0,peak-.11),(s*u,z-.11),(s*u,z+.052),(0,peak+.052)],
               0,2*depth-.12,beam if straw else '#8b3126')
        for k in range(rows):
            a=k*run
            b=a+run
            v=[]; f=[]; colors={}
            for j in range(count*4+1):
                phase=j%4
                y=depth*(j*2/(count*4)-1)
                if straw:
                    tuft=sin((j//4)*3.79+k*5+s)
                    length=(.084,.263,.315,.248)[phase]+.112*tuft*(phase!=0)
                    height=(.24,.285,.32,.287)[phase]+.028*sin(j*1.68)
                    drop=(.035,.059,.108,.073)[phase]+.032*tuft
                else:
                    length=(.039,.059,.07,.059)[phase]
                    height=(.117,.212,.242,.212)[phase]
                    drop=(.014,-.044,-.063,-.044)[phase]
                u=b+length-(.08 if k==rows-1 and straw else 0)
                v.extend([(s*a,y,peak-pitch*a+height*.5-.053),
                          (s*u,y,peak-pitch*u+height),
                          (s*(u-(.126 if straw else .035)),y,peak-pitch*u-drop)])
                if j:
                    p=3*j
                    f.append((p-3,p-2,p+1,p))
                    colors[len(f)-1]=tops[(j-1)%4]
                    f.append((p-2,p-1,p+2,p+1))
                    colors[len(f)-1]=lips[(j-1)%4]
            n=len(v)
            f.extend([(0,1,2),(n-1,n-2,n-3)])
            for p in range(3,n,3):
                f.append((p-3,p,p+2,p-1))
            solid('Thatch course' if straw else 'Clay tiles',v,f,lips[1],colors)
        for sign in (-1,1):
            if straw:
                # Fold the last bundles over the gable, with an uneven fringe.
                for k in range(rows):
                    fringe=[]
                    for j in (0,8):
                        u=run*(k+j/8)
                        h=peak-pitch*u
                        fringe.append((s*u,h+.046+.16*j/8))
                    for j in range(8,-1,-1):
                        u=run*(k+j/8)
                        h=peak-pitch*u
                        tuft=.158+.074*sin(18*u+k) if j%2 else .025
                        fringe.append((s*u,h-tuft))
                    cutout('Straw fringe',fringe,sign*(depth+.02),.101,
                           '#f4aa33' if k else '#ffc450')
            y=sign*(depth-.112)
            timber('Gable trim',(-s*.04,y,peak-.052),
                   (s*(half+.019),y,peak-.052-pitch*half),.19,.2,cream)
    radius=.265 if straw else .164
    rod('Ridge roll',(0,-depth-.102,peak+.038),(0,depth+.102,peak+.038),
         radius,'#ffb831' if straw else '#ff5632',n=10)
    for i in range(-1,2):
        y=i*(depth-.22)
        rod('Ridge binding',(0,y-.072,peak+.038),(0,y+.072,peak+.038),
            radius+.023,lash if straw else '#d92b1d',n=8)

def flowers():
    x=-.805
    y=-2.438
    z=2.65
    lathe('Flower pot',pos((x,y,z)),[(.275,0),(.368,.31),(.412,.325),(.412,.412)],
          '#dc5726',root,seg=10)
    rod('Pot rim',(x,y,z+.29),(x,y,z+.366),.421,'#ff9b4a',n=10)
    for i in range(7):
        t=(i-3)*.244
        u=x+t
        h=3.19+.154*cos(t*2.2)
        rod('Leaf',(x+t*.34,y,3.025),(u,y-.04,h),.115,'#51a72d' if i%2 else '#97ce31',.024,n=5)
    for j,(u,d,h,r) in enumerate([(-.58,.0,.59,.153),(.55,0,.61,.169),(-.26,0,.76,.2),
                                  (.194,.01,.772,.18),(-.132,-.2,.524,.159),(.273,-.195,.509,.138)]):
        col=['#ff4797','#ff89bb','#ff58a7'][j%3]
        # Five lobes around a yellow heart, with a tapered back.
        v=[(x+u,y+d+.157,z+h),(x+u,y+d-r*.91,z+h)]
        for i in range(15):
            a=i*2*pi/15+.27*j
            radius=r*(.705 if i%3==0 else 1.108)
            v.append((x+u+radius*sin(a),y+d-r*.388,z+h+radius*cos(a)))
        f=[]
        for i in range(15):
            a,b=i+2,(i+1)%15+2
            f.extend([(a,b,0),(b,a,1)])
        solid('Pink bloom',v,f,col)
        rod('Pollen',(x+u,y+d-r*.73,z+h),(x+u,y+d-r*.99,z+h),r*.425,C.yellow,n=5)

def lantern():
    x=1.495
    y=-2.17
    block('Lamp bracket',(x,-1.963,4.011),(.098,.619,.112),bark)
    rod('Lamp hanger',(x,y,3.765),(x,y,4.01),.036,bark,n=6)
    shade=lathe('Paper lantern',pos((x,y,3.214)),
                [(.134,0),(.26,.1),(.278,.17),(.278,.344),(.26,.418),(.134,.51)],
                mat('#ff3915',glow=.24),root,seg=10)
    shade.data.materials.append(mat('#ffca44',glow=.55))
    for face in shade.data.polygons:
        if .17 < face.center.z < .344: face.material_index=1
    for z in (3.179,3.694):
        rod('Lamp cap',(x,y,z),(x,y,z+.084),.162,bark,n=8)
    rod('Silk tassel',(x,y,3.02),(x,y,3.199),.062,red,.029)

def rope(name,a,b,sag,r,col,n=8,m=6):
    # Parabolic spans, with a hexagonal cross section in the YZ plane.
    v=[];f=[]
    for i in range(n+1):
        t=i/n
        x,y,z=Vector(a).lerp(Vector(b),t)
        z-=sag*4*t*(1-t)
        for j in range(m):
            angle=2*pi*j/m
            v.append((x,y+cos(angle)*r,z+sin(angle)*r))
            if i:
                p=i*m+j
                q=i*m+(j+1)%m
                f.append((p-m,p,q,q-m))
    solid(name,v,f,col)

def laundry():
    y=-1.448
    x0,x1=1.7,3.726
    bollard(x1,y,2.12,.096)
    rope('Clothesline',(x0-.01,y,3.74),(x1,y,3.74),.135,.036,cream)
    for x,w,shape,c in [
        (2.365,.23,[(-.23,0),(-.45,-.14),(-.368,-.36),(-.267,-.314),
                    (-.313,-.813),(.312,-.813),(.256,-.32),(.372,-.37),(.457,-.145),
                    (.23,0),(.109,0),(.069,-.075),(-.065,-.075),(-.107,0)],C.yellow),
        (3.266,.216,[(-.31,0),(-.372,-.62),(-.051,-.62),(0,-.343),
                    (.054,-.62),(.38,-.62),(.311,0)],'#ff4860')]:
        top=3.635
        cutout('Sun shirt' if x<3 else 'Swim shorts',[(x+u,top+h) for u,h in shape],y,.065,c)
        if x<3:
            block('Sailor stripe',(x,y,top-.572),(.577,.075,.117),cream)
        else:
            block('Waistband',(x,y,top-.065),(.632,.075,.094),cream)
        for u in (-w,w):
            block('Clothes peg',(x+u,y,top),(.063,.111,.174),oak,(0,u*23,0))
    bollard(3.726,1.705)
    bollard(3.726,-2.279)
    handrail((3.726,-2.279),(3.726,1.705))

def walk():
    foundation([-2.72,2.72],[-.546,.546],.16,-3,3,-.75,.75)
    deck(-3,3,-.75,.75,16,True)
    posts=[-2.72,0,2.72]
    for x in posts: bollard(x,.546,1.112,.127)
    for x in posts[:-1]:
        rope('Hawser',(x,.546,2.716),(x+2.72,.546,2.716),.32,.091,lash,8)

begin('HutA',-6.24)
porch()
walls(2,4.438,5.918,lemon,oak,'#ffc225')
roof(2.49,2.531,6.04,.74,True)
window(-.805,-2,3.296,1.814,1.194,blue)
window(0,2,3.158,1.762,1.218,blue,False)
for side in (-2,2): shutter(side,0,1.544,blue)
door(1.047,-2,1.066,'#15789a','#28b6b8')
flowers()

begin('HutB',-.986)
foundation([-1.604,1.519,3.555],[-2.131,1.606],.17,-1.96,3.912,-2.48,1.934)
deck(-1.96,3.912,-2.48,1.934,12)
walls(1.7,4.265,5.489,'#11b6c7','#ffdc97',lagoon)
roof(2.091,2.104,5.611,.72,False)
window(-.723,-1.7,3.082,1.357,1.266,'#248caa')
window(0,1.7,3.145,1.492,1.194,'#248caa',False)
for side in (-1.7,1.7): shutter(side,.21,1.35,'#19789c')
door(.772,-1.7,.925,'#b44326','#e86b32')
lantern()
laundry()

begin('Walk',6.564)
walk()

done('stilts', limit=10000)
