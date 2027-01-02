from kit import *

start()

# Each origin is at sea level, centered under the local bounding rectangle.
layout = dict(A=(-3.6, 1.95), B=(9.6, 7.48), C=(-9.85, -7.56),
              D=(-1.9, -11.3), E=(2.52, 11.8), F=(4.5, -2.2))
roots = {key: pivot('Reef' + key, (*xy, 0)) for key, xy in layout.items()}

# Rock strata from the submerged foot up to the sunlit walking surface.
stone = [mat(c, rough=.85) for c in
         ('#393133', '#464732', '#523935', '#7a5541',
          '#624336', '#91644a', '#a67b59')]

# Plan contours in counterclockwise order. At each corner the last two
# numbers control the rake of the cliff and the breadth of its shelf.
A = [(-1,-.36,.85,.2),(-.72,-.88,.8,.2),(-.34,-.98,1.1,1.1),
     (-.23,-.79,1.35,.7),(-.19,-.98,.96,1),(.32,-.91,.78,.3),
     (.72,-.66,1.23,1.3),(.97,-.24,1.04,1.15),(.91,.2,.82,.55),
     (.68,.29,1.13,.6),(.87,.38,1,.32),(.61,.88,.75,.18),
     (.03,1,.78,.27),(-.52,.83,1.17,1.3),(-.94,.54,.87,.82)]
B = [(-.99,-.28,.93,1.15),(-.59,-.64,.76,.22),(.03,-1,.78,.18),
     (.61,-.85,1.1,.94),(.98,-.4,1.2,1.2),(.94,.25,.83,.35),
     (.41,.95,.82,.12),(.07,.98,.89,.26),(-.14,.69,1.16,.6),
     (-.23,.94,.94,.84),(-.74,.82,1.15,1.1),(-.98,.45,1.02,1.26)]
C = [(-.97,-.14,1.05,.95),(-.6,-.8,1.1,1.25),(.59,-1,.71,.18),
     (.96,-.74,.87,.13),(.83,.32,1.3,1.2),(.59,.49,1.04,.71),
     (-.14,.96,.81,.21),(-.73,.73,.75,.53),(-.92,.4,1.1,1.05)]
D = [(-1,-.33,1.14,1.34),(-.54,-.89,1.1,.04),(.09,-.99,1.08,.64),
     (.66,-.57,.86,.14),(.96,.07,.9,.25),(.69,.58,1.06,.87),
     (.41,.94,1,1.16),(-.26,.74,.84,.47),(-.81,.34,.93,.36)]
F = [(-1,-.2,1.17,1.3),(-.81,-.65,1.1,.8),(-.33,-.96,.86,.23),
     (.15,-.93,1.02,.53),(.64,-.8,.92,.43),(.99,-.43,1.12,1.27),
     (.92,.25,.93,.93),(.68,.76,.77,.17),(.21,.95,.8,.33),
     (-.1,.83,1.04,.65),(-.49,.95,1.03,1.16),(-.86,.59,.78,.2)]

# Breaks in the edge of the slabs. Each entry is a position on the
# contour, a depth, and the direction of the fault as it goes uphill.
clefts = {
    'A': [(0,.51,.17,-.2), (5,.54,.18,.15), (11,.42,.15,-.17), (14,.4,.18,.22)],
    'B': [(1,.43,.20,.20), (3,.51,.14,-.14), (5,.63,.24,-.2), (10,.48,.18,.12)],
    'C': [(1,.584,.185,-.19), (6,.46,.21,.21)],
    'D': [(1,.5,.16,.16), (4,.52,.13,-.16)],
    'F': [(1,.51,.11,-.2), (4,.55,.11,.23), (7,.49,.10,-.25), (11,.52,.12,-.2)]
}

def fracture(key, columns, lean):
    cuts = {i: (s,depth,drift) for i,s,depth,drift in clefts.get(key,())}
    result = []
    for i, col in enumerate(columns):
        result.append(col)
        if i not in cuts:
            continue
        center, depth, drift = cuts[i]
        other = columns[(i+1)%len(columns)]
        for a in (-1,0,1):
            joint = []
            for j,(p,q) in enumerate(zip(col,other)):
                t = max(0,min(1,(j-3)/9))
                s = center + drift*(t-.5) + a*(.24-.105*t)
                x,y,z = (u+s*(v-u) for u,v in zip(p,q))
                indent = 0
                if j<=12:
                    if a == 0:
                        indent = depth*(.5+.5*math.sin(2.3*t))
                        if j in (5,6,7,8,9,10): z *= .85
                    elif j>3:
                        indent = -.026*math.sin(2.8*t)
                joint.append((x-indent*(x-lean[0]*t),
                              y-indent*(y-lean[1]*t),z))
            result.append(joint)
    return result

def corner_cut(ring, steps):
    # Round just the corners, preserving long, straight rock faces.
    result = []
    for i, p in enumerate(ring):
        a, b = ring[i-1], ring[(i+1) % len(ring)]
        for t in steps:
            result.append(tuple(v + .21*((1-t)**2*(u-v) + t*t*(w-v))
                                for u,v,w in zip(a,p,b)))
    return result

def build(key, plan, size, inset, offset=(0,0), suffix='', lean=(0,0), phase=0):
    w, d, h = size
    pool, low = key == 'F', key == 'E'
    steps = (0,1) if low or pool or key in "AB" else (0,.5,1)
    columns = []
    for x, y, rake, shelf in plan:
        ang = math.atan2(y,x) + phase
        step = .465 + .19*math.sin(4*ang+.8) + .078*math.cos(7*ang)
        rake *= 1+.22*math.sin(5*ang+.2) if key in 'ABCE' else 1
        wet = min(.145,h*.19) * (1 + .36*math.cos(4*ang))
        shoulder = max(step+.135,.76 + .125*math.cos(4*ang+1))
        ztop = h if not pool else h + .12*math.sin(ang) + .05*math.cos(4*ang)
        def point(k,z):
            return (x*(1-inset*rake*k) + lean[0]*k,
                    y*(1-inset*rake*k) + lean[1]*k, z)
        column = [point(.67,-1.5),point(.36,-1.19),point(.105,-.375+.14*math.sin(3*ang)),
                  point(0,-.12),point(.045,wet)]
        if not low:
            lip = .44 - .19*shelf + .105*math.sin(4*ang)
            end = lip+.018+.22*shelf
            column.extend([point(lip-.042,step*ztop*.89),
                           point(lip,step*ztop),
                           point(end,(step+.035)*ztop),
                           point(end+.045,(step+.092)*ztop)])
        column.extend([point(.72+.085*math.cos(5*ang),ztop*shoulder),
                       point(.844,ztop*(.906+.049*math.cos(4*ang))),
                       point(.924,ztop*(.974+.014*math.cos(4*ang))),
                       point(1,ztop)])
        if pool:
            def inner(r,z):
                return (x*r-.048, y*r-.01, z)
            column.extend([inner(.578,ztop-.014),inner(.536,ztop-.071),
                           inner(.484,.46),inner(.43,.33),inner(.34,.30)])
        columns.append(column)

    columns = fracture(key, columns, lean)
    rings = [corner_cut(row,steps) for row in zip(*columns)]
    n = len(rings[0])
    # Normalize the cut outlines so dimensions include the rolled edges.
    xmin, ymin = map(min,zip(*(p[:2] for p in rings[3])))
    xmax, ymax = map(max,zip(*(p[:2] for p in rings[3])))
    def metric(p):
        x,y,z = p
        return (w*((x-xmin)/(xmax-xmin)-.5),d*((y-ymin)/(ymax-ymin)-.5),z)

    vertices = [metric(p) for row in rings for p in row]
    faces = [tuple(reversed(range(n)))]
    colors = [0]
    layers = [0,0,1,1] + ([] if low else [2,3,3,4]) + [4,5,6,6]
    if pool:
        layers += [6,5,4,2,2]
    def bridge(j,col):
        for i in range(n):
            a,b = n*j+i, n*j+(i+1)%n
            faces.append((a,b,b+n,a+n))
            colors.append(col)
    for j,col in enumerate(layers):
        bridge(j,col)
    if pool:
        # The recessed, level floor is star shaped around this point.
        hub = len(vertices)
        vertices.append(metric((-.048,-.01,.30)))
        for i in range(n):
            faces.append((hub,hub-n+i,hub-n+(i+1)%n))
            colors.append(2)
    else:
        faces.append(tuple(range(len(vertices)-n,len(vertices))))
        colors.append(6)

    at = (layout[key][0]+offset[0],layout[key][1]+offset[1],0)
    def surface(name, palette):
        ob = mesh(name, vertices, faces, palette[0], at, roots[key], smooth=True)
        geo = ob.data
        for m in palette[1:]:
            geo.materials.append(m)
        for face,col in zip(geo.polygons, colors):
            if palette is stone and len(face.vertices)==4:
                # Broad planes of colour. Let the steeper cuts fall into
                # shadow while leaving the rolled rim in the light.
                z = face.normal.z
                if col in (2,4):
                    col = 2 if z<.24 else 3 if z>.735 else 4
                elif col == 3:
                    col = 4 if z<.408 else 3 if z<.92 else 5
                elif col == 5:
                    col = 4 if z<.27 else 3 if z<.65 else 5
                elif col == 6 and z<.74:
                    col = 5
            face.material_index = col
        geo.update()
        return geo

    geo = surface('Shelf_'+key+suffix,stone)
    # Keep broad faces planar and the joints soft.
    normals = []
    for face in geo.polygons:
        for i in face.vertices:
            normal = geo.vertices[i].normal.lerp(face.normal,.19)
            if i < n:
                normal = face.normal
            elif i >= len(rings)*n-n:
                normal = Vector((0,0,1))
            normals.append(normal.normalized())
    geo.normals_split_custom_set(normals)
    if pool:
        # Fit the water inside the inner walls. Its edge extends just
        # into the stone to close the seam all the way around.
        water = .56
        line = []
        for p,q in zip(rings[-4],rings[-3]):
            f = (water-q[2])/(p[2]-q[2])
            line.append(tuple(a*f+b*(1-f) for a,b in zip(p,q)))
        vertices = [metric((x*s,y*s,water)) for s in (1.04,.88) for x,y,z in line]
        faces, colors = [], []
        bridge(0,0)
        faces.append(tuple(range(n,2*n)))
        colors.append(1)
        surface('Tidepool', [mat('#48b9bb',.34),mat('#268bb1',.32)])

build('A',A,(9,6,1.1),.315,lean=(-.045,.02),phase=.6)
build('B',B,(7,5,.8),.31,lean=(.035,0),phase=1.4)
build('C',C,(5,4,.6),.31,phase=.3)
build('D',D,(4,3,1.4),.76,lean=(.18,.10),phase=.85)
build('F',F,(6,5,.9),.245,phase=1.8)

# A broken group of low skerries, all carried by one transform.
for j,(x,y,w,d,h,a) in enumerate([(-.87,.94,2.26,2.12,.5,.3),
                                   (1.18,.83,1.64,1.44,.34,.69),
                                   (.64,-.94,2.38,2.12,.43,.14),
                                   (-1.36,-.98,1.17,1.14,.30,.46)]):
    plan = []
    for i in range(7):
        t = i*2*math.pi/7+a
        r = 1+.085*math.sin(3*t+j)
        plan.append((r*math.cos(t), r*math.sin(t), 1+.16*math.cos(2*t),1))
    build('E',plan,(w,d,h),.39,(x,y),str(j+1),phase=a)

assert tris() <= 9000
done('reef', limit=9000)
