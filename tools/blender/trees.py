"""
Grows eight trees and takes a picture of each, for src/pictures/trees.webp. Run it with Blender 4.5:
  Blender --background --factory-startup --python tools/blender/trees.py -- FOLDER [number ...]
Then tools/blender/join-trees.html puts them together.

Each tree is one metre high here and stands in a square picture; the app stretches it to its real width (see tree-size.glsl).
Red is the light from the left, green from the right, blue from the front and above; so the app can light it from where the sun is.
"""
import math, random, sys
import bpy
from mathutils import Matrix, Vector

OUT, *WANTED = sys.argv[sys.argv.index('--') + 1:]
SIZE, SAMPLES = 512, 28

# width: how wide the picture is compared with its height. middle and radius: the crown, for a tree 1 m high. trunk: how thick
TREES = [
    dict(name='mango', width=1.08, middle=0.58, radius=(0.48, 0.39), clumps=85, clump=0.12, leaves=440, leaf=0.035, trunk=0.032, fork=0.2),
    dict(name='rain', width=1.55, middle=0.66, radius=(0.72, 0.29), clumps=120, clump=0.105, leaves=420, leaf=0.026, trunk=0.036, fork=0.24),
    dict(name='ashoka', width=0.62, middle=0.53, radius=(0.2, 0.45), clumps=80, clump=0.08, leaves=420, leaf=0.035, trunk=0.02, fork=0.1),
    dict(name='palm', width=0.98),
    dict(name='gulmohar', width=1.4, middle=0.66, radius=(0.64, 0.28), clumps=95, clump=0.1, leaves=420, leaf=0.026, trunk=0.03, fork=0.24),
    dict(name='tabebuia', width=1.15, middle=0.66, radius=(0.5, 0.3), clumps=62, clump=0.105, leaves=420, leaf=0.030, trunk=0.022, fork=0.28),
    dict(name='bush', width=1.7, middle=0.42, radius=(0.72, 0.42), clumps=60, clump=0.17, leaves=420, leaf=0.052, trunk=0, fork=0),
    dict(name='neem', width=1.08, middle=0.6, radius=(0.48, 0.36), clumps=72, clump=0.105, leaves=420, leaf=0.028, trunk=0.026, fork=0.24),
]


def material(name, colour, through):
    made = bpy.data.materials.new(name)
    made.use_nodes = True
    nodes, links = made.node_tree.nodes, made.node_tree.links
    nodes.clear()
    out, plain = nodes.new('ShaderNodeOutputMaterial'), nodes.new('ShaderNodeBsdfDiffuse')
    plain.inputs[0].default_value = (*colour, 1)
    if through:  # leaves let some light through
        glow, mix = nodes.new('ShaderNodeBsdfTranslucent'), nodes.new('ShaderNodeMixShader')
        glow.inputs[0].default_value = (*colour, 1)
        mix.inputs[0].default_value = through
        links.new(plain.outputs[0], mix.inputs[1])
        links.new(glow.outputs[0], mix.inputs[2])
        links.new(mix.outputs[0], out.inputs[0])
    else:
        links.new(plain.outputs[0], out.inputs[0])
    return made


def tube(points, faces, path, thick):
    """A branch along a path, thinner towards its end"""
    sides, first = 7, len(points)
    for i, place in enumerate(path):
        way = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        across = way.cross(Vector((0.3, 0.9, 0.1))).normalized()
        other = way.cross(across)
        size = thick[0] + (thick[1] - thick[0]) * i / (len(path) - 1)
        points += [place + (across * math.cos(k * math.tau / sides) + other * math.sin(k * math.tau / sides)) * size for k in range(sides)]
        if i:
            now, before = first + i * sides, first + (i - 1) * sides
            faces += [[before + k, before + (k + 1) % sides, now + (k + 1) % sides, now + k] for k in range(sides)]


def curve(a, b, c, steps):
    return [a * (1 - t) ** 2 + b * 2 * t * (1 - t) + c * t ** 2 for t in (i / steps for i in range(steps + 1))]


def leaf(points, faces, place, way, normal, long, wide):
    across = way.cross(normal).normalized() * wide / 2
    first = len(points)
    points += [place, place + way * long * 0.45 + across, place + way * long, place + way * long * 0.45 - across]
    faces.append([first, first + 1, first + 2, first + 3])


def crown(rng, tree):
    wood, leaves = ([], []), ([], [])
    (rx, rz), middle = tree['radius'], tree['middle']
    centres = []
    while len(centres) < tree['clumps']:
        p = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1)))
        # most of them near the outside, few underneath
        if not 0.35 < p.length < 0.86 or (p.z < -0.45 and rng.random() < 0.7):
            continue
        q = Vector((p.x * rx, p.y * rx, middle + p.z * rz))
        if any((q - other).length < tree['clump'] * 0.55 for other in centres):
            if rng.random() < 0.8:
                continue
        centres.append(q)
    if tree['trunk']:
        fork = Vector((rng.uniform(-0.02, 0.02), 0, tree['fork']))
        tube(*wood, curve(Vector((0, 0, -0.02)), Vector((0.02, 0, tree['fork'] * 0.5)), fork, 6), (tree['trunk'] * 1.25, tree['trunk'] * 0.85))
        limbs = []
        for k in range(7):  # a few thick branches, and from the nearest of them a thin one to every bunch of leaves
            turn = k * 2.4 + rng.uniform(-0.3, 0.3)
            reach = rng.uniform(0.45, 0.7)
            end = Vector((math.cos(turn) * rx * reach, math.sin(turn) * rx * reach, middle + rz * rng.uniform(0.0, 0.5)))
            path = curve(fork, fork.lerp(end, 0.45) + Vector((0, 0, 0.07)), end, 7)
            tube(*wood, path, (tree['trunk'] * 0.62, tree['trunk'] * 0.2))
            limbs += path[2:]
        for q in centres:
            start = min(limbs, key=lambda p: (p - q).length + max(0, p.z - q.z))
            tube(*wood, curve(start, start.lerp(q, 0.5) + Vector((0, 0, 0.02)), q, 4), (tree['trunk'] * 0.2, tree['trunk'] * 0.05))
    for q in centres:
        size = tree['clump'] * rng.uniform(0.75, 1.3)
        for _ in range(tree['leaves']):
            p = Vector((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 1))).normalized() * size * rng.random() ** 0.4
            p.z *= 0.72
            way = (p.normalized() + Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-0.9, 0.4)))).normalized()
            up = (Vector((0, 0, 1)) + p.normalized() * 0.8 + Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1))) * 0.7).normalized()
            long = tree['leaf'] * rng.uniform(0.7, 1.5)
            leaf(*leaves, q + p, way, up, long, long * 0.62)
    return wood, leaves


def palm(rng):
    wood, leaves = ([], []), ([], [])
    top = Vector((0.03, 0, 0.66))
    tube(*wood, curve(Vector((-0.05, 0, -0.02)), Vector((-0.045, 0, 0.35)), top, 14), (0.019, 0.011))
    for i in range(26):
        turn, rise = i * 2.4 + rng.uniform(-0.2, 0.2), rng.uniform(-0.35, 1.15)
        out = Vector((math.cos(turn), math.sin(turn), 0))
        long = rng.uniform(0.40, 0.48)
        middle = top + out * long * 0.55 * math.cos(rise * 0.7) + Vector((0, 0, long * 0.62 * math.sin(max(rise, -0.2))))
        end = top + out * long * (0.98 - 0.12 * abs(rise)) + Vector((0, 0, long * (0.55 * rise - 0.45)))
        path = curve(top, middle, end, 34)
        tube(*wood, path[::4], (0.004, 0.001))
        for k in range(2, len(path) - 1):
            along = (path[k + 1] - path[k - 1]).normalized()
            side = along.cross(Vector((0, 0, 1))).normalized()
            share = k / len(path)
            size = 0.115 * math.sin(math.pi * (0.14 + 0.8 * share))
            for way in (-1, 1):
                for shift in (0, 0.5):
                    hang = (side * way * 0.85 + along * 0.55 + Vector((0, 0, -0.45 - rng.random() * 0.35))).normalized()
                    leaf(*leaves, path[k] + along * shift * 0.012, hang, along.cross(hang).normalized() + Vector((0, 0, 0.6)), size * rng.uniform(0.85, 1.1), 0.0095)
    for _ in range(7):  # coconuts
        turn = rng.random() * math.tau
        tube(*wood, [top + Vector((math.cos(turn) * 0.03, math.sin(turn) * 0.03, -0.012 - k * 0.012)) for k in range(3)], (0.013, 0.012))
    return wood, leaves


scene = bpy.context.scene
for old in list(scene.objects):
    bpy.data.objects.remove(old)
scene.render.engine = 'CYCLES'
scene.cycles.samples, scene.cycles.device, scene.cycles.use_denoising, scene.cycles.max_bounces = SAMPLES, 'CPU', False, 4
scene.cycles.use_adaptive_sampling = True
scene.render.film_transparent = True
scene.render.resolution_x = scene.render.resolution_y = SIZE
scene.render.image_settings.file_format, scene.render.image_settings.color_mode = 'PNG', 'RGBA'
scene.view_settings.view_transform = 'Raw'
scene.render.threads_mode, scene.render.threads = 'FIXED', 3

camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
camera.data.type, camera.data.ortho_scale = 'ORTHO', 1.0
camera.location, camera.rotation_euler = (0, -5, 0.5), (math.pi / 2, 0, 0)
scene.collection.objects.link(camera)
scene.camera = camera
for colour, way in (((1, 0, 0), (1, 0.15, -0.55)), ((0, 1, 0), (-1, 0.15, -0.55)), ((0, 0, 1), (0, 0.75, -0.8))):
    lamp = bpy.data.objects.new('lamp', bpy.data.lights.new('lamp', 'SUN'))
    lamp.data.color, lamp.data.energy, lamp.data.angle = colour, 3.6, 0.25
    lamp.rotation_euler = Vector(way).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(lamp)
scene.world = bpy.data.worlds.new('world')
scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1)
scene.world.node_tree.nodes['Background'].inputs[1].default_value = 0.16
bark, green = material('bark', (0.45,) * 3, 0), material('leaf', (0.8,) * 3, 0.3)

for number, tree in enumerate(TREES):
    if WANTED and str(number) not in WANTED:
        continue
    rng = random.Random(40 + number)
    things = []
    for (points, faces), look in zip(palm(rng) if tree['name'] == 'palm' else crown(rng, tree), (bark, green)):
        if not points:
            continue
        mesh = bpy.data.meshes.new('part')
        mesh.from_pydata([(p.x / tree['width'], p.y / tree['width'], p.z) for p in points], [], faces)
        mesh.materials.append(look)
        thing = bpy.data.objects.new('part', mesh)
        scene.collection.objects.link(thing)
        things.append(thing)
    scene.render.filepath = f'{OUT}/{number}.png'
    bpy.ops.render.render(write_still=True)
    for thing in things:
        bpy.data.objects.remove(thing)
    print('TREE', number, tree['name'], flush=True)
