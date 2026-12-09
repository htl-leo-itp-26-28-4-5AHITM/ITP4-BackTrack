// BackTrack – Logo-Entwürfe #11 (B mit Rückpfeil) und #10 (GPS-Laufspur)
// Ausführen in Illustrator: Datei > Skripten > Anderes Skript... (Strg+F12)
// Erzeugt zwei Dateien im Ordner dieses Skripts:
//   BackTrack_Logos_LiveText.ai  (Schrift bleibt editierbar)
//   BackTrack_Logos_final.ai     (Schrift in Pfade umgewandelt)
#target illustrator

var OUT = File($.fileName).parent;
var LOG = [];
function log(s) { LOG.push(s); }

function rgb(r, g, b) { var c = new RGBColor(); c.red = r; c.green = g; c.blue = b; return c; }
var ORANGE = rgb(255, 90, 31);
var ANTHRA = rgb(18, 22, 28);
var WHITE = rgb(255, 255, 255);
var BLACK = rgb(0, 0, 0);

app.coordinateSystem = CoordinateSystem.DOCUMENTCOORDINATESYSTEM;
app.userInteractionLevel = UserInteractionLevel.DONTDISPLAYALERTS;

var doc = app.documents.add(DocumentColorSpace.RGB, 520, 240);
var bgLayer = doc.layers[0]; bgLayer.name = "Hintergrund";
var logoLayer = doc.layers.add(); logoLayer.name = "Logos";
var noteLayer = doc.layers.add(); noteLayer.name = "Beschriftung";

// ---------- Schrift ----------
function pickFont(names) {
    for (var i = 0; i < names.length; i++) {
        try { var f = app.textFonts.getByName(names[i]); log("Schrift: " + names[i]); return f; } catch (e) {}
    }
    return null;
}
var FONT_BOLD = pickFont(["Archivo-ExtraBold", "Archivo-Bold", "ArchivoBlack-Regular", "Montserrat-ExtraBold", "Arial-BoldMT"]);
var FONT_NOTE = pickFont(["Archivo-Regular", "ArialMT"]);

// ---------- Helfer ----------
// pts: [[ax,ay, lx,ly, rx,ry, corner?], ...]  (Koordinaten y nach oben)
function bez(parent, pts, closed, ox, oy, s) {
    var p = parent.pathItems.add();
    for (var i = 0; i < pts.length; i++) {
        var q = pts[i];
        var pp = p.pathPoints.add();
        pp.anchor = [ox + q[0] * s, oy + q[1] * s];
        pp.leftDirection = [ox + (q.length > 2 ? q[2] : q[0]) * s, oy + (q.length > 2 ? q[3] : q[1]) * s];
        pp.rightDirection = [ox + (q.length > 2 ? q[4] : q[0]) * s, oy + (q.length > 2 ? q[5] : q[1]) * s];
        pp.pointType = (q.length > 6 && q[6]) || q.length <= 2 ? PointType.CORNER : PointType.SMOOTH;
    }
    p.closed = closed;
    return p;
}
function fillIt(p, c) { p.filled = true; p.fillColor = c; p.stroked = false; return p; }
function strokeIt(p, c, w, cap, join) {
    p.filled = false; p.stroked = true; p.strokeColor = c; p.strokeWidth = w;
    p.strokeCap = cap || StrokeCap.BUTTENDCAP; p.strokeJoin = join || StrokeJoin.MITERENDJOIN;
    return p;
}
function circle(parent, cx, cy, r, ox, oy, s) {
    // top, left, width, height
    return parent.pathItems.ellipse(oy + (cy + r) * s, ox + (cx - r) * s, 2 * r * s, 2 * r * s);
}
function selectOnly(items) {
    doc.selection = null;
    for (var i = 0; i < items.length; i++) items[i].selected = true;
}
// Objekt > Pfad > Konturlinie
function outlineStroke(p) {
    selectOnly([p]);
    app.executeMenuCommand("OffsetPath v22");
    app.redraw();
    return doc.selection[0];
}
// Pathfinder (live) + Umwandeln
function pathfinder(items, cmd) {
    selectOnly(items);
    app.executeMenuCommand(cmd);
    app.executeMenuCommand("expandStyle");
    app.redraw();
    return doc.selection[0];
}
function unite(items) { return pathfinder(items, "Live Pathfinder Add"); }
function minusFront(items) { return pathfinder(items, "Live Pathfinder Subtract"); }

function recolor(item, c) {
    switch (item.typename) {
        case "PathItem": if (item.filled || !item.stroked) { item.filled = true; item.fillColor = c; } if (item.stroked) item.strokeColor = c; break;
        case "CompoundPathItem": for (var i = 0; i < item.pathItems.length; i++) { item.pathItems[i].filled = true; item.pathItems[i].fillColor = c; } break;
        case "GroupItem": for (var j = 0; j < item.pageItems.length; j++) recolor(item.pageItems[j], c); break;
        case "TextFrame": item.textRange.characterAttributes.fillColor = c; break;
    }
}
function textAt(parent, str, size, font, color, x, baselineY, tracking) {
    var t = parent.textFrames.pointText([x, baselineY]);
    t.contents = str;
    var a = t.textRange.characterAttributes;
    a.size = size; if (font) a.textFont = font; a.fillColor = color;
    a.tracking = tracking || 0;
    try { a.kerningMethod = AutoKernType.OPTICAL; } catch (e) {}
    return t;
}
function centerIn(item, rect) {
    var b = item.visibleBounds; // l,t,r,b
    var cx = (rect[0] + rect[2]) / 2, cy = (rect[1] + rect[3]) / 2;
    item.translate(cx - (b[0] + b[2]) / 2, cy - (b[1] + b[3]) / 2);
}
function makeGroup(items, name) {
    var g = logoLayer.groupItems.add(); g.name = name;
    for (var i = items.length - 1; i >= 0; i--) items[i].move(g, ElementPlacement.PLACEATBEGINNING);
    return g;
}

// ---------- Logo #11: B mit kreisförmigem Rückpfeil + "TRACK" ----------
// Bildmarke ca. 67 x 100 Einheiten
function markB(ox, oy, s, color) {
    var L = logoLayer;
    var stem = fillIt(L.pathItems.rectangle(oy + 100 * s, ox + 0, 16 * s, 46 * s), color); // Stamm 54..100
    var k = 0.5523 * 16;
    var bowl = strokeIt(bez(L, [
        [8, 93], [36, 93, 36, 93, 36 + k, 93],
        [52, 77, 52, 77 + k, 52, 77 - k],
        [36, 61, 36 + k, 61, 36, 61], [8, 61]
    ], false, ox, oy, s), color, 14 * s);
    var r = 22, c = 0.5523 * r;
    var ring = strokeIt(bez(L, [
        [30, 52, 30, 52, 30 + c, 52],
        [52, 30, 52, 30 + c, 52, 30 - c],
        [30, 8, 30 + c, 8, 30 - c, 8],
        [8, 30, 8, 30 - c, 8, 30]
    ], false, ox, oy, s), color, 14 * s);
    var head = fillIt(bez(L, [[-8, 29.5], [24, 29.5], [8, 47]], true, ox, oy, s), color);
    var b2 = outlineStroke(bowl);
    var r2 = outlineStroke(ring);
    var m = unite([stem, b2, r2, head]);
    m.name = "Bildmarke B";
    return m;
}
function logoA(rect, s, markColor, textColor, withText) {
    var ox = 0, oy = 0;
    var parts = [markB(ox, oy, s, markColor)];
    if (withText) parts.push(textAt(logoLayer, "TRACK", 74 * s, FONT_BOLD, textColor, ox + 72 * s, oy + 0, 20));
    var g = makeGroup(parts, "Logo #11");
    centerIn(g, rect);
    return g;
}

// ---------- Logo #10: Linse mit GPS-Laufspur + "BACKTRACK" ----------
function logoB(rect, s, accent, textColor) {
    var ox = 0, oy = 0, L = logoLayer;
    // Linse (Vesica) 280 x 132
    var lens = strokeIt(bez(L, [
        [0, 0, 34, -40, 34, 40, true],
        [140, 66, 64, 66, 216, 66],
        [280, 0, 246, 40, 246, -40, true],
        [140, -66, 216, -66, 64, -66]
    ], true, ox, oy, s), accent, 6 * s, StrokeCap.BUTTENDCAP, StrokeJoin.MITERENDJOIN);
    var lensRing = outlineStroke(lens);
    lensRing.name = "Rahmen";

    // Laufspur
    var P = [[46, -12], [82, -24], [112, -6], [146, -38], [178, -16], [214, -30], [240, -8]];
    var track = strokeIt(bez(L, P, false, ox, oy, s), accent, 5 * s, StrokeCap.ROUNDENDCAP, StrokeJoin.ROUNDENDJOIN);
    var t2 = outlineStroke(track);
    var dots = [], holes = [];
    for (var i = 1; i < P.length; i++) {
        var rr = (i == P.length - 1) ? 9 : 7;
        dots.push(fillIt(circle(L, P[i][0], P[i][1], rr, ox, oy, s), accent));
        if (i != P.length - 1) holes.push(fillIt(circle(L, P[i][0], P[i][1], 3, ox, oy, s), accent));
    }
    var u = unite([t2].concat(dots));
    var spur = minusFront([u].concat(holes));
    spur.name = "Laufspur";

    var txt = textAt(L, "BACKTRACK", 30 * s, FONT_BOLD, textColor, 0, 0, 40);
    // Text horizontal zentrieren, Grundlinie bei y = 8
    var tb = txt.visibleBounds;
    txt.translate(ox + 140 * s - (tb[0] + tb[2]) / 2, oy + 8 * s - txt.anchor[1]);

    var g = makeGroup([lensRing, spur, txt], "Logo #10");
    centerIn(g, rect);
    return g;
}

// ---------- Zeichenflächen ----------
var W = 520, H = 240, GAP = 40;
function abRect(col, row) { var l = col * (W + GAP), t = -row * (H + GAP + 30); return [l, t, l + W, t - H]; }
function addBoard(col, row, name) {
    var r = abRect(col, row);
    var ab = (col == 0 && row == 0) ? doc.artboards[0] : doc.artboards.add(r);
    ab.artboardRect = r; ab.name = name;
    return r;
}
function darkBg(r) {
    var bg = bgLayer.pathItems.rectangle(r[1], r[0], r[2] - r[0], r[1] - r[3]);
    fillIt(bg, ANTHRA); bg.name = "Hintergrund dunkel";
}
function label(r, str) {
    if (!FONT_NOTE) return;
    var t = noteLayer.textFrames.pointText([r[0], r[1] + 10]);
    t.contents = str; t.textRange.characterAttributes.size = 10;
    t.textRange.characterAttributes.textFont = FONT_NOTE; t.textRange.characterAttributes.fillColor = rgb(120, 120, 120);
}

var r;
// Reihe 1: Logo #11
r = addBoard(0, 0, "11_Farbe");        label(r, "#11 Farbe");              logoA(r, 1.3, ORANGE, ANTHRA, true);
r = addBoard(1, 0, "11_SchwarzWeiss"); label(r, "#11 Schwarz-Weiß");       logoA(r, 1.3, BLACK, BLACK, true);
r = addBoard(2, 0, "11_Dunkel");       label(r, "#11 auf dunklem Grund");  darkBg(r); logoA(r, 1.3, ORANGE, WHITE, true);
r = addBoard(3, 0, "11_Klein");        label(r, "#11 Größentest (50 / 25 / 12 %, Bildmarke 24 px / 16 px)");
var a1 = logoA([r[0] + 20, r[1] - 20, r[0] + 300, r[1] - 120], 0.5, ORANGE, ANTHRA, true);
var a2 = logoA([r[0] + 20, r[1] - 130, r[0] + 200, r[1] - 200], 0.25, ORANGE, ANTHRA, true);
var a3 = logoA([r[0] + 210, r[1] - 130, r[0] + 330, r[1] - 200], 0.125, ORANGE, ANTHRA, true);
var a4 = logoA([r[0] + 360, r[1] - 60, r[0] + 420, r[1] - 120], 0.24, ORANGE, ANTHRA, false);
var a5 = logoA([r[0] + 430, r[1] - 60, r[0] + 480, r[1] - 120], 0.16, ORANGE, ANTHRA, false);

// Reihe 2: Logo #10
r = addBoard(0, 1, "10_Farbe");        label(r, "#10 Farbe");              logoB(r, 1.4, ORANGE, ANTHRA);
r = addBoard(1, 1, "10_SchwarzWeiss"); label(r, "#10 Schwarz-Weiß");       logoB(r, 1.4, BLACK, BLACK);
r = addBoard(2, 1, "10_Dunkel");       label(r, "#10 auf dunklem Grund");  darkBg(r); logoB(r, 1.4, ORANGE, WHITE);
r = addBoard(3, 1, "10_Klein");        label(r, "#10 Größentest (60 / 30 / 15 %)");
logoB([r[0] + 20, r[1] - 20, r[0] + 300, r[1] - 120], 0.6, ORANGE, ANTHRA);
logoB([r[0] + 300, r[1] - 30, r[0] + 500, r[1] - 110], 0.3, ORANGE, ANTHRA);
logoB([r[0] + 20, r[1] - 140, r[0] + 200, r[1] - 220], 0.15, ORANGE, ANTHRA);

bgLayer.locked = true;
noteLayer.locked = true;
doc.selection = null;

// ---------- Speichern ----------
function saveAI(name) {
    var o = new IllustratorSaveOptions();
    o.pdfCompatible = true; o.embedICCProfile = false;
    o.saveMultipleArtboards = false;
    var f = new File(OUT.fsName + "/" + name);
    doc.saveAs(f, o);
    log("gespeichert: " + f.fsName);
}
saveAI("BackTrack_Logos_LiveText.ai");

// Schrift in Pfade umwandeln (nur Logo-Ebene)
noteLayer.locked = false;
var tf = [];
for (var i = 0; i < logoLayer.textFrames.length; i++) tf.push(logoLayer.textFrames[i]);
for (var j = 0; j < tf.length; j++) { var og = tf[j].createOutline(); og.name = "Schrift (Pfade)"; }
noteLayer.locked = true;
log("Textrahmen umgewandelt: " + tf.length);
saveAI("BackTrack_Logos_final.ai");

var lf = new File(OUT.fsName + "/log.txt"); lf.encoding = "UTF-8"; lf.open("w"); lf.write(LOG.join("\n")); lf.close();
