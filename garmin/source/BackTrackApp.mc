import Toybox.Application;
import Toybox.Lang;
import Toybox.Position;
import Toybox.WatchUi;

// Einstieg der Watch-App. GPS läuft, solange die App offen ist, damit beim Start schon ein Fix da ist.
class BackTrackApp extends Application.AppBase {
    private var _tracker as Tracker?;

    function initialize() {
        AppBase.initialize();
    }

    function onStart(state as Dictionary?) as Void {
        // Bestes verfügbares GNSS (Multi-Band auf Forerunner 570/970), sonst Standard-GPS.
        var options = { :acquisitionType => Position.LOCATION_CONTINUOUS } as Dictionary;
        if (Position has :hasConfigurationSupport) {
            if (Position has :CONFIGURATION_GPS_GLONASS_GALILEO_BEIDOU_L1_L5
                && Position.hasConfigurationSupport(Position.CONFIGURATION_GPS_GLONASS_GALILEO_BEIDOU_L1_L5)) {
                options[:configuration] = Position.CONFIGURATION_GPS_GLONASS_GALILEO_BEIDOU_L1_L5;
            } else if (Position has :CONFIGURATION_GPS_GLONASS_GALILEO_BEIDOU_L1
                && Position.hasConfigurationSupport(Position.CONFIGURATION_GPS_GLONASS_GALILEO_BEIDOU_L1)) {
                options[:configuration] = Position.CONFIGURATION_GPS_GLONASS_GALILEO_BEIDOU_L1;
            }
        }
        Position.enableLocationEvents(options, method(:onPosition));
    }

    function onStop(state as Dictionary?) as Void {
        Position.enableLocationEvents(Position.LOCATION_DISABLE, method(:onPosition));
        // App wird während einer Aufzeichnung beendet: nichts verlieren, sondern speichern.
        if (_tracker != null) {
            (_tracker as Tracker).saveIfActive();
        }
    }

    function onPosition(info as Position.Info) as Void {
        WatchUi.requestUpdate();
    }

    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        var tracker = new Tracker();
        _tracker = tracker;
        return [new BackTrackView(tracker), new BackTrackDelegate(tracker)];
    }
}
