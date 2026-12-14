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

# Logo-Konturen in mm (aus dem BackTrack-Logo vektorisiert): Liste von {ext: [[x,y],...], holes: [[[x,y],...]]}
LOGO = [{"ext":[[-23.97,-4.094],[-24.027,-4.07],[-24.058,-4.01],[-24.08,-3.691],[-24.058,-3.371],[-24.027,-3.31],[-23.97,-3.287],[-18.978,-3.267],[-7.106,-3.256],[22.593,-3.272],[23.966,-3.284],[24.028,-3.322],[24.063,-3.383],[24.08,-3.615],[24.066,-3.987],[24.028,-4.059],[23.952,-4.098],[18.942,-4.117],[-0.022,-4.127],[-18.978,-4.114]],"holes":[]},{"ext":[[14.479,-1.226],[11.268,-1.239],[10.842,-1.218],[10.718,-1.192],[10.641,-1.148],[10.59,-1.047],[10.612,-0.712],[10.644,-0.626],[10.688,-0.576],[10.782,-0.541],[11.166,-0.51],[11.333,-0.466],[11.569,-0.329],[11.709,-0.158],[11.751,0.065],[11.765,0.313],[11.778,1.231],[11.777,7.199],[11.77,7.875],[11.749,8.259],[11.704,8.381],[11.648,8.465],[11.54,8.577],[11.458,8.633],[11.201,8.714],[10.766,8.779],[10.664,8.841],[10.615,8.937],[10.594,9.093],[10.598,9.313],[10.636,9.416],[10.707,9.462],[10.917,9.477],[13.156,9.49],[14.43,9.479],[14.595,9.464],[14.646,9.448],[14.688,9.411],[14.727,9.273],[14.733,9.087],[14.711,8.921],[14.661,8.829],[14.558,8.78],[14.057,8.704],[13.923,8.661],[13.811,8.588],[13.669,8.452],[13.599,8.353],[13.575,8.278],[13.545,7.987],[13.535,7.423],[13.549,4.89],[14.152,5.442],[14.493,5.729],[15.12,6.31],[15.516,6.65],[16.124,7.213],[16.652,7.671],[17.447,8.4],[17.559,8.527],[17.605,8.618],[17.587,8.679],[16.986,8.774],[16.904,8.807],[16.854,8.851],[16.802,8.972],[16.788,9.158],[16.806,9.362],[16.823,9.411],[16.858,9.448],[17.035,9.476],[17.472,9.486],[19.896,9.488],[20.293,9.466],[20.4,9.44],[20.468,9.397],[20.516,9.3],[20.51,9.07],[20.476,8.912],[20.404,8.814],[20.253,8.764],[19.715,8.71],[19.489,8.673],[19.203,8.585],[18.982,8.453],[18.346,7.94],[17.562,7.255],[14.766,4.771],[14.7,4.683],[14.716,4.636],[14.762,4.579],[15.428,3.892],[18.089,1.202],[19.374,-0.075],[19.561,-0.213],[19.902,-0.379],[20.291,-0.486],[20.792,-0.547],[20.911,-0.606],[20.974,-0.706],[20.993,-0.829],[20.988,-1.04],[20.944,-1.164],[20.89,-1.206],[20.799,-1.225],[20.329,-1.239],[18.493,-1.234],[18.236,-1.22],[18.131,-1.192],[18.017,-1.101],[17.628,-0.723],[15.224,1.741],[13.559,3.386],[13.547,-0.017],[13.687,-0.266],[13.791,-0.37],[13.912,-0.451],[14.047,-0.495],[14.548,-0.539],[14.663,-0.575],[14.704,-0.633],[14.734,-0.745],[14.737,-0.941],[14.712,-1.078],[14.687,-1.139],[14.642,-1.193]],"holes":[]},{"ext":[[9.207,-9.687],[8.204,-9.678],[8.072,-9.655],[8.037,-9.63],[8.012,-9.586],[7.987,-9.398],[7.996,-9.293],[8.025,-9.201],[8.11,-9.106],[8.296,-9.05],[8.319,-9.025],[8.33,-8.97],[8.341,-6.946],[8.269,-6.891],[8.102,-6.855],[8.032,-6.79],[8.003,-6.723],[7.989,-6.624],[7.991,-6.454],[8.012,-6.383],[8.057,-6.329],[8.118,-6.297],[8.298,-6.271],[9.265,-6.27],[9.418,-6.286],[9.492,-6.319],[9.542,-6.373],[9.575,-6.445],[9.589,-6.546],[9.579,-6.675],[9.551,-6.755],[9.491,-6.829],[9.421,-6.868],[9.303,-6.886],[9.285,-6.905],[9.262,-7.053],[9.269,-7.274],[9.758,-6.82],[9.773,-6.426],[9.814,-6.351],[9.872,-6.309],[10.046,-6.272],[10.795,-6.267],[11.0,-6.282],[11.115,-6.324],[11.173,-6.393],[11.194,-6.511],[11.188,-6.684],[11.165,-6.762],[11.132,-6.813],[11.047,-6.864],[10.871,-6.884],[10.778,-6.911],[10.598,-7.013],[9.795,-7.697],[9.676,-7.825],[10.125,-8.312],[10.728,-8.907],[10.919,-9.045],[11.144,-9.088],[11.256,-9.163],[11.306,-9.246],[11.331,-9.345],[11.329,-9.509],[11.306,-9.578],[11.222,-9.653],[11.081,-9.682],[10.529,-9.684],[10.333,-9.671],[10.247,-9.65],[10.051,-9.475],[9.266,-8.69],[9.262,-8.9],[9.285,-9.049],[9.312,-9.072],[9.448,-9.096],[9.514,-9.15],[9.574,-9.28],[9.586,-9.441],[9.558,-9.557],[9.486,-9.648],[9.405,-9.675]],"holes":[]},{"ext":[[3.486,-1.327],[2.934,-1.172],[2.53,-1.035],[1.758,-0.647],[1.197,-0.282],[0.695,0.143],[0.231,0.647],[-0.172,1.186],[-0.462,1.725],[-0.705,2.331],[-0.874,2.946],[-0.95,3.451],[-0.967,3.844],[-0.964,4.273],[-0.941,4.625],[-0.895,4.927],[-0.751,5.519],[-0.537,6.095],[-0.255,6.651],[0.095,7.188],[0.462,7.649],[0.783,7.985],[1.165,8.313],[1.694,8.695],[2.263,9.023],[2.863,9.294],[3.35,9.463],[3.916,9.608],[4.502,9.701],[5.109,9.744],[5.739,9.737],[6.243,9.697],[6.84,9.61],[7.474,9.487],[8.206,9.306],[8.652,9.253],[8.761,9.269],[8.836,9.309],[8.879,9.365],[8.936,9.506],[9.032,9.581],[9.13,9.598],[9.314,9.597],[9.463,9.573],[9.53,9.517],[9.559,9.459],[9.576,9.372],[9.562,8.262],[9.471,6.807],[9.438,6.692],[9.354,6.622],[9.246,6.601],[9.011,6.601],[8.923,6.617],[8.848,6.663],[8.806,6.738],[8.757,6.956],[8.661,7.217],[8.594,7.348],[8.431,7.599],[8.237,7.822],[8.131,7.918],[7.787,8.163],[7.55,8.311],[7.315,8.427],[7.054,8.532],[6.45,8.711],[5.909,8.816],[5.367,8.854],[4.75,8.822],[4.317,8.747],[3.825,8.596],[3.711,8.533],[3.526,8.474],[3.272,8.347],[2.996,8.187],[2.785,8.04],[2.367,7.668],[1.974,7.23],[1.692,6.817],[1.437,6.295],[1.333,6.036],[1.171,5.513],[1.112,5.245],[1.035,4.691],[1.01,4.099],[1.041,3.455],[1.08,3.15],[1.135,2.855],[1.293,2.294],[1.397,2.025],[1.654,1.509],[1.875,1.167],[2.068,0.938],[2.438,0.56],[2.795,0.249],[3.088,0.055],[3.427,-0.118],[3.807,-0.275],[4.221,-0.398],[4.663,-0.48],[5.127,-0.52],[5.602,-0.518],[5.842,-0.5],[6.226,-0.446],[6.763,-0.336],[7.252,-0.192],[7.55,-0.084],[7.983,0.121],[8.353,0.337],[9.173,0.975],[9.24,0.988],[9.295,0.967],[9.347,0.903],[9.368,0.841],[9.386,0.605],[9.382,0.146],[9.355,0.029],[9.296,-0.049],[9.011,-0.26],[8.352,-0.658],[7.849,-0.927],[7.34,-1.153],[7.024,-1.262],[6.528,-1.38],[6.141,-1.439],[5.603,-1.49],[5.052,-1.504],[4.506,-1.48],[3.977,-1.421]],"holes":[]},{"ext":[[3.962,-9.72],[3.598,-9.626],[3.259,-9.458],[2.955,-9.222],[2.761,-8.997],[2.673,-8.857],[2.541,-8.572],[2.491,-8.413],[2.438,-8.114],[2.434,-7.966],[2.448,-7.817],[2.529,-7.496],[2.664,-7.191],[2.842,-6.925],[3.065,-6.691],[3.313,-6.504],[3.59,-6.358],[3.903,-6.252],[4.231,-6.197],[4.573,-6.194],[5.162,-6.283],[5.608,-6.296],[5.728,-6.321],[5.784,-6.369],[5.809,-6.481],[5.811,-6.847],[5.791,-7.152],[5.773,-7.276],[5.741,-7.359],[5.69,-7.423],[5.626,-7.464],[5.493,-7.488],[5.326,-7.454],[5.225,-7.368],[5.086,-7.124],[4.971,-7.025],[4.722,-6.916],[4.562,-6.875],[4.413,-6.858],[4.205,-6.877],[3.951,-6.976],[3.741,-7.138],[3.605,-7.284],[3.55,-7.367],[3.474,-7.587],[3.425,-7.866],[3.427,-8.157],[3.452,-8.307],[3.493,-8.445],[3.619,-8.682],[3.802,-8.867],[3.914,-8.939],[4.039,-8.996],[4.237,-9.051],[4.384,-9.069],[4.534,-9.058],[4.902,-8.968],[5.068,-8.903],[5.207,-8.81],[5.443,-8.61],[5.543,-8.555],[5.605,-8.547],[5.66,-8.563],[5.701,-8.6],[5.724,-8.657],[5.741,-8.973],[5.721,-9.169],[5.696,-9.23],[5.632,-9.312],[5.458,-9.435],[5.102,-9.628],[4.868,-9.701],[4.365,-9.746]],"holes":[]},{"ext":[[-2.346,-9.691],[-2.798,-9.68],[-2.972,-9.645],[-3.01,-9.596],[-3.032,-9.507],[-3.038,-9.365],[-3.018,-9.226],[-2.991,-9.172],[-2.941,-9.13],[-2.701,-9.037],[-2.602,-8.893],[-2.465,-8.565],[-2.312,-8.103],[-1.954,-7.16],[-1.911,-6.985],[-1.705,-6.482],[-1.643,-6.366],[-1.548,-6.28],[-1.437,-6.247],[-1.199,-6.242],[-1.071,-6.262],[-0.957,-6.352],[-0.871,-6.497],[-0.077,-8.564],[0.103,-8.983],[0.173,-9.063],[0.3,-9.09],[0.372,-9.132],[0.455,-9.241],[0.485,-9.389],[0.458,-9.543],[0.429,-9.6],[0.382,-9.648],[0.251,-9.681],[-0.689,-9.686],[-0.908,-9.678],[-1.032,-9.655],[-1.089,-9.595],[-1.124,-9.488],[-1.133,-9.36],[-1.115,-9.248],[-1.048,-9.131],[-0.972,-9.091],[-0.87,-9.07],[-0.868,-9.048],[-0.909,-8.882],[-0.996,-8.704],[-1.019,-8.611],[-1.068,-8.551],[-1.11,-8.533],[-1.621,-8.529],[-1.705,-8.545],[-1.748,-8.613],[-1.841,-8.839],[-1.911,-9.105],[-1.772,-9.15],[-1.697,-9.23],[-1.669,-9.441],[-1.699,-9.607],[-1.733,-9.642],[-1.804,-9.665]],"holes":[[[-1.404,-7.651],[-1.45,-7.762],[-1.457,-7.822],[-1.424,-7.855],[-1.371,-7.858],[-1.34,-7.837]]]},{"ext":[[-12.144,-1.046],[-12.131,-0.732],[-12.105,-0.67],[-12.056,-0.609],[-11.992,-0.559],[-11.922,-0.534],[-11.703,-0.52],[-11.531,-0.485],[-11.366,-0.417],[-11.214,-0.316],[-11.077,-0.186],[-10.961,-0.031],[-10.743,0.366],[-10.602,0.702],[-10.499,1.019],[-10.148,1.944],[-10.105,2.119],[-10.004,2.349],[-9.744,3.057],[-9.7,3.232],[-9.611,3.418],[-8.551,6.351],[-8.314,6.967],[-8.181,7.373],[-7.828,8.299],[-7.778,8.492],[-7.695,8.677],[-7.413,9.43],[-7.312,9.566],[-7.263,9.59],[-6.371,9.586],[-6.226,9.563],[-6.162,9.534],[-6.079,9.439],[-5.934,9.104],[-5.847,8.844],[-5.231,7.287],[-4.635,5.724],[-4.523,5.466],[-3.927,3.902],[-3.812,3.64],[-3.747,3.44],[-3.238,2.13],[-3.104,1.819],[-2.706,0.778],[-2.467,0.213],[-2.275,-0.098],[-2.116,-0.293],[-1.996,-0.405],[-1.878,-0.464],[-1.737,-0.505],[-1.355,-0.541],[-1.288,-0.573],[-1.228,-0.628],[-1.184,-0.696],[-1.163,-0.791],[-1.163,-1.011],[-1.195,-1.142],[-1.234,-1.188],[-1.315,-1.218],[-1.633,-1.235],[-5.212,-1.241],[-5.263,-1.223],[-5.368,-1.112],[-5.408,-1.012],[-5.411,-0.734],[-5.369,-0.615],[-5.31,-0.566],[-5.201,-0.535],[-4.613,-0.516],[-4.482,-0.5],[-4.365,-0.459],[-4.3,-0.402],[-4.274,-0.359],[-4.272,-0.04],[-4.293,0.078],[-4.373,0.316],[-4.541,0.717],[-4.591,0.911],[-5.294,2.788],[-5.319,2.832],[-5.669,2.844],[-7.572,2.856],[-8.808,2.841],[-8.907,2.637],[-9.426,1.195],[-9.47,1.02],[-9.63,0.618],[-9.77,0.148],[-9.806,-0.106],[-9.805,-0.211],[-9.781,-0.332],[-9.729,-0.423],[-9.683,-0.462],[-9.501,-0.511],[-9.05,-0.555],[-8.978,-0.584],[-8.935,-0.63],[-8.899,-0.787],[-8.91,-1.034],[-8.951,-1.119],[-9.064,-1.232],[-10.988,-1.242],[-11.804,-1.231],[-11.941,-1.216],[-12.056,-1.178],[-12.122,-1.115]],"holes":[[[-8.458,3.852],[-7.891,3.829],[-7.118,3.823],[-6.341,3.826],[-5.756,3.847],[-5.833,4.089],[-6.257,5.167],[-6.319,5.368],[-6.462,5.712],[-7.143,7.515],[-7.504,6.557],[-7.547,6.385],[-7.602,6.272],[-7.827,5.653],[-8.057,4.97],[-8.398,4.064]]]},{"ext":[[-7.885,-9.686],[-8.148,-9.669],[-8.223,-9.65],[-8.267,-9.604],[-8.293,-9.502],[-8.292,-9.3],[-8.242,-9.167],[-8.141,-9.089],[-8.013,-9.066],[-7.968,-9.016],[-7.952,-8.886],[-7.946,-8.483],[-7.947,-7.323],[-7.962,-6.984],[-8.011,-6.915],[-8.192,-6.855],[-8.263,-6.782],[-8.298,-6.616],[-8.295,-6.449],[-8.273,-6.378],[-8.225,-6.325],[-8.159,-6.294],[-7.981,-6.271],[-6.939,-6.273],[-6.7,-6.291],[-6.516,-6.323],[-6.209,-6.444],[-6.019,-6.574],[-5.925,-6.672],[-5.844,-6.789],[-5.745,-7.033],[-5.71,-7.259],[-5.727,-7.489],[-5.794,-7.697],[-5.904,-7.875],[-6.079,-8.065],[-5.453,-8.939],[-5.335,-9.04],[-5.141,-9.106],[-5.047,-9.177],[-5.021,-9.237],[-5.005,-9.365],[-5.01,-9.506],[-5.032,-9.596],[-5.066,-9.642],[-5.12,-9.664],[-5.297,-9.683],[-5.767,-9.685],[-5.94,-9.671],[-6.014,-9.649],[-6.106,-9.579],[-6.191,-9.483],[-6.286,-9.3],[-6.488,-9.068],[-6.845,-8.563],[-7.011,-8.412],[-7.022,-8.792],[-7.012,-9.006],[-6.992,-9.067],[-6.827,-9.103],[-6.775,-9.152],[-6.744,-9.21],[-6.715,-9.325],[-6.71,-9.436],[-6.728,-9.54],[-6.768,-9.621],[-6.814,-9.654],[-6.981,-9.678]],"holes":[[[-7.01,-7.624],[-6.888,-7.615],[-6.777,-7.573],[-6.698,-7.488],[-6.657,-7.373],[-6.674,-7.2],[-6.727,-7.087],[-6.81,-7.004],[-6.935,-6.96],[-7.01,-6.963],[-7.017,-7.009],[-7.028,-7.295]]]},{"ext":[[-12.591,-6.98],[-12.894,-6.97],[-13.067,-6.981],[-13.155,-7.067],[-13.219,-7.275],[-13.279,-7.348],[-13.347,-7.377],[-13.434,-7.386],[-13.597,-7.382],[-13.674,-7.359],[-13.716,-7.329],[-13.753,-7.27],[-13.785,-7.041],[-13.78,-6.418],[-13.756,-6.279],[-13.727,-6.219],[-13.676,-6.171],[-13.62,-6.149],[-13.477,-6.14],[-13.339,-6.168],[-13.199,-6.269],[-11.347,-6.261],[-11.036,-6.245],[-10.911,-6.174],[-10.802,-6.159],[-10.584,-6.212],[-10.507,-6.251],[-10.468,-6.295],[-10.443,-6.587],[-10.448,-7.131],[-10.48,-7.278],[-10.516,-7.329],[-10.566,-7.363],[-10.635,-7.382],[-10.791,-7.386],[-10.88,-7.378],[-10.95,-7.35],[-11.027,-7.25],[-11.074,-7.074],[-11.157,-6.981],[-11.401,-6.961],[-11.645,-6.965],[-11.666,-7.564],[-11.659,-8.906],[-11.635,-9.072],[-11.546,-9.082],[-11.454,-9.121],[-11.381,-9.18],[-11.34,-9.254],[-11.326,-9.368],[-11.333,-9.532],[-11.364,-9.608],[-11.426,-9.657],[-11.756,-9.684],[-12.629,-9.678],[-12.809,-9.655],[-12.88,-9.578],[-12.902,-9.37],[-12.875,-9.222],[-12.772,-9.12],[-12.692,-9.083],[-12.6,-9.065],[-12.585,-9.044],[-12.572,-8.014]],"holes":[]},{"ext":[[-17.248,-1.236],[-20.617,-1.235],[-20.974,-1.219],[-21.038,-1.205],[-21.087,-1.175],[-21.118,-1.12],[-21.142,-1.019],[-21.148,-0.751],[-21.127,-0.639],[-21.089,-0.578],[-20.98,-0.54],[-20.532,-0.512],[-20.371,-0.481],[-20.296,-0.442],[-20.211,-0.371],[-20.113,-0.271],[-20.052,-0.182],[-19.993,-0.014],[-19.975,0.147],[-19.961,1.483],[-19.97,7.108],[-19.991,8.013],[-20.011,8.247],[-20.038,8.375],[-20.069,8.437],[-20.279,8.63],[-20.37,8.687],[-20.533,8.74],[-20.965,8.786],[-21.095,8.832],[-21.127,8.89],[-21.144,9.002],[-21.148,9.201],[-21.127,9.373],[-21.098,9.429],[-21.041,9.46],[-20.694,9.483],[-18.853,9.489],[-17.258,9.473],[-16.35,9.386],[-16.111,9.343],[-15.653,9.216],[-15.216,9.033],[-15.003,8.92],[-14.614,8.661],[-14.426,8.507],[-14.29,8.367],[-14.078,8.088],[-13.891,7.78],[-13.797,7.577],[-13.695,7.225],[-13.668,7.039],[-13.656,6.661],[-13.673,6.463],[-13.748,6.095],[-13.881,5.749],[-13.983,5.573],[-14.113,5.394],[-14.416,5.067],[-14.567,4.947],[-14.847,4.759],[-15.216,4.55],[-14.599,4.363],[-14.367,4.255],[-13.953,4.018],[-13.76,3.882],[-13.43,3.59],[-13.148,3.253],[-12.93,2.889],[-12.813,2.64],[-12.732,2.418],[-12.685,2.207],[-12.656,1.827],[-12.658,1.42],[-12.683,1.138],[-12.746,0.894],[-12.891,0.547],[-12.997,0.37],[-13.256,0.028],[-13.574,-0.303],[-13.922,-0.592],[-14.105,-0.715],[-14.403,-0.87],[-14.703,-0.977],[-15.05,-1.07],[-15.429,-1.144],[-16.03,-1.215]],"holes":[[[-18.212,3.944],[-18.225,2.742],[-18.21,0.481],[-18.183,0.148],[-18.085,-0.042],[-18.035,-0.094],[-17.783,-0.225],[-17.581,-0.296],[-17.183,-0.314],[-16.462,-0.307],[-16.212,-0.294],[-15.971,-0.255],[-15.554,-0.093],[-15.338,0.034],[-15.179,0.164],[-15.027,0.317],[-14.896,0.48],[-14.776,0.671],[-14.679,0.872],[-14.603,1.082],[-14.55,1.3],[-14.518,1.522],[-14.51,1.746],[-14.524,1.971],[-14.561,2.193],[-14.621,2.41],[-14.732,2.674],[-14.936,3.001],[-15.039,3.129],[-15.461,3.466],[-15.794,3.634],[-16.195,3.772],[-16.721,3.883],[-17.115,3.928],[-17.557,3.95]],[[-18.214,4.854],[-17.757,4.844],[-17.057,4.859],[-16.859,4.882],[-16.706,4.924],[-16.309,5.126],[-16.074,5.305],[-15.97,5.408],[-15.793,5.637],[-15.657,5.894],[-15.607,6.031],[-15.551,6.274],[-15.535,6.645],[-15.553,6.898],[-15.59,7.107],[-15.67,7.296],[-15.7,7.419],[-15.832,7.663],[-16.0,7.893],[-16.29,8.167],[-16.58,8.351],[-16.801,8.441],[-17.063,8.516],[-17.44,8.556],[-17.73,8.548],[-17.99,8.518],[-18.163,8.471],[-18.23,8.418]]]}]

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

# Logo-Gravur (BACK / Linie / TRACK), 48 x 19,5 mm, 0,6 mm tief
LOGO_DEPTH = 0.6
lc = bpy.data.curves.new("BT_Logo", 'CURVE')
lc.dimensions = '2D'
lc.fill_mode = 'BOTH'
lc.extrude = LOGO_DEPTH
for part in LOGO:
    for ring in [part["ext"]] + part["holes"]:
        sp = lc.splines.new('POLY')
        sp.points.add(len(ring) - 1)
        for pt, (x, y) in zip(sp.points, ring):
            pt.co = (x, y, 0.0, 1.0)
        sp.use_cyclic_u = True
lo = bpy.data.objects.new("BT_Logo", lc)
C_TMP.objects.link(lo)
lo.location = (0, 0, Z_RIM + LID_T)
bpy.context.view_layer.update()
lm = bpy.data.meshes.new_from_object(lo.evaluated_get(bpy.context.evaluated_depsgraph_get()))
lmo = bpy.data.objects.new("logo_cut", lm)
C_TMP.objects.link(lmo)
lmo.matrix_world = lo.matrix_world.copy()
bpy.data.objects.remove(lo, do_unlink=True)
boolean(lid, [lmo])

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
