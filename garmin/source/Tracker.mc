import Toybox.Activity;
import Toybox.ActivityRecording;
import Toybox.Attention;
import Toybox.FitContributor;
import Toybox.Lang;
import Toybox.Position;
import Toybox.Sensor;
import Toybox.Timer;
import Toybox.WatchUi;

enum TrackerState {
    STATE_IDLE,
    STATE_RECORDING,
    STATE_PAUSED
}

// Aufzeichnung über ActivityRecording: Die Uhr schreibt GPS, Puls, Strecke, Tempo, Höhe, Kadenz,
// Temperatur und Kalorien selbst als FIT-Datei (wie eine normale Garmin-Aktivität).
// Zusätzlich erkennt die App Sprints und Antritte und schreibt sie als eigene FIT-Felder mit.
// Die Schwellen entsprechen web/src/lib/metrics.ts (MIN_SPRINT_KMH, ACCEL_MS2).
class Tracker {
    const SPRINT_SPEED = 5.0f; // m/s = 18 km/h
    const ACCEL_THRESHOLD = 2.0f; // m/s²

    // IDs der eigenen FIT-Felder (Developer Fields), dürfen sich nach Veröffentlichung nicht mehr ändern.
    const FIELD_SPRINT_COUNT = 0;
    const FIELD_IN_SPRINT = 1;
    const FIELD_ACCELERATION = 2;
    const FIELD_ACCEL_COUNT = 3;

    var state as TrackerState = STATE_IDLE;
    var sprints as Number = 0;
    var accelerations as Number = 0;
    var maxSpeed as Float = 0.0f;
    var acceleration as Float = 0.0f;

    private var _session as ActivityRecording.Session?;
    private var _timer as Timer.Timer;
    private var _lastSpeed as Float = 0.0f;
    private var _inSprint as Boolean = false;
    private var _inAccel as Boolean = false;
    private var _sprintCountField as FitContributor.Field?;
    private var _inSprintField as FitContributor.Field?;
    private var _accelField as FitContributor.Field?;
    private var _accelCountField as FitContributor.Field?;

    function initialize() {
        Sensor.setEnabledSensors([Sensor.SENSOR_HEARTRATE, Sensor.SENSOR_TEMPERATURE] as Array<Sensor.SensorType>);
        _timer = new Timer.Timer();
    }

    // GPS-Fix gut genug, damit die Aufzeichnung Positionen enthält (sonst fehlt die Heatmap).
    function hasGps() as Boolean {
        var pos = Position.getInfo();
        return pos.accuracy >= Position.QUALITY_USABLE && pos.position != null;
    }

    // START: neue Aufzeichnung beginnen oder nach Pause fortsetzen.
    function start() as Void {
        if (state == STATE_IDLE) {
            var session = ActivityRecording.createSession({
                :name => "BackTrack",
                :sport => Activity.SPORT_SOCCER,
                :subSport => Activity.SUB_SPORT_GENERIC
            });
            _sprintCountField = session.createField("sprint_count", FIELD_SPRINT_COUNT, FitContributor.DATA_TYPE_UINT16,
                { :mesgType => FitContributor.MESG_TYPE_SESSION, :units => "sprints" });
            _accelCountField = session.createField("acceleration_count", FIELD_ACCEL_COUNT, FitContributor.DATA_TYPE_UINT16,
                { :mesgType => FitContributor.MESG_TYPE_SESSION, :units => "count" });
            _inSprintField = session.createField("in_sprint", FIELD_IN_SPRINT, FitContributor.DATA_TYPE_UINT8,
                { :mesgType => FitContributor.MESG_TYPE_RECORD });
            _accelField = session.createField("acceleration", FIELD_ACCELERATION, FitContributor.DATA_TYPE_FLOAT,
                { :mesgType => FitContributor.MESG_TYPE_RECORD, :units => "m/s2" });
            _session = session;
            sprints = 0;
            accelerations = 0;
            maxSpeed = 0.0f;
            _lastSpeed = 0.0f;
            _inSprint = false;
            _inAccel = false;
        }
        if (_session != null) {
            (_session as ActivityRecording.Session).start();
            _timer.start(method(:onTick), 1000, true);
            state = STATE_RECORDING;
            buzz(1);
        }
    }

    // Pause: Timer der Aktivität anhalten, die Daten bleiben erhalten.
    function pause() as Void {
        if (state != STATE_RECORDING || _session == null) {
            return;
        }
        (_session as ActivityRecording.Session).stop();
        _timer.stop();
        state = STATE_PAUSED;
        buzz(2);
    }

    // Stop + Speichern: FIT-Datei landet in Garmin Connect und kann in BackTrack importiert werden.
    function save() as Void {
        if (_session == null) {
            return;
        }
        var session = _session as ActivityRecording.Session;
        if (session.isRecording()) {
            session.stop();
        }
        session.save();
        finish();
    }

    function discard() as Void {
        if (_session == null) {
            return;
        }
        var session = _session as ActivityRecording.Session;
        if (session.isRecording()) {
            session.stop();
        }
        session.discard();
        finish();
    }

    function saveIfActive() as Void {
        if (state != STATE_IDLE) {
            save();
        }
    }

    private function finish() as Void {
        _timer.stop();
        _session = null;
        state = STATE_IDLE;
        WatchUi.requestUpdate();
    }

    // Jede Sekunde: Tempo und Beschleunigung prüfen, Sprints und Antritte zählen.
    function onTick() as Void {
        var info = Activity.getActivityInfo();
        var speed = 0.0f;
        if (info != null && info.currentSpeed != null) {
            speed = info.currentSpeed as Float;
        }
        acceleration = speed - _lastSpeed; // Intervall 1 s
        _lastSpeed = speed;
        if (speed > maxSpeed) {
            maxSpeed = speed;
        }

        var fast = speed >= SPRINT_SPEED;
        if (fast && !_inSprint) {
            sprints += 1;
            buzz(1);
        }
        _inSprint = fast;

        var accel = acceleration >= ACCEL_THRESHOLD;
        if (accel && !_inAccel) {
            accelerations += 1;
        }
        _inAccel = accel;

        setField(_inSprintField, fast ? 1 : 0);
        setField(_accelField, acceleration);
        setField(_sprintCountField, sprints);
        setField(_accelCountField, accelerations);
        WatchUi.requestUpdate();
    }

    private function setField(field as FitContributor.Field?, value as Numeric) as Void {
        if (field != null) {
            (field as FitContributor.Field).setData(value);
        }
    }

    private function buzz(pulses as Number) as Void {
        if (!(Attention has :vibrate)) {
            return;
        }
        var pattern = [] as Array<Attention.VibeProfile>;
        for (var i = 0; i < pulses; i++) {
            pattern.add(new Attention.VibeProfile(60, 150));
            pattern.add(new Attention.VibeProfile(0, 100));
        }
        Attention.vibrate(pattern);
    }
}
