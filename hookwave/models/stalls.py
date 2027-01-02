from kit import *
from math import sin, cos, pi, radians
import random

start()
# The local origin of each stall is the centre of its footprint.
oak = '#ab5831'
honey = '#dc8545'
rim = '#f2a65d'
umber = '#703623'
shade = '#562932'
brass = '#ffbb46'
iron = '#343548'
ironedge = '#535464'
cord = '#81432b'
hemp = '#ed9a37'
hot = mat('#ff4815',glow=1.35)
fire = mat('#ff9b16',glow=2.1)
goldlight = mat('#ffdc65',glow=2.8)


def block(name, xyz, dims, color, par, bevel=.016, rot=(0,0,0)):
    o=box(name,xyz,dims,color,par,bevel=bevel,rot=rot)
    if bevel:
        o.modifiers['b'].segments=1
    return o


def extrude(name, outline, delta, color, par):
    a=len(outline)
    vs=outline+[tuple(Vector(p)+Vector(delta)) for p in outline]
    faces=[tuple(reversed(range(a))),tuple(range(a,2*a))]
    faces.extend((i,(i+1)%a,(i+1)%a+a,i+a) for i in range(a))
    return mesh(name,vs,faces,color,parent=par)


def post(name, x,y, low,high, width,depth, color,par,cut=.015):
    a,b=width/2,depth/2
    poly=[(-a+cut,-b),(a-cut,-b),(a,-b+cut),(a,b-cut),
          (a-cut,b),(-a+cut,b),(-a,b-cut),(-a,-b+cut)]
    return extrude(name,[(x+i,y+j,low) for i,j in poly],(0,0,high-low),color,par)


def beam(name, a,b,r,c,p,n=8):
    return tube(name,a,b,r,color=c,parent=p,seg=n)


def awning(x,par,mina):
    # Flared canvas, with the two hips leaning in towards a flat ridge.
    cloth = ['#e62839','#fff2d8'] if mina else ['#506b90','#557196']
    profile=[(-.9,2.18,1.3),(-.847,2.25,1.254),(-.53,2.48,1.049),
             (-.45,2.5,1.013),(.45,2.5,1.013),(.53,2.48,1.049),
             (.847,2.25,1.254),(.9,2.18,1.3)]
    w=2.6/9
    for i in range(9):
        a=x-1.3+i*w
        fabric=cloth[i%2]
        v=[(x+half*(2*j/9-1),y,z) for y,z,half in profile for j in [i,i+1]]
        faces=[(j,j+1,j+3,j+2) for j in range(0,14,2)]
        if i==0: faces.append(tuple(range(0,16,2)))
        if i==8: faces.append(tuple(range(1,16,2)))
        faces.append((0,1,15,14))
        mesh('Canvas',v,faces,fabric,parent=par)
        for side in [-1,1]:
            top=2.18
            poly=[(a,side*.9,top),(a+w,side*.9,top)]
            arcs=6 if side<0 else 4
            for j in range(arcs+1):
                ang=j*pi/arcs
                poly.append((a+.5*w+.5*w*cos(ang),side*.9,2.117-.106*sin(ang)))
            extrude('Scallop',poly,(0,-side*.048,0),fabric,par)
    for s in (-1,1):
        block('Eave',(x,s*.726,2.098),(2.46,.155,.177),umber,par,.018)
        block('Roof rail',(x+s*1.107,0,2.098),(.16,1.4,.177),oak,par,0)
    block('Tie beam',(x,0,2.17),(2.24,.13,.136),umber,par,0)


def woodwork(x,par,mina):
    # Broad vertical staves under a projecting, bullnosed serving board.
    block('Counter body',(x,-.426,.43),(2.194,.64,.80),umber,par,0)
    for i in range(8):
        post('Board',x+(i-3.5)*.256,-.756,.086,.793,.255,.066,
             ['#cc703b','#bd6036','#c86a37','#d77a3e'][i%4],par,.009)
    block('Kickboard',(x,-.452,.084),(2.29,.72,.168),umber,par,.016)
    block('Skirting',(x,-.811,.154),(2.318,.036,.055),oak,par,.009)
    for s in [-1,1]:
        block('End block',(x+s*1.11,-.793,.448),(.168,.059,.756),oak,par,.016)
        for z in [.246,.639]:
            beam('Bolt',(x+s*1.11,-.81,z),(x+s*1.11,-.839,z),.033,brass,par,6)
    block('Apron',(x,-.455,.763),(2.35,.72,.128),umber,par,.012)
    block('Countertop',(x,-.459,.86),(2.46,.786,.123),honey,par,.029)
    block('Front lip',(x,-.843,.873),(2.397,.048,.078),rim,par,.014)
    # Back wall, low sill, and cross rail on the outside.
    for i in range(6):
        block('Backboard',(x,.698,.212+i*.33),(2.17,.084,.328),
              ['#86412d','#934d31','#80402e'][i%3],par,0)
    for z in [.1,.92,2.075]:
        block('Rail',(x,.733,z),(2.25,.106,.152),oak,par,0)
    for s in (-1,1):
        u=x+s*1.113
        for end in (-1,1):
            y=.694*end
            post('Upright',u,y,.07,2.125,.174,.174,oak,par,.021)
            post('Boot',u,y,0,.195,.212,.21,umber,par,.022)
            post('Capital',u,y,1.917,2.096,.218,.214,honey,par,.022)
            block('Brace',(u,end*.504,1.904),(.122,.518,.104),oak,par,0,
                  rot=(-end*42,0,0))
            if end<0:
                beam('Stud',(u,-.789,1.969),(u,-.816,1.969),.039,brass,par,6)
        block('Knee',(x+.922*s,-.694,1.916),(.482,.092,.10),oak,par,0,(0,s*39,0))
        if not mina and s==1:
            for i,z in enumerate([1.638,1.235],1):
                pivot('Frame'+str(i),(u,-.784,z),par)


def sweep(name, points, radius, c, par, n=6, closed=False):
    # A low-poly tube with a parallel-transport frame for the cord and knot.
    pts=[Vector(p) for p in points]
    vs=[]; fs=[]; m=len(pts)
    for j,p in enumerate(pts):
        t=(pts[(j+1)%m if closed else min(m-1,j+1)]-
           pts[j-1 if (j or closed) else 0]).normalized()
        if not j:
            u=t.orthogonal().normalized()
        v=t.cross(u).normalized()
        u=v.cross(t)
        for k in range(n):
            a=k*2*pi/n
            vs.append(p+radius*(cos(a)*u+sin(a)*v))
    for j in range(m if closed else m-1):
        i=j*n; b=((j+1)%m)*n
        for k in range(n):
            h=(k+1)%n
            fs.append((i+k,i+h,b+h,b+k))
    if not closed:
        fs.extend([tuple(reversed(range(n))),tuple(range(n*(m-1),n*m))])
    else:
        # Match the nearest vertices at the join to avoid twisting the last span.
        shift=min(range(n),key=lambda k:(vs[k]-vs[-n]).length)
        for k in range(n):
            fs[-n+k]=(*fs[-n+k][:2],(k+1+shift)%n,(k+shift)%n)
    return mesh(name,vs,fs,c,parent=par,smooth=True)


def pull(x,par,mina):
    p=pivot('RopeMina' if mina else 'Rope',(x,0,2.112),par)
    z=1.546
    # A fixed collar and extra length above it leave 22 cm of pull travel.
    beam('Ferrule',(x,0,2.066),(x,0,2.127),.063,brass,par)
    beam('Lead',(x,0,2.075),(x,0,2.36),.043,hemp,p)
    # A fluted shaft, twisting the darker faces to suggest the laid strands.
    rope=mat('#ffc462',glow=.28)
    v=[]; fs=[]
    for j in range(17):
        for i in range(9):
            t=2*pi*(i/9+j/10)
            r=.041 if i%3==0 else .052
            v.append((x+r*cos(t),r*sin(t),z+(2.085-z)*j/16))
            if j:
                k=(j-1)*9+i
                h=(j-1)*9+(i+1)%9
                fs.append((k,h,h+9,k+9))
    shaft=mesh('Hawser',v,fs,rope,parent=p,smooth=True)
    shaft.data.materials.append(mat('#d97a27',glow=.32))
    for f in shaft.data.polygons:
        f.material_index=int(f.index%3==0)
    pts=[]
    for j in range(30):
        a=j*2*pi/30
        pts.append((x+.038*(sin(a)+2*sin(2*a)),.049*sin(3*a),z+.04*(cos(a)-2*cos(2*a))))
    knot=sweep('Stopper knot',pts,.039,rope,p,7,True)
    knot.data.materials.append(mat('#d97a27',glow=.22))
    for face in knot.data.polygons:
        face.material_index=int(face.index//7%10 in [3,4,5,6])
    beam('Tail',(x,0,z-.168),(x,0,z-.038),.037,rope,p)
    beam('Whipping',(x,0,z-.155),(x,0,z-.116),.046,'#c26a2f',p)


def lighting(x,par,mina):
    p=par if mina else pivot('Lights',(x,-.799,2.067),par)
    for s in [-1,1]:
        def point(t):
            return x+s*t,-.806,2.08-.125*sin(pi*t/1.08)
        sweep('Flex',[point(.135*i) for i in range(9)],.013,cord,p,5)
        for t in [.212,.577,.927]:
            u,v,z=point(t)
            beam('Socket',(u,v,z+.012),(u,v,z-.051),.037,umber,p,6)
            lathe('Bulb',(u,v,z-.116),
                  [(.027,-.076),(.064,-.045),(.076,.004),(.058,.046),(.03,.072)],
                  goldlight if mina else '#c6d5e5',p,seg=8)


def placard(x,par):
    u=x-.555
    p=pivot('Sign',(u,-.68,2.025),par)
    for s in [-1,1]:
        a=u+s*.245
        beam('Sign cord',(a,-.68,2.03),(a,-.68,1.591),.018,hemp,p,6)
        beam('Pin',(a,-.72,1.594),(a,-.758,1.594),.027,brass,p,8)
    block('Board edge',(u,-.681,1.438),(.668,.122,.05),oak,p,.013)
    block('Blank panel',(u,-.68,1.536),(.738,.12,.277),honey,p,.042)


def coalbed(u,y,z,w,d,p,lit,cols=10):
    rng=random.Random(18)
    block('Fire bed',(u,y,z-.04),(w,d,.09),fire if lit else '#211e29',p,0)
    for j in range(3):
        for i in range(cols):
            a=u+w*((i+.5+rng.uniform(-.053,.053))/cols-.5)
            b=y+d*((j+.5)/3-.5)
            height=rng.uniform(.045,.075)
            tone=rng.randrange(3)
            c=[hot,mat('#ee2916',glow=.9),mat('#ff7521',glow=1.5)][tone] if lit else ['#302937','#231f2b','#443947'][tone]
            lathe('Ember' if lit else 'Charcoal',(a,b,z),
                         [(.595*w/cols,-.014),(.355*w/cols,height)],c,p,
                         seg=5,rot=(0,0,rng.uniform(0,72)))


def hearth(x,par):
    p=pivot('Grill',(x,-.431,.918),par)
    y=-.431
    block('Masonry',(x,y,.956),(1.77,.635,.08),'#71606a',p,.018)
    colors=['#ad999b','#c4adab','#b39c99']
    for s in [-1,1]:
        for i in range(5):
            block('Hearth stone',(x+(i-2)*.302,y+s*.27,.991),(.302,.126,.134),
                  colors[(i+s)%3],p,.022)
        block('Hearth end',(x+s*.825,y,1.052),(.15,.673,.262),colors[1],p,.027)
    coalbed(x,y,1.046,1.51,.47,p,False)
    coals=pivot('Coals',(x,y,1.047),p)
    # The alternate fire overlaps the dark bed like a skin, clear of the grate.
    coalbed(x,y,1.06,1.51,.47,coals,True)
    for s in [-1,1]:
        block('Fire iron',(x,y+s*.237,1.151),(1.56,.051,.043),iron,p,.008)
    block('Centre bar',(x,y,1.15),(1.57,.042,.041),iron,p,0)
    for i in range(11):
        block('Grate',(x+(i-5)*.134,y,1.186),(.045,.563,.035),ironedge,p,0)


def brazier(x,par):
    y=-.437
    block('Hibachi',(x,y,1.012),(.45,.46,.2),iron,par,.031)
    block('Band',(x,y,1.083),(.46,.473,.038),brass,par,0)
    block('Draft',(x,y-.228,1.02),(.316,.014,.073),hot,par,0)
    for j in [-1,0,1]:
        block('Vent',(x+.082*j,y-.24,1.019),(.023,.02,.083),iron,par,0)
    block('Firebox rim',(x,y,1.11),(.48,.49,.059),ironedge,par,.013)
    coalbed(x,y,1.145,.38,.312,par,True,cols=3)
    for i in range(4):
        block('Rack',(x+.107*(i-1.5),y,1.221),(.022,.438,.021),iron,par,0)
    for s in [-1,1]:
        block('Rack foot',(x,y+.204*s,1.173),(.44,.045,.097),iron,par,0)


def fish(x,y,base,ang,par):
    a=radians(ang)
    def f(h,l=0,off=0):
        return (x+h*sin(a)+l*cos(a),y+off,base+h*cos(a)-l*sin(a))
    beam('Skewer',f(-.09),f(.537),.013,'#ffd073',par,6)
    # Sear marks, eye and fins are laid out in the skewer’s local frame.
    body=lathe('Roast',f(0),[(.021,.161),(.069,.23),(.098,.32),(.071,.406),(.023,.473)],
               mat('#ffb32f',glow=.34),par,seg=12,rot=(0,ang,0))
    body.data.materials.append(mat('#ee6621',glow=.28))
    for face in body.data.polygons:
        if face.center.y>.025 or face.center.z<.205: face.material_index=1
    def fin(shape):
        extrude('Fin',[f(h,l,-.018) for h,l in shape],(0,.036,0),
                mat('#ff7421',glow=.3),par)
    fin([(.184,.015),(.077,.089),(.118,0),(.077,-.089),(.184,-.015)])
    fin([(.4,.061),(.321,.139),(.29,.073)])
    fin([(.274,-.055),(.219,-.101),(.221,-.041)])
    # Bent strips follow the curvature of the roast.
    for h in [.266,.326]:
        for side in [-1,1]:
            d=.081 if h<.29 else .098
            beam('Sear',f(h,0,-d),f(h+.019*side,.055*side,-d+.018-.006*side),
                 .011,'#9e3819',par,5)
    beam('Eye',f(.399,-.017,-.053),f(.399,-.017,-.079),.026,'#ffe6ae',par,9)
    beam('Pupil',f(.399,-.017,-.077),f(.399,-.017,-.086),.017,shade,par,8)


def dishes(x,par,count):
    for i in range(count):
        lathe('Plate',(x,-.387,.92+.028*i),
              [(.107,0),(.168,.041),(.168,.063),(.147,.063),(.107,.032)],
              C.white,par,seg=12)


def supper(x,par):
    for k in [-1,0,1]:
        brazier(x+k*.504,par)
    for u,a in [(-.512,-35),(-.123,-24),(.123,23),(.499,34)]:
        fish(x+u,-.454,1.224,a,par)
    dishes(x-.921,par,3)
    dishes(x+.921,par,1)


for mina, x in [(True,-1.32),(False,1.32)]:
    root=pivot('StallMina' if mina else 'StallEmpty',(x,0,0))
    woodwork(x,root,mina)
    awning(x,root,mina)
    lighting(x,root,mina)
    pull(x,root,mina)
    if mina:
        supper(x,root)
    else:
        placard(x,root)
        hearth(x,root)

def pack():
    # Bake bevels once, then batch static pieces without crossing a pivot.
    # Separate the frosted bulbs so they can be lit with a material swap.
    groups={}
    labels={'StallMina':'Mina timber and canvas', 'StallEmpty':'Empty timber and canvas',
            'Lights':'Cable and sockets','Rope':'Pull cord','RopeMina':'Mina cord',
            'Sign':'Blank plaque','Grill':'Stone hearth','Coals':'Hot charcoal'}
    bpy.ops.object.select_all(action='DESELECT')
    for o in bpy.context.scene.objects:
        if o.type!='MESH':
            continue
        name=labels[o.parent.name]
        if o.name.startswith('Bulb'):
            name='Bulbs' if o.parent.name=='Lights' else 'Mina bulbs'
        groups.setdefault(name,[]).append(o)
        o.select_set(True)
    bpy.context.view_layer.objects.active=next(iter(groups.values()))[0]
    bpy.ops.object.convert(target='MESH')
    bpy.ops.object.transform_apply(location=False,rotation=True,scale=True)
    bpy.ops.object.select_all(action='DESELECT')
    for label,objects in groups.items():
        for obj in objects:
            obj.select_set(True)
        active=objects[0]
        bpy.context.view_layer.objects.active=active
        bpy.ops.object.join()
        active.name=active.data.name=label
        active.select_set(False)

    # Core glTF has no visibility flag. Stow the hot layer inside the cold
    # charcoal. In game, set Coals.scale uniformly to 1 to reveal the fire.
    bpy.data.objects['Coals'].scale=(.001,)*3
    bpy.context.view_layer.update()


pack()
done('stalls', limit=12000)
