"""Yakın sahnenin dolaylı ışığını Cycles ile üç ayrı kanala pişirir; doğrudan ışıklar çalışırken gölge haritasından gelir.
Kırmızı: göğe açıklık (düz beyaz gök). Yeşil: fener, mangal ve şamdanların sekmeleri. Mavi: gündüz güneşinin sekmeleri. Günün saatine göre src/three/hill.ts karıştırır.
blender -b --factory-startup -P tools/bake-hill.py -- <örnek sayısı>"""
import math, os, sys
import bpy, numpy as np
N = int(sys.argv[-1]); A = "art/raw/bake/"; G = -13.0; SUN = (-.813, .574, .100); SUN_E = 7; LAMP = (0, 20, 0)  # sky.ts, stage.ts ve hill.ts ile aynı
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; S.render.engine = "CYCLES"; S.cycles.samples = N; S.cycles.max_bounces = 6; S.cycles.diffuse_bounces = 5; S.cycles.use_denoising = False
try:
    P = bpy.context.preferences.addons["cycles"].preferences; P.compute_device_type = "METAL"; P.get_devices(); [setattr(d, "use", True) for d in P.devices]; S.cycles.device = "GPU"
except Exception as e: print("GPU yok", e)
w = bpy.data.worlds.new("w"); S.world = w; w.use_nodes = True; bg = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND"); bg.inputs[0].default_value = (1, 1, 1, 1)
sun = bpy.data.lights.new("s", "SUN"); so = bpy.data.objects.new("s", sun); S.collection.objects.link(so)
from mathutils import Matrix, Vector
so.rotation_euler = Vector((SUN[0], -SUN[2], SUN[1])).to_track_quat("Z", "Y").to_euler()
lamps = []
def lamp(x, y, z, cd, size):  # cd: sahnedeki ışık şiddeti (kandela); Blender'da güç = 4π·cd
    l = bpy.data.lights.new("p", "POINT"); l.shadow_soft_size = size; o = bpy.data.objects.new("p", l); o.location = (x, -z, y); S.collection.objects.link(o); lamps.append((l, 4 * math.pi * cd))
lamp(*LAMP, 1750, 1.2); lamp(-20, G + 14, 38, 1100, 2.5); lamp(-20, G + 14, -38, 1100, 2.5); lamp(11.3, 5, -6.2, 46, .5); lamp(-11.3, 5, 6.2, 46, .5)
def mat(rgb, name="m"):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"); b.inputs["Base Color"].default_value = (*rgb, 1); b.inputs["Roughness"].default_value = .95; return m
def box(sx, sy, sz, x, y, z, m):  # sahne eksenleri: y yukarı
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, -z, y)); o = bpy.context.object; o.scale = (sx, sz, sy); o.data.materials.append(m); return o
wood = mat((.12, .08, .055)); box(30, .9, 21, 0, -.95, 0, wood); box(16, .6, 14.5, 0, -.2, 0, mat((.2, .14, .1)))
for x in (-13, 13):
    for z in (-8.6, 8.6): box(1.8, 11.6, 1.8, x, -7.2, z, wood)
R = 70; n = 141; v = []; F = []
bump = lambda x, z: .25 * math.sin(x * .21 + 1.3) * math.sin(z * .17 + .4) + .12 * math.sin(x * .53 + z * .41)
for j in range(n):
    for i in range(n): x, z = -R + 2 * R * i / (n - 1), -R + 2 * R * j / (n - 1); v.append((x, -z, G + bump(x, z)))
for j in range(n - 1):
    for i in range(n - 1): a = j * n + i; F.append((a, a + n, a + n + 1, a + 1))
me = bpy.data.meshes.new("g"); me.from_pydata(v, [], F); uv = me.uv_layers.new(name="u")
for l in me.loops: c = me.vertices[l.vertex_index].co; uv.data[l.index].uv = ((c.x + R) / (2 * R), (c.y + R) / (2 * R))
ground = bpy.data.objects.new("g", me); S.collection.objects.link(ground); me.materials.append(mat((.36, .26, .165)))
bpy.ops.mesh.primitive_plane_add(size=6000, location=(0, 0, G - 2)); bpy.context.object.data.materials.append(mat((.34, .24, .15)))
def glb(name, x, z, turn, scale=(1, 1, 1)):
    old = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=A + name + ".glb"); obs = [o for o in bpy.data.objects if o not in old]; out = None
    for o in obs:
        if o.parent is None: o.matrix_world = Matrix.Translation((x, -z, G + .1)) @ Matrix.Rotation(turn, 4, "Z") @ Matrix.Diagonal((*scale, 1)) @ o.matrix_world
        if o.type == "MESH": out = o
    return out
import addon_utils; addon_utils.enable("io_scene_gltf2")
timur = glb("timur", 0, 16, math.pi / 2); bayezid = glb("bayezid", 0, -16, -math.pi / 2); glb("brazier", -20, 38, 0); glb("brazier", -20, -38, 0); glb("canopy", 0, 0, 0, (1.3, 1.62, 1.1))
def bake(o, size, path, scale):
    im = [bpy.data.images.new(f"{o.name}{k}", size, size, float_buffer=True) for k in range(3)]; total = np.zeros((size, size, 3), np.float32)
    bpy.ops.object.select_all(action="DESELECT"); o.select_set(True); bpy.context.view_layer.objects.active = o
    for k, passes in enumerate([{"DIRECT", "INDIRECT"}, {"INDIRECT"}, {"INDIRECT"}]):
        bg.inputs[1].default_value = float(k == 0); sun.energy = SUN_E if k == 2 else 0
        for l, power in lamps: l.energy = power if k == 1 else 0
        for m in o.data.materials: t = m.node_tree.nodes.new("ShaderNodeTexImage"); t.image = im[k]; m.node_tree.nodes.active = t
        bpy.ops.object.bake(type="DIFFUSE", pass_filter=passes, margin=12, use_clear=True); a = np.empty(size * size * 4, np.float32); im[k].pixels.foreach_get(a); total[..., k] = a.reshape(size, size, 4)[..., :3] @ np.array([.3, .59, .11], np.float32)
    # Hafif gürültü giderme: 3×3 ağırlıklı ortalama yeter, ışık düşük frekanslıdır.
    g = sum(np.roll(total, (y, x), (0, 1)) * wy * wx for y, wy in ((-1, .25), (0, .5), (1, .25)) for x, wx in ((-1, .25), (0, .5), (1, .25)))
    print("IŞIK", path, "ort", g.mean((0, 1)), "%99", np.percentile(g, 99)); s = np.clip(g / scale, 0, 1); s = np.where(s <= .0031308, s * 12.92, 1.055 * s ** (1 / 2.4) - .055)
    from_ = np.dstack([s, np.ones(s.shape[:2])]).astype(np.float32); f = bpy.data.images.new("o", size, size); f.colorspace_settings.name = "Non-Color"; f.pixels.foreach_set(from_.ravel()); f.filepath_raw = os.path.abspath(path); f.file_format = "PNG"; f.save()
bake(ground, 768, "art/raw/light-ground.png", 1); bake(timur, 1024, "art/raw/light-timur.png", 1); bake(bayezid, 1024, "art/raw/light-bayezid.png", 1)
