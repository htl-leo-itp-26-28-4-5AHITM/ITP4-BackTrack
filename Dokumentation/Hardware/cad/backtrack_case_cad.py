# BackTrack Gehäuse als CAD-Modell (CadQuery -> STEP für Fusion 360). Einheit: mm.
# Gleiche Maße wie backtrack_blender_build.py (Version mit 1000-mAh-Akku 523450).
import cadquery as cq

IN_X, IN_Y, WALL = 59.0, 39.0, 2.0
OUT_X, OUT_Y = IN_X + 2 * WALL, IN_Y + 2 * WALL
R_OUT, R_IN = 4.0, 2.0
Z_BOSS, Z_FLOOR = 1.5, 3.1
Z_SHELF0, Z_SHELF1 = 8.2, 9.2
Z_RIM, LID_T, LIP_H = 15.0, 1.8, 3.0
MAX_C = (-5.0, -9.5)           # Pulssensor-Mitte
TP_USB = (10.65, 5.73)         # Ladebuchse (y, z-Mitte)
ESP_USB = (9.85, 5.73)         # USB-C ESP32
SW = (13.5, 11.0)              # Schalter-Schlitz (y, z-Mitte)
GPS_C = (-22.0, -10.5)
GPS_CELL = (-25.0, -7.5)
BAT = (-3.0, 0.0, 50.0, 34.0)  # Akku-Mitte + Maße


def rrect(w, h, r, z0, z1, x=0.0, y=0.0):
    return cq.Workplane("XY").workplane(offset=z0).center(x, y).rect(w, h).extrude(z1 - z0).edges("|Z").fillet(r)


def box(sx, sy, sz, x, y, z0):
    return cq.Workplane("XY").box(sx, sy, sz, centered=(True, True, False)).translate((x, y, z0))


def cyl(r, h, x, y, z0):
    return cq.Workplane("XY").workplane(offset=z0).center(x, y).circle(r).extrude(h)


def wall_slot(x0, x1, y, z, w, h, r):
    return (cq.Workplane("YZ").workplane(offset=x0).center(y, z).rect(w, h).extrude(x1 - x0)
            .edges("|X").fillet(r))


# ---------------------------------------------------------------- Unterteil
base = rrect(OUT_X, OUT_Y, R_OUT, Z_BOSS, Z_RIM).faces(">Z or <Z").edges().fillet(0.8)

boss = rrect(20, 20, 5, 0.0, Z_BOSS + 0.2, *MAX_C).faces("<Z").edges().fillet(0.6)
base = base.union(boss)
for fx, fy in ((-23, 13), (23, 13), (23, -14), (-23, -14)):
    base = base.union(cyl(3.5, Z_BOSS + 0.2, fx, fy, 0.0).faces("<Z").edges().fillet(0.6))
for s in (1, -1):
    lug = rrect(33.0, 8.0, 1.5, Z_BOSS, 6.0, 0, s * (OUT_Y / 2 + 3.5)).faces(">Z").edges().fillet(0.6)
    slot = rrect(27.0, 4.0, 0.8, -2, 10, 0, s * (OUT_Y / 2 + 2.0))
    lug = lug.cut(slot)
    base = base.union(lug)

base = base.cut(rrect(IN_X, IN_Y, R_IN, Z_FLOOR, 40))

for x, y in ((2.95, 12.0), (2.95, 5.0), (-13.8, -10.0), (5.0, -10.0)):
    base = base.union(cyl(1.3, Z_SHELF0 - Z_FLOOR + 0.1, x, y, Z_FLOOR - 0.1))
for s in (1, -1):
    base = base.union(box(52.0, 1.2, 0.8, 0, s * (IN_Y / 2 - 0.6), Z_SHELF0 - 0.8))
    base = base.union(box(1.0, 12.0, 0.95, GPS_C[0] + s * 6.1, GPS_C[1], Z_FLOOR - 0.1))

base = (base.cut(box(14.7, 14.6, 5.0, *MAX_C, 1.75))
            .cut(rrect(6.4, 4.0, 0.8, -1.0, 2.5, MAX_C[0], MAX_C[1] - 3.0))
            .cut(cyl(2.7, 2.0, *GPS_CELL, Z_FLOOR - 0.7)))

xl, xr = -IN_X / 2, IN_X / 2
base = (base
        .cut(wall_slot(xl - 4, xl + 2, *TP_USB, 10.0, 4.2, 1.4))
        .cut(wall_slot(xl - 6, xl - WALL + 1.0, *TP_USB, 12.5, 6.6, 2.0))
        .cut(wall_slot(xr - 2, xr + 4, *ESP_USB, 10.0, 4.2, 1.4))
        .cut(wall_slot(xr + WALL - 1.0, xr + 6, *ESP_USB, 12.5, 6.6, 2.0))
        .cut(wall_slot(xr - 2, xr + 4, *SW, 6.0, 2.6, 0.8))
        .cut(box(40, 0.5, 0.6, 0, IN_Y / 2 + 0.25, Z_RIM - 2.1))
        .cut(box(40, 0.5, 0.6, 0, -IN_Y / 2 - 0.25, Z_RIM - 2.1))
        .cut(rrect(10, 4, 1.5, Z_RIM - 0.8, Z_RIM + 2, 0, -OUT_Y / 2)))

# ---------------------------------------------------------------- Zwischenboden
bx = BAT[0] - BAT[2] / 2
shelf = rrect(IN_X - 0.4, IN_Y - 0.4, R_IN - 0.2, Z_SHELF0, Z_SHELF1)
frame = (rrect(BAT[2] + 2.6, BAT[3] + 2.6, 1.5, Z_SHELF1 - 0.1, Z_SHELF1 + 1.2, BAT[0], BAT[1])
         .cut(rrect(BAT[2] + 0.4, BAT[3] + 0.4, 1.0, Z_SHELF0, Z_SHELF1 + 5, BAT[0], BAT[1]))
         .cut(box(4, 10, 5, bx - 1.0, 0, Z_SHELF1 - 1)))
shelf = shelf.union(frame)
for (w, h, x, y) in ((2.0, 3.0, bx - 0.9, -1.0), (2.4, 3.6, 24.6, 17.4), (2.4, 2.4, 24.4, -0.7)):
    shelf = shelf.cut(rrect(w, h, 0.8, 0, 20, x, y))
for x, y in ((-20, 10), (-20, -10), (12, 10), (12, -10)):
    shelf = shelf.cut(cyl(1.0, 20, x, y, 0))

# ---------------------------------------------------------------- Deckel
lid = rrect(OUT_X, OUT_Y, R_OUT, Z_RIM, Z_RIM + LID_T).faces(">Z").edges().fillet(0.8)
lip = (rrect(IN_X - 0.4, IN_Y - 0.4, R_IN - 0.2, Z_RIM - LIP_H, Z_RIM + 0.1)
       .cut(rrect(IN_X - 2.8, IN_Y - 2.8, 0.6, Z_RIM - LIP_H - 1, Z_RIM + 1))
       .cut(box(9, IN_Y + 2, 10, IN_X / 2 - 2.5, 0, Z_RIM - 6)))
lid = lid.union(lip)
for s in (1, -1):
    lid = lid.union(box(30, 0.5, 0.45, 0, s * (IN_Y / 2 - 0.05), Z_RIM - 2.05))
lid = lid.union(box(7.0, 0.8, 2.2, 25.8, -2.0 + 11.6, Z_RIM - 2.1))   # Anschlag GPS-Antenne
# Logo-Gravur (BACK / Linie / TRACK), 48 x 19,5 mm, 0,6 mm tief
import json, os
LOGO_DEPTH = 0.6
LOGO = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "backtrack_logo_mm.json")))
logo = None
z0 = Z_RIM + LID_T - LOGO_DEPTH
for part in LOGO:
    body = cq.Workplane("XY").workplane(offset=z0).polyline(part["ext"]).close().extrude(LOGO_DEPTH + 1)
    for h in part["holes"]:
        body = body.cut(cq.Workplane("XY").workplane(offset=z0 - 1).polyline(h).close().extrude(LOGO_DEPTH + 3))
    logo = body if logo is None else logo.union(body)
lid = lid.cut(logo)

parts = {"Gehaeuse_Unterteil": base, "Zwischenboden": shelf, "Gehaeuse_Deckel": lid}
