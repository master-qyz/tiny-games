from kit import *
from math import sin,cos,pi,radians
from mathutils import Euler

start()
tau=2*pi
cream='#fff7df'
ink='#22192e'
sun='#ffcf25'
berry='#ff5269'

# Each child is designed in local coordinates, facing -Y.
def geo(name,vs,fs,c,p,smooth=True,cols=None):
    ob=mesh(name,vs,fs,c,at=(origin,0,0),parent=p,smooth=smooth)
    if cols:
        palette=[c]
        for face,tint in zip(ob.data.polygons,cols):
            if tint not in palette:
                palette.append(tint)
                ob.data.materials.append(mat(tint))
            face.material_index=palette.index(tint)
    return ob

def dot(name,xyz,r,c,p,seg=8,rot=(0,0,0)):
    a,b,d=(r,r,r) if isinstance(r,(float,int)) else r
    rotm=Euler(tuple(map(radians,rot))).to_matrix()
    levels=[(-.93,.39),(0,1),(.93,.39)] if seg==6 else [(-.96,.30),(-.44,.91),(.44,.91),(.96,.30)]
    return shell(name,[[Vector(xyz)+rotm@Vector((a*w*sin(tau*i/seg),b*w*cos(tau*i/seg),d*h))
                        for i in range(seg)] for h,w in levels],c,p)

def joint(name,pos,p):
    return pivot(name,(origin+pos[0],*pos[1:]),p)

def shell(name,rows,c,p,shade=None,ends=True):
    n=len(rows[0])
    fs=[]; cols=[]
    for j in range(len(rows)-1):
        for i in range(n):
            a=j*n+i; b=j*n+(i+1)%n
            fs.append((a,b,b+n,a+n))
            cols.append(shade(j,i) if shade else c)
    # Leave out end faces buried in adjacent geometry.
    if ends and name not in ('Neck','Leg','Sleeve'):
        fs.append(tuple(reversed(range(n))))
        cols.append(c)
    if ends and name not in ('Waist','Neck','Cheeks','Leg','Trunks'):
        fs.append(tuple(range(len(rows)*n-n,len(rows)*n)))
        cols.append(c)
    return geo(name,[v for row in rows for v in row],fs,c,p,cols=cols if shade else None)

def oval(name,levels,c,p,n=10,shade=None,phase=0):
    return shell(name,[[(x+w*sin(t),y-d*cos(t),z) for t in
                          [tau*(i+phase)/n for i in range(n)]]
                   for z,w,d,x,y in levels],c,p,shade)

def sweep(name,pts,c,p,n=8,axis=(1,0,0),shade=None):
    rows=[]
    for j,q in enumerate(pts):
        a=Vector(pts[max(0,j-1)][:3]); b=Vector(pts[min(j+1,len(pts)-1)][:3])
        dr=(b-a).normalized()
        v=dr.cross(Vector(axis)).normalized()
        u=v.cross(dr)
        r=q[3]; s=q[4] if len(q)>4 else r
        rows.append([Vector(q[:3])+u*(r*cos(tau*i/n))+v*(s*sin(tau*i/n)) for i in range(n)])
    return shell(name,rows,c,p,shade)

def board(main,second):
    x0,y0=.418,.037
    p=joint('Board'+kid,(x0,y0,.95),root)
    cs,sn=cos(radians(33)),sin(radians(33))
    def pt(u,v,z):
        return (x0+u*cs-v*sn,y0+u*sn+v*cs,z)
    # Rounded rails and a broad slash wrapping both faces of the deck.
    rows=[]
    for z,w,d,skew in [
        (0,.081,.013,0),(.017,.123,.022,0),(.121,.162,.029,0),
        (.34,.196,.034,0),(.64,.222,.037,0),(.99,.232,.038,0),
        (1.23,.226,.036,0),(1.41,.207,.033,.075),(1.57,.176,.03,.070),
        (1.71,.136,.025,.037),(1.825,.079,.018,0),(1.889,.024,.01,0),(1.90,.006,.004,0)]:
        row=[]
        for side in [1,-1]:
            for a,b in [(-1,0),(-.94,-.76),(-.74,-.96),(0,-1),(.74,-.96),(.94,-.76)]:
                row.append(pt(a*w*side,b*d*side,z+a*skew*side))
        rows.append(row)
    def stripe(j,i):
        return second if j<2 or j==7 or i%6 in (1,4) else main
    shell('Longboard',rows,main,p,stripe)
    # A small swept fin set into the reverse side of the tail.
    shape=[(.018,.245),(.061,.208),(.108,.118),(.116,.073),(.091,.088),(.026,.125)]
    shell('Skeg',[[pt(u,v,z) for v,z in shape] for u in [-.011,.011]],second,p)

def flower(center,r,normal,c,p,name,trunk):
    center=Vector(center)
    normal=Vector(normal).normalized()
    h=Vector((0,0,1)).cross(normal).normalized()
    v=normal.cross(h)
    vs=[center+normal*r*.08]
    for i in range(15):
        a=tau*i/15
        vs.append(center+(h*cos(a)+v*sin(a))*r*(.43 if i%3==0 else 1))
    for i,point in enumerate(vs):
        hit,loc,_,_=trunk.ray_cast(point+normal*.1,-normal)
        if hit: vs[i]=loc+normal*(.0025 if i else .007)
    ob=geo(name,vs,[(0,i+1,1+(i+1)%15) for i in range(15)],c,p)
    if ob.data.polygons[0].normal.dot(normal)<0: ob.data.flip_normals()

def body():
    girl=kid=='B'
    tee=kid=='A'
    w=.90 if girl else 1
    # Collar slopes down towards the centre of each tank.
    levels=[(.694,.161,.118),(.722,.173,.121),(.809,.146,.103),
            (.955,.174,.122),(1.022,.182,.104),(1.055,.143,.086),
            (1.075,.093,.077),(1.081,.078,.070)]
    rows=[]
    for j,(z,a,b) in enumerate(levels):
        row=[]
        for i in range(12):
            t=tau*i/12
            drop=(.027 if tee else .086)*max(0,cos(t))**2
            dz=drop*[0,0,0,.34,.68,.87,1,1][j]
            row.append((a*w*sin(t),-b*cos(t),z-dz))
        rows.append(row)
    trim=cream if girl else '#ff9227'
    if not tee:
        rows.append([(x*.69,y*.7,z-.005) for x,y,z in rows[-1]])
    shell('Tee' if tee else 'Singlet',rows,top,root,lambda j,i:trim if j==6 and not tee else skin if j==7 else top)
    oval('Neck',[(.978,.064,.060,0,0),(1.075,.063,.061,0,0),
                 (1.18,.074,.076,0,-.009)],skin,root,10)
    # Hip yoke and split, subtly flared hems.
    oval('Waist',[(.631,.151*w,.107,0,.005),(.689,.17*w,.115,0,.004),
                  (.734,.153*w,.103,0,0)],shorts,root,12)
    for s in (-1,1):
        hem={'A':.48,'B':.575,'C':.525}[kid]
        x=s*(.102 if girl else .112)
        width=.096 if girl else .11
        trunk=oval('Trunks',[(hem,width*.94,.103,x,0),(hem+.013,width,.109,x,0),
             (hem+.036,width,.11,x,0),(.651,.097*w,.111,s*.082*w,.004),
             (.699,.073*w,.09,s*.072*w,.004)],shorts,root,10,
             lambda j,i: cream if not tee and j==1 else shorts,phase=.5)
        if tee:
            for off,z,rad in [(-.025,.534,.034),(.008,.607,.038)]:
                flower((x+off*s,-.107,z),rad,(0,-1,-.04),'#83f7ef',root,'Hibiscus',trunk)
                flower((x-off*s,.113,z),rad,(0,1,-.04),'#83f7ef',root,'Hibiscus',trunk)
            flower((s*.219,0,.564),.043,(s,0,.2),'#83f7ef',root,'Hibiscus',trunk)
        leg(s,x,girl)
    arms(tee,w)
    if tee:
        towel='#20d1ba'
        sweep('Towel wrap',[(-.107,-.076,1.031,.051),(-.112,.011,1.086,.049),
               (-.073,.097,1.09,.047),(0,.113,1.098,.046),(.073,.096,1.09,.047),
               (.112,.008,1.08,.049),(.107,-.078,1.028,.052)],towel,root,8,axis=(0,0,1))
        for s in (-1,1):
            z=.749 if s==-1 else .821
            sweep('Towel end',[(s*.108,-.039,1.064,.05,.044),
                    (s*.102,-.104,1.022,.054,.039),(s*.091,-.125,.937,.053,.033),
                    (s*.092,-.131,z+.044,.056,.026),(s*.093,-.133,z+.022,.056,.026),
                    (s*.094,-.13,z,.054,.025)],towel,root,8,shade=lambda j,i:cream if j==3 else towel)

def leg(s,x,girl):
    # Give each rider a different weight-bearing leg.
    toe={'A':.16,'B':.114,'C':.189}[kid]
    ax=s*toe
    y=.038*s*({'A':1,'B':-1,'C':.7}[kid])
    knee=(x+ax)*.5+(.019 if girl else -.008)
    scale=.89 if girl else 1
    oval('Leg',[(z,r*scale,d*scale,cx,cy) for z,r,d,cx,cy in [
          (.056,.047,.049,ax,y),(.129,.046,.047,ax,y),
          (.262,.065,.069,knee*.4+ax*.6,y*.66),(.352,.061,.064,knee,y*.45-.019),
          (.408,.067,.069,knee,y*.37-.014),(.548,.081,.084,x,0),
          (.622,.065,.072,x*.84,0)]],skin,root,8)
    rows=[]
    for z,a,b,dy in [(0,.061,.108,-.04),(.018,.072,.121,-.043),(.045,.074,.12,-.042),
                     (.075,.059,.083,-.016),(.106,.042,.053,-.002)]:
        rows.append([(ax+s*(-dy+b*cos(t))*.23+a*sin(t),y+dy-b*cos(t),z) for t in [tau*i/10 for i in range(10)]])
    shell('Bare foot',rows,skin,root)
    dot('Big toe',(ax+s*.004,y-.139,.032),(.033,.042,.03),skin,root,6)

def arms(tee,w):
    p=joint('Arm_'+kid,(-.152*w,0,1.003),root)
    for s,parent in [(-1,p),(1,root)]:
        if s==1:
            pts=[(.132*w,0,1.036,.024),(.157*w,-.015,1.023,.046),(.171*w,-.045,1.001,.06),
                 (.184,-.152,.94,.060),(.225,-.19,.883,.053),
                 (.268,-.185,.841,.054),(.346,-.135,.804,.052),
                 (.406,-.075,.775,.041),(.444,-.05,.753,.056,.047),
                 (.483,-.018,.732,.05,.042),(.51,.003,.718,.024)]
            thumb=(.432,-.086,.735)
        else:
            pts=[(-.128*w,.002,1.04,.026),(-.163*w,0,1.018,.052),(-.188*w,0,.982,.06),
                 (-.214*w,.006,.926,.055),(-.241*w,-.003,.825,.048)]
            if kid=='B':
                pts[3:]=[(-.219,-.024,.93,.05),(-.263,-.079,.862,.048),
                         (-.276,-.119,.874,.049),(-.255,-.168,.926,.047),
                         (-.198,-.199,1.029,.037),(-.17,-.209,1.068,.051,.043),
                         (-.146,-.213,1.099,.046,.04),(-.131,-.213,1.12,.023)]
                thumb=(-.134,-.221,1.049)
            else:
                offset=.057 if kid=='C' else 0
                pts += [(-.257-offset*.36,-.034,.747,.05),(-.261-offset,-.08,.651,.039),
                        (-.262-offset,-.092,.612,.052,.046),(-.257-offset,-.104,.571,.046,.04),
                        (-.252-offset,-.109,.553,.025)]
                thumb=(-.232-offset,-.129,.62)
        sweep('Carrying arm' if s==1 else 'Free arm',pts,skin,parent,8,axis=(1,0,0))
        dot('Thumb',thumb,(.027,.029,.043),skin,parent,6,rot=(20,18,0))
        if tee:
            sweep('Sleeve',[(.114*s,.004,1.055,.047),(.151*s,-.013,1.026,.075),
                 (*pts[3][:3],.077),(*[pts[3][k]*.8+pts[4][k]*.2 for k in range(3)],.078)],top,parent,9)

# Face appliques are fitted to the actual polygonal cheeks.
face_levels=[(1.123,.049,.069,0,-.04),(1.146,.103,.106,0,-.034),
             (1.197,.151,.14,0,-.025),(1.263,.176,.158,0,-.021),
             (1.341,.178,.161,0,-.018),(1.419,.167,.152,0,-.014),
             (1.476,.116,.111,0,-.009),(1.492,.05,.06,0,0)]
def fy(x,z):
    def depth(level):
        _,a,b,_,y=level
        q=abs(x)/a
        for j in range(4):
            t=tau*j/16; u=t+tau/16
            if q<=sin(u):
                return y-b*(cos(t)+(cos(u)-cos(t))*(q-sin(t))/(sin(u)-sin(t)))
        return y
    for a,b in zip(face_levels,face_levels[1:]):
        if z<=b[0]:
            return depth(a)+(depth(b)-depth(a))*(z-a[0])/(b[0]-a[0])
    return -.1

def patch(name,coords,col,h,extra=.002):
    x=sum(a for a,b in coords)/len(coords); z=sum(b for a,b in coords)/len(coords)
    vs=[(x,fy(x,z)-extra-.0015,z)]+[(a,fy(a,b)-extra,b) for a,b in coords]
    if name in ('Laughing eye','Teeth','Brow'):
        n=len(coords)
        fs=[(i,i+1,n-i-2,n-i-1) for i in range(n//2-1)]
        vs=vs[1:]
    else:
        fs=[(0,i+1,(i+1)%len(coords)+1) for i in range(len(coords))]
    visible=len(fs)
    # Return the edges of the raised mouth details into the face.
    if name in ('Tongue','Teeth','Smile','Eye','Laughing eye','Flushed cheek','Brow'):
        start=len(vs)-len(coords)
        back=len(vs)
        vs.extend([(a,fy(a,b)+.003,b) for a,b in coords])
        for i in range(len(coords)):
            j=(i+1)%len(coords)
            fs.append((start+i,start+j,back+j,back+i))
    ob=geo(name,vs,fs,col,h,False)
    if sum(p.normal.y*p.area for p in list(ob.data.polygons)[:visible])>0: ob.data.flip_normals()
    for i in range(visible): ob.data.polygons[i].use_smooth=True

def disc(name,x,z,a,b,col,h,extra=.003):
    patch(name,[(x+a*cos(tau*i/10),z+b*sin(tau*i/10)) for i in range(10)],col,h,extra)

def face(h):
    oval('Cheeks',face_levels,skin,h,16)
    for s in (-1,1):
        if kid!='B':
            dot('Ear',(s*.174,-.012,1.258),(.039,.034,.049),skin,h,7)
        x=s*.074
        if kid=='B':
            disc('Eye',x,1.302,.024,.037,ink,h)
            disc('Spark',x-.006,1.318,.009,.011,cream,h,.006)
        else:
            patch('Laughing eye',[(x+s*a,1.295+b) for a,b in [
             (-.033,-.006),(-.019,.015),(.001,.022),(.021,.015),(.035,-.006),
             (.03,-.011),(.014,.001),(0,.005),(-.014,.001),(-.03,-.011)]],ink,h)
        patch('Brow',[(s*a,b-.006) for a,b in [(.043,1.364),(.057,1.381),(.085,1.387),
                                          (.105,1.371),(.082,1.372),(.062,1.367)]],hair,h,.004)
        disc('Flushed cheek',s*.121,1.253,.023,.01,'#ee7756',h)
    if kid=='A':
        for s in (-1,1):
            rows=[]
            for i in range(16):
                t=tau*i/16
                row=[]
                for j in range(5):
                    b=tau*j/5
                    r=.059+.0075*sin(b)
                    x=s*(.072+cos(t)*r)
                    row.append((x,-.193+.28*(abs(x)-.072)+.0075*cos(b),1.302+r*sin(t)))
                rows.append(row)
            shell('Round specs',rows+[rows[0]],C.navy,h,ends=False)
            sweep('Temple',[(s*.13,-.176,1.307,.006),(s*.183,-.084,1.305,.007),
                            (s*.181,-.008,1.29,.006)],C.navy,h,5)
        sweep('Bridge',[(-.015,-.209,1.305,.006),(0,-.211,1.311,.007),
                        (.015,-.209,1.305,.006)],C.navy,h,5,axis=(0,0,1))
    dot('Button nose',(0,-.18,1.26),(.019,.013,.014),skin,h,6)
    # Open smile, with the tongue curled up over one corner.
    wide={'A':.91,'B':.86,'C':1.06}[kid]
    def smile(name,pts,c,e):
        patch(name,[(x*wide,z) for x,z in pts],c,h,e)
    smile('Smile',[(-.081,1.236),(-.042,1.229),(0,1.227),(.042,1.229),(.081,1.236),
                   (.065,1.199),(.038,1.17),(0,1.162),(-.038,1.17),(-.065,1.199)],'#57192b',.005)
    smile('Teeth',[(-.075,1.234),(-.042,1.228),(0,1.226),(.042,1.228),(.075,1.234),
                   (.062,1.216),(.036,1.211),(0,1.208),(-.036,1.211),(-.062,1.216)],cream,.009)
    side=-1 if kid=='B' else 1
    smile('Tongue',[(x*side,z) for x,z in [(-.034,1.177),(-.02,1.193),(.005,1.199),
          (.038,1.197),(.071,1.22),(.091,1.218),(.098,1.203),(.085,1.18),
          (.06,1.161),(.025,1.159),(.001,1.165)]],berry,.012)

def crown(h):
    bob=kid=='B'
    rows=[]
    for j in range(6):
        row=[]
        for i in range(16):
            t=tau*i/16
            k=min(i,16-i)
            if bob:
                edge=[1.421,1.4,1.367,1.236,1.203,1.189,1.192,1.199,1.201][k]
                w=[.187,.211,.208,.183,.134,.066][j]
            else:
                edge=[1.413,1.406,1.368,1.288,1.283,1.242,1.235,1.229,1.224][k]
                w=[.18,.19,.192,.17,.119,.053][j]
            z=[edge,edge*.64+1.433*.36,edge*.15+1.445*.85,1.479,1.525,1.546][j]
            if k<3 and j<3:w=[.17,.182,.179][j]
            row.append((w*sin(t),-w*.99*cos(t)+(-.023 if k<4 else .006),z))
        rows.append(row)
    # Hairline turns inward under the cap.
    rows.insert(0,[(x*.76,y*.72,z+.008) for x,y,z in rows[0]])
    shell('Bob' if bob else 'Crop',rows,hair,h)
    if kid=='A':
        for x,y,z,sg in [(-.016,-.134,1.451,1),(.054,-.127,1.464,1),(-.088,-.116,1.433,-1)]:
            sweep('Windswept lock',[(x-.039*sg,y+.041,z-.015,.057),
                (x,y,z+.016,.069,.051),(x+sg*.057,y-.007,z+.014,.057,.042),
                (x+sg*.106,y-.01,z-.023,.031,.027),(x+sg*.126,y+.007,z-.059,.004)],
                hair,h,8,axis=(0,0,1))
        sweep('Cowlick',[(-.035,-.016,1.484,.065),(.014,-.013,1.53,.051),
              (.092,-.002,1.554,.025),(.13,0,1.565,.003)],hair,h,7,axis=(0,0,1))
    if bob:
        sweep('Side fringe',[(.063,-.119,1.458,.051),(-.002,-.148,1.447,.059,.038),
              (-.075,-.148,1.423,.05,.039),(-.124,-.129,1.386,.039,.035),
              (-.155,-.123,1.315,.006)],hair,h,9,axis=(0,0,1))
        for i in range(5):
            t=tau*i/5
            dot('Plumeria',(.15+.027*cos(t),-.148+.015*cos(t),1.38+.032*sin(t)),
                (.024,.022,.027),cream,h,6)
        dot('Flower heart',(.157,-.164,1.38),.023,sun,h,6)
    if kid=='C':
        for i in range(10):
            t=tau*i/10
            r=.079+.009*(i%3)
            x=.139*sin(t); y=-.155*cos(t)
            z=1.371+.06*cos(t)+.018*sin(3*t)
            oval('Curl',[(z+r*a,r*b,r*b,x,y) for a,b in
                 [(-.98,.24),(-.59,.82),(.02,1),(.67,.77),(.98,.24)]],hair,h,6,phase=i*.27)
        for i in range(5):
            t=tau*(i+3)/10+.27
            x=.146*sin(t); y=-.164*cos(t); z=1.31+.035*cos(t)
            oval('Curl',[(z+.067*a,.072*b,.072*b,x,y) for a,b in
                 [(-.95,.32),(-.3,1),(.49,.91),(.91,.4)]],hair,h,6)
        for i in range(5):
            t=tau*i/5+.3
            x=.086*sin(t); y=-.102*cos(t); z=1.479+.013*sin(t)
            oval('Curl',[(z+.088*a,.095*b,.096*b,x,y) for a,b in
                 [(-.91,.38),(-.53,.85),(.16,1),(.73,.72),(.98,.29)]],hair,h,6)

for kid,origin,skin,hair,top,shorts,deck,accent in [
    ('A',-1,'#bc633c','#222344',C.white,'#1463cf','#ed2739',cream),
    ('B',0,'#c16a3e','#662b29','#ff7316','#17285d','#05bdb0',sun),
    ('C',1,'#9e482b','#361f32','#ffcd1a','#e5263b','#f95a9b','#2784ec')]:
    root=pivot('Surf'+kid,(origin,0,0))
    board(deck,accent)
    body()
    head=joint('Head_'+kid,(0,-.012,1.122),root)
    face(head)
    crown(head)
    angles={'A':(-4,-7,-7), 'B':(-3,-5,-6), 'C':(-10,2,-11)}
    head.rotation_euler=tuple(map(radians,angles[kid]))

def batch_parts():
    # Keep the four independent transforms, with one mesh per pivot.
    # Joining here lets the exporter group surfaces using the same colour.
    bpy.context.view_layer.update()
    for node in [o for o in bpy.context.scene.objects if o.type=='EMPTY']:
        pieces=[ob for ob in node.children if ob.type=='MESH']
        bpy.ops.object.select_all(action='DESELECT')
        for ob in pieces:
            ob.select_set(True)
        bpy.context.view_layer.objects.active=pieces[0]
        bpy.ops.object.join()
        pieces[0].name=pieces[0].data.name=node.name+' geometry'

batch_parts()
assert tris()<=10000
done('surfkids', limit=10000)
