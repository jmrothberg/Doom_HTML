"""Build the editable JMR's DOOM bestiary and export joint-indexed meshes.
Run with blender -b --factory-startup -P tools/beasts.py.
Authoring space uses Y up, +Z toward the player. Joint IDs match beasts.js.
"""

import os
import random
import struct
from math import cos, pi, sin

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
bpy.ops.wm.read_factory_settings(use_empty=True)
materials = {}
bone, ivory, horn, dark, blood = "d6a673", "ffebc1", "4a2933", "1d0d1b", "861a31"
red, skin = "812126", "b73d2c"
eye, venom = "+ffab25", "+8aff38"


def start(name):
    global group
    group = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(group)


def mesh(j, mat, pts, faces):
    data = bpy.data.meshes.new("Sculpt")
    data.from_pydata([(x, -z, y) for x, y, z in pts], [], faces)
    data.update()
    for f in data.polygons:
        f.use_smooth = True
    obj = bpy.data.objects.new(f"Joint {j:02d}", data)
    obj["joint"] = j
    group.objects.link(obj)
    if mat not in materials:
        m = bpy.data.materials.new(mat)
        m.diffuse_color = [(v / 255) ** 2.2 for v in bytes.fromhex(mat.strip("+"))] + [
            1
        ]
        materials[mat] = m
    data.materials.append(materials[mat])


# Cross sections perpendicular to the curved spine. Transport the width
# vector from ring to ring so bent horns and hooked claws don't twist.
def sweep(j, mat, path, n=9, ref=(1, 0, 0)):
    pts, faces = [], []
    centers = [Vector(p[:3]) for p in path]
    u = Vector(ref)
    for k, p in enumerate(path):
        t = (centers[min(k + 1, len(path) - 1)] - centers[max(k - 1, 0)]).normalized()
        if abs(t.dot(u)) > 0.985:
            u = Vector((0, 1, 0)) if abs(t.y) < 0.9 else Vector((0, 0, 1))
        v = t.cross(u).normalized()
        u = v.cross(t).normalized()
        for i in range(n):
            a = 2 * pi * i / n
            pts.append(centers[k] + u * (cos(a) * p[3]) + v * (sin(a) * p[-1]))
            if k:
                a0 = (k - 1) * n + i
                b = (k - 1) * n + (i + 1) % n
                faces.append((a0, b, b + n, a0 + n))
    faces.extend([tuple(reversed(range(n))), tuple(range(len(pts) - n, len(pts)))])
    mesh(j, mat, pts, faces)


def oval(j, mat, x, y, z, w, h, d, tilt=0, n=10):
    path = []
    for i in range(8):
        a = (i / 7 - 0.5) * 3.08
        path.append(
            (
                x - h * sin(a) * sin(tilt),
                y + h * sin(a) * cos(tilt),
                z,
                w * cos(a),
                d * cos(a),
            )
        )
    sweep(j, mat, path, n)


def spike(j, mat, a, b, c, r):
    sweep(j, mat, [(*a, r), (*b, r * 0.62), (*c, 0.003)], 7)


def maw(fly):
    # Hinged lower jaw and independently tracking skull.
    hide = "63405b" if fly else red
    mask = ivory if fly else skin
    sweep(
        2,
        hide,
        [
            (0, 1.70, 0.28, 0.24, 0.23),
            (0, 1.91, 0.31, 0.36, 0.33),
            (0, 2.16, 0.26, 0.34, 0.31),
            (0, 2.30, 0.18, 0.18, 0.20),
            (0, 2.34, 0.14, 0.035),
        ],
        16,
    )
    oval(2, dark, 0, 1.805, 0.493, 0.29, 0.225, 0.122)
    oval(2, mask, 0, 2.105, 0.472, 0.246, 0.224, 0.137)
    sweep(
        2,
        mask,
        [
            (0, 1.866, 0.64, 0.19, 0.089),
            (0, 1.946, 0.62, 0.235, 0.135),
            (0, 2.05, 0.584, 0.115, 0.095),
            (0, 2.27, 0.48, 0.13, 0.05),
        ],
        12,
    )
    sweep(
        3,
        hide,
        [
            (0, 1.803, 0.255, 0.242, 0.099),
            (0, 1.624, 0.492, 0.286, 0.108),
            (0, 1.592, 0.685, 0.199, 0.069),
            (0, 1.611, 0.772, 0.102, 0.041),
        ],
        12,
    )
    oval(3, blood, 0, 1.68, 0.593, 0.207, 0.052, 0.16)
    # Palate, scalloped gum line and a forked tongue on the jaw hinge.
    oval(2, "4a101c", 0, 1.787, 0.584, 0.229, 0.173, 0.042)
    oval(2, "10060d", 0, 1.768, 0.617, 0.172, 0.105, 0.028)
    oval(2, "b32d38", 0, 1.851, 0.618, 0.03, 0.058, 0.038)
    for s in [-1, 1]:
        sweep(
            3,
            "bf2841",
            [
                (0, 1.683, 0.402, 0.084, 0.047),
                (s * 0.036, 1.739, 0.527, 0.082, 0.045),
                (s * 0.051, 1.708, 0.623, 0.059, 0.037),
                (s * 0.063, 1.715, 0.709, 0.019, 0.009),
            ],
        )
        sweep(
            2,
            blood,
            [
                (s * 0.239, 1.828, 0.56, 0.053),
                (s * 0.265, 1.735, 0.543, 0.042),
                (s * 0.209, 1.578, 0.478, 0.025),
            ],
        )
        for i in range(3):
            spike(
                2,
                mask,
                (s * 0.112, 2.233 + i * 0.04, 0.451 - i * 0.048),
                (s * 0.059, 2.168 + i * 0.039, 0.578 - i * 0.048),
                (s * 0.008, 2.092 + i * 0.036, 0.644 - i * 0.043),
                0.045,
            )
        for k in range(2 if not fly else 1):
            x = s * (0.142 + 0.101 * k)
            y = 2.03 + 0.084 * k
            z = 0.636 - 0.071 * k
            oval(2, dark, x, y, z, 0.119, 0.078, 0.057, -s * 0.44)
            oval(
                2,
                venom if fly else eye,
                x,
                y,
                z + 0.037,
                0.091,
                0.038,
                0.042,
                -s * 0.44,
            )
            oval(2, "+fff8ba", x, y, z + 0.071, 0.032, 0.031, 0.014)
            oval(2, "280412", x, y, z + 0.084, 0.009, 0.037, 0.008)
        sweep(
            2,
            mask,
            [
                (s * 0.026, 2.07, 0.663, 0.055),
                (s * 0.16, 2.139, 0.605, 0.104),
                (s * 0.296, 2.209, 0.482, 0.083),
                (s * 0.41, 2.304, 0.308, 0.006),
            ],
        )
        spike(
            2,
            mask,
            (s * 0.19, 1.915, 0.59),
            (s * 0.339, 1.986, 0.526),
            (s * 0.467, 2.109, 0.318),
            0.081,
        )
        oval(2, dark, s * 0.073, 1.947, 0.741, 0.035, 0.045, 0.012, s * 0.3)
        if fly:
            sweep(
                2,
                bone,
                [
                    (s * 0.198, 2.14, 0.288, 0.147),
                    (s * 0.38, 2.413, 0.124, 0.113),
                    (s * 0.442, 2.597, -0.24, 0.061),
                    (s * 0.38, 2.67, -0.563, 0.002),
                ],
            )
            spike(
                2,
                ivory,
                (s * 0.21, 1.97, 0.413),
                (s * 0.48, 1.844, 0.34),
                (s * 0.61, 1.42, 0.28),
                0.105,
            )
        else:
            sweep(
                2,
                horn,
                [
                    (s * 0.219, 2.137, 0.27, 0.172),
                    (s * 0.431, 2.31, 0.174, 0.132),
                    (s * 0.567, 2.504, 0.127, 0.091),
                    (s * 0.545, 2.687, 0.221, 0.051),
                    (s * 0.44, 2.881, 0.371, 0.003),
                ],
                11,
            )
            spike(
                2,
                bone,
                (s * 0.546, 2.681, 0.221),
                (s * 0.497, 2.797, 0.308),
                (s * 0.44, 2.881, 0.371),
                0.052,
            )
            spike(
                2,
                horn,
                (s * 0.098, 2.189, 0.23),
                (s * 0.163, 2.452, 0.12),
                (s * 0.145, 2.655, 0.193),
                0.104,
            )
        for i in range(5):
            x = s * (0.026 + 0.052 * i)
            z = 0.728 - 0.008 * i * i
            length = [0.098, 0.149, 0.105, 0.251, 0.121][i] + 0.016 * sin(i * 11 + s)
            oval(2, blood, x, 1.897, z, 0.051, 0.036, 0.041)
            oval(3, blood, x, 1.64, z, 0.049, 0.039, 0.037)
            spike(
                2,
                ivory,
                (x, 1.903, z),
                (x * 1.08, 1.852, z + 0.025),
                (x * 0.95, 1.9 - length, z + 0.014),
                0.035,
            )
            spike(
                3,
                ivory,
                (x, 1.638, z),
                (x * 1.13, 1.69, z + 0.02),
                (x * 1.2, 1.729 + 0.041 * cos(i * 5 + s) + 0.119 * (i == 4), z + 0.044),
                0.033,
            )
        spike(
            3,
            mask,
            (s * 0.134, 1.602, 0.648),
            (s * 0.101, 1.516, 0.66),
            (s * 0.071, 1.363, 0.686),
            0.063,
        )


def riftmaw():
    start("riftmaw")
    oval(0, red, 0, 0.922, 0, 0.395, 0.32, 0.306)
    sweep(
        1,
        red,
        [
            (0, 0.88, 0, 0.271, 0.237),
            (0, 1.21, -0.02, 0.334, 0.259),
            (0, 1.65, -0.056, 0.662, 0.401),
            (0, 1.902, -0.09, 0.575, 0.35),
            (0, 2.129, -0.101, 0.205, 0.21),
        ],
        16,
    )
    for i in range(5):
        spike(
            1,
            horn,
            (0, 1.43 + 0.15 * i, -0.279),
            (0, 1.57 + 0.157 * i, -0.57),
            (0, 1.61 + 0.192 * i, -0.731),
            0.108,
        )
    for s in [-1, 1]:
        j = 4 if s < 0 else 10
        oval(1, skin, s * 0.303, 1.693, 0.214, 0.355, 0.214, 0.184, -s * 0.22, 14)
        for i in range(3):
            oval(
                1,
                skin,
                s * (0.113 + 0.024 * i),
                1.078 + 0.164 * i,
                0.205,
                0.136,
                0.103,
                0.106,
                -s * 0.18,
            )
            sweep(
                1,
                bone,
                [
                    (s * (0.32 + 0.116 * i), 1.252 + 0.139 * i, -0.035, 0.057),
                    (s * (0.35 + 0.049 * i), 1.238 + 0.135 * i, 0.201, 0.056),
                    (s * 0.216, 1.113 + 0.164 * i, 0.297, 0.009),
                ],
            )
        for k in range(4):
            # Raised sinews across each pectoral and the outer biceps.
            sweep(
                1,
                "9e3029",
                [
                    (s * 0.035, 1.625 + k * 0.035, 0.337, 0.012),
                    (s * 0.228, 1.578 + k * 0.052, 0.391, 0.017),
                    (s * 0.467, 1.627 + k * 0.039, 0.358, 0.009),
                    (s * 0.608, 1.79, 0.216, 0.004),
                ],
                6,
            )
            sweep(
                j,
                "922a24",
                [
                    (s * (0.619 + 0.046 * k), 1.984, 0.196, 0.016),
                    (s * (0.655 + 0.054 * k), 1.762, 0.333 - 0.011 * k, 0.014),
                    (s * (0.833 + 0.034 * k), 1.613, 0.219, 0.012),
                    (s * 0.973, 1.327, 0.089, 0.007),
                ],
                6,
            )
        # Arms with swept elbow spurs and individually hooked fingers.
        oval(j, skin, s * 0.66, 1.787, -0.015, 0.331, 0.299, 0.35)
        for i in range(3):
            spike(
                j,
                horn,
                (s * (0.55 + 0.13 * i), 1.94, 0.021),
                (s * (0.589 + 0.189 * i), 2.109, -0.026),
                (s * (0.647 + 0.29 * i), 2.365 - 0.105 * i, -0.04),
                0.096,
            )
        sweep(
            j,
            red,
            [
                (s * 0.685, 1.794, 0, 0.204),
                (s * 0.88, 1.453, -0.082, 0.23),
                (s * 0.998, 1.226, -0.152, 0.151),
            ],
        )
        oval(j, skin, s * 0.869, 1.491, 0.048, 0.186, 0.269, 0.186, s * 0.44)
        sweep(
            j + 1,
            red,
            [
                (s * 0.99, 1.299, -0.174, 0.151),
                (s * 1.091, 1.105, 0.008, 0.245),
                (s * 1.053, 0.944, 0.214, 0.172),
                (s * 1.032, 0.836, 0.359, 0.121),
            ],
        )
        spike(
            j + 1,
            horn,
            (s * 1.08, 1.172, -0.071),
            (s * 1.31, 1.302, -0.208),
            (s * 1.43, 1.564, -0.35),
            0.129,
        )
        oval(j + 2, skin, s * 1.026, 0.781, 0.411, 0.197, 0.181, 0.16)
        for i in range(4):
            x = s * (0.889 + 0.097 * i)
            y = 0.723 + 0.045 * abs(i - 1)
            sweep(
                j + 2,
                horn,
                [
                    (x, y, 0.473, 0.069),
                    (x * 1.04, y - 0.122, 0.551, 0.055),
                    (x * 1.026, y - 0.244, 0.568, 0.038),
                    (x * 0.946, y - 0.314, 0.53, 0.004),
                ],
                7,
            )
        spike(
            j + 2,
            bone,
            (s * 0.918, 0.845, 0.48),
            (s * 0.748, 0.778, 0.552),
            (s * 0.738, 0.635, 0.534),
            0.075,
        )
        # Thigh, reverse hock and a splayed, three-toed foot.
        sweep(
            j + 3,
            red,
            [
                (s * 0.21, 0.935, 0, 0.208),
                (s * 0.382, 0.79, 0.046, 0.252),
                (s * 0.493, 0.533, 0.175, 0.143),
            ],
        )
        oval(j + 3, skin, s * 0.406, 0.721, 0.149, 0.162, 0.245, 0.151, s * 0.391)
        oval(j + 3, horn, s * 0.49, 0.544, 0.24, 0.149, 0.158, 0.096)
        sweep(
            j + 4,
            red,
            [
                (s * 0.493, 0.568, 0.18, 0.135),
                (s * 0.481, 0.373, -0.09, 0.165),
                (s * 0.484, 0.274, -0.184, 0.124),
                (s * 0.484, 0.121, -0.029, 0.118),
            ],
        )
        spike(
            j + 4,
            horn,
            (s * 0.483, 0.302, -0.152),
            (s * 0.487, 0.393, -0.343),
            (s * 0.488, 0.482, -0.42),
            0.086,
        )
        oval(j + 5, horn, s * 0.484, 0.123, 0.044, 0.192, 0.124, 0.221)
        for i in [-1, 0, 1]:
            x = s * (0.484 + i * 0.106)
            spike(
                j + 5,
                bone,
                (x, 0.101, 0.157),
                (x + s * i * 0.024, 0.099, 0.284),
                (x + s * i * 0.068, 0.016, 0.418 - 0.059 * abs(i)),
                0.078,
            )
    maw(False)


def hollowwing():
    start("hollowwing")
    sweep(
        1,
        "503651",
        [
            (0, 1.008, -0.18, 0.17),
            (0, 1.337, -0.134, 0.38, 0.321),
            (0, 1.74, 0, 0.563, 0.383),
            (0, 1.989, 0, 0.37, 0.29),
            (0, 2.168, 0.05, 0.13),
        ],
        14,
    )
    oval(1, venom, 0, 1.365, 0.19, 0.156, 0.23, 0.122)
    for s in [-1, 1]:
        j = 4 if s < 0 else 10
        for i in range(4):
            spike(
                1,
                bone,
                (s * (0.304 + 0.054 * i), 1.33 + 0.137 * i, -0.147),
                (s * (0.358 + 0.068 * i), 1.219 + 0.139 * i, 0.201),
                (s * 0.041, 1.127 + 0.12 * i, 0.316 + 0.033 * i),
                0.082,
            )
        # Two articulated wing spans, with scalloped sections of membrane.
        elbow = (s * 1.014, 2.396, -0.241)
        sweep(
            j,
            bone,
            [
                (s * 0.326, 1.722, -0.139, 0.146),
                (s * 0.703, 2.192, -0.149, 0.104),
                (*elbow, 0.087),
            ],
        )
        spike(
            j,
            ivory,
            elbow,
            (s * 1.065, 2.673, -0.291),
            (s * 1.236, 2.844, -0.258),
            0.086,
        )
        ends = [
            (s * 0.346, 1.204, -0.315),
            (s * 0.92, 0.87, -0.613),
            (s * 1.479, 1.199, -0.702),
            (s * 1.952, 1.633, -0.609),
            (s * 2.335, 2.123, -0.437),
        ]
        for k, e in enumerate(ends):
            idx = j if k < 2 else j + 1
            mid = Vector(elbow).lerp(Vector(e), 0.45) + Vector((0, 0.17, -0.096))
            spike(
                idx,
                ivory if k == 4 else bone,
                elbow,
                mid,
                e,
                0.075 if k == 4 else 0.053,
            )
            if k == 0:
                continue
            pts, faces = [], []
            for r in range(7):
                t = 0.01 + 0.99 * r / 6
                for i in range(7):
                    f = i / 6
                    p = Vector(elbow).lerp(Vector(ends[k - 1]).lerp(Vector(e), f), t)
                    p.y += 0.159 * sin(pi * t) + 0.294 * sin(pi * f) * t**3
                    p.z -= 0.104 * sin(pi * t) + 0.103 * sin(pi * f) * t
                    pts.append(p)
                    if r and i:
                        a = r * 7 + i
                        faces.append((a, a - 1, a - 8, a - 7)[::s])
            mesh(idx, "864467" if k % 2 else "76355a", pts, faces)
        sweep(
            j + 3,
            "633750",
            [
                (s * 0.251, 1.446, 0.008, 0.114),
                (s * 0.429, 1.161, 0.155, 0.137),
                (s * 0.59, 1.093, 0.437, 0.069),
            ],
        )
        for i in range(3):
            x = s * (0.514 + i * 0.076)
            spike(
                j + 4,
                ivory,
                (x, 1.131, 0.357),
                (x * 1.167, 0.989, 0.583),
                (x * 0.91, 0.874, 0.723),
                0.061,
            )
        for i in range(2):
            sweep(
                j + 5,
                "814061",
                [
                    (s * 0.142, 1.21, -0.089, 0.117),
                    (s * (0.17 + 0.12 * i), 0.78, -0.218, 0.08),
                    (s * (0.134 + 0.24 * i), 0.496, -0.432, 0.047),
                    (s * (0.269 + 0.25 * i), 0.193, -0.505, 0.007),
                ],
            )
    maw(True)


def export():
    verts, normals, colors, joints, faces = [], [], [], [], []
    for obj in group.objects:
        m = obj.data
        m.calc_loop_triangles()
        base = len(verts)
        faces.extend(tuple(base + i for i in t.vertices) for t in m.loop_triangles)
        for v in m.vertices:
            verts.append(v.co.copy())
            normals.append(v.normal.copy())
            colors.append(m.materials[0].name)
            joints.append(obj["joint"])
    tree = BVHTree.FromPolygons(verts, faces, all_triangles=True)
    rng = random.Random(12)
    rays = [
        Vector([rng.uniform(-1, 1) for _ in range(3)]).normalized() for _ in range(32)
    ]
    assert len(verts) < 65536
    with open(os.path.join(root, "assets/models", group.name + ".mesh"), "wb") as f:
        f.write(struct.pack("<I", len(verts)))
        for p, n, c, j in zip(verts, normals, colors, joints):
            rays_out = [r for r in rays if r.dot(n) > 0.12]
            hits = sum(
                tree.ray_cast(p + n * 0.005, r, 0.26)[0] is not None for r in rays_out
            )
            ao = (
                255
                if c.startswith("+")
                else round(253 - 161 * hits / max(1, len(rays_out)))
            )
            f.write(
                struct.pack(
                    "<3f3bB3sB",
                    p.x,
                    p.z,
                    -p.y,
                    *[round(v * 127) for v in (n.x, n.z, -n.y)],
                    j,
                    bytes.fromhex(c.strip("+")),
                    ao,
                )
            )
        f.writelines(struct.pack("<3H", *tri) for tri in faces)
    print(group.name, len(verts), "vertices", len(faces), "triangles")
    for obj in group.objects:
        obj.location.x = 2 if group.name == "hollowwing" else -2


riftmaw()
export()
hollowwing()
export()
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(
    filepath=os.path.join(root, "tools/Bestiary.blend"), compress=True
)
