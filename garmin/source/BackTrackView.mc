import Toybox.Activity;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

// Anzeige: Status, Zeit, Strecke, Puls, Tempo und Sprints.
class BackTrackView extends WatchUi.View {
    private var _tracker as Tracker;

    function initialize(tracker as Tracker) {
        View.initialize();
        _tracker = tracker;
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        var w = dc.getWidth();
        var h = dc.getHeight();
        var info = Activity.getActivityInfo();
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();

        // Status oben, Farbe zeigt GPS-Qualität bzw. Aufzeichnung.
        var status = WatchUi.loadResource(Rez.Strings.Ready) as String;
        var color = Graphics.COLOR_LT_GRAY;
        if (_tracker.state == STATE_RECORDING) {
            status = WatchUi.loadResource(Rez.Strings.Recording) as String;
            color = 0xFF5A1F;
        } else if (_tracker.state == STATE_PAUSED) {
            status = WatchUi.loadResource(Rez.Strings.Paused) as String;
            color = Graphics.COLOR_YELLOW;
        }
        dc.setColor(color, Graphics.COLOR_TRANSPARENT);
        dc.drawText(w / 2, h * 0.08, Graphics.FONT_XTINY, status, Graphics.TEXT_JUSTIFY_CENTER);

        // GPS-Status deutlich anzeigen: erst starten, wenn grün.
        var gps = _tracker.hasGps();
        dc.setColor(gps ? Graphics.COLOR_GREEN : Graphics.COLOR_YELLOW, Graphics.COLOR_TRANSPARENT);
        dc.drawText(w / 2, h * 0.15, Graphics.FONT_XTINY,
            WatchUi.loadResource(gps ? Rez.Strings.GpsReady : Rez.Strings.GpsWait) as String, Graphics.TEXT_JUSTIFY_CENTER);

        // Zeit groß in der Mitte.
        var timerMs = (info != null && info.timerTime != null) ? info.timerTime as Number : 0;
        var secs = timerMs / 1000;
        var time = Lang.format("$1$:$2$", [(secs / 60).format("%02d"), (secs % 60).format("%02d")]);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(w / 2, h * 0.26, Graphics.FONT_NUMBER_MEDIUM, time, Graphics.TEXT_JUSTIFY_CENTER);

        var km = (info != null && info.elapsedDistance != null) ? (info.elapsedDistance as Float) / 1000 : 0.0f;
        var hr = (info != null && info.currentHeartRate != null) ? (info.currentHeartRate as Number).toString() : "--";
        var kmh = (info != null && info.currentSpeed != null) ? (info.currentSpeed as Float) * 3.6f : 0.0f;

        dc.drawText(w * 0.3, h * 0.55, Graphics.FONT_SMALL, km.format("%.2f") + " km", Graphics.TEXT_JUSTIFY_CENTER);
        dc.drawText(w * 0.7, h * 0.55, Graphics.FONT_SMALL, hr + " bpm", Graphics.TEXT_JUSTIFY_CENTER);
        dc.drawText(w * 0.3, h * 0.7, Graphics.FONT_SMALL, kmh.format("%.1f") + " km/h", Graphics.TEXT_JUSTIFY_CENTER);
        dc.setColor(0xFF5A1F, Graphics.COLOR_TRANSPARENT);
        dc.drawText(w * 0.7, h * 0.7, Graphics.FONT_SMALL, _tracker.sprints.toString() + " " + (WatchUi.loadResource(Rez.Strings.Sprints) as String),
            Graphics.TEXT_JUSTIFY_CENTER);
    }

}
