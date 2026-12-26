import AppKit

@MainActor final class AppDelegate: NSObject, NSApplicationDelegate {
    let store: Store
    override init() {
        store = Store(file: Store.location)
        super.init()
    }
    init(store: Store) {
        self.store = store
        super.init()
    }
    var monitor: Any?
    func applicationDidFinishLaunching(_ notification: Notification) {
        monitor = NSEvent.addLocalMonitorForEvents(matching: .keyDown) { [weak self] event in
            guard let self else { return event }
            return self.handle(event) ? nil : event
        }
    }
    func handle(_ event: NSEvent) -> Bool {
        let window = NSApp.keyWindow
        let mods = event.modifierFlags.intersection([.command, .control, .option, .shift])
        let key = event.charactersIgnoringModifiers?.lowercased()
        if let text = window?.firstResponder as? NSTextView {
            if key == "z", mods.contains(.control) {
                if mods.contains(.shift) { text.undoManager?.redo() } else { text.undoManager?.undo() }
                return true
            }
            return false
        }
        guard store.sheet == nil, window?.attachedSheet == nil else { return false }
        if event.keyCode == 53, let grid = window?.firstResponder as? WeekView, grid.tracking != nil {
            grid.cancelOperation(nil)
            return true
        }
        if key == "z" && (mods.subtracting(.shift) == .control || mods.subtracting(.shift) == .command) {
            if mods.contains(.shift) { store.redo() } else { store.undo() }
            return true
        }
        if mods.isEmpty && key == "n" {
            store.sheet = .event(store.schedule.make())
            return true
        }
        if mods.isEmpty && key == "/" {
            store.sheet = .search
            return true
        }
        if mods == .command && key == "k" {
            store.sheet = .search
            return true
        }
        return false
    }
    func applicationWillTerminate(_ notification: Notification) {
        if let monitor { NSEvent.removeMonitor(monitor) }
    }
}
