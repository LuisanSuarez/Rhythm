import SwiftUI

struct Board: NSViewRepresentable {
    @ObservedObject var store: Store
    func makeNSView(context: Context) -> WeekView { WeekView(store) }
    func updateNSView(_ view: WeekView, context: Context) { view.refresh() }
}

@MainActor final class WeekView: NSView {
    let store: Store
    var data: Schedule
    var metrics: Metrics
    var pieces: [Piece] = []
    var tracking: Tracking?
    var dragPoint = CGPoint.zero
    var travel: CGFloat = 0
    var hover: CGPoint?
    var timer: Timer?
    var token: Int
    var active: String
    var flash: String?
    var timerFlash: Timer?
    static let gutter: CGFloat = 70
    func local(_ event: NSEvent) -> CGPoint {
        let p = convert(event.locationInWindow, from: nil)
        return CGPoint(x: p.x - Self.gutter, y: p.y)
    }
    override func draw(_ dirtyRect: NSRect) { render() }
    override var isFlipped: Bool { true }
    override var acceptsFirstResponder: Bool { true }
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }

    init(_ store: Store) {
        self.store = store
        data = store.schedule
        token = store.fitToken
        active = store.library.active
        metrics = Metrics(width: 1, height: 1, hours: store.schedule.hours, first: store.schedule.first)
        super.init(frame: .zero)
        setAccessibilityElement(true)
        setAccessibilityRole(.group)
        setAccessibilityLabel("Weekly schedule")
        setAccessibilityHelp("Click to add an event, drag to move, drag edges to resize, pinch to zoom.")
    }
    required init?(coder: NSCoder) { fatalError() }
    func refresh() {
        let next = store.schedule
        if token != store.fitToken || active != store.library.active || data.hours != next.hours {
            token = store.fitToken
            active = store.library.active
            metrics.zoom = 1
            metrics.scroll = 0
        }
        if data != next || store.sheet != nil { stopDrag() }
        data = next
        metrics.first = data.first
        metrics.hours = data.hours
        if let id = store.revealID, let event = data.events.first(where: { $0.id == id }),
            let time = event.dayList.compactMap({ event.slot($0).clipped(data.hours) }).first
        {
            if metrics.y(time.start) < 0 || metrics.y(time.end) > bounds.height {
                metrics.scroll = clamp(
                    metrics.scroll + metrics.y(time.start) - metrics.hour, 0, metrics.maxScroll)
            }
            flash = id
            timerFlash?.invalidate()
            timerFlash = Timer.scheduledTimer(withTimeInterval: 1.3, repeats: false) { [weak self] _ in
                MainActor.assumeIsolated {
                    self?.flash = nil
                    self?.needsDisplay = true
                }
            }
            DispatchQueue.main.async { [weak store] in if store?.revealID == id { store?.revealID = nil } }
        }
        rebuild()
    }
    func rebuild() {
        metrics.width = max(1, bounds.width - Self.gutter)
        metrics.height = max(1, bounds.height)
        metrics.scroll = clamp(metrics.scroll, 0, metrics.maxScroll)
        pieces = Layout.pieces(data.visibleEvents, metrics)
        needsDisplay = true
        removeAllToolTips()
        if tracking == nil {
            for piece in pieces {
                for band in piece.bands {
                    addToolTip(band.rect.offsetBy(dx: Self.gutter, dy: 0), owner: self, userData: nil)
                }
            }
        }
    }
    override func layout() {
        super.layout()
        rebuild()
    }
    override func updateTrackingAreas() {
        super.updateTrackingAreas()
        for area in trackingAreas { removeTrackingArea(area) }
        addTrackingArea(
            NSTrackingArea(
                rect: .zero,
                options: [.inVisibleRect, .mouseMoved, .mouseEnteredAndExited, .activeInActiveApp],
                owner: self))
    }
    override func mouseExited(with event: NSEvent) {
        hover = nil
        needsDisplay = true
        NSCursor.arrow.set()
    }
    override func mouseMoved(with event: NSEvent) {
        let p = local(event)
        hover = p
        needsDisplay = true
        switch operation(p).0 {
        case .top, .bottom: NSCursor.resizeUpDown.set()
        case .first, .last: NSCursor.resizeLeftRight.set()
        case .move: NSCursor.openHand.set()
        case .create: NSCursor.crosshair.set()
        }
    }
    func operation(_ p: CGPoint) -> (Operation, Event?) {
        guard let piece = pieces.last(where: { $0.contains(p) }),
            let band = piece.bands.first(where: { $0.rect.contains(p) })
        else { return (.create, nil) }
        let e = piece.event
        let r = band.rect
        let c = metrics.col(p.x)
        if p.x >= piece.right - min(10, r.width / 4) && data.order[piece.to] == e.last { return (.last, e) }
        if p.x <= piece.left + min(10, r.width / 4) && data.order[piece.from] == e.day { return (.first, e) }
        let grip = min(6, r.height * 0.24)
        let t = e.slot(data.order[c])
        if p.y < r.minY + grip && t.start >= data.hours.start { return (.top, e) }
        if p.y > r.maxY - grip && t.end <= data.hours.end { return (.bottom, e) }
        return (.move, e)
    }
    override func mouseDown(with event: NSEvent) {
        window?.makeFirstResponder(self)
        let p = local(event)
        guard p.x >= 0 else { return }
        let (mode, e) = operation(p)
        let entry = e ?? data.make(metrics.dayAt(p.x), Int(floor(metrics.minute(p.y) / 15)) * 15)
        tracking = Tracking(
            event: entry, action: mode, start: p, original: metrics,
            pieces: pieces.filter { $0.event.id == entry.id })
        dragPoint = p
        travel = 0
        flash = nil
    }
    func autoScroll() {
        guard let drag = tracking, travel >= 1, metrics.maxScroll > 0, drag.action != .first,
            drag.action != .last
        else { return }
        if drag.action == .move && metrics.col(dragPoint.x) != drag.col { return }
        let y = dragPoint.y
        let amount = clamp(
            y < 24 ? (y - 24) / 3 : y > bounds.height - 24 ? (y - bounds.height + 24) / 3 : 0, -12, 12)
        let value = clamp(metrics.scroll + amount, 0, metrics.maxScroll)
        if value != metrics.scroll {
            metrics.scroll = value
            rebuild()
        }
    }
    override func mouseDragged(with event: NSEvent) {
        guard let drag = tracking else { return }
        dragPoint = local(event)
        travel = max(travel, hypot(dragPoint.x - drag.start.x, dragPoint.y - drag.start.y))
        if timer == nil && travel >= 1 {
            removeAllToolTips()
            let task = Timer(timeInterval: 1 / 60, repeats: true) { [weak self] _ in
                MainActor.assumeIsolated { self?.autoScroll() }
            }
            RunLoop.main.add(task, forMode: .common)
            timer = task
        }
        if drag.action == .move { NSCursor.closedHand.set() }
        needsDisplay = true
    }
    func stopDrag() {
        guard tracking != nil else { return }
        tracking = nil
        travel = 0
        timer?.invalidate()
        timer = nil
        needsDisplay = true
        NSCursor.arrow.set()
    }
    override func cancelOperation(_ sender: Any?) {
        stopDrag()
        rebuild()
    }
    override func mouseUp(with event: NSEvent) {
        guard let drag = tracking else { return }
        let point = local(event)
        let next = drag.change(point, metrics)
        let click = travel < 3 && (travel < 1 || (next.day == drag.event.day && next.days == drag.event.days))
        stopDrag()
        rebuild()
        if click {
            store.sheet = .event(drag.event)
        } else if drag.action == .create {
            store.sheet = .event(next)
        } else if next != drag.event {
            store.save(next, drag: true)
        }
    }
    override func magnify(with event: NSEvent) {
        stopDrag()
        let p = convert(event.locationInWindow, from: nil)
        metrics.magnify(1 + event.magnification, at: p.y)
        rebuild()
    }
    override func scrollWheel(with event: NSEvent) {
        if tracking != nil { return }
        metrics.scroll = clamp(
            metrics.scroll - event.scrollingDeltaY * (event.hasPreciseScrollingDeltas ? 1 : 20), 0,
            metrics.maxScroll)
        rebuild()
    }
    override func smartMagnify(with event: NSEvent) {
        metrics.magnify(
            metrics.zoom > 1 ? 1 / metrics.zoom : 2, at: convert(event.locationInWindow, from: nil).y)
        rebuild()
    }
}

extension WeekView: NSViewToolTipOwner {
    func view(
        _ view: NSView, stringForToolTip tag: NSView.ToolTipTag, point: NSPoint,
        userData data: UnsafeMutableRawPointer?
    ) -> String {
        guard let e = operation(CGPoint(x: point.x - Self.gutter, y: point.y)).1 else { return "" }
        return [
            e.title, e.description(self.data.military),
            e.categories.compactMap { self.data.category($0)?.name }.joined(separator: ", "),
        ].joined(separator: " · ")
    }
}
