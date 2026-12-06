"""
3D modeli svih stalaka za karticu, sa karticom "Vaš dizajn ovdje".

  blender.exe --background --python stalci.py -- <proizvod> [preview|final|glb]

proizvod: akrilni-crna-baza | zlatni-akrilni | drveni-polukruzni | drvena-stipaljka | mali-zlatni-prsten
Rezultat u 3d/<proizvod>/: stalak.blend, stalak.glb, poster.webp, render-*.png

Mjere u cm (scene unit scale 0.01). Mjere stalaka su sa slika 3-dimenzije
(Temu oglasi), veličina kartice je print_size iz prodavnice.
"""
import bpy, bmesh, math, os, sys
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
PRODUCT = ARGS[0] if ARGS else "akrilni-crna-baza"
MODE = ARGS[1] if len(ARGS) > 1 else "preview"
OUT = os.path.join(HERE, PRODUCT)
os.makedirs(OUT, exist_ok=True)

FONTS = os.path.join(HERE, "fonts")
F_ITALIC = os.path.join(FONTS, "playfair-italic-500.ttf")
F_BOLDITALIC = os.path.join(FONTS, "playfair-bolditalic.ttf")
F_SANS = r"C:\Windows\Fonts\Montserrat-Medium.otf"
if not os.path.exists(F_SANS):
    F_SANS = r"C:\Windows\Fonts\Montserrat-Regular.otf"

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 0.01
scene.unit_settings.length_unit = 'CENTIMETERS'

PROD = bpy.data.collections.new("Stalak"); scene.collection.children.link(PROD)
STUDIO = bpy.data.collections.new("Studio"); scene.collection.children.link(STUDIO)


# ======================================================================
# pomoćne funkcije
# ======================================================================
def hex2lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def principled(name, color, rough=0.5, **kw):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    for k, v in kw.items():
        b.inputs[k].default_value = v
    return m


def link(obj, coll=PROD):
    coll.objects.link(obj)
    return obj


def mesh_obj(name, bm, mat=None, coll=PROD, smooth=False):
    me = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    o = link(bpy.data.objects.new(name, me), coll)
    if mat:
        o.data.materials.append(mat)
    if smooth:
        for p in o.data.polygons:
            p.use_smooth = True
    return o


def add_bevel(o, width, segments=2):
    b = o.modifiers.new("Bevel", 'BEVEL')
    b.width = width
    b.segments = segments
    b.limit_method = 'ANGLE'
    o.modifiers.new("WN", 'WEIGHTED_NORMAL').keep_sharp = True
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def rounded_rect(w, h, r, seg=10):
    r = min(r, w / 2 - 1e-4, h / 2 - 1e-4)
    pts = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90),
                       (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(seg + 1):
            a = math.radians(a0 + 90 * i / seg)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def circle_pts(r, n=48, cx=0.0, cy=0.0):
    return [(cx + r * math.cos(2 * math.pi * i / n), cy + r * math.sin(2 * math.pi * i / n)) for i in range(n)]


def extrude_polygon(pts, z0, z1):
    """Konveksni poligon u XY izvučen od z0 do z1."""
    bm = bmesh.new()
    bot = [bm.verts.new((x, y, z0)) for x, y in pts]
    top = [bm.verts.new((x, y, z1)) for x, y in pts]
    bm.faces.new(list(reversed(bot)))
    bm.faces.new(top)
    n = len(pts)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((bot[i], bot[j], top[j], top[i]))
    return bm


def ring_strip(outer, inner, z0, z1, closed=True):
    bm = bmesh.new()
    n = len(outer)
    ob = [bm.verts.new((x, y, z0)) for x, y in outer]
    ot = [bm.verts.new((x, y, z1)) for x, y in outer]
    ib = [bm.verts.new((x, y, z0)) for x, y in inner]
    it = [bm.verts.new((x, y, z1)) for x, y in inner]
    for i in (range(n) if closed else range(n - 1)):
        j = (i + 1) % n
        bm.faces.new((ot[i], ot[j], it[j], it[i]))
        bm.faces.new((ib[i], ib[j], ob[j], ob[i]))
        bm.faces.new((ob[i], ob[j], ot[j], ot[i]))
        bm.faces.new((it[i], it[j], ib[j], ib[i]))
    if not closed:
        bm.faces.new((ob[0], ib[0], it[0], ot[0]))
        bm.faces.new((ot[-1], it[-1], ib[-1], ob[-1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def box(name, size, loc, mat, bevel=0.0):
    sx, sy, sz = size
    bm = extrude_polygon([(-sx / 2, -sy / 2), (sx / 2, -sy / 2), (sx / 2, sy / 2), (-sx / 2, sy / 2)], -sz / 2, sz / 2)
    o = mesh_obj(name, bm, mat)
    o.location = loc
    if bevel:
        add_bevel(o, bevel)
    return o


def uv_box(o, scale=0.12):
    """Box projekcija UV-a (za drvo): svaka strana po svojoj ravni."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        for l in f.loops:
            co = l.vert.co
            if ax == 0:
                u, v = co.y, co.z
            elif ax == 1:
                u, v = co.x, co.z
            else:
                u, v = co.x, co.y
            l[uv].uv = (u * scale, v * scale)
    bm.to_mesh(o.data)
    bm.free()


def wire_curve(name, pts, radius, mat, cyclic=False):
    """Žica (zlatna/srebrna) kroz tačke, okrugli presjek."""
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = radius
    cu.bevel_resolution = 4
    cu.use_fill_caps = True
    sp = cu.splines.new('POLY')
    sp.points.add(len(pts) - 1)
    for p, co in zip(sp.points, pts):
        p.co = (*co, 1)
    sp.use_cyclic_u = cyclic
    o = link(bpy.data.objects.new(name, cu))
    o.data.materials.append(mat)
    return o


# ======================================================================
# materijali
# ======================================================================
M = {
    "acryl": principled("Akril_providni", (1, 1, 1), 0.02, **{"Transmission Weight": 1.0, "IOR": 1.49}),
    "black": principled("Akril_crni", hex2lin("#0c0c0d"), 0.12, **{"Coat Weight": 0.6, "Coat Roughness": 0.03}),
    "white": principled("Akril_bijeli_sloj", hex2lin("#e9e9e6"), 0.25),
    "gold": principled("Zlato", hex2lin("#d9b36a"), 0.22, **{"Metallic": 1.0}),
    "steel": principled("Celik", hex2lin("#c9cbcf"), 0.25, **{"Metallic": 1.0}),
    "card": principled("Kartica_papir", hex2lin("#f6f0e2"), 0.75),
    "ink": principled("Tekst_braon", hex2lin("#33271f"), 0.6),
    "goldink": principled("Zlatna_linija", hex2lin("#b89462"), 0.45, **{"Metallic": 0.35}),
    "table": principled("Stolnjak", hex2lin("#e6e1d8"), 0.9),
}


def wood_material(name, dark, light, rings=26, seed=1, contrast=0.6):
    """Drvo kao prava slika (PNG), da radi i u GLB-u na webu."""
    import numpy as np
    rng = np.random.default_rng(seed)
    W = H = 1024
    y = np.linspace(0, 1, H)[:, None]
    x = np.linspace(0, 1, W)[None, :]
    # valovita vlakna duž X
    warp = 0.025 * np.sin(x * 6.0 + rng.uniform(0, 6)) + 0.012 * np.sin(x * 17 + rng.uniform(0, 6))
    lowfreq = np.cumsum(rng.normal(0, 1, H)); lowfreq = (lowfreq - lowfreq.min()) / (np.ptp(lowfreq) + 1e-9)
    t = (y + warp) * rings + lowfreq[:, None] * 3.0
    grain = 0.5 + 0.5 * np.sin(t * 2 * math.pi)
    grain = grain ** 3
    fine = rng.normal(0, 1, (H, 1)) * 0.25 + rng.normal(0, 1, (H, W)) * 0.05
    v = np.clip(contrast * grain + 0.08 + fine * 0.25, 0, 1)
    d, l = np.array(dark), np.array(light)
    rgb = l[None, None, :] * (1 - v[..., None]) + d[None, None, :] * v[..., None]
    rgba = np.concatenate([rgb, np.ones((H, W, 1))], axis=2).astype(np.float32)
    img = bpy.data.images.new(name + "_tex", W, H)
    img.pixels.foreach_set(rgba.ravel())
    path = os.path.join(OUT, name.lower() + ".png")
    img.filepath_raw = path
    img.file_format = 'PNG'
    img.save()
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    nt.links.new(tex.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.55
    return m


# ======================================================================
# kartica "Vaš dizajn ovdje"
# ======================================================================
def make_card(w, h, z0, style, y=0.0, thick=0.03):
    """Kartica u XZ ravni, lice gleda u -Y, donja ivica na z0, centar x=0.
    style 'frame' = puni isprekidani okvir (akrilni stalci)
    style 'box'   = isprekidana zaobljena kutija gore (mali držači)"""
    objs = []
    s = w / 10.0                     # sve je nacrtano za karticu širine 10 cm
    cz = z0 + h / 2
    front = y - thick / 2 - 0.02     # 0,2 mm ispred papira (bez treperenja na webu)

    bm = bmesh.new()
    vs = [bm.verts.new((x, y - thick / 2, z)) for x, z in ((-w / 2, z0), (w / 2, z0), (w / 2, z0 + h), (-w / 2, z0 + h))]
    bm.faces.new(vs)                 # normala -Y (lice prema kameri)
    card = mesh_obj("Kartica", bm, M["card"])
    sol = card.modifiers.new("Solid", 'SOLIDIFY'); sol.thickness = thick   # debljina ide iza lica
    objs.append(card)

    def text(body, font, size, z, mat, spacing=1.0, name=None):
        cu = bpy.data.curves.new(name or body[:12], 'FONT')
        cu.body = body
        cu.font = bpy.data.fonts.load(font, check_existing=True)
        cu.size = size
        cu.align_x = 'CENTER'
        cu.align_y = 'CENTER'
        cu.space_character = spacing
        cu.space_line = 0.92
        o = link(bpy.data.objects.new(name or body[:12], cu))
        o.rotation_euler = (math.radians(90), 0, 0)
        o.location = (0, front, z)
        o.data.materials.append(mat)
        objs.append(o)
        return o

    def flat_faces(name, quads, mat):
        """quads: liste (x, z) tačaka; ravne površine na licu kartice."""
        bm = bmesh.new()
        for q in quads:
            f = bm.faces.new([bm.verts.new((x, front, z)) for x, z in q])
        bm.normal_update()
        for f in bm.faces:
            if f.normal.y > 0:
                f.normal_flip()
        o = mesh_obj(name, bm, mat)
        objs.append(o)
        return o

    def dashes_along(pts, closed, dash, gap, lw):
        """Isprekidana linija duž poligona pts (x, z)."""
        segs = list(zip(pts, pts[1:] + (pts[:1] if closed else [])))
        out, carry = [], 0.0
        period = dash + gap
        for (ax, az), (bx, bz) in segs:
            L = math.hypot(bx - ax, bz - az)
            if L < 1e-6:
                continue
            ux, uz = (bx - ax) / L, (bz - az) / L
            nx, nz = -uz * lw / 2, ux * lw / 2
            s0 = -carry
            while s0 < L:
                a, b = max(s0, 0), min(s0 + dash, L)
                if b > a:
                    p0 = (ax + ux * a, az + uz * a); p1 = (ax + ux * b, az + uz * b)
                    out.append([(p0[0] + nx, p0[1] + nz), (p1[0] + nx, p1[1] + nz),
                                (p1[0] - nx, p1[1] - nz), (p0[0] - nx, p0[1] - nz)])
                s0 += period
            carry = (L + carry) % period
        return out

    def ring2d(outer, inner):
        q = []
        n = len(outer)
        for i in range(n):
            j = (i + 1) % n
            q.append([outer[i], outer[j], inner[j], inner[i]])
        return q

    def camera_icon(cx, cz, iw, detailed):
        t = 0.05 * s
        ih = iw * (0.72 if detailed else 0.62)
        ir = iw * 0.13
        off = lambda pts: [(cx + x, cz + y) for x, y in pts]
        quads = ring2d(off(rounded_rect(iw, ih, ir, 8)), off(rounded_rect(iw - 2 * t, ih - 2 * t, max(ir - t, 0.01), 8)))
        lr = iw * (0.24 if detailed else 0.17)
        quads += ring2d(off(circle_pts(lr, 40)), off(circle_pts(lr - t, 40)))
        if detailed:
            lr2 = lr * 0.68
            quads += ring2d(off(circle_pts(lr2, 40)), off(circle_pts(lr2 - t * 0.8, 40)))
            vw, vh = iw * 0.38, ih * 0.17
            for xa, za, xb, zb in ((-vw / 2, ih / 2 - 0.01, -vw / 2 + t, ih / 2 + vh),
                                   (vw / 2 - t, ih / 2 - 0.01, vw / 2, ih / 2 + vh),
                                   (-vw / 2, ih / 2 + vh - t, vw / 2, ih / 2 + vh)):
                quads.append(off([(xa, za), (xb, za), (xb, zb), (xa, zb)]))
        flat_faces("Ikona", quads, M["goldink"])

    lw = 0.018 * s
    if style == "frame":
        inset = 0.42 * s
        bw, bh = w - 2 * inset, h - 2 * inset
        rect = [(-bw / 2, cz - bh / 2), (bw / 2, cz - bh / 2), (bw / 2, cz + bh / 2), (-bw / 2, cz + bh / 2)]
        flat_faces("Obrub", dashes_along(rect, True, 0.12 * s, 0.09 * s, lw), M["goldink"])
        camera_icon(0, cz + h * 0.27, 1.55 * s, True)
        text("Vaš dizajn\novdje", F_ITALIC, 1.3 * s, cz - h * 0.04, M["ink"], name="Naslov")
        cap_z = (z0 + h * 0.10) if h / w < 1.49 else (cz - h * 0.19)
        text("VAŠA QR KARTICA IZ EDITORA", F_SANS, 0.33 * s, cap_z, M["goldink"], spacing=1.3, name="Podnaslov")
    else:  # box
        inset = 0.62 * s
        bw = w - 2 * inset
        top = z0 + h - inset
        bot = z0 + h * 0.36
        bh = top - bot
        bcz = (top + bot) / 2
        rr = [(x, bcz + y) for x, y in rounded_rect(bw, bh, 0.35 * s, 8)]
        flat_faces("Obrub", dashes_along(rr, True, 0.17 * s, 0.12 * s, lw * 1.25), M["goldink"])
        camera_icon(0, top - bh * 0.21, 1.25 * s, False)
        text("Vaš dizajn\novdje", F_BOLDITALIC, 1.2 * s, bcz - bh * 0.02, M["ink"], name="Naslov")
        text("VAŠA QR KARTICA IZ EDITORA", F_SANS, 0.33 * s, bcz - bh * 0.27, M["goldink"], spacing=1.3, name="Podnaslov")

    # Dizajn i na poleđini: kopija okrenuta 180° oko uspravne ose kartice,
    # pa se sa zadnje strane čita normalno (ne kao u ogledalu).
    turn = Matrix.Translation((0, y, 0)) @ Matrix.Rotation(math.pi, 4, 'Z') @ Matrix.Translation((0, -y, 0))
    bpy.context.view_layer.update()
    for o in [o for o in objs if o is not card]:
        back = o.copy()
        back.data = o.data.copy()
        back.name = o.name + "_poledjina"
        link(back)
        back.matrix_world = turn @ o.matrix_world
        objs.append(back)
    return objs


# ======================================================================
# stalci
# ======================================================================
def acrylic_u_frame(width, z_bot, height, sheet_t, gap, name="Akril_ram"):
    """Dvije akrilne ploče savijene na vrhu (T stalak)."""
    r_in, r_out = gap / 2, gap / 2 + sheet_t
    zt = z_bot + height - r_out
    outer, inner = [(-r_out, z_bot), (-r_out, zt)], [(-r_in, z_bot), (-r_in, zt)]
    ARC = 14
    for i in range(1, ARC):
        a = math.pi - math.pi * i / ARC
        outer.append((r_out * math.cos(a), zt + r_out * math.sin(a)))
        inner.append((r_in * math.cos(a), zt + r_in * math.sin(a)))
    outer += [(r_out, zt), (r_out, z_bot)]
    inner += [(r_in, zt), (r_in, z_bot)]
    bm = ring_strip(outer, inner, -width / 2, width / 2, closed=False)
    for v in bm.verts:
        y, z, x = v.co.x, v.co.y, v.co.z
        v.co = Vector((x, y, z))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = mesh_obj(name, bm, M["acryl"])
    add_bevel(o, 0.03)
    o.visible_shadow = False
    return o


def build_akrilni_crna_baza():
    CARD_W, CARD_H = 10.0, 14.8
    SHEET_T, GAP = 0.20, 0.16
    FRAME_W, FRAME_H, SLOT_D = 10.4, 15.4, 0.55
    BASE_W, BASE_D, BASE_R = 11.3, 4.0, 0.75
    L_BOT, L_MID, L_TOP = 0.42, 0.10, 0.45
    BASE_H = L_BOT + L_MID + L_TOP
    pts = rounded_rect(BASE_W, BASE_D, BASE_R, 12)
    for name, z0, z1, mat in (("Baza_dno", 0, L_BOT, M["black"]), ("Baza_sredina", L_BOT, L_BOT + L_MID, M["white"]),
                              ("Baza_vrh", L_BOT + L_MID, BASE_H, M["black"])):
        o = mesh_obj(name, extrude_polygon(pts, z0, z1), mat)
        add_bevel(o, 0.04 if name != "Baza_sredina" else 0.015, 3)
    slot_w, slot_t = FRAME_W + 0.1, GAP + 2 * SHEET_T + 0.04
    cutter = mesh_obj("Slot_cutter", extrude_polygon(
        [(-slot_w / 2, -slot_t / 2), (slot_w / 2, -slot_t / 2), (slot_w / 2, slot_t / 2), (-slot_w / 2, slot_t / 2)],
        BASE_H - SLOT_D, BASE_H + 1))
    top = bpy.data.objects["Baza_vrh"]
    b = top.modifiers.new("Slot", 'BOOLEAN'); b.object = cutter; b.operation = 'DIFFERENCE'
    top.modifiers.move(len(top.modifiers) - 1, 0)
    cutter.hide_render = cutter.hide_viewport = True
    acrylic_u_frame(FRAME_W, BASE_H - SLOT_D, FRAME_H, SHEET_T, GAP)
    make_card(CARD_W, CARD_H, BASE_H + 0.05, "frame")


def build_zlatni_akrilni():
    # Temu: ukupno 18 cm, prozor 10,2 × 15,2; kartica 10 × 15
    WIN_W, WIN_H = 10.2, 15.2
    BAR = 0.22                     # širina zlatnog profila (gledano sprijeda)
    DEPTH = 0.55                   # debljina okvira (dvije ploče + kartica)
    BASE_H, BASE_D = 2.3, 3.6
    TOTAL_H = 18.0
    fw = WIN_W + 2 * BAR
    f_z0 = BASE_H - 0.1
    f_z1 = TOTAL_H
    fh = f_z1 - f_z0
    g = M["gold"]
    # okvir: 4 profila
    box("Okvir_lijevo", (BAR, DEPTH, fh), (-fw / 2 + BAR / 2, 0, f_z0 + fh / 2), g, 0.03)
    box("Okvir_desno", (BAR, DEPTH, fh), (fw / 2 - BAR / 2, 0, f_z0 + fh / 2), g, 0.03)
    box("Okvir_vrh", (fw, DEPTH, BAR), (0, 0, f_z1 - BAR / 2), g, 0.03)
    box("Okvir_dno", (fw, DEPTH, BAR), (0, 0, f_z0 + BAR / 2), g, 0.03)
    # dvije akrilne ploče
    for i, yy in enumerate((-0.17, 0.17)):
        p = box(f"Akril_{i}", (fw - 0.06, 0.1, fh - 0.06), (0, yy, f_z0 + fh / 2), M["acryl"])
        p.visible_shadow = False
    # baza: trostrana prizma od zlatnih šipki
    r = 0.075
    L = fw
    yf, yb = -BASE_D / 2, BASE_D / 2
    for nm, a, bb in (("Baza_prednja", (-L / 2, yf, r), (L / 2, yf, r)),
                      ("Baza_zadnja", (-L / 2, yb, r), (L / 2, yb, r)),
                      ("Baza_vrh", (-L / 2, 0, BASE_H), (L / 2, 0, BASE_H))):
        wire_curve(nm, [a, bb], r, g)
    for sx in (-L / 2, L / 2):
        wire_curve(f"Baza_kraj_{sx:+.0f}", [(sx, yf, r), (sx, 0, BASE_H), (sx, yb, r)], r, g)
        wire_curve(f"Baza_kraj_dno_{sx:+.0f}", [(sx, yf, r), (sx, yb, r)], r, g)
    # tanka akrilna ploča na dnu prizme
    p = box("Akril_dno", (L - 0.1, BASE_D - 0.1, 0.08), (0, 0, 0.05), M["acryl"])
    p.visible_shadow = False
    make_card(10.0, 15.0, f_z0 + BAR + 0.02, "frame")


def build_drveni_polukruzni():
    # Temu: držač 4 × 2 cm, dubina 1,5 cm; kartica A6
    R, D = 2.0, 1.5
    SLOT_W, SLOT_D = 0.12, 1.05
    walnut = wood_material("Orah", hex2lin("#3f2518"), hex2lin("#875839"), rings=30, seed=3)
    n = 48
    pts = [(R * math.cos(math.pi * i / n), R * math.sin(math.pi * i / n)) for i in range(n + 1)]
    bm = extrude_polygon(pts, -D / 2, D / 2)        # profil u XY, izvučen po Z
    for v in bm.verts:
        x, z, y = v.co.x, v.co.y, v.co.z
        v.co = Vector((x, y, z))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    holder = mesh_obj("Drvo_polukrug", bm, walnut)
    cutter = box("Slot_cutter", (R * 2.2, SLOT_W, SLOT_D * 2), (0, 0, R), None)
    b = holder.modifiers.new("Slot", 'BOOLEAN'); b.object = cutter; b.operation = 'DIFFERENCE'
    cutter.hide_render = cutter.hide_viewport = True
    add_bevel(holder, 0.06, 3)
    uv_box(holder, 0.25)
    make_card(10.5, 14.8, R - SLOT_D + 0.02, "box")


def build_drvena_stipaljka():
    # Temu: visina 11 cm, kocka 2,4 × 2,4 cm; kartica A7
    C = 2.4
    pine = wood_material("Bor", hex2lin("#cfa676"), hex2lin("#efdcbb"), rings=9, seed=7, contrast=0.32)
    cube = box("Kocka", (C, C, C), (0, 0, C / 2), pine, 0.08)
    uv_box(cube, 0.3)
    clip_top, clip_len = 11.0, 2.1
    clip_bot = clip_top - clip_len
    wire_curve("Zica", [(0, 0, C - 0.3), (0, 0, clip_bot + 0.2)], 0.06, M["steel"])
    # štipaljka: dvije sužene čeljusti + opruga
    for i, side in enumerate((-1, 1)):
        bm = bmesh.new()
        prof = [(-0.22, clip_bot + 0.35), (0.22, clip_bot + 0.35), (0.09, clip_top), (-0.09, clip_top)]
        y0, y1 = side * 0.03, side * 0.11
        f = [bm.verts.new((x, y0, z)) for x, z in prof]
        b2 = [bm.verts.new((x, y1, z)) for x, z in prof]
        bm.faces.new(f); bm.faces.new(list(reversed(b2)))
        for k in range(4):
            j = (k + 1) % 4
            bm.faces.new((f[k], f[j], b2[j], b2[k]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        jaw = mesh_obj(f"Celjust_{i}", bm, M["steel"])
        add_bevel(jaw, 0.02)
    spring = [(0.0 + 0.13 * math.cos(t), 0.13 * math.sin(t), clip_bot + 0.1 + 0.25 * t / (2 * math.pi * 3))
              for t in [k * 0.2 for k in range(int(2 * math.pi * 3 / 0.2) + 1)]]
    wire_curve("Opruga", spring, 0.025, M["steel"])
    make_card(7.4, 10.5, clip_top - 0.9, "box")


def build_mali_zlatni_prsten():
    # Temu: visina 5 cm, prsten 2,8 cm, baza 3,1 cm; kartica A7
    r = 0.07
    g = M["gold"]
    # ravna spirala na stolu (3 kruga, vanjski radijus 1,55)
    sp = []
    turns = 3.0
    steps = 360
    for k in range(steps + 1):
        t = k / steps
        a = t * turns * 2 * math.pi
        rad = 0.25 + (1.55 - r - 0.25) * t
        sp.append((rad * math.cos(a), rad * math.sin(a), r))
    # spoj prema sredini i stub gore
    stem_top = 2.25
    pts = list(reversed(sp)) + [(0.0, 0.0, r + 0.05), (0.0, 0.0, stem_top)]
    # dva kruga koja drže karticu (u ravni XZ, malo razmaknuta po Y)
    ro, ri = 1.4, 1.0
    for k in range(1, 73):
        a = -math.pi / 2 + 2 * math.pi * k / 72
        pts.append((ro * math.cos(a), -0.12, stem_top + ro + ro * math.sin(a)))
    for k in range(0, 73):
        a = -math.pi / 2 + 2 * math.pi * k / 72
        pts.append((ri * math.cos(a), -0.12, stem_top + ri + ri * math.sin(a)))
    wire_curve("Zlatna_zica", pts, r, g)
    make_card(7.4, 10.5, stem_top + 0.35, "box")


BUILDERS = {
    "akrilni-crna-baza": build_akrilni_crna_baza,
    "zlatni-akrilni": build_zlatni_akrilni,
    "drveni-polukruzni": build_drveni_polukruzni,
    "drvena-stipaljka": build_drvena_stipaljka,
    "mali-zlatni-prsten": build_mali_zlatni_prsten,
}
BUILDERS[PRODUCT]()


# ======================================================================
# studio, kamere, render
# ======================================================================
def bounds():
    lo, hi = Vector((1e9,) * 3), Vector((-1e9,) * 3)
    dg = bpy.context.evaluated_depsgraph_get()
    for o in PROD.objects:
        if o.hide_render:
            continue
        for c in o.evaluated_get(dg).bound_box:
            w = o.matrix_world @ Vector(c)
            lo = Vector(map(min, lo, w)); hi = Vector(map(max, hi, w))
    return lo, hi


bpy.ops.mesh.primitive_plane_add(size=600, location=(0, 0, 0))
table = bpy.context.object
table.name = "Stol"
for c in table.users_collection:
    c.objects.unlink(table)
STUDIO.objects.link(table)
table.data.materials.append(M["table"])

lo, hi = bounds()
size = max(hi.z, hi.x - lo.x)
k = size / 18.0          # svjetla i kamere prate veličinu stalka


def area(name, loc, rot, sz, energy, color=(1, 0.96, 0.9), shadow=True):
    d = bpy.data.lights.new(name, 'AREA')
    d.use_shadow = shadow
    d.size = sz * k; d.energy = energy * k * k; d.color = color
    o = link(bpy.data.objects.new(name, d), STUDIO)
    o.location = Vector(loc) * k
    o.rotation_euler = [math.radians(a) for a in rot]
    o.visible_camera = False          # svjetlo se ne vidi kao bijeli pravougaonik


area("Key", (-30, -35, 45), (50, 0, -40), 30, 4.0e4)
area("Fill", (40, -30, 20), (70, 0, 50), 40, 1.0e4, (0.92, 0.95, 1), shadow=False)
area("Rim", (5, 40, 40), (-50, 0, 180), 25, 3.0e4, shadow=False)

world = bpy.data.worlds.new("World"); scene.world = world
world.use_nodes = True
nt = world.node_tree
bg = nt.nodes["Background"]
hdri = os.path.join(os.path.dirname(bpy.app.binary_path), f"{bpy.app.version[0]}.{bpy.app.version[1]}",
                    "datafiles", "studiolights", "world", "interior.exr")
if os.path.exists(hdri):
    env = nt.nodes.new("ShaderNodeTexEnvironment"); env.image = bpy.data.images.load(hdri)
    nt.links.new(env.outputs["Color"], bg.inputs["Color"])
    bg.inputs["Strength"].default_value = 0.35
    lp = nt.nodes.new("ShaderNodeLightPath")
    cam_bg = nt.nodes.new("ShaderNodeBackground")
    cam_bg.inputs["Color"].default_value = (*hex2lin("#d8d2c8"), 1)
    # HDRI samo za odsjaje (prozor u HDRI-ju inače baca oštru mrlju na sto),
    # opće svjetlo je ravnomjerna topla boja, kamera vidi pozadinu.
    amb = nt.nodes.new("ShaderNodeBackground")
    amb.inputs["Color"].default_value = (*hex2lin("#d8d2c8"), 1)
    amb.inputs["Strength"].default_value = 0.3
    gl = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(lp.outputs["Is Glossy Ray"], gl.inputs[0])
    nt.links.new(amb.outputs[0], gl.inputs[1])
    nt.links.new(bg.outputs[0], gl.inputs[2])
    mix = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(lp.outputs["Is Camera Ray"], mix.inputs[0])
    nt.links.new(gl.outputs[0], mix.inputs[1])
    nt.links.new(cam_bg.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], nt.nodes["World Output"].inputs["Surface"])

center = Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, hi.z * 0.47))


def camera(name, direction, lens):
    d = bpy.data.cameras.new(name); d.lens = lens
    d.dof.use_dof = True; d.dof.aperture_fstop = 8
    o = link(bpy.data.objects.new(name, d), STUDIO)
    # udaljenost tako da stalak zauzme ~78 % kadra po visini
    fov = 2 * math.atan(36 / (2 * lens))
    dist = (hi.z * 1.0 / 0.78) / (2 * math.tan(fov / 2))
    dirv = Vector(direction).normalized()
    o.location = center - dirv * dist
    o.rotation_euler = dirv.to_track_quat('-Z', 'Y').to_euler()
    d.dof.focus_distance = dist
    return o


cams = {
    "hero": camera("Kamera_hero", (0.45, 0.83, -0.27), 105),
    "front": camera("Kamera_front", (0, 1, -0.13), 100),
    "side": camera("Kamera_side", (-0.78, 0.55, -0.24), 100),
    "back": camera("Kamera_back", (-0.42, -0.85, -0.25), 105),   # poleđina kartice
}

scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = {"preview": 48, "final": 128, "hero": 128, "rest": 128, "back": 64}.get(MODE, 48)
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 16
scene.cycles.transmission_bounces = 16
scene.cycles.glossy_bounces = 8
res = {"preview": 800, "final": 1600, "hero": 1600, "rest": 1600, "back": 800}.get(MODE, 800)
scene.render.resolution_x = scene.render.resolution_y = res
scene.view_settings.view_transform = 'Khronos PBR Neutral'
scene.view_settings.look = 'None'
scene.view_settings.exposure = -0.6

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "stalak.blend"))

if MODE in ("preview", "final", "hero", "rest", "back"):
    which = {"preview": ["hero", "front"], "hero": ["hero"], "rest": ["front", "side"], "back": ["back"], "final": ["hero", "front", "side"]}[MODE]
    for key in which:
        scene.camera = cams[key]
        scene.render.filepath = os.path.join(OUT, f"render-{key}{'-preview' if MODE == 'preview' else ''}.png")
        bpy.ops.render.render(write_still=True)
        print("RENDERED", scene.render.filepath)
    # poster za web (prije nego se 3D učita): hero, 1024 px webp
    if "hero" in which:
        src = os.path.join(OUT, f"render-hero{'-preview' if MODE == 'preview' else ''}.png")
        img = bpy.data.images.load(src)
        img.scale(1024, 1024) if img.size[0] != 1024 else None
        img.file_format = 'WEBP'
        img.filepath_raw = os.path.join(OUT, "poster.webp")
        try:
            img.save(quality=82)
        except TypeError:
            img.save()
        print("POSTER", img.filepath_raw)

# ======================================================================
# GLB za web (metri, tekst pretvoren u mesh, bez studija)
# ======================================================================
bpy.ops.object.select_all(action='DESELECT')
cutters = [o for o in PROD.objects if o.hide_render]
for o in PROD.objects:
    if not o.hide_render:
        o.select_set(True)
bpy.context.view_layer.objects.active = next(o for o in PROD.objects if not o.hide_render)
bpy.ops.object.convert(target='MESH')          # tekst, žice i modifikatori -> mesh
for o in cutters:
    bpy.data.objects.remove(o)
root = bpy.data.objects.new("Stalak", None)
link(root)
for o in PROD.objects:
    if o is not root and o.parent is None:
        o.parent = root
root.scale = (0.01, 0.01, 0.01)
bpy.ops.object.select_all(action='DESELECT')
for o in PROD.objects:
    o.select_set(True)
bpy.context.view_layer.update()
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, "stalak.glb"), use_selection=True,
                          export_apply=True, export_format='GLB', export_image_format='WEBP')
print("DONE", PRODUCT)
