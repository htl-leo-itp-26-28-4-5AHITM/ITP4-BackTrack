# BackTrack Tracker – Schaltplan (A3 quer), von Hand gesetzt mit matplotlib
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import Rectangle, Polygon, Circle
from matplotlib.backends.backend_pdf import PdfPages

LW = 1.1
BLUE, ORANGE, RED, GREY = "#1f4e9c", "#c25b00", "#b00000", "#555555"

fig = plt.figure(figsize=(420 / 25.4, 297 / 25.4))
ax = fig.add_axes([0, 0, 1, 1])
ax.set_xlim(0, 420); ax.set_ylim(0, 297); ax.set_aspect("equal"); ax.axis("off")
ax.add_patch(Rectangle((10, 10), 400, 277, fill=False, lw=1.2))


def W(*pts, c="k", lw=LW):
    xs, ys = zip(*pts)
    ax.plot(xs, ys, color=c, lw=lw, solid_capstyle="round")


def dot(x, y):
    ax.add_patch(Circle((x, y), 0.9, color="k", zorder=5))


def txt(x, y, s, fs=8, **kw):
    ax.text(x, y, s, fontsize=fs, **kw)


def box(x0, y0, x1, y1, title, sub=""):
    ax.add_patch(Rectangle((x0, y0), x1 - x0, y1 - y0, fill=True, facecolor="#f7f9fb", edgecolor="k", lw=1.3))
    txt((x0 + x1) / 2, y1 + 6.5, title, 9.5, ha="center", weight="bold")
    if sub:
        txt((x0 + x1) / 2, y1 + 2.2, sub, 7.5, ha="center", color=GREY)


def pin_l(x, y, name, stub=8):
    W((x - stub, y), (x, y)); txt(x + 1.5, y, name, 7.5, va="center")
    return (x - stub, y)


def pin_r(x, y, name, stub=8):
    W((x, y), (x + stub, y)); txt(x - 1.5, y, name, 7.5, va="center", ha="right")
    return (x + stub, y)


def tag(x, y, name, side="r", color=BLUE):
    """Netz-Label: side='r' -> Fahne zeigt nach rechts (Leitung kommt von links)."""
    w, h = 4.2 + 1.55 * len(name), 4.2
    if side == "r":
        pts = [(x, y), (x + 2, y + h / 2), (x + w, y + h / 2), (x + w, y - h / 2), (x + 2, y - h / 2)]
        tx = x + 2 + (w - 2) / 2
    else:
        pts = [(x, y), (x - 2, y + h / 2), (x - w, y + h / 2), (x - w, y - h / 2), (x - 2, y - h / 2)]
        tx = x - 2 - (w - 2) / 2
    ax.add_patch(Polygon(pts, closed=True, fill=True, facecolor="white", edgecolor=color, lw=1.0, zorder=4))
    txt(tx, y, name, 7, ha="center", va="center", color=color, zorder=6)


def gnd(x, y):
    W((x, y), (x, y - 3))
    for i, w in enumerate((3.2, 2.1, 1.0)):
        W((x - w, y - 3 - i * 1.1), (x + w, y - 3 - i * 1.1))


def v33(x, y):
    W((x, y), (x, y + 3), c=ORANGE)
    W((x - 2.4, y + 3), (x + 2.4, y + 3), c=ORANGE, lw=1.6)
    txt(x, y + 4.5, "+3V3", 7.5, ha="center", color=ORANGE, weight="bold")


def resistor_v(x, y_top, y_bot, label):
    zig = 12
    yt, yb = y_top - 3, y_bot + 3
    W((x, y_top), (x, yt))
    pts = [(x, yt)]
    for i in range(1, zig):
        pts.append((x + (1.6 if i % 2 else -1.6), yt - (yt - yb) * i / zig))
    pts.append((x, yb))
    W(*pts)
    W((x, yb), (x, y_bot))
    txt(x + 3.5, (y_top + y_bot) / 2, label, 7.5, va="center")


# =========================================================== Stromversorgung
txt(20, 270, "1  Stromversorgung", 11, weight="bold")
# Akku BT1 (vertikal, + oben)
bx = 35
W((bx, 228), (bx, 214))
W((bx - 5, 214), (bx + 5, 214), lw=1.6)
W((bx - 2.6, 210.5), (bx + 2.6, 210.5), lw=2.6)
W((bx, 210.5), (bx, 196))
txt(bx + 2.5, 216.5, "+", 9, weight="bold")
txt(bx - 26, 212, "BT1\nLiPo 3,7 V\n1000 mAh\n(523450)", 7.5, va="center")

# U1 TP4056
box(60, 188, 108, 236, "U1  TP4056", "USB-C-Lader mit Schutz")
W((bx, 228), (52, 228)); pin_l(60, 228, "B+")
W((bx, 196), (52, 196)); pin_l(60, 196, "B−")
out_p = pin_r(108, 228, "OUT+")
out_m = pin_r(108, 196, "OUT−")
txt(84, 212, "Ladebuchse\nUSB-C (5 V)\n← linke Seite", 7.5, ha="center", va="center", color=GREY)
gnd(out_m[0], out_m[1])

# Schalter SW1
W(out_p, (128, 228))
ax.add_patch(Circle((129, 228), 1.0, fill=False, lw=LW))
ax.add_patch(Circle((141, 228), 1.0, fill=False, lw=LW))
W((130, 228.4), (140, 233.5))
txt(135, 238, "SW1  SS12D00\nEIN/AUS", 7.5, ha="center")
W((142, 228), (158, 228))
dot(158, 228)
txt(158, 231.5, "VBAT_SW", 6.5, ha="center", color=GREY)

# D1 Schottky
W((158, 228), (168, 228))
ax.add_patch(Polygon([(168, 232), (168, 224), (176, 228)], closed=True, facecolor="white", edgecolor="k", lw=LW))
W((176, 232.5), (176, 223.5), lw=1.4)
W((176, 232.5), (177.4, 232.5), lw=1.4); W((176, 223.5), (174.6, 223.5), lw=1.4)
txt(172, 238, "D1  1N5817\n(Schottky)", 7.5, ha="center")
txt(178, 221, "Kathode / Ring", 6, color=GREY)
W((176, 228), (222, 228))
txt(199, 230, "+5V_ESP", 7, ha="center", color=RED)

# Spannungsteiler
resistor_v(158, 228, 205, "R1\n100 kΩ")
dot(158, 196)
W((158, 205), (158, 196))
resistor_v(158, 196, 172, "R2\n100 kΩ")
gnd(158, 172)
W((158, 196), (222, 196))
txt(190, 198, "VBAT_MESS (= Akku / 2)", 7, ha="center", color=BLUE)

# =========================================================== ESP32
txt(205, 270, "2  Mikrocontroller", 11, weight="bold")
box(230, 150, 282, 240, "U2  ESP32-C3 SuperMini", "WLAN/BLE · 4 MB Flash")
pin_l(230, 228, "5V")
v = pin_l(230, 216, "3V3"); W(v, (214, 216), c="k"); v33(214, 216)
gl = pin_l(230, 160, "GND"); gnd(gl[0], gl[1])
pin_l(230, 196, "GPIO3 (ADC)")
# Kabel 5V und VBAT_MESS ankommen
W((222, 228), (222, 228))
nets_r = [(228, "GPIO6", "SDA"), (218, "GPIO7", "SCL"), (208, "GPIO20 (RX)", "GPS_TX"),
          (198, "GPIO21 (TX)", "GPS_RX"), (182, "GPIO4", "INT_PULS"), (172, "GPIO5", "INT_IMU")]
for y, n, net in nets_r:
    e = pin_r(282, y, n)
    tag(e[0], e[1], net, "r")
txt(250, 167, "USB-C: Programmieren / Daten\n(rechte Gehäuseseite)", 7, ha="center", color=GREY)
txt(250, 180, "GPIO2 / 8 / 9 frei lassen\n(Boot-Pins)", 6.5, ha="center", color=GREY)

# =========================================================== Sensoren
txt(305, 270, "3  Sensoren (alle an +3V3)", 11, weight="bold")


def sensor(x0, ytop, title, sub, pins, extra=None):
    n = len(pins)
    y1, y0 = ytop, ytop - 10 * n - 6
    box(x0, y0, x0 + 46, y1, title, sub)
    for i, (pname, net) in enumerate(pins):
        y = y1 - 8 - i * 10
        e = pin_l(x0, y, pname)
        if net == "+3V3":
            W(e, (e[0] - 4, e[1])); v33(e[0] - 4, e[1])
        elif net == "GND":
            gnd(e[0], e[1])
        elif net:
            tag(e[0], e[1], net, "l")
        else:
            txt(e[0] - 1, e[1], "n.c.", 6.5, ha="right", va="center", color=GREY)
    return y0


y = sensor(350, 258, "U3  ATGM336H GPS", "UART 115200 Baud · 10 Hz",
           [("VCC", "+3V3"), ("GND", "GND"), ("TX", "GPS_TX"), ("RX", "GPS_RX"), ("PPS", None)])
# Antenne
W((396, 248), (402, 248)); W((402, 248), (402, 254))
ax.add_patch(Polygon([(398, 254), (406, 254), (402, 260)], closed=True, fill=False, lw=LW))
txt(398.5, 243, "ANT\nIPEX", 6.5, color=GREY)
y = sensor(350, 186, "U4  GY-521 MPU-6050", "I²C-Adresse 0x68",
           [("VCC", "+3V3"), ("GND", "GND"), ("SCL", "SCL"), ("SDA", "SDA"), ("INT", "INT_IMU"), ("AD0", None)])
y = sensor(350, 104, "U5  GY-MAX30102", "I²C 0x57 · Sensor zur Haut",
           [("VIN", "+3V3"), ("GND", "GND"), ("SCL", "SCL"), ("SDA", "SDA"), ("INT", "INT_PULS")])

# =========================================================== Stückliste + Hinweise
txt(20, 150, "Stückliste", 10, weight="bold")
bom = [("BT1", "LiPo 3,7 V 1000 mAh 523450, PH2.0"), ("U1", "TP4056 USB-C mit DW01-Schutz"),
       ("SW1", "Schiebeschalter SS12D00"), ("D1", "Schottky-Diode 1N5817 (oder SS14)"),
       ("R1, R2", "Widerstand 100 kΩ, 1/4 W"), ("U2", "ESP32-C3 SuperMini"),
       ("U3", "ATGM336H GPS + Keramikantenne"), ("U4", "GY-521 MPU-6050"), ("U5", "GY-MAX30102")]
for i, (r, d) in enumerate(bom):
    yy = 142 - i * 6
    txt(20, yy, r, 7.5, weight="bold"); txt(40, yy, d, 7.5)
    W((20, yy - 2.5), (150, yy - 2.5), c="#cccccc", lw=0.4)

txt(160, 150, "Hinweise", 10, weight="bold")
notes = [
    "• Gleiche Netznamen (Fahnen) sind miteinander verbunden.",
    "• D1 ist Pflicht: Der 5V-Pin des SuperMini hängt direkt an USB-C.",
    "  Ohne Diode drückt das USB-Kabel 5 V in den Akkuausgang.",
    "• Verbraucher nur an OUT+/OUT− des TP4056, nie an B+/B−.",
    "• VBAT_MESS = Akkuspannung / 2  (4,2 V → 2,1 V an GPIO3).",
    "• I²C: SDA = GPIO6, SCL = GPIO7 · beide Module haben Pull-ups.",
    r"• GPS: \$PCAS01,5 (115200 Baud), \$PCAS02,100 (10 Hz).",
    "• MAX30102: Falls I²C nicht antwortet, Pull-up-Jumper auf 3,3 V prüfen.",
    "• Stromaufnahme ca. 60–80 mA → 1000 mAh reichen ca. 10–12 h.",
]
for i, n in enumerate(notes):
    txt(160, 142 - i * 6, n, 7.5)

# Titelblock
ax.add_patch(Rectangle((250, 10), 160, 26, fill=False, lw=1.0))
W((250, 23), (410, 23), lw=0.6)
txt(255, 29.5, "BackTrack Tracker – Schaltplan", 13, weight="bold", va="center")
txt(255, 16.5, "HTL Leonding · ITP 4AHITM · Stand 16.12.2026", 7.5, va="center")
txt(405, 16.5, "Blatt 1/1", 7.5, va="center", ha="right")

with PdfPages("out/BackTrack_Schaltplan.pdf") as pdf:
    pdf.savefig(fig)
fig.savefig("out/BackTrack_Schaltplan.png", dpi=160)
print("ok")
