import Toybox.Lang;
import Toybox.WatchUi;

// Tasten: START/ENTER startet, pausiert und setzt fort. BACK in der Pause öffnet das Menü
// (Fortsetzen / Speichern / Verwerfen). Während der Aufzeichnung wird BACK ignoriert,
// damit die Einheit nicht versehentlich beendet wird.
class BackTrackDelegate extends WatchUi.BehaviorDelegate {
    private var _tracker as Tracker;

    function initialize(tracker as Tracker) {
        BehaviorDelegate.initialize();
        _tracker = tracker;
    }

    function onSelect() as Boolean {
        if (_tracker.state == STATE_RECORDING) {
            _tracker.pause();
        } else if (_tracker.state == STATE_IDLE && !_tracker.hasGps()) {
            // Ohne GPS enthält die FIT-Datei keine Positionen und BackTrack kann sie nicht auswerten.
            WatchUi.pushView(new WatchUi.Confirmation(WatchUi.loadResource(Rez.Strings.NoGpsConfirm) as String),
                new NoGpsConfirmDelegate(_tracker), WatchUi.SLIDE_UP);
        } else {
            _tracker.start();
        }
        WatchUi.requestUpdate();
        return true;
    }

    function onBack() as Boolean {
        if (_tracker.state == STATE_RECORDING) {
            return true;
        }
        if (_tracker.state == STATE_PAUSED) {
            showMenu();
            return true;
        }
        return false; // nicht aktiv: App schließen
    }

    function onMenu() as Boolean {
        if (_tracker.state == STATE_PAUSED) {
            showMenu();
            return true;
        }
        return false;
    }

    private function showMenu() as Void {
        var menu = new WatchUi.Menu2({ :title => Rez.Strings.Paused });
        menu.addItem(new WatchUi.MenuItem(Rez.Strings.Resume, null, :resume, null));
        menu.addItem(new WatchUi.MenuItem(Rez.Strings.Save, null, :save, null));
        menu.addItem(new WatchUi.MenuItem(Rez.Strings.Discard, null, :discard, null));
        WatchUi.pushView(menu, new PauseMenuDelegate(_tracker), WatchUi.SLIDE_UP);
    }
}

class PauseMenuDelegate extends WatchUi.Menu2InputDelegate {
    private var _tracker as Tracker;

    function initialize(tracker as Tracker) {
        Menu2InputDelegate.initialize();
        _tracker = tracker;
    }

    function onSelect(item as WatchUi.MenuItem) as Void {
        var id = item.getId();
        WatchUi.popView(WatchUi.SLIDE_DOWN);
        if (id == :resume) {
            _tracker.start();
        } else if (id == :save) {
            _tracker.save();
        } else if (id == :discard) {
            _tracker.discard();
        }
    }
}

class NoGpsConfirmDelegate extends WatchUi.ConfirmationDelegate {
    private var _tracker as Tracker;

    function initialize(tracker as Tracker) {
        ConfirmationDelegate.initialize();
        _tracker = tracker;
    }

    function onResponse(response as WatchUi.Confirm) as Boolean {
        if (response == WatchUi.CONFIRM_YES) {
            _tracker.start();
        }
        return true;
    }
}
