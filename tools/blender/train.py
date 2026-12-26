"""
Builds the cars of the trains and writes public/data/bangalore/train.bin. Run it with Blender 4.5:
  Blender --background --factory-startup --python tools/blender/train.py [-- picture.png]

Metres, as in the app: x along the car, y up, z to the side. Blender has z up, so it only sees the parts turned.
Parts of the picture (see src/scene/textures/train.js): 0 side, 1 roof, 2 nose, 3 plain (u: how bright), 4 the rubber between the cars
"""
import json, math, os, random, struct, sys
import bmesh, bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SIDE, ROOF, NOSE, PLAIN, RUBBER = range(5)
HALF = 10.45

# across a car from the middle of its floor to the middle of its roof: [z, y]
PROFILE = [(0, 0.3), (0.7, 0.3), (1.3, 0.3), (1.4, 0.38), (1.45, 0.55), (1.46, 0.85), (1.465, 1.6), (1.46, 2.4), (1.45, 2.9),
           (1.42, 3.08), (1.35, 3.25), (1.22, 3.4), (1.02, 3.53), (0.76, 3.63), (0.4, 3.69), (0, 3.71)]
all_around = lambda half: [*half, *[(-z, y) for z, y in half[-2:0:-1]]]
NEAR, FAR = all_around(PROFILE), all_around([PROFILE[i] for i in (0, 2, 5, 8, 10, 12, 15)])

# the two shapes of a front: how round its edge is, how far it bulges, how much it leans back above, how far the chin goes back
FRONTS = {
    'round': dict(start=9.75, edge=0.42, bulge=0.13, lean=0.085, chin=0.10),   # Purple and Green Line
    'slanted': dict(start=9.0, edge=0.75, bulge=0.34, lean=0.235, chin=0.34),  # Yellow and Pink Line
}


class Model:
    def __init__(self):
        self.points, self.faces, self.uvs, self.parts, self.smooth = [], [], [], [], []

    def add(self, points, faces, uv_of, part, smooth):
        first = len(self.points)
        self.points += [Vector(p) for p in points]
        for face in faces:
            self.faces.append([first + i for i in face])
            self.uvs.append([uv_of(Vector(points[i])) for i in face])
            self.parts.append(part)
            self.smooth.append(smooth)

    def add_shape(self, bm, bright, part=PLAIN, smooth=False):
        bm.verts.index_update()
        points = [v.co.copy() for v in bm.verts]
        self.add(points, [[v.index for v in f.verts] for f in bm.faces], lambda p: (bright, 0.5), part, smooth)
        bm.free()


def side_uv(p):
    return ((p.x + HALF) / (2 * HALF), (p.y - 0.3) / 2.78)


def roof_uv(p):
    return ((p.x + HALF) / (2 * HALF), (p.z + 1.46) / 2.92)


def nose_uv(p):
    return ((p.z + 1.6) / 3.2, (p.y - 0.2) / 3.6)


def box(size, at, bevel=0.0, segments=1):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation(at) @ Matrix.Diagonal((*size, 1)))
    if bevel:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=segments, affect='EDGES', profile=0.6)
    return bm


def wheel(radius, width, at):
    bm = bmesh.new()  # Blender makes it along z, which is to the side here
    bmesh.ops.create_cone(bm, cap_ends=True, segments=14, radius1=radius, radius2=radius, depth=width, matrix=Matrix.Translation(at))
    return bm


def hull(model, xs, OUTLINE=NEAR):
    """The straight part of a car"""
    count = len(OUTLINE)
    points = [(x, y, z) for x in xs for z, y in OUTLINE]
    is_roof = lambda j: min(OUTLINE[j][1], OUTLINE[(j + 1) % count][1]) >= 2.9 - 1e-6
    is_floor = lambda j: max(OUTLINE[j][1], OUTLINE[(j + 1) % count][1]) <= 0.38 + 1e-6
    groups = {SIDE: [], ROOF: [], PLAIN: []}
    for i in range(len(xs) - 1):
        for j in range(count):
            k = (j + 1) % count
            a, b = i * count + j, i * count + k
            part = ROOF if is_roof(j) else PLAIN if is_floor(j) else SIDE
            groups[part].append([a, b, b + count, a + count])
    model.add(points, groups[SIDE], side_uv, SIDE, True)
    model.add(points, groups[ROOF], roof_uv, ROOF, True)
    model.add(points, groups[PLAIN], lambda p: (0.1, 0.5), PLAIN, False)


def front(model, start, edge, bulge, lean, chin, OUTLINE=NEAR, turns=8, shares=(0.86, 0.7, 0.52, 0.34, 0.16)):
    """Rings that get smaller around a round edge, then a slightly bulging face"""
    middle_y, count = 1.95, len(OUTLINE)
    rings = []
    for k in range(turns + 1):  # around the edge
        turn = k / turns * math.pi / 2
        rings.append((start + edge * math.sin(turn), edge * 0.62 * (1 - math.cos(turn)), None))
    for share in shares:
        rings.append((start + edge, None, share))
    inset_last = edge * 0.62

    def place(z, y, x, inset, share, ahead):
        # pulls a point of the outline towards the middle, all sides by the same distance
        wide, high = 1.465, (3.71 - middle_y if y > middle_y else middle_y - 0.3)
        used = inset if inset is not None else inset_last
        z1, y1 = z * (1 - used / wide), middle_y + (y - middle_y) * (1 - used / high)
        if share is not None:
            z1, y1 = z1 * share, middle_y + (y1 - middle_y) * share
            x += bulge * (1 - share ** 2)
        above, below = max(0, y1 - 1.25), max(0, 1.0 - y1)
        return (x - ahead * (lean * above ** 1.45 + chin * below ** 1.3), y1, z1)

    points = []
    for x, inset, share in rings:
        ahead = min(1, max(0, (x - start) / edge))
        points += [place(z, y, x, inset, share, ahead) for z, y in OUTLINE]
    points.append(place(0, middle_y, rings[-1][0], None, 0.0, 1))
    faces = []
    for i in range(len(rings) - 1):
        for j in range(count):
            k = (j + 1) % count
            a, b = i * count + j, i * count + k
            faces.append([a, b, b + count, a + count])
    last = (len(rings) - 1) * count
    faces += [[last + j, last + (j + 1) % count, len(points) - 1] for j in range(count)]
    model.add(points, faces, nose_uv, NOSE, True)
    return points, faces


def back_wall(model, x, OUTLINE=NEAR):
    points = [(x, y, z) for z, y in OUTLINE] + [(x, 1.9, 0)]
    count = len(OUTLINE)
    model.add(points, [[j, (j + 1) % count, count] for j in range(count)], lambda p: (0.16, 0.5), PLAIN, False)


def gangway(model, end):
    """Folded rubber between two cars, half of it with each"""
    for i in range(4):
        wide = 1.12 if i % 2 else 1.2
        model.add_shape(box((0.09, 2.62, wide * 2), (end * (HALF + 0.05 + i * 0.13), 1.98, 0), 0.03), 0.09, RUBBER)


def below(model, has_cab):
    for at in (-7.1, 6.6 if has_cab else 7.1):
        for dx in (-1.1, 1.1):
            for z in (-0.75, 0.75):
                model.add_shape(wheel(0.43, 0.13, (at + dx, 0.41, z)), 0.2, PLAIN, False)
        for z in (-1.0, 1.0):
            model.add_shape(box((3.0, 0.24, 0.16), (at, 0.4, z), 0.04), 0.13)
            for dx in (-1.1, 1.1):
                model.add_shape(box((0.42, 0.34, 0.2), (at + dx, 0.42, z * 1.06), 0.05), 0.18)
        model.add_shape(box((0.7, 0.3, 1.9), (at, 0.42, 0), 0.05), 0.1)
    # the current collectors, motors and boxes of brakes and batteries
    for x, long, deep in ((-3.7, 1.9, 0.5), (-1.35, 2.3, 0.62), (1.2, 2.2, 0.55), (3.45, 1.7, 0.6)):
        for z in (-0.78, 0.78):
            model.add_shape(box((long, deep, 0.95), (x, 0.3 - deep / 2 + 0.1, z), 0.05), 0.15)


def on_roof(model, end):
    for x in (-5.4, 4.6):  # air conditioning
        model.add_shape(box((3.5, 0.3, 2.0), (x, 3.74, 0), 0.1, 2), 0.72, PLAIN, False)
        for dx in (-1.05, 1.05):
            bm = bmesh.new()
            bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=0.52, radius2=0.5, depth=0.05,
                                  matrix=Matrix.Translation((x + dx, 3.905, 0)) @ Matrix.Rotation(math.pi / 2, 4, 'X'))
            model.add_shape(bm, 0.12)
        for z in (-0.93, 0.93):
            model.add_shape(box((3.1, 0.16, 0.05), (x, 3.76, z)), 0.3)
    for z in (-1.02, 1.02):  # a gutter along the edge
        model.add_shape(box((end + 10.2, 0.05, 0.06), ((end - 10.2) / 2, 3.56, z)), 0.5)
    model.add_shape(box((1.3, 0.12, 0.5), (-0.4, 3.75, 0), 0.04), 0.6)


def at_the_front(model, points, faces):
    ahead = max(p[0] for p in points if p[1] < 0.95)
    model.add_shape(box((0.75, 0.2, 0.24), (ahead + 0.12, 0.42, 0), 0.04), 0.16)  # coupler
    model.add_shape(box((0.2, 0.36, 0.42), (ahead + 0.5, 0.42, 0), 0.05), 0.24)
    model.add_shape(box((0.16, 0.3, 2.2), (ahead - 0.42, 0.13, 0), 0.04), 0.14)  # keeps things off the rails
    surface = BVHTree.FromPolygons([Vector(p) for p in points], faces)
    glass_at = lambda y, z: surface.ray_cast(Vector((14, y, z)), Vector((-1, 0, 0)))[0]
    for low, high in (((1.62, -0.75), (2.35, -0.2)), ((1.62, 0.05), (2.35, 0.6))):  # wipers
        a, b = glass_at(*low), glass_at(*high)
        turn = (b - a).to_track_quat('X', 'Y').to_matrix().to_4x4()
        middle = (a + b) / 2 + Vector((0.045, 0, 0))
        bm = box(((b - a).length, 0.03, 0.03), (0, 0, 0))
        bmesh.ops.transform(bm, matrix=Matrix.Translation(middle) @ turn, verts=bm.verts)
        model.add_shape(bm, 0.05)


def make_car(kind):
    model, shape = Model(), FRONTS.get(kind)
    hull(model, [-HALF, -9.6, -7.0, -3.5, 0, 3.5, 7.0, *([8.4, shape['start']] if shape else [9.6, HALF])])
    if shape:
        at_the_front(model, *front(model, **shape))
    else:
        back_wall(model, HALF)
        gangway(model, 1)
    back_wall(model, -HALF)
    gangway(model, -1)
    below(model, bool(shape))
    on_roof(model, shape['start'] if shape else 10.2)
    return model


def make_far_car(kind):
    """The same with few faces, for the trains further away"""
    model, shape = Model(), FRONTS.get(kind)
    hull(model, [-HALF, shape['start'] if shape else HALF], FAR)
    if shape:
        front(model, **shape, OUTLINE=FAR, turns=3, shares=(0.5,))
    else:
        back_wall(model, HALF, FAR)
        model.add_shape(box((0.6, 2.5, 2.3), (HALF + 0.3, 1.95, 0)), 0.08)
    back_wall(model, -HALF, FAR)
    for x in (-6.8, 6.8):
        model.add_shape(box((3.2, 0.5, 2.1), (x, 0.2, 0)), 0.12)
    model.add_shape(box((9, 0.5, 2.3), (0, 0.15, 0)), 0.12)
    for x in (-5.4, 4.6):
        model.add_shape(box((3.5, 0.3, 2.0), (x, 3.74, 0)), 0.62)
    return model


def finish(model, name):
    """Joins points, turns the faces outwards, and finds out how much light reaches each corner"""
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([(p.x, -p.z, p.y) for p in model.points], [], model.faces)
    uv_layer = mesh.uv_layers.new(name='uv')
    part_layer = mesh.attributes.new('part', 'INT', 'FACE')
    for polygon, uvs, part, smooth in zip(mesh.polygons, model.uvs, model.parts, model.smooth):
        polygon.use_smooth = smooth
        part_layer.data[polygon.index].value = part
        for loop, uv in zip(polygon.loop_indices, uvs):
            uv_layer.data[loop].uv = uv
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0004)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_area() < 1e-7], context='FACES')
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    tree = BVHTree.FromPolygons([v.co for v in mesh.vertices], [p.vertices for p in mesh.polygons])
    rng = random.Random(3)
    rays = []
    while len(rays) < 56:
        v = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1)))
        if 0.1 < v.length <= 1:
            rays.append(v.normalized())

    def light_at(point, normal):
        start, open_sky = point + normal * 0.02, 0.0
        total = 0.0
        for ray in rays:
            facing = ray.dot(normal)
            if facing <= 0.02:
                continue
            total += facing
            if ray.z < -0.05 and start.z > 0 and (start.z / -ray.z) < 1.6:
                open_sky += facing * 0.25  # the track is close
                continue
            hit = tree.ray_cast(start, ray, 2.6)
            open_sky += facing * (1.0 if hit[0] is None else min(1.0, hit[3] / 2.6) * 0.55)
        return open_sky / total if total else 1.0

    normals = mesh.corner_normals
    uv_layer, part_layer = mesh.uv_layers['uv'], mesh.attributes['part']
    seen, vertices, indices = {}, [], []
    for polygon in mesh.polygons:
        for loop in polygon.loop_indices:
            co, n, uv = mesh.vertices[mesh.loops[loop].vertex_index].co, normals[loop].vector, uv_layer.data[loop].uv
            key = (*[round(v * 2000) for v in (co.x, co.z, -co.y)], *[round(v * 127) for v in (n.x, n.z, -n.y)],
                   *[round(min(1, max(0, v)) * 65535) for v in uv], part_layer.data[polygon.index].value)
            if key not in seen:
                seen[key] = len(vertices)
                vertices.append((*key, round(255 * min(1, light_at(co, n)))))
            indices.append(seen[key])
    print(f'{name}: {len(vertices)} points, {len(indices) // 3} triangles')
    return vertices, indices, mesh


def write(cars, path):
    """A list as text with its length in front, then for each car: places, normals, places in the picture, parts and light, corners"""
    blobs, heads = [], []
    for name, vertices, indices in cars:
        n = len(vertices)
        blob = struct.pack(f'<{n * 4}h', *(v for p in vertices for v in (*p[0:3], 0)))
        blob += struct.pack(f'<{n * 4}b', *(v for p in vertices for v in (*p[3:6], 0)))
        blob += struct.pack(f'<{n * 2}H', *(v for p in vertices for v in p[6:8]))
        blob += struct.pack(f'<{n * 4}B', *(v for p in vertices for v in (p[8], p[9], 0, 0)))
        blob += struct.pack(f'<{len(indices)}H', *indices)
        blob += b'\0' * (-len(blob) % 4)
        heads.append([name, n, len(indices)])
        blobs.append(blob)
    head = json.dumps(heads, separators=(',', ':')).encode()
    head += b' ' * (-(len(head) + 4) % 4)
    with open(path, 'wb') as file:
        file.write(struct.pack('<I', len(head)) + head + b''.join(blobs))
    print('wrote', path, os.path.getsize(path), 'bytes')


KINDS = ('middle', 'round', 'slanted')
cars = [(name, *finish(make_car(name), name)) for name in KINDS]
cars += [(f'{name} far', *finish(make_far_car(name), f'{name} far')) for name in KINDS]
write([(name, vertices, indices) for name, vertices, indices, _ in cars], os.path.join(ROOT, 'public/data/bangalore/train.bin'))

if '--' in sys.argv:  # a picture of the shapes, to look at them
    scene = bpy.context.scene
    for old in list(scene.objects):
        bpy.data.objects.remove(old)
    for i, (name, _, _, mesh) in enumerate(cars[:3]):
        thing = bpy.data.objects.new(name, mesh)
        thing.location = (0 if name != 'middle' else -4, i * 5.2, 0)
        scene.collection.objects.link(thing)
    camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
    camera.location, camera.data.lens = (22, -5.5, 5.2), 34
    camera.rotation_euler = (Vector((4, 5.2, 1.4)) - camera.location).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(camera)
    scene.camera = camera
    scene.render.engine = 'CYCLES'  # the other engines need a newer graphics chip than an old Mac has
    scene.cycles.samples, scene.cycles.device, scene.cycles.use_denoising = 12, 'CPU', False
    scene.world = bpy.data.worlds.new('world')
    scene.world.use_nodes = True
    scene.world.node_tree.nodes['Background'].inputs[0].default_value = (0.5, 0.6, 0.75, 1)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy, sun.rotation_euler = 3, (0.7, 0.5, 0)
    scene.collection.objects.link(sun)
    scene.render.resolution_x, scene.render.resolution_y = 1000, 580
    scene.render.filepath = sys.argv[sys.argv.index('--') + 1]
    bpy.ops.render.render(write_still=True)
