import SwiftUI

@main struct Checks {
    @MainActor static func main() throws {
        _ = NSApplication.shared
        let root = URL(fileURLWithPath: FileManager.default.currentDirectoryPath).appending(
            path: "Build/Test-\(UUID().uuidString)")
        defer { try? FileManager.default.removeItem(at: root) }
        let url = root.appending(path: "Library.json")
        let store = Store(file: url)
        let keys = AppDelegate(store: store)
        let run = Event(
            title: "Practice", day: 1, start: 480, end: 540, calendar: "health",
            extraCategories: ["social", "personal"])
        var block = Event(title: "Focus", day: 1, days: 4, start: 855, end: 975, calendar: "work")
        block.setSlot(1, Slot(795, 975))
        let social = Event(title: "Book club", day: 0, start: 1110, end: 1200, calendar: "social")
        let m = Metrics(width: 1050, height: 620, hours: Slot(420, 1320), first: 1)
        precondition(m.y(420) == 10 && m.y(1320) == 610 && m.day == 150)
        var zoom = m
        zoom.magnify(2, at: 130)
        precondition(zoom.y(600) == 130 && zoom.day == m.day)
        zoom.magnify(0.1, at: 130)
        precondition(zoom.scroll == 0 && zoom.zoom == 1)
        let original = Layout.pieces([run], m)
        precondition(original.count == 1)
        let start = CGPoint(x: 75, y: 70)
        let move = Tracking(event: run, action: .move, start: start, original: m, pieces: original)
        let preview = move.preview(CGPoint(x: 77, y: 72), m)[0]
        precondition(preview.left == 6 && preview.bands[0].rect.minY == 54)
        let target = CGPoint(x: 165, y: 82)
        precondition(move.preview(target, m)[0].left == 98)
        let next = move.change(target, m)
        precondition(next.day == 2 && next.base == run.base)
        precondition(move.change(CGPoint(x: 75, y: 90), m).start == 510)
        precondition(move.change(CGPoint(x: 75, y: -100), m).start == 420)
        let extend = Tracking(
            event: run, action: .last, start: CGPoint(x: 141, y: 70), original: m, pieces: original)
        for dx: CGFloat in [3, 25, 64, 96] {
            let p = extend.preview(CGPoint(x: 141 + dx, y: 75), m)[0]
            let expected: CGFloat = 146 + (dx == 3 ? 3 * (1 - 0.55 * 0.75) : dx)
            precondition(abs(p.right - expected) < 0.01 && p.left == 4 && p.bands[0].rect.minY == 52)
        }
        let two = extend.change(CGPoint(x: 237, y: 75), m)
        precondition(two.days == 1 && two.start == 480)
        let left = Tracking(
            event: two, action: .first, start: CGPoint(x: 9, y: 70), original: m,
            pieces: Layout.pieces([two], m))
        for dx: CGFloat in [29, 72, 114] {
            let p = left.preview(CGPoint(x: 9 + dx, y: 70), m)[0]
            precondition(p.left == dx + 4 && p.right == 296)
        }
        print("PASS immediate movement, both edges, fixed time, pinch and fit")
        let stepped = Layout.pieces([block], m)
        precondition(stepped.count == 1 && stepped[0].bands.count == 2)
        let sun = Event(title: "Across Sunday", day: 6, days: 2, start: 990, end: 1050, calendar: "work")
        let wraps = Layout.pieces([sun], m)
        precondition(wraps.count == 2 && wraps[0].incoming && wraps[1].outgoing)
        var all = run.resized(2, 1)
        all.setSlot(0, Slot(525, 570))
        for first in 0...6 {
            let aligned = all.aligned(first)
            precondition(
                aligned.day == first && aligned.slot(0) == Slot(525, 570) && aligned.slot(1) == run.base)
        }
        var schedule = Schedule()
        schedule.events = [run, block, social]
        let totals = Period.all(schedule)
        precondition(totals[0].planned == 810 && totals[0].free == 5490 && totals[0].secondary == 60)
        precondition(totals[1].planned == 720 && totals[2].planned == 90)
        let socialTotals = totals[0].breakdown.first { $0.id == "social" }!
        precondition(socialTotals.focus.main == 90 && socialTotals.focus.secondary == 60)
        schedule.events.append(
            Event(title: "Call", day: 1, start: 500, end: 560, calendar: "work", extraCategories: ["focus"]))
        precondition(Period.all(schedule)[0].secondary == 80)
        precondition(Period.all(schedule)[0].planned == 830)
        schedule.dayHours = Slot(510, 540)
        precondition(Period.all(schedule)[0].planned == 30 && Period.all(schedule)[0].free == 180)
        schedule.removeCategory("health")
        precondition(schedule.events[0].calendar == "social")
        print("PASS weekly alignment, split hours, wrap, category promotion, overlap, secondary time")
        store.save(run)
        store.save(next)
        store.update { $0.events = [] }
        func key(_ flags: NSEvent.ModifierFlags) {
            let event = NSEvent.keyEvent(
                with: .keyDown, location: .zero, modifierFlags: flags, timestamp: 0, windowNumber: 0,
                context: nil, characters: "z", charactersIgnoringModifiers: "z", isARepeat: false, keyCode: 6)!
            precondition(keys.handle(event))
        }
        key(.control)
        precondition(store.schedule.events == [next])
        key(.command)
        precondition(store.schedule.events == [run])
        key([.command, .shift])
        precondition(store.schedule.events == [next])
        key([.control, .shift])
        precondition(store.schedule.events.isEmpty)
        store.undo()
        store.save(block)
        precondition(!store.history.canRedo)
        let second = Store(file: url)
        precondition(second.library == store.library && store.schedule.events == [next, block])
        let export = root.appending(path: "import.json")
        var imported = Library()
        imported.current.name = "Evenings"
        imported.current.data.events = [social]
        try JSONEncoder().encode(imported).write(to: export)
        try store.load(export)
        precondition(store.library.plans.count == 2 && store.schedule.events == [social])
        store.undo()
        precondition(store.library == second.library)
        do {
            _ = try Library.decode(Data("{}".utf8))
            fatalError("Bad JSON accepted")
        } catch {}
        print("PASS Control Z, Command Z, redo, relaunch, JSON import and undo")
        store.update { $0.events = [run, block, social, sun] }
        let grid = WeekView(store)
        let panel = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 1120, height: 620), styleMask: [.borderless],
            backing: .buffered, defer: false)
        panel.contentView = grid
        grid.frame = NSRect(x: 0, y: 0, width: 1120, height: 620)
        grid.refresh()
        func mouse(_ type: NSEvent.EventType, _ x: CGFloat, _ y: CGFloat) -> NSEvent {
            let location = grid.convert(CGPoint(x: x + WeekView.gutter, y: y), to: nil)
            return NSEvent.mouseEvent(
                with: type, location: location, modifierFlags: [], timestamp: 0,
                windowNumber: panel.windowNumber, context: nil, eventNumber: 1, clickCount: 1, pressure: 1)!
        }
        grid.mouseDown(with: mouse(.leftMouseDown, 75, 70))
        grid.mouseDragged(with: mouse(.leftMouseDragged, 175, 82))
        precondition(grid.tracking?.action == .move)
        grid.mouseUp(with: mouse(.leftMouseUp, 175, 82))
        precondition(store.schedule.events.first == next)
        store.undo()
        grid.refresh()
        grid.mouseDown(with: mouse(.leftMouseDown, 141, 70))
        grid.mouseDragged(with: mouse(.leftMouseDragged, 237, 75))
        precondition(grid.tracking?.action == .last)
        grid.mouseUp(with: mouse(.leftMouseUp, 237, 75))
        precondition(store.schedule.events.first == two)
        grid.refresh()
        grid.mouseDown(with: mouse(.leftMouseDown, 9, 70))
        grid.mouseDragged(with: mouse(.leftMouseDragged, 200, 70))
        precondition(grid.tracking?.action == .first)
        grid.cancelOperation(nil)
        grid.mouseUp(with: mouse(.leftMouseUp, 200, 70))
        precondition(store.schedule.events.first == two)
        store.undo()
        print("PASS AppKit mouse move, edge resize, cancellation and undo")
        let home = NSHostingView(rootView: Home(store: store))
        let window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 1220, height: 780), styleMask: [.borderless],
            backing: .buffered, defer: false)
        window.contentView = home
        window.layoutIfNeeded()
        home.layoutSubtreeIfNeeded()
        let bitmap = home.bitmapImageRepForCachingDisplay(in: home.bounds)!
        home.cacheDisplay(in: home.bounds, to: bitmap)
        try bitmap.representation(using: .png, properties: [:])!.write(
            to: URL(fileURLWithPath: "Build/TestWindow.png"))
        print("PASS offline SwiftUI and AppKit window render")
    }
}
