// Wandelt alle Texte auf der Ebene "Logos" in Pfade um (Schrift > In Pfade umwandeln)
#target illustrator
var doc = app.activeDocument;
var L = doc.layers.getByName("Logos");
var tf = [];
for (var i = 0; i < L.textFrames.length; i++) tf.push(L.textFrames[i]);
for (var j = 0; j < tf.length; j++) { var g = tf[j].createOutline(); g.name = "Wortmarke (Pfade)"; }
doc.selection = null;
