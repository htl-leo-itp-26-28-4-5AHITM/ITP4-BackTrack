# BackTrack Tracker – Hardwareplan in Blender (1:1, Einheit = mm)
# Baut alle Bauteile maßstabsgetreu nach, dazu Gehäuse (Unterteil, Zwischenboden, Deckel),
# Verkabelung, Beschriftungen, Steuerung (Deckel öffnen / Explosionsansicht) und Renders.
#
# Ausführen: in Blender > Scripting > Datei öffnen > Run Script  (baut die Szene neu)
# Alle Maße stehen oben in DIM / POS und lassen sich nach dem Nachmessen anpassen.

import bpy, bmesh, math, os
from mathutils import Vector

OUT_DIR = globals().get("OUT_DIR", os.path.dirname(bpy.data.filepath) if bpy.data.filepath else "")
DO_RENDER = globals().get("DO_RENDER", False)
DO_STL = globals().get("DO_STL", False)

# ------------------------------------------------------------------ Maße (mm)
DIM = {
    "esp":  (22.52, 18.0, 1.0),    # ESP32-C3 SuperMini, PCB
    "tp":   (28.0, 17.3, 1.0),     # TP4056 USB-C mit Schutz (DW01 + 8205A)
    "gps":  (15.7, 13.1, 1.0),     # ATGM336H Board (Shopzeichnung 13,1 x 15,7)
    "imu":  (21.0, 16.0, 1.6),     # GY-521 MPU-6050
    "max":  (14.2, 14.1, 1.6),     # GY-MAX30102 (Shopzeichnung 14,2 x 14,1)
    "bat":  (50.0, 34.0, 5.2),     # LiPo 523450, 1000 mAh (5,2 x 34 x 50)
    "ant":  (22.0, 7.0, 3.6),      # GPS-Keramikantenne (geschätzt -> nachmessen!)
    "sw":   (3.5, 8.6, 3.6),       # Schiebeschalter SS12D00
}
# Gehäuse
IN_X, IN_Y = 59.0, 39.0          # Innenraum
WALL = 2.0
OUT_X, OUT_Y = IN_X + 2 * WALL, IN_Y + 2 * WALL
R_OUT = 4.0
R_IN = R_OUT - WALL
Z_BOSS = 1.5                      # Pulsfläche steht 1,5 mm über die Unterseite
Z_FLOOR = Z_BOSS + 1.6            # Oberkante Boden (3,1)
Z_SHELF0, Z_SHELF1 = 8.2, 9.2     # Zwischenboden (trägt Akku + Schalter)
Z_RIM = Z_SHELF1 + DIM["bat"][2] + 0.6   # Oberkante Unterteil = Innenseite Deckel (0,6 mm Luft über dem Akku)
LID_T = 1.8
LIP_H = 3.0                       # Rastrand des Deckels

# Positionen (Mittelpunkt x, y, Unterkante z, Drehung um z in Grad)
# Untere Ebene: Lader + ESP32 (hinten), GPS + Puls + IMU (vorne). Obere Ebene: Akku + Schalter, Antenne im Deckel.
POS = {
    "tp":  (-14.5, 10.65, Z_FLOOR, 0),
    "esp": (17.74, 9.85, Z_FLOOR, 0),
    "gps": (-22.0, -10.5, Z_FLOOR + 0.85, -90),
    "max": (-5.0, -9.5, 1.75, 180),
    "imu": (18.5, -10.0, Z_FLOOR, 180),
    "bat": (-3.0, 0.0, Z_SHELF1, 0),
    "sw":  (27.75, 13.5, Z_SHELF1, 0),
    "ant": (25.8, -2.0, Z_RIM - 3.65, -90),
}

sc = bpy.context.scene
sc.unit_settings.system = 'METRIC'
sc.unit_settings.scale_length = 0.001
sc.unit_settings.length_unit = 'MILLIMETERS'

# Szene leeren (für erneutes Ausführen)
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
for c in list(bpy.data.collections):
    bpy.data.collections.remove(c)
for blk in (bpy.data.meshes, bpy.data.curves, bpy.data.materials, bpy.data.cameras, bpy.data.lights):
    for d in list(blk):
        if d.users == 0:
            blk.remove(d)


def coll(name, parent=None):
    c = bpy.data.collections.new(name)
    (parent or sc.collection).children.link(c)
    return c


C_CASE = coll("01_Gehaeuse")
C_EL = coll("02_Elektronik")
C_WIRE = coll("03_Verkabelung")
C_LBL = coll("04_Beschriftung")
C_CAM = coll("05_Kamera_Licht")
C_TMP = coll("_tmp")


# ------------------------------------------------------------------ Materialien
def mat(name, rgb, metal=0.0, rough=0.5):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (rgb[0], rgb[1], rgb[2], 1.0)
    m.metallic = metal
    m.roughness = rough
    if bpy.app.version < (5, 0, 0):
        m.use_nodes = True
    try:
        b = m.node_tree.nodes.get("Principled BSDF")
        b.inputs["Base Color"].default_value = (rgb[0], rgb[1], rgb[2], 1.0)
        b.inputs["Metallic"].default_value = metal
        b.inputs["Roughness"].default_value = rough
    except Exception:
        pass
    return m


M = {
    "case": mat("Gehaeuse_PETG_Anthrazit", (0.10, 0.11, 0.13), 0, 0.6),
    "lid": mat("Deckel_PETG_Gruen", (0.10, 0.55, 0.30), 0, 0.5),
    "shelf": mat("Zwischenboden_PLA_Grau", (0.55, 0.56, 0.58), 0, 0.6),
    "pcb_blk": mat("PCB_schwarz", (0.03, 0.03, 0.035), 0, 0.4),
    "pcb_blu": mat("PCB_blau", (0.05, 0.18, 0.55), 0, 0.4),
    "pcb_pur": mat("PCB_lila", (0.38, 0.12, 0.55), 0, 0.4),
    "pcb_grn": mat("PCB_gruen", (0.05, 0.35, 0.12), 0, 0.4),
    "gold": mat("Gold_Pads", (0.85, 0.65, 0.20), 1, 0.3),
    "metal": mat("Metall", (0.75, 0.76, 0.78), 1, 0.25),
    "ic": mat("IC_schwarz", (0.02, 0.02, 0.02), 0, 0.3),
    "smd": mat("SMD_braun", (0.45, 0.35, 0.25), 0, 0.5),
    "ceramic": mat("Keramik", (0.80, 0.62, 0.42), 0, 0.6),
    "white": mat("Weiss", (0.92, 0.92, 0.92), 0, 0.5),
    "glass": mat("Sensorfenster", (0.15, 0.25, 0.20), 0, 0.05),
    "bat": mat("Akku_Folie", (0.62, 0.66, 0.72), 0.6, 0.35),
    "tape": mat("Akku_Klebeband", (0.95, 0.75, 0.10), 0, 0.6),
    "led_r": mat("LED_rot", (0.9, 0.05, 0.05), 0, 0.3),
    "led_b": mat("LED_blau", (0.1, 0.3, 1.0), 0, 0.3),
    "sw": mat("Schalter_Schwarz", (0.05, 0.05, 0.05), 0, 0.5),
    # Kabelfarben
    "w_red": mat("Kabel_rot_Plus", (0.85, 0.05, 0.05), 0, 0.5),
    "w_blk": mat("Kabel_schwarz_GND", (0.02, 0.02, 0.02), 0, 0.5),
    "w_org": mat("Kabel_orange_3V3", (1.0, 0.45, 0.02), 0, 0.5),
    "w_blu": mat("Kabel_blau_SDA", (0.05, 0.25, 0.95), 0, 0.5),
    "w_yel": mat("Kabel_gelb_SCL", (0.95, 0.85, 0.05), 0, 0.5),
    "w_grn": mat("Kabel_gruen_GPS_TX", (0.05, 0.7, 0.2), 0, 0.5),
    "w_wht": mat("Kabel_weiss_GPS_RX", (0.95, 0.95, 0.95), 0, 0.5),
    "w_pur": mat("Kabel_lila_Akkumessung", (0.6, 0.2, 0.9), 0, 0.5),
    "w_gry": mat("Kabel_grau_INT", (0.5, 0.5, 0.5), 0, 0.5),
    "coax": mat("Antennenkabel", (0.65, 0.65, 0.65), 0.3, 0.5),
    "lbl": mat("Beschriftung", (1.0, 1.0, 1.0), 0, 0.5),
}


# ------------------------------------------------------------------ Geometrie-Helfer
def new_obj(name, bm, c, m=None):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    c.objects.link(o)
    if m:
        me.materials.append(m)
    return o


def bm_box(sx, sy, sz, cx=0.0, cy=0.0, zb=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x = v.co.x * sx + cx
        v.co.y = v.co.y * sy + cy
        v.co.z = v.co.z * sz + zb + sz / 2
    return bm


def bm_cyl(r, h, cx=0.0, cy=0.0, zb=0.0, seg=32):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r, radius2=r, depth=h)
    bmesh.ops.translate(bm, vec=(cx, cy, zb + h / 2), verts=bm.verts)
    return bm


def rr_pts(w, h, r, seg=8):
    pts = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90),
                       (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(seg + 1):
            a = math.radians(a0 + 90 * i / seg)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def bm_rrect(w, h, r, z0, z1, cx=0.0, cy=0.0, seg=8):
    bm = bmesh.new()
    vs = [bm.verts.new((cx + x, cy + y, z0)) for x, y in rr_pts(w, h, r, seg)]
    f = bm.faces.new(vs)
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    vv = [e for e in ext["geom"] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, vec=(0, 0, z1 - z0), verts=vv)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def apply_mods(o):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    old = o.data
    o.modifiers.clear()
    o.data = me
    me.name = o.name
    if old.users == 0:
        bpy.data.meshes.remove(old)


def boolean(o, cutters, op="DIFFERENCE"):
    for i, c in enumerate(cutters):
        md = o.modifiers.new("b%d" % i, 'BOOLEAN')
        md.operation = op
        md.object = c
        md.solver = 'EXACT'
    apply_mods(o)
    for c in cutters:
        bpy.data.objects.remove(c, do_unlink=True)


def cutter(bm, name="cut"):
    return new_obj(name, bm, C_TMP)


def bevel(o, w, seg=3, angle=40):
    md = o.modifiers.new("bevel", 'BEVEL')
    md.width = w
    md.segments = seg
    md.limit_method = 'ANGLE'
    md.angle_limit = math.radians(angle)
    apply_mods(o)


# ------------------------------------------------------------------ Bauteile
PARTS = {}
PADS = {}


def part_root(key, title):
    e = bpy.data.objects.new(title, None)
    e.empty_display_type = 'PLAIN_AXES'
    e.empty_display_size = 4
    C_EL.objects.link(e)
    PARTS[key] = e
    return e


def child(e, name, bm, m):
    o = new_obj("%s_%s" % (e.name.split(" ")[0], name), bm, C_EL, m)
    o.parent = e
    return o


def pad(key, pin, x, y, z):
    PADS[(key, pin)] = Vector((x, y, z))


def pin_row(e, key, names, x0, y0, z, step, axis="x", r=0.8):
    for i, n in enumerate(names):
        x = x0 + (i * step if axis == "x" else 0)
        y = y0 + (i * step if axis == "y" else 0)
        child(e, "Pad_" + n, bm_cyl(r, 0.06, x, y, z, 16), M["gold"])
        child(e, "Loch_" + n, bm_cyl(0.45, 0.08, x, y, z, 12), M["ic"])
        pad(key, n, x, y, z + 0.06)


def build_esp():
    L, W, T = DIM["esp"]
    e = part_root("esp", "ESP32-C3_SuperMini")
    child(e, "PCB", bm_box(L, W, T), M["pcb_blk"])
    child(e, "USB-C", bm_box(7.35, 8.94, 3.26, L / 2 - 7.35 / 2 + 1.0, 0, T), M["metal"])
    child(e, "USB-Oeffnung", bm_box(0.4, 8.0, 2.3, L / 2 + 1.0, 0, T + 0.48), M["ic"])
    child(e, "ESP32-C3_Chip", bm_box(5, 5, 0.85, -1.5, 0, T), M["ic"])
    child(e, "Keramikantenne", bm_box(1.6, 3.2, 1.1, -L / 2 + 1.2, 0, T), M["white"])
    child(e, "Quarz", bm_box(2.0, 1.6, 0.6, -5.4, 3.2, T), M["metal"])
    child(e, "LDO", bm_box(2.9, 1.6, 1.1, -7.6, -3.2, T), M["ic"])
    for s in (1, -1):
        child(e, "Taster_%s" % ("BOOT" if s > 0 else "RST"), bm_box(3.0, 3.0, 1.5, 2.6, s * 4.9, T), M["metal"])
        child(e, "Tasterkappe_%d" % s, bm_cyl(0.8, 0.4, 2.6, s * 4.9, T + 1.5, 16), M["ic"])
    child(e, "LED", bm_box(1.0, 0.5, 0.4, -5.3, -3.4, T), M["led_b"])
    # Pins: USB zeigt nach +x. Linke Reihe (+y): 5V GND 3V3 4 3 2 1 0, rechte Reihe (-y): 5 6 7 8 9 10 20 21
    pin_row(e, "esp", ["5V", "GND", "3V3", "IO4", "IO3", "IO2", "IO1", "IO0"], 8.89, 7.62, T, -2.54)
    pin_row(e, "esp", ["IO5", "IO6", "IO7", "IO8", "IO9", "IO10", "IO20", "IO21"], 8.89, -7.62, T, -2.54)
    return e


def build_tp():
    L, W, T = DIM["tp"]
    e = part_root("tp", "TP4056_USB-C_Lader")
    child(e, "PCB", bm_box(L, W, T), M["pcb_blk"])
    child(e, "USB-C", bm_box(7.35, 8.94, 3.26, -L / 2 + 7.35 / 2 - 1.0, 0, T), M["metal"])
    child(e, "USB-Oeffnung", bm_box(0.4, 8.0, 2.3, -L / 2 - 1.0, 0, T + 0.48), M["ic"])
    child(e, "TP4056_IC", bm_box(4.9, 3.9, 1.5, -1.0, 0, T), M["ic"])
    child(e, "DW01", bm_box(2.9, 1.6, 1.1, 5.5, 3.2, T), M["ic"])
    child(e, "FS8205A", bm_box(3.0, 4.4, 1.1, 5.5, -2.0, T), M["ic"])
    child(e, "LED_laden", bm_box(1.6, 0.8, 0.6, -5.5, 5.0, T), M["led_r"])
    child(e, "LED_voll", bm_box(1.6, 0.8, 0.6, -5.5, -5.0, T), M["led_b"])
    for i, (x, y) in enumerate(((2.5, 5.5), (2.5, -5.5), (-5.0, 2.0), (-5.0, -2.0), (9.5, 0))):
        child(e, "R%d" % i, bm_box(1.6, 0.8, 0.5, x, y, T), M["smd"])
    for n, x, y in (("IN+", -11.5, 7.2), ("IN-", -11.5, -7.2), ("B+", 9.0, 7.2), ("B-", 9.0, -7.2),
                    ("OUT+", 12.4, 7.2), ("OUT-", 12.4, -7.2)):
        child(e, "Pad_" + n, bm_box(2.2, 1.8, 0.06, x, y, T), M["gold"])
        pad("tp", n, x, y, T + 0.06)
    return e


def build_gps():
    L, W, T = DIM["gps"]
    e = part_root("gps", "ATGM336H_GPS")
    child(e, "PCB", bm_box(L, W, T), M["pcb_blk"])
    child(e, "ATGM336H_Modul", bm_box(10.1, 9.7, 2.4, -0.5, 0, T), M["metal"])
    child(e, "Modul_Etikett", bm_box(7.0, 6.0, 0.02, -0.5, 0, T + 2.4), M["white"])
    child(e, "IPEX", bm_box(2.6, 2.6, 1.25, 6.0, -4.0, T), M["gold"])
    child(e, "LDO", bm_box(1.6, 2.9, 1.1, 6.2, 3.2, T), M["ic"])
    child(e, "LED_PPS", bm_box(0.5, 1.0, 0.4, 6.2, 0.2, T), M["led_r"])
    child(e, "XH414_Pufferzelle", bm_cyl(2.4, 1.45, -3.0, -3.0, -1.45, 24), M["metal"])
    pin_row(e, "gps", ["VCC", "GND", "TX", "RX", "PPS"], -L / 2 + 1.3, -5.08, T, 2.54, axis="y")
    return e


def build_imu():
    L, W, T = DIM["imu"]
    e = part_root("imu", "GY-521_MPU-6050")
    pcb = child(e, "PCB", bm_box(L, W, T), M["pcb_blu"])
    boolean(pcb, [cutter(bm_cyl(1.5, 4, s * 8.0, 5.0, -1, 24)) for s in (1, -1)])
    child(e, "MPU6050", bm_box(4, 4, 0.9, 0, 1.0, T), M["ic"])
    child(e, "LDO", bm_box(2.9, 1.6, 1.1, -5.0, -1.5, T), M["ic"])
    child(e, "LED", bm_box(1.0, 0.5, 0.4, 5.0, -2.0, T), M["led_r"])
    for i, (x, y) in enumerate(((3.5, 1.0), (-3.5, 1.0), (0, -2.5), (3.0, -3.0), (-2.5, 4.0))):
        child(e, "C%d" % i, bm_box(1.0, 0.5, 0.5, x, y, T), M["smd"])
    pin_row(e, "imu", ["VCC", "GND", "SCL", "SDA", "XDA", "XCL", "AD0", "INT"], -8.89, -6.7, T, 2.54)
    return e


def build_max():
    L, W, T = DIM["max"]
    e = part_root("max", "GY-MAX30102_Puls")
    pcb = child(e, "PCB", bm_box(L, W, T), M["pcb_pur"])
    boolean(pcb, [cutter(bm_cyl(1.5, 4, s * 4.6, 4.3, -1, 24)) for s in (1, -1)])
    # Sensor sitzt auf der Hautseite (unten)
    child(e, "MAX30102_Sensor", bm_box(5.6, 3.3, 1.55, 0, 3.0, -1.55), M["ic"])
    child(e, "Fenster_LED", bm_box(1.6, 1.4, 0.02, -1.3, 3.0, -1.57), M["glass"])
    child(e, "Fenster_Fotodiode", bm_box(1.8, 1.6, 0.02, 1.4, 3.0, -1.57), M["glass"])
    child(e, "Regler_1V8", bm_box(2.9, 1.6, 1.1, -3.0, -1.5, T), M["ic"])
    child(e, "Regler_3V3", bm_box(2.9, 1.6, 1.1, 3.0, -1.5, T), M["ic"])
    for i, (x, y) in enumerate(((0, 1.0), (-1.5, -3.5), (1.5, -3.5))):
        child(e, "C%d" % i, bm_box(1.0, 0.5, 0.5, x, y, T), M["smd"])
    pin_row(e, "max", ["VIN", "GND", "SCL", "SDA", "INT"], -5.08, -5.7, T, 2.54)
    return e


def build_bat():
    L, W, H = DIM["bat"]
    e = part_root("bat", "LiPo_523450_1000mAh")
    b = child(e, "Zelle", bm_box(L - 3.0, W, H, 1.5, 0, 0), M["bat"])
    bevel(b, 1.0, 3, 30)
    t = child(e, "Schutzplatine_Band", bm_box(3.0, W - 0.6, H - 0.6, -L / 2 + 1.5, 0, 0.3), M["tape"])
    bevel(t, 0.5, 2, 30)
    child(e, "Etikett", bm_box(30, 20, 0.02, 3, 0, H), M["white"])
    pad("bat", "+", -L / 2, 1.0, H / 2 - 0.6)
    pad("bat", "-", -L / 2, -1.0, H / 2 - 0.6)
    return e


def build_ant():
    L, W, H = DIM["ant"]
    e = part_root("ant", "GPS_Keramikantenne")
    child(e, "Antennen_PCB", bm_box(L, W, 0.8), M["pcb_grn"])
    child(e, "Keramik_Patch", bm_box(L - 2.0, W - 1.0, H - 0.8, 0, 0, 0.8), M["ceramic"])
    child(e, "Silberflaeche", bm_box(L - 6.0, W - 2.6, 0.03, 0, 0, H), M["metal"])
    pad("ant", "IPEX", L / 2, 0, 0.4)
    return e


def build_sw():
    D, Wd, H = DIM["sw"]
    e = part_root("sw", "Schiebeschalter_SS12D00")
    child(e, "Gehaeuse", bm_box(D, Wd, H), M["metal"])
    child(e, "Schieber", bm_box(3.2, 2.0, 1.6, D / 2 + 1.6, 0.0, H / 2 - 0.8), M["sw"])
    for i, (n, y) in enumerate((("P1", -2.54), ("COM", 0.0), ("P3", 2.54))):
        child(e, "Pin_" + n, bm_box(3.0, 0.5, 0.5, -D / 2 - 1.5, y, H / 2 - 0.25), M["metal"])
        pad("sw", n, -D / 2 - 3.0, y, H / 2)
    return e


for f in (build_esp, build_tp, build_gps, build_imu, build_max, build_bat, build_ant, build_sw):
    f()

for k, (x, y, z, rot) in POS.items():
    PARTS[k].location = (x, y, z)
    PARTS[k].rotation_euler = (0, 0, math.radians(rot))
bpy.context.view_layer.update()


def wpad(key, pin):
    return PARTS[key].matrix_world @ PADS[(key, pin)]


# ------------------------------------------------------------------ Gehäuse-Unterteil
base = new_obj("Gehaeuse_Unterteil", bm_rrect(OUT_X, OUT_Y, R_OUT, Z_BOSS, Z_RIM), C_CASE, M["case"])
bevel(base, 0.8, 3, 40)

mx, my = POS["max"][0], POS["max"][1]
boss = cutter(bm_rrect(20, 20, 5, 0.0, Z_BOSS + 0.2, mx, my), "boss")
bevel(boss, 0.6, 3, 40)
feet = []
for (fx, fy) in ((-23.0, 13.0), (23.0, 13.0), (23.0, -14.0), (-23.0, -14.0)):
    f = cutter(bm_cyl(3.5, Z_BOSS + 0.2, fx, fy, 0.0, 32), "fuss")
    bevel(f, 0.6, 3, 40)
    feet.append(f)
lugs = []
for s in (1, -1):
    lug = cutter(bm_rrect(33.0, 8.0, 1.5, Z_BOSS, 6.0, 0, s * (OUT_Y / 2 + 3.5)), "lasche")
    boolean(lug, [cutter(bm_box(27.0, 4.0, 10, 0, s * (OUT_Y / 2 + 2.0), -2))])
    bevel(lug, 0.6, 3, 40)
    lugs.append(lug)
boolean(base, [boss] + feet + lugs, "UNION")

# Innenraum
boolean(base, [cutter(bm_rrect(IN_X, IN_Y, R_IN, Z_FLOOR, 40))])

# Säulen + Randleisten tragen den Zwischenboden
sup = [cutter(bm_cyl(1.3, Z_SHELF0 - Z_FLOOR + 0.1, x, y, Z_FLOOR - 0.1, 20), "saeule")
       for (x, y) in ((2.95, 12.0), (2.95, 5.0), (-13.8, -10.0), (5.0, -10.0))]
sup += [cutter(bm_box(52.0, 1.2, 0.8, 0, s * (IN_Y / 2 - 0.6), Z_SHELF0 - 0.8)) for s in (1, -1)]
# GPS liegt auf zwei Rippen, die Pufferzelle in einer Mulde
gx, gy = POS["gps"][0], POS["gps"][1]
sup += [cutter(bm_box(1.0, 12.0, 0.95, gx + s * 6.1, gy, Z_FLOOR - 0.1)) for s in (1, -1)]
boolean(base, sup, "UNION")

gcell = PARTS["gps"].matrix_world @ Vector((-3.0, -3.0, 0))
boolean(base, [
    # Tasche + Fenster für den Pulssensor
    cutter(bm_box(DIM["max"][0] + 0.5, DIM["max"][1] + 0.5, 5.0, mx, my, POS["max"][2])),
    cutter(bm_rrect(6.4, 4.0, 0.8, -1.0, 2.5, mx, my - 3.0)),
    cutter(bm_cyl(2.7, 2.0, gcell.x, gcell.y, Z_FLOOR - 0.7, 24)),
])


def wall_slot(xc, yc, zc, w_y, h_z, r):
    bm = bmesh.new()
    pts = rr_pts(w_y, h_z, r, 6)
    vs = [bm.verts.new((xc - 3.0, yc + px, zc + pz)) for px, pz in pts]
    f = bm.faces.new(vs)
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, vec=(6.0, 0, 0), verts=[v for v in ext["geom"] if isinstance(v, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return cutter(bm, "schlitz")


# Wandöffnungen: links USB-C Lader, rechts USB-C ESP32 + Schalter
tpc = (POS["tp"][1], POS["tp"][2] + DIM["tp"][2] + 1.63)
espc = (POS["esp"][1], POS["esp"][2] + DIM["esp"][2] + 1.63)
swc_y, swc_z = POS["sw"][1], POS["sw"][2] + DIM["sw"][2] / 2
Z_GROOVE = Z_RIM - 2.1
boolean(base, [
    wall_slot(-IN_X / 2 - 1.0, tpc[0], tpc[1], 10.0, 4.2, 1.4),
    wall_slot(-IN_X / 2 - WALL - 2.0, tpc[0], tpc[1], 12.5, 6.6, 2.0),   # Senkung für den Stecker
    wall_slot(IN_X / 2 + 1.0, espc[0], espc[1], 10.0, 4.2, 1.4),
    wall_slot(IN_X / 2 + WALL + 2.0, espc[0], espc[1], 12.5, 6.6, 2.0),
    wall_slot(IN_X / 2 + 1.0, swc_y, swc_z, 6.0, 2.6, 0.8),
    # Rastnuten für den Deckel (lange Wände)
    cutter(bm_box(40, 0.5, 0.6, 0, IN_Y / 2 + 0.25, Z_GROOVE)),
    cutter(bm_box(40, 0.5, 0.6, 0, -IN_Y / 2 - 0.25, Z_GROOVE)),
    # Griffmulde zum Öffnen
    cutter(bm_rrect(10, 4, 1.5, Z_RIM - 0.8, Z_RIM + 2, 0, -OUT_Y / 2)),
])

# ------------------------------------------------------------------ Zwischenboden (eigenes Druckteil)
shelf = new_obj("Zwischenboden", bm_rrect(IN_X - 0.4, IN_Y - 0.4, R_IN - 0.2, Z_SHELF0, Z_SHELF1), C_CASE, M["shelf"])
bx = POS["bat"][0] - DIM["bat"][0] / 2
SH_BAT = (bx - 0.9, -1.0)                     # Akkukabel nach unten
SH_SW = (24.6, 17.4)                         # Schalterkabel nach unten
SH_COAX = (24.4, -0.7)                       # Antennenkabel nach oben
boolean(shelf, [
    cutter(bm_rrect(2.0, 3.0, 0.8, 0, 20, SH_BAT[0], SH_BAT[1])),
    cutter(bm_rrect(2.4, 3.6, 0.8, 0, 20, SH_SW[0], SH_SW[1])),
    cutter(bm_rrect(2.4, 2.4, 0.8, 0, 20, SH_COAX[0], SH_COAX[1])),
] + [cutter(bm_cyl(1.0, 20, x, y, 0, 16)) for (x, y) in ((-20, 10), (-20, -10), (12, 10), (12, -10))])  # Lüftung/Gewicht
bevel(shelf, 0.3, 2, 40)
# Halterand für den Akku
frame = cutter(bm_rrect(DIM["bat"][0] + 2.6, DIM["bat"][1] + 2.6, 1.5, Z_SHELF1 - 0.1, Z_SHELF1 + 1.2,
                        POS["bat"][0], POS["bat"][1]), "rahmen")
boolean(frame, [cutter(bm_rrect(DIM["bat"][0] + 0.4, DIM["bat"][1] + 0.4, 1.0, 0, 30, POS["bat"][0], POS["bat"][1])),
                cutter(bm_box(4, 10, 5, bx - 1.0, 0, Z_SHELF1 - 1))])
boolean(shelf, [frame], "UNION")

# ------------------------------------------------------------------ Deckel
lid = new_obj("Gehaeuse_Deckel", bm_rrect(OUT_X, OUT_Y, R_OUT, Z_RIM, Z_RIM + LID_T), C_CASE, M["lid"])
bevel(lid, 0.8, 3, 40)
lip = cutter(bm_rrect(IN_X - 0.4, IN_Y - 0.4, R_IN - 0.2, Z_RIM - LIP_H, Z_RIM + 0.1), "rand")
boolean(lip, [cutter(bm_rrect(IN_X - 2.8, IN_Y - 2.8, 0.6, Z_RIM - LIP_H - 1, Z_RIM + 1)),
              cutter(bm_box(9, IN_Y + 2, 10, IN_X / 2 - 2.5, 0, Z_RIM - 6))])  # rechts offen (Antenne, Schalter)
bumps = [cutter(bm_box(30, 0.5, 0.45, 0, s * (IN_Y / 2 - 0.05), Z_GROOVE + 0.05)) for s in (1, -1)]
ax, ay = POS["ant"][0], POS["ant"][1]
aL, aw = DIM["ant"][0], DIM["ant"][1]
# Antenne: Anschlag am Ende + doppelseitiges Klebeband (seitlich ist kein Platz für Schienen)
rails = [cutter(bm_box(aw, 0.8, 2.2, ax, ay + aL / 2 + 0.6, Z_RIM - 2.1))]
boolean(lid, [lip] + bumps + rails, "UNION")

txt = bpy.data.curves.new("BT_Text", 'FONT')
txt.body = "BACKTRACK"
txt.size = 6.5
txt.extrude = 0.5
txt.align_x = 'CENTER'
txt.align_y = 'CENTER'
to = bpy.data.objects.new("BT_Text", txt)
C_TMP.objects.link(to)
to.location = (0, 0, Z_RIM + LID_T)
bpy.context.view_layer.update()
tm = bpy.data.meshes.new_from_object(to.evaluated_get(bpy.context.evaluated_depsgraph_get()))
tmo = bpy.data.objects.new("text_cut", tm)
C_TMP.objects.link(tmo)
tmo.matrix_world = to.matrix_world.copy()
bpy.data.objects.remove(to, do_unlink=True)
boolean(lid, [tmo])

# Deckel an einem Scharnier-Pivot (lange Wand +y) aufhängen; Antenne klebt im Deckel
pivot = bpy.data.objects.new("Deckel_Pivot", None)
pivot.empty_display_type = 'SINGLE_ARROW'
pivot.empty_display_size = 6
C_CASE.objects.link(pivot)
pivot.location = (0, OUT_Y / 2, Z_RIM)
bpy.context.view_layer.update()
for o in (lid, PARTS["ant"]):
    mw = o.matrix_world.copy()
    o.parent = pivot
    o.matrix_parent_inverse = pivot.matrix_world.inverted()
    o.matrix_world = mw

# ------------------------------------------------------------------ Verkabelung
WIRES = []


def wire(name, pts, m, r=0.25):
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = r
    cu.bevel_resolution = 2
    cu.use_fill_caps = True
    sp = cu.splines.new('POLY')
    sp.points.add(len(pts) - 1)
    for p, co in zip(sp.points, pts):
        p.co = (co[0], co[1], co[2], 1.0)
    o = bpy.data.objects.new(name, cu)
    C_WIRE.objects.link(o)
    cu.materials.append(m)
    WIRES.append(o)
    return o


V = lambda x, y, z: Vector((x, y, z))


def run(a, b, zr, via=()):
    pts = [a, V(a.x, a.y, zr)] + [V(x, y, zr) for x, y in via] + [V(b.x, b.y, zr), b]
    return pts


# Untere Ebene: Kabel laufen zwischen Platinen-Oberkante und Zwischenboden (z 7,5 - 7,9)
# Akku (obere Ebene) -> durch den Zwischenboden -> Lader
bp, bn = wpad("bat", "+"), wpad("bat", "-")
for nm, p, tgt_pin, mm, zr in (("W01_Akku+_zu_TP_B+", bp, "B+", M["w_red"], 7.85), ("W02_Akku-_zu_TP_B-", bn, "B-", M["w_blk"], 7.6)):
    t = wpad("tp", tgt_pin)
    yh = SH_BAT[1] + (p.y > 0) * 0.8
    wire(nm, [p, V(SH_BAT[0], p.y, p.z), V(SH_BAT[0], yh, p.z), V(SH_BAT[0], yh, zr), V(t.x, yh, zr), V(t.x, t.y, zr), t], mm)
# Lader OUT+ -> Schalter (obere Ebene) -> Diode -> ESP 5V
to_p, s_com, s_p1, e5 = wpad("tp", "OUT+"), wpad("sw", "COM"), wpad("sw", "P1"), wpad("esp", "5V")
wire("W03_TP_OUT+_zu_Schalter", [to_p, V(to_p.x, to_p.y, 7.85), V(SH_SW[0] - 0.6, SH_SW[1], 7.85), V(SH_SW[0] - 0.6, SH_SW[1], 11.7),
                                  V(22.4, s_com.y, 11.7), V(22.4, s_com.y, s_com.z), s_com], M["w_red"])
Z_D = Z_RIM - 1.15
d_mid = V(22.4, 13.0, Z_D)
wire("W04_Schalter_Diode_ESP_5V", [s_p1, V(22.4, s_p1.y, s_p1.z), V(22.4, s_p1.y - 0.5, Z_D), V(22.4, SH_SW[1] + 0.3, Z_D),
                                   V(23.8, SH_SW[1] + 0.3, Z_D), V(23.8, SH_SW[1] + 0.3, 7.6), V(e5.x, SH_SW[1] + 0.3, 7.6), e5], M["w_red"])
dio = new_obj("Diode_1N5817", bm_cyl(0.95, 4.2, 0, 0, -2.1, 16), C_WIRE, M["ic"])
dio.location = d_mid
dio.rotation_euler = (math.radians(90), 0, 0)
ring = new_obj("Diode_Kathodenring", bm_cyl(1.0, 0.6, 0, 0, -1.8, 16), C_WIRE, M["white"])
ring.parent = dio
wire("W05_TP_OUT-_zu_ESP_GND", run(wpad("tp", "OUT-"), wpad("esp", "GND"), 7.75, [(6.0, 2.6)]), M["w_blk"])
# Akkuspannung: geschaltetes Plus -> 100k -> IO3 -> 100k -> GND
io3 = wpad("esp", "IO3")
r1 = V(19.5, 16.2, 7.55)
wire("W06_Akkumessung_IO3_(2x100k)", [s_p1, V(22.3, s_p1.y, s_p1.z), V(22.3, s_p1.y, 11.9), V(SH_SW[0] - 0.1, SH_SW[1] + 0.5, 11.9),
                                       V(SH_SW[0] - 0.1, SH_SW[1] + 0.5, 7.55), r1, V(io3.x, r1.y, 7.55), io3], M["w_pur"], 0.2)
res = new_obj("Spannungsteiler_2x100k", bm_cyl(0.55, 3.4, 0, 0, -1.7, 12), C_WIRE, M["smd"])
res.location = r1
res.rotation_euler = (0, math.radians(90), 0)
# 3V3 / GND / I2C / UART / INT
v33, gnd = wpad("esp", "3V3"), wpad("esp", "GND")
sda, scl = wpad("esp", "IO6"), wpad("esp", "IO7")
CH = 0.0          # Kabelkanal zwischen hinterer und vorderer Reihe (y)
W = [
    ("W07_3V3_zu_GPS", "gps", "VCC", v33, M["w_org"], 7.7),
    ("W08_GND_zu_GPS", "gps", "GND", gnd, M["w_blk"], 7.6),
    ("W09_3V3_zu_IMU", "imu", "VCC", v33, M["w_org"], 7.7),
    ("W10_GND_zu_IMU", "imu", "GND", gnd, M["w_blk"], 7.6),
    ("W11_3V3_zu_MAX", "max", "VIN", v33, M["w_org"], 7.7),
    ("W12_GND_zu_MAX", "max", "GND", gnd, M["w_blk"], 7.6),
    ("W13_SDA_IO6_zu_IMU", "imu", "SDA", sda, M["w_blu"], 7.85),
    ("W14_SCL_IO7_zu_IMU", "imu", "SCL", scl, M["w_yel"], 7.5),
    ("W15_SDA_IO6_zu_MAX", "max", "SDA", sda, M["w_blu"], 7.85),
    ("W16_SCL_IO7_zu_MAX", "max", "SCL", scl, M["w_yel"], 7.5),
    ("W17_GPS_TX_zu_IO20", "gps", "TX", wpad("esp", "IO20"), M["w_grn"], 7.75),
    ("W18_GPS_RX_zu_IO21", "gps", "RX", wpad("esp", "IO21"), M["w_wht"], 7.55),
    ("W19_MAX_INT_zu_IO4", "max", "INT", wpad("esp", "IO4"), M["w_gry"], 7.65),
    ("W20_IMU_INT_zu_IO5", "imu", "INT", wpad("esp", "IO5"), M["w_gry"], 7.65),
]
for i, (nm, k, pin, esp_pad, mm, zr) in enumerate(W):
    a = wpad(k, pin)
    ych = CH - 1.1 + (i % 6) * 0.42
    wire(nm, run(a, esp_pad, zr, [(a.x, ych), (esp_pad.x, ych)]), mm, 0.2)
# Antennenkabel (IPEX) GPS -> durch den Zwischenboden -> Antenne im Deckel
ipx = PARTS["gps"].matrix_world @ Vector((6.0, -4.0, 2.3))
aend = wpad("ant", "IPEX")
coax = wire("W21_Antennenkabel_IPEX", [ipx, V(ipx.x, ipx.y, 7.75), V(ipx.x, SH_COAX[1], 7.75), V(SH_COAX[0], SH_COAX[1], 7.75),
                                       V(SH_COAX[0], SH_COAX[1], 10.8), V(aend.x, aend.y - 1.2, 10.8), aend],
            M["coax"], 0.4)


# ------------------------------------------------------------------ Steuerung: Deckel öffnen / Explosion
ctrl = bpy.data.objects.new("STEUERUNG", None)
ctrl.empty_display_type = 'CUBE'
ctrl.empty_display_size = 3
ctrl.location = (-45, 0, 0)
C_CASE.objects.link(ctrl)
ctrl["deckel_offen"] = 0.0
ctrl["explosion"] = 0.0
for p, d in (("deckel_offen", "0 = zu, 1 = Deckel ganz aufgeklappt"),
             ("explosion", "0 = eingebaut, 1 = Bauteile auseinandergezogen")):
    ui = ctrl.id_properties_ui(p)
    ui.update(min=0.0, max=1.0, soft_min=0.0, soft_max=1.0, step=5, description=d)


def drive(obj, path, idx, expr, prop):
    fc = obj.driver_add(path, idx) if idx is not None else obj.driver_add(path)
    dr = fc.driver
    dr.type = 'SCRIPTED'
    v = dr.variables.new()
    v.name = "v"
    v.type = 'SINGLE_PROP'
    v.targets[0].id = ctrl
    v.targets[0].data_path = '["%s"]' % prop
    dr.expression = expr


drive(pivot, "rotation_euler", 0, "v * -1.97", "deckel_offen")
drive(pivot, "delta_location", 2, "v * 40", "explosion")
EXPLODE = {"bat": 30, "tp": 7, "imu": 7, "max": 3, "esp": 10, "gps": 9, "sw": 30}
for k, dz in EXPLODE.items():
    drive(PARTS[k], "delta_location", 2, "v * %d" % dz, "explosion")
drive(shelf, "delta_location", 2, "v * 22", "explosion")
for w in WIRES + [dio, res]:
    drive(w, "hide_viewport", None, "min(1, v * 1000)", "explosion")
    drive(w, "hide_render", None, "min(1, v * 1000)", "explosion")
for path in ("hide_viewport", "hide_render"):
    drive(coax, path, None, "min(1, v * 1000)", "deckel_offen")

# Animation: 1-40 Deckel auf, 60-110 Explosion
sc.frame_start, sc.frame_end = 1, 150
for f, d, e in ((1, 0, 0), (40, 1, 0), (60, 1, 0), (110, 1, 1), (150, 1, 1)):
    ctrl["deckel_offen"] = float(d)
    ctrl["explosion"] = float(e)
    ctrl.keyframe_insert('["deckel_offen"]', frame=f)
    ctrl.keyframe_insert('["explosion"]', frame=f)

# ------------------------------------------------------------------ Beschriftung (Draufsicht)
LABELS = {
    "bat": "Akku 1000 mAh", "tp": "TP4056 Lader", "esp": "ESP32-C3", "gps": "GPS ATGM336H",
    "imu": "IMU MPU-6050", "max": "Puls MAX30102", "sw": "Schalter", "ant": "GPS-Antenne (im Deckel)",
}
LABEL_OBJS = {}
LOFF = {"tp": (2.0, 3.0), "ant": (0, 0), "imu": (0, -2.0), "gps": (0, 0), "max": (0, -2.0), "sw": (-3.0, 0), "esp": (-1.0, -2.5)}
LROT = {"ant": 90, "sw": 90, "gps": 90}
for k, t in LABELS.items():
    cu = bpy.data.curves.new("L_" + k, 'FONT')
    cu.body = t
    cu.size = 2.3
    cu.align_x = 'CENTER'
    cu.align_y = 'CENTER'
    o = bpy.data.objects.new("Label_" + t, cu)
    LABEL_OBJS[k] = o
    C_LBL.objects.link(o)
    cu.materials.append(M["lbl"])
    ox, oy = LOFF.get(k, (0, 0))
    o.location = (POS[k][0] + ox, POS[k][1] + oy, 22.0)
    o.rotation_euler = (0, 0, math.radians(LROT.get(k, 0)))

# Aufräumen
for o in list(C_TMP.objects):
    bpy.data.objects.remove(o, do_unlink=True)
bpy.data.collections.remove(C_TMP)

# ------------------------------------------------------------------ Kollisionsprüfung
def aabb(e):
    lo = Vector((1e9, 1e9, 1e9))
    hi = -lo
    for o in [e] + list(e.children):
        if o.type != 'MESH':
            continue
        for c in o.bound_box:
            w = o.matrix_world @ Vector(c)
            lo = Vector(map(min, lo, w))
            hi = Vector(map(max, hi, w))
    return lo, hi


sc.frame_set(1)
bpy.context.view_layer.update()
REPORT = {"aabb": {}, "overlaps": []}
boxes = {k: aabb(e) for k, e in PARTS.items()}
for k, (lo, hi) in boxes.items():
    REPORT["aabb"][k] = [round(v, 2) for v in tuple(lo) + tuple(hi)]
keys = list(boxes)
for i in range(len(keys)):
    for j in range(i + 1, len(keys)):
        a, b = boxes[keys[i]], boxes[keys[j]]
        ov = [min(a[1][n], b[1][n]) - max(a[0][n], b[0][n]) for n in range(3)]
        if all(x > 0.05 for x in ov):
            REPORT["overlaps"].append([keys[i], keys[j], [round(x, 2) for x in ov]])

# ------------------------------------------------------------------ Kamera, Licht, Darstellung
world = bpy.data.worlds.new("Hintergrund")
world.color = (0.93, 0.94, 0.96)
sc.world = world
cam_d = bpy.data.cameras.new("Kamera")
cam_d.lens = 60
cam_d.clip_start = 1
cam_d.clip_end = 5000
cam = bpy.data.objects.new("Kamera", cam_d)
C_CAM.objects.link(cam)
tgt = bpy.data.objects.new("Kamera_Ziel", None)
C_CAM.objects.link(tgt)
tgt.location = (0, 0, 6)
con = cam.constraints.new('TRACK_TO')
con.target = tgt
con.track_axis = 'TRACK_NEGATIVE_Z'
con.up_axis = 'UP_Y'
sc.camera = cam
sun_d = bpy.data.lights.new("Sonne", 'SUN')
sun_d.energy = 3
sun = bpy.data.objects.new("Sonne", sun_d)
sun.rotation_euler = (math.radians(40), 0, math.radians(30))
C_CAM.objects.link(sun)

sc.render.engine = 'BLENDER_WORKBENCH'
sh = sc.display.shading
sh.light = 'STUDIO'
sh.color_type = 'MATERIAL'
sh.show_cavity = True
sh.show_object_outline = True
sh.show_shadows = False
sc.render.resolution_x, sc.render.resolution_y = 1600, 1100
sc.render.image_settings.file_format = 'PNG'

for scr in bpy.data.screens:
    for a in scr.areas:
        if a.type == 'VIEW_3D':
            for s in a.spaces:
                if s.type == 'VIEW_3D':
                    s.clip_start = 0.5
                    s.clip_end = 20000
                    s.shading.type = 'SOLID'
                    s.shading.color_type = 'MATERIAL'
                    s.shading.show_cavity = True
                    try:
                        s.region_3d.view_location = (0, 0, 6)
                        s.region_3d.view_distance = 190
                    except Exception:
                        pass

C_LBL.hide_render = True
C_LBL.hide_viewport = False


def render(name, cam_loc, frame=1, ortho=None, hide=(), labels=(), target_z=6.0, hide_colls=()):
    # Frame 1 = zu, Frame 50 = Deckel offen, Frame 120 = Explosion (siehe Keyframes)
    sc.frame_set(frame)
    hide = list(hide)
    for o in list(hide):
        hide += list(o.children_recursive)
    for o in hide:
        o.hide_render = True
    C_LBL.hide_render = not labels
    for k, o in LABEL_OBJS.items():
        o.hide_render = k not in labels
    for c in hide_colls:
        c.hide_render = True
    tgt.location.z = target_z
    cam.location = cam_loc
    if ortho:
        cam_d.type = 'ORTHO'
        cam_d.ortho_scale = ortho
    else:
        cam_d.type = 'PERSP'
    bpy.context.view_layer.update()
    sc.render.filepath = os.path.join(OUT_DIR, "renders", name + ".png")
    bpy.ops.render.render(write_still=True)
    for o in hide:
        o.hide_render = False
    for c in hide_colls:
        c.hide_render = False


if DO_RENDER and OUT_DIR:
    render("01_geschlossen", (120, -135, 105), 1)
    render("02_deckel_offen", (110, -150, 125), 50)
    render("03_explosion", (205, -250, 235), 120, target_z=28)
    render("04_unterseite_pulsfenster", (85, -110, -120), 1)
    render("05_draufsicht_verbauungsplan", (0, -0.01, 200), 1, ortho=78, hide=(lid,),
           labels=("bat", "ant", "sw"))
    render("06_draufsicht_unterste_ebene", (0, -0.01, 200), 1, ortho=78,
           hide=(lid, PARTS["ant"], shelf, PARTS["bat"], PARTS["sw"]),
           labels=("tp", "esp", "gps", "imu", "max"))

# Zurück auf Ausgangszustand
sc.frame_set(1)
tgt.location.z = 6.0
for o in LABEL_OBJS.values():
    o.hide_render = False
cam.location = (120, -135, 105)
cam_d.type = 'PERSP'
C_LBL.hide_render = True

if DO_STL and OUT_DIR:
    for o in (base, lid, shelf):
        for x in bpy.context.view_layer.objects:
            x.select_set(False)
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.wm.stl_export(filepath=os.path.join(OUT_DIR, "stl", o.name + ".stl"),
                              export_selected_objects=True, apply_modifiers=True)

result = REPORT
