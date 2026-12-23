"""blender -b --factory-startup -P tools/forge.py
Build editable assemblies and export indexed meshes with baked contact shading.
Blender +Y points down the barrel, Z is up. Runtime coordinates are X,Z,-Y.
"""

import os
import random
import struct
from math import cos, pi, sin

import bmesh
import bpy
from mathutils import Euler, Vector
from mathutils.bvhtree import BVHTree

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
black, rubber, steel, edge, silver = "111721", "242931", "465360", "758294", "b8bfc0"
paint, orange, red, white = "d7d5c5", "f58221", "aa2525", "ecf4ee"
cyan, fire, hot, gold = "+5aefff", "+ff2010", "+fff0b8", "+ff940d"
materials = {}


def assembly(name):
    global group
    group = bpy.data.collections.new(name)
    scene.collection.children.link(group)


def part(bm, name, pos, mat, bevel=0, rot=(0, 0, 0)):
    if bevel:
        bmesh.ops.bevel(
            bm,
            geom=list(bm.edges),
            offset=bevel,
            segments=2,
            affect="EDGES",
            clamp_overlap=True,
        )
    bm.normal_update()
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    group.objects.link(obj)
    obj.location = pos
    obj.rotation_euler = rot
    if mat not in materials:
        m = bpy.data.materials.new(mat)
        m.diffuse_color = [pow(c / 255, 2.2) for c in bytes.fromhex(mat.strip("+"))] + [
            1
        ]
        materials[mat] = m
    mesh.materials.append(materials[mat])


def box(p, d, m, b=0.018, r=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = Vector([x * y for x, y in zip(v.co, d)])
    part(bm, "Plate", p, m, min(b, min(d) * 0.35), r)


def tube(p, rad, length, m, axis=1, n=16, b=0.012, end=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=n,
        radius1=rad,
        radius2=rad if end is None else end,
        depth=length,
    )
    part(
        bm,
        "Shaft",
        p,
        m,
        min(length * 0.24, b),
        [(0, pi / 2, 0), (-pi / 2, 0, 0), (0, 0, 0)][axis],
    )


def beam(a, b, rad, m, end=None, segments=10):
    v = Vector(b) - Vector(a)
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segments,
        radius1=rad,
        radius2=end or rad,
        depth=v.length,
    )
    part(
        bm,
        "Strut",
        (Vector(a) + Vector(b)) * 0.5,
        m,
        0.009,
        v.to_track_quat("Z", "Y").to_euler(),
    )


def ball(p, d, m):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=8, radius=1)
    for v in bm.verts:
        v.co = Vector([x * y for x, y in zip(v.co, d)])
    part(bm, "Joint", p, m)


def bolt(x, y, z, side):
    tube((x, y, z), 0.046, 0.024, edge, 0, 8, 0.004)
    tube((x + side * 0.013, y, z), 0.025, 0.005, black, 0, 6, 0)


def gun(kind):
    plasma = kind == "arc"
    short = kind == "sidearm"
    accent = cyan if plasma else orange
    coat = "527d86" if plasma else paint if short else "87919a"
    length = 2.8 if short else 4.7
    box((0, 1.26, -0.24), (0.79, 2.72, 0.64), black, 0.11)
    box((0, 0.67, -0.02), (0.9, 1.58, 0.8), steel, 0.115)
    box((0, 1.72, 0.09), (0.82, 1.38, 0.6), rubber, 0.085)
    box((0, 0.58, -0.76), (0.46, 0.66, 1.12), rubber, 0.07, (-0.24, 0, 0))
    box((0, -0.07, -0.31), (0.98, 0.32, 0.84), rubber, 0.09)
    box((0, -0.24, -0.28), (0.81, 0.1, 0.63), steel, 0.06)
    box((0, -0.305, -0.23), (0.654, 0.045, 0.44), black, 0.034)
    box((0, -0.335, -0.41), (0.51, 0.01, 0.015), cyan, 0)
    for x in [-0.34, 0.34]:
        for z in [0.015, -0.52]:
            tube((x, -0.304, z), 0.03, 0.024, silver, 1, 8, 0.002)
    for i in range(5):
        box((0, 0.12 + i * 0.16, 0.407), (0.72, 0.094, 0.086), black, 0.013)
    box((0, 1.1, 0.43), (0.8, 0.59, 0.15), black, 0.032)
    box((0, 1, 0.52), (0.61, 0.22, 0.07), steel)
    # Reflex sight with a clear optical path
    for s in [-1, 1]:
        box(
            (s * 0.32, 1.18, 0.685),
            (0.096, 0.32, 0.43),
            rubber,
            0.025,
            (0, -s * 0.17, 0),
        )
        box((s * 0.323, 1.009, 0.647), (0.045, 0.014, 0.103), cyan, 0.006)
        tube((s * 0.41, 1.18, 0.48), 0.111, 0.11, edge, 0, 12)
        tube((s * 0.47, 1.18, 0.48), 0.081, 0.028, black, 0, 10)
        box((s * 0.441, 0.67, 0.041), (0.079, 1.48, 0.425), coat, 0.032)
        box((s * 0.489, 0.5, 0.03), (0.02, 0.59, 0.165), black, 0.009)
        for i in range(3):
            box(
                (s * 0.502, 0.32 + i * 0.145, 0.03),
                (0.009, 0.061, 0.107),
                accent,
                0.001,
                (-0.35, 0, 0),
            )
        for y in [0.06, 1.25]:
            bolt(s * 0.49, y, 0.035, s)
        box((s * 0.414, 1.82, 0.025), (0.066, 0.98, 0.48), coat, 0.03)
        for i in range(5):
            box(
                (s * 0.455, 1.54 + i * 0.14, 0.094),
                (0.021, 0.071, 0.27),
                black,
                0.007,
                (-0.31, 0, 0),
            )
        tube((s * 0.427, 1.52, -0.278), 0.078, 1.83, edge)
        box((s * 0.416, 1.78, -0.483), (0.084, 1.06, 0.187), rubber)
        box((s * 0.404, 1.365, 0.008), (0.133, 0.124, 0.57), accent)
    box((0, 1.18, 0.89), (0.64, 0.32, 0.104), rubber, 0.04)
    box((0, 1.173, 0.944), (0.37, 0.24, 0.014), edge, 0.005)
    tube((0, (length + 2) / 2, 0), 0.24, length - 2.0, black)
    if not short:
        tube((0, 3.06, 0), 0.41, 1.72, cyan if plasma else steel, 1, 12)
        for i in range(9):
            tube(
                (0, 2.29 + i * 0.184, 0),
                0.438,
                0.107,
                rubber if i % 4 else accent,
                1,
                12,
            )
        box((0, 2.87, 0.4), (0.48, 1.92, 0.125), black)
        for i in range(14):
            box((0, 1.65 + i * 0.155, 0.468), (0.46, 0.09, 0.059), steel, 0.008)
        for s in [-1, 1]:
            box((s * 0.381, 3.2, 0.062), (0.144, 1.31, 0.398), coat, 0.055)
            box((s * 0.455, 3.22, 0.111), (0.015, 1.01, 0.088), black, 0.005)
            box((s * 0.468, 3.24, 0.111), (0.012, 0.87, 0.035), accent, 0.003)
        box((0, 3.85, 0.457), (0.14, 0.14, 0.28), rubber)
        box((0, 3.77, 0.535), (0.045, 0.026, 0.073), gold)
        # Articulated support glove around the fore-end
        beam((-1.68, -0.45, -2), (-0.51, 2.27, -0.65), 0.49, "29333a", 0.29)
        beam((-0.81, 1.57, -1.01), (-0.62, 2.03, -0.785), 0.411, rubber, 0.39)
        beam((-0.631, 1.978, -0.828), (-0.59, 2.077, -0.765), 0.412, accent)
        ball((-0.38, 2.48, -0.465), (0.392, 0.55, 0.45), black)
        for i in range(4):
            y = 2.29 + i * 0.207
            beam((-0.43, y, -0.46), (-0.14, y, -0.54), 0.117, rubber)
            beam((-0.14, y, -0.54), (0.16, y, -0.385), 0.11, rubber)
            ball((-0.515, y, -0.42), (0.164, 0.116, 0.158), steel)
        beam((-0.66, 2.17, -0.37), (-0.624, 2.53, 0.028), 0.157, rubber, 0.137)
        beam((-0.624, 2.53, 0.028), (-0.49, 2.81, 0.067), 0.14, rubber, 0.116)
        box((-0.737, 2.406, -0.14), (0.062, 0.233, 0.188), steel, 0.026, (0.74, 0, 0))
    if plasma:
        # Parallel magnetic rails, capacitors and coolant shrouds
        for s in [-1, 1]:
            tube((s * 0.476, 3.74, 0.169), 0.143, 2.43, black)
            tube((s * 0.476, 3.74, 0.169), 0.118, 2.57, cyan)
            for j in range(5):
                y = 2.62 + j * 0.32
                box(
                    (s * 0.49, y, 0.171),
                    (0.27, 0.207, 0.64),
                    steel,
                    0.049,
                    (0, s * 0.21, 0),
                )
                box((s * 0.52, y, 0.49), (0.17, 0.12, 0.045), cyan, 0.008)
            box((s * 0.45, 4.58, 0.136), (0.349, 1.083, 0.716), coat, 0.072)
            box((s * 0.462, 4.54, 0.488), (0.111, 0.846, 0.029), cyan, 0.012)
            box((s * 0.466, 4.92, 0.113), (0.403, 0.14, 0.813), rubber, 0.04)
            for j in range(3):
                box(
                    (s * 0.481, 0.39 + j * 0.288, 0.247),
                    (0.14, 0.108, 0.359),
                    black,
                    0.021,
                )
                box(
                    (s * 0.491, 0.39 + j * 0.288, 0.43),
                    (0.084, 0.083, 0.016),
                    cyan,
                    0.004,
                )
        for i in range(5):
            tube((0, 4.16 + i * 0.174, 0), 0.366, 0.083, cyan, 1, 12)
    tube((0, length - 0.24, 0), 0.293, 0.473, rubber, 1, 12)
    for i in range(3):
        tube(
            (0, length - 0.407 + i * 0.16, 0),
            0.306,
            0.051,
            accent if i == 0 else edge,
            1,
            12,
        )
    tube((0, length, 0), 0.18, 0.024, black)
    ball((0.275, 0.477, -0.866), (0.441, 0.61, 0.51), rubber)
    beam((0.31, 0.36, -0.94), (0.819, -1.14, -1.67), 0.39, black, 0.53)


def hunter(heavy):
    armor = "bf3a1d" if heavy else "b4bdc4"
    ball((0, 0.025, 0), (0.56, 0.488, 0.54), black)
    # Layered armored iris and recessed optics
    for i, (r, m) in enumerate(
        [
            (0.467, steel),
            (0.403, black),
            (0.347, red),
            (0.33, rubber),
            (0.285, edge),
            (0.23, black),
            (0.182, fire),
            (0.115, hot),
        ]
    ):
        tube((0, -0.274 - 0.041 * i, 0), r, 0.104, m, 1, 24)
    for i in range(12):
        a = i * pi / 6
        box(
            (0.374 * cos(a), -0.391, 0.374 * sin(a)),
            (0.112, 0.081, 0.058),
            fire if i % 3 else black,
            0.01,
            (0, -a, 0),
        )
    for s in [-1, 1]:
        box(
            (s * 0.315, -0.135, 0.391),
            (0.65, 0.72, 0.233),
            armor,
            0.075,
            (-0.19, -s * 0.263, 0),
        )
        box(
            (s * 0.415, -0.516, 0.333),
            (0.264, 0.032, 0.049),
            fire,
            0.008,
            (0, -s * 0.263, 0),
        )
        box(
            (s * 0.495, -0.081, -0.142),
            (0.242, 0.81, 0.486),
            steel,
            0.06,
            (0.32, -s * 0.26, 0),
        )
        box(
            (s * 0.33, -0.245, -0.39),
            (0.28, 0.61, 0.217),
            armor,
            0.044,
            (0.29, -s * 0.53, 0),
        )
        beam((s * 0.383, 0, 0.13), (s * 0.955, 0, 0.27), 0.138, black)
        tube((s * 0.779, 0, 0.253), 0.213, 0.294, edge, 0)
        # Splayed blade wings
        for i in range(3):
            a = (s * (0.735 + 0.161 * i), 0.072 * i, 0.306 - i * 0.191)
            b = (s * (1.57 - 0.112 * i), 0.49, 0.99 - i * 0.376)
            beam(a, b, 0.23 - i * 0.028, armor if i != 1 else steel, 0.025, 5)
            beam(
                (a[0], a[1] - 0.121, a[2]),
                (b[0] * 0.935, b[1] - 0.109, b[2] - 0.067),
                0.062,
                black,
                0.01,
                5,
            )
        tube((s * 0.805, 0.04, -0.101), 0.241, 0.755, black, 2, 12)
        tube((s * 0.805, 0.04, -0.218), 0.268, 0.351, armor, 2, 10)
        tube((s * 0.805, 0.04, -0.44), 0.213, 0.099, fire, 2)
        tube((s * 0.805, 0.04, -0.528), 0.21, 0.096, steel, 2, 12, 0.01, 0.24)
        beam(
            (s * 0.86, -0.186, 0.048), (s * 1.046, -0.362, -0.479), 0.112, steel, 0.088
        )
        beam(
            (s * 1.046, -0.362, -0.479),
            (s * 0.763, -0.65, -0.889),
            0.123,
            armor,
            0.006,
            5,
        )
        if heavy:
            tube((s * 0.965, -0.323, 0.203), 0.252, 0.903, steel)
            tube((s * 0.965, -0.796, 0.203), 0.199, 0.073, black)
            tube((s * 0.965, -0.84, 0.203), 0.122, 0.032, fire)
            box((s * 0.963, 0.029, 0.678), (0.52, 0.824, 0.323), armor, 0.08)
            for i in range(3):
                box((s * (0.8 + i * 0.16), -0.393, 0.675), (0.075, 0.033, 0.173), black)
    tube((0, 0.06, -0.54), 0.17, 0.19, steel, 2)
    tube((0, 0.06, -0.638), 0.151, 0.05, fire, 2)


def crate():
    box((0, 0, 0), (1.93, 1.93, 1.91), "485456", 0.113)
    for s in [-1, 1]:
        for t in [-1, 1]:
            box((s * 0.898, t * 0.898, 0), (0.226, 0.226, 2), steel, 0.038)
            for u in [-1, 1]:
                box(
                    (s * 0.862, t * 0.862, u * 0.83),
                    (0.317, 0.317, 0.354),
                    black,
                    0.041,
                )
        for i in range(2):

            def panel(x, y, z, w, d, h, m, b, s=s, i=i):
                p = [x, s * y, z]
                dims = [w, d, h]
                if i:
                    p[:2] = p[1::-1]
                    dims[:2] = dims[1::-1]
                box(p, dims, m, b)

            panel(0, 0.961, 0, 1.58, 0.043, 1.336, rubber, 0.02)
            for j in range(5):
                panel((j - 2) * 0.29, 0.983, 0, 0.246, 0.05, 1.176, "546064", 0.025)
            for t in [-1, 1]:
                panel(0, 0.969, t * 0.786, 1.7, 0.075, 0.168, edge, 0.021)
                panel(t * 0.59, 0.995, 0, 0.165, 0.082, 1.954, "c57226", 0.014)
            panel(0, 1.014, 0, 0.74, 0.056, 0.327, black, 0.023)
            for j in range(3):
                panel((j - 1) * 0.169, 1.045, 0, 0.114, 0.01, 0.059, gold, 0.002)


def supply(health):
    def plate(p, d, mat, b):
        box((p[0], p[2], p[1]), (d[0], d[2], d[1]), mat, b)

    light = "+32ffaf" if health else gold
    plate((0, 0, 0), (0.86, 0.53, 0.52), rubber, 0.074)
    for s in [-1, 1]:
        plate((s * 0.357, 0, 0), (0.133, 0.604, 0.58), steel, 0.032)
        for t in [-1, 1]:
            plate((s * 0.355, 0.133, t * 0.296), (0.087, 0.099, 0.016), light, 0.008)
            plate((s * 0.355, -0.164, t * 0.296), (0.094, 0.082, 0.014), black, 0.009)
            plate((s * 0.426, 0, 0), (0.026, 0.06, 0.286), light, 0.007)
        plate((0, 0, s * 0.26), (0.498, 0.447, 0.037), black, 0.018)
        if health:
            plate((0, 0, s * 0.286), (0.32, 0.09, 0.019), light, 0.004)
            plate((0, 0, s * 0.286), (0.09, 0.32, 0.019), light, 0.004)
        else:
            for j in [-1, 0, 1]:
                plate((j * 0.119, 0, s * 0.286), (0.068, 0.259, 0.018), light, 0.005)
        plate((s * 0.143, 0.302, 0), (0.047, 0.094, 0.069), edge, 0.014)
    plate((0, 0.351, 0), (0.334, 0.045, 0.071), steel, 0.012)


def export():
    verts, faces, colors = [], [], []
    for obj in group.objects:
        mesh = obj.data
        mesh.calc_loop_triangles()
        start = len(verts)
        verts.extend(
            [
                Euler(obj.rotation_euler).to_matrix() @ v.co + obj.location
                for v in mesh.vertices
            ]
        )
        mat = obj.data.materials[0].name
        col = bytes.fromhex(mat.strip("+"))
        colors.extend([(col, mat.startswith("+"))] * len(mesh.vertices))
        faces.extend(
            tuple(start + i for i in tri.vertices) for tri in mesh.loop_triangles
        )
    tree = BVHTree.FromPolygons(verts, faces, all_triangles=True)
    random.seed(21)
    samples = [
        Vector(
            (random.uniform(-1, 1), random.uniform(-1, 1), random.uniform(-1, 1))
        ).normalized()
        for i in range(32)
    ]
    ao = {}
    indices, packed, lookup = [], bytearray(), {}
    for face in faces:
        a, b, c = [verts[i] for i in face]
        n = (b - a).cross(c - a).normalized()
        normal = tuple(round(k * 127) for k in (n.x, n.z, -n.y))
        for i in face:
            key = i, normal
            if key not in lookup:
                lookup[key] = len(lookup)
                p = verts[i]
                color, lit = colors[i]
                if key not in ao:
                    origin = p + 0.003 * n
                    rays = [v for v in samples if v.dot(n) > 0.04]
                    ao[key] = round(
                        254
                        * (
                            1
                            - 0.81
                            * sum(
                                tree.ray_cast(origin, v, 0.46)[0] is not None
                                for v in rays
                            )
                            / max(1, len(rays))
                        )
                    )
                packed.extend(
                    struct.pack(
                        "<3f3bB3sB",
                        p.x,
                        p.z,
                        -p.y,
                        *normal,
                        0,
                        color,
                        255 if lit else ao[key],
                    )
                )
            indices.append(lookup[key])
    assert len(lookup) < 65536
    with open(os.path.join(root, "assets/models", group.name + ".mesh"), "wb") as f:
        f.write(
            struct.pack("<I", len(lookup))
            + packed
            + struct.pack(f"<{len(indices)}H", *indices)
        )
    print(group.name, len(faces), "triangles")
    offset = len(scene.collection.children) * 4
    for obj in group.objects:
        obj.location.x += offset


for name in ["rifle", "arc", "sidearm", "hunter", "siege", "crate", "ammo", "health"]:
    assembly(name)
    if name == "crate":
        crate()
    elif name in ("ammo", "health"):
        supply(name == "health")
    elif name in ("hunter", "siege"):
        hunter(name == "siege")
    else:
        gun(name)
    export()
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(
    filepath=os.path.join(root, "tools/JMR's DOOM.blend"), compress=True
)
