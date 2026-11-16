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
        Position.enableLocationEvents(Position.LOCATION_CONTINUOUS, method(:onPosition));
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
