import Foundation

struct Metrics {
    var width: CGFloat
    var height: CGFloat
    var hours: Slot
    var first: Int
    var zoom: CGFloat = 1
    var scroll: CGFloat = 0
    static let inset: CGFloat = 10
    var hour: CGFloat { max(1, height - 2 * Self.inset) * 60 / CGFloat(hours.length) * zoom }
    var day: CGFloat { width / 7 }
    var maxScroll: CGFloat { max(0, (height - 2 * Self.inset) * (zoom - 1)) }
    func y(_ minute: Int) -> CGFloat { Self.inset + CGFloat(minute - hours.start) * hour / 60 - scroll }
    func minute(_ y: CGFloat) -> CGFloat { CGFloat(hours.start) + (y + scroll - Self.inset) * 60 / hour }
    func col(_ x: CGFloat) -> Int { clamp(Int(floor(x / day)), 0, 6) }
    func dayAt(_ x: CGFloat) -> Int { weekday(first + col(x)) }
    mutating func magnify(_ factor: CGFloat, at y: CGFloat) {
        let anchor = minute(y)
        zoom = clamp(zoom * factor, 1, max(2, 260 * zoom / hour))
        scroll = clamp((anchor - CGFloat(hours.start)) * hour / 60 + Self.inset - y, 0, maxScroll)
    }
}

struct Band {
    var rect: CGRect
    var time: Slot
}
struct Piece {
    var event: Event
    var from: Int
    var to: Int
    var bands: [Band]
    var incoming = false, outgoing = false
    var singleLane = true
    var left: CGFloat { bands[0].rect.minX }
    var right: CGFloat { bands[bands.count - 1].rect.maxX }
    func contains(_ point: CGPoint) -> Bool { bands.contains { $0.rect.contains(point) } }
    func translated(_ dx: CGFloat, _ dy: CGFloat) -> Piece {
        var result = self
        result.bands = bands.map { Band(rect: $0.rect.offsetBy(dx: dx, dy: dy), time: $0.time) }
        return result
    }
}
struct Layout {
    private struct Lane {
        var event: Event
        var time: Slot
        var index: Int
        var count: Int
    }
    private static func lanes(_ events: [Event], _ day: Int, _ hours: Slot) -> [Lane] {
        var rows = events.compactMap { event -> Lane? in
            guard event.includes(day), let time = event.slot(day).clipped(hours) else { return nil }
            return Lane(event: event, time: time, index: 0, count: 1)
        }.sorted { a, b in
            a.time.start == b.time.start ? a.time.end > b.time.end : a.time.start < b.time.start
        }
        var ends: [Int] = []
        var group = 0
        for i in rows.indices {
            let time = rows[i].time
            if ends.allSatisfy({ $0 <= time.start }) {
                ends.removeAll(keepingCapacity: true)
                group = i
            }
            if let lane = ends.firstIndex(where: { $0 <= time.start }) {
                rows[i].index = lane
                rows[i].count = ends.count
                ends[lane] = time.end
            } else {
                rows[i].index = ends.count
                ends.append(time.end)
                for j in group...i { rows[j].count = ends.count }
            }
        }
        return rows
    }

    static func pieces(_ events: [Event], _ metrics: Metrics) -> [Piece] {
        let m = metrics
        var pieces: [Piece] = []
        var recent: [String: Int] = [:]
        for column in 0...6 {
            let day = weekday(m.first + column)
            for row in lanes(events, day, m.hours) {
                let e = row.event
                let slot = row.time
                let wraps = weekday(e.day - m.first) + e.days >= 7
                let incoming = wraps && column == 0 && row.index == 0
                let outgoing = wraps && column == 6 && row.index == row.count - 1
                let w = m.day / CGFloat(row.count)
                let left = CGFloat(column) * m.day + w * CGFloat(row.index)
                let top = m.y(slot.start)
                let size = m.y(slot.end) - top
                let gap: CGFloat = size < 20 ? 1 : 4
                let a = incoming ? left : left + min(4, w / 6)
                let b = outgoing ? left + w : left + w - min(4, w / 6)
                var rect = CGRect(x: a, y: top + gap / 2, width: b - a, height: max(2, size - gap))
                if let index = recent[e.id], day != e.day, pieces[index].to == column - 1,
                    pieces[index].singleLane, row.count == 1,
                    let prior = pieces[index].bands.last, prior.rect.minY < rect.maxY,
                    rect.minY < prior.rect.maxY
                {
                    var p = pieces[index]
                    p.to = column
                    p.outgoing = outgoing
                    let k = p.bands.count - 1
                    if prior.time == slot {
                        p.bands[k].rect.size.width = rect.maxX - prior.rect.minX
                    } else {
                        let joint = CGFloat(column) * m.day
                        p.bands[k].rect.size.width = joint - prior.rect.minX
                        rect.size.width = rect.maxX - joint
                        rect.origin.x = joint
                        p.bands.append(Band(rect: rect, time: slot))
                    }
                    pieces[index] = p
                } else {
                    recent[e.id] = pieces.count
                    pieces.append(
                        Piece(
                            event: e, from: column, to: column, bands: [Band(rect: rect, time: slot)],
                            incoming: incoming, outgoing: outgoing, singleLane: row.count == 1))
                }
            }
        }
        return pieces
    }
}

enum Operation { case move, first, last, top, bottom, create }

struct Tracking {
    var event: Event
    var action: Operation
    var start: CGPoint
    var original: Metrics
    var pieces: [Piece]
    var day: Int { original.dayAt(start.x) }
    var col: Int { original.col(start.x) }
    func change(_ point: CGPoint, _ m: Metrics) -> Event {
        let delta = m.col(point.x) - col
        let dy = m.minute(point.y) - original.minute(start.y)
        let step = Int((dy / 15).rounded()) * 15
        let target = point.x > m.width + 3 ? m.first : point.x < -3 ? weekday(m.first + 6) : m.dayAt(point.x)
        var e = event
        switch action {
        case .move:
            if delta == 0 && abs(point.x - start.x) <= abs(point.y - start.y + m.scroll - original.scroll) {
                e = e.moved(step, m.hours)
            }
            e.day = weekday(e.day + delta)
        case .first: e = e.resized(target, e.last)
        case .last:
            if e.days == 0 && delta < 0 && point.x <= m.width {
                e = e.resized(target, e.day)
            } else {
                e = e.resized(e.day, target)
            }
        case .top, .bottom:
            var t = e.slot(day)
            guard let visible = t.clipped(m.hours) else { return e }
            if action == .top {
                t.start = clamp(t.start + step, m.hours.start, max(m.hours.start, visible.end - 15))
            } else {
                t.end = clamp(t.end + step, min(m.hours.end, visible.start + 15), m.hours.end)
            }
            e.setSlot(day, t)
        case .create:
            e.day = weekday(m.first + min(col, m.col(point.x)))
            e.days = abs(delta)
            if delta == 0 {
                let t = clamp(Int((m.minute(point.y) / 15).rounded()) * 15, m.hours.start, m.hours.end)
                if t < e.start {
                    e.end = e.start
                    e.start = t
                } else {
                    e.end = max(t, e.start + 15)
                }
            }
        }
        return e.aligned(m.first)
    }

    func preview(_ point: CGPoint, _ m: Metrics) -> [Piece] {
        let dx = point.x - start.x
        let dy = point.y - start.y
        let delta = m.col(point.x) - col
        let pull = delta == 0 ? 0 : clamp(CGFloat(delta) * m.day - dx, -4, 4)
        let vertical = original.scroll - m.scroll
        switch action {
        case .move:
            let shift = clamp(dx + pull, -CGFloat(col) * m.day, CGFloat(6 - col) * m.day)
            let top = pieces.flatMap(\.bands).map { $0.rect.minY }.min() ?? 0
            let bottom = pieces.flatMap(\.bands).map { $0.rect.maxY }.max() ?? 0
            let y = clamp(
                dy, min(vertical, m.y(m.hours.start) - top), max(vertical, m.y(m.hours.end) - bottom))
            let copies: [CGFloat] = event.days == 0 ? [0] : [-m.width, 0, m.width]
            return copies.flatMap { copy in
                pieces.map { $0.translated(shift + copy, y) }.filter { $0.left < m.width && $0.right > 0 }
            }
        case .top, .bottom:
            var e = event
            var t = e.slot(day)
            let minutes = Int(((dy - vertical) * 60 / m.hour).rounded())
            if action == .top {
                t.start = clamp(t.start + minutes, m.hours.start, t.end - 15)
            } else {
                t.end = clamp(t.end + minutes, t.start + 15, m.hours.end)
            }
            e.setSlot(day, t)
            return Layout.pieces([e], m)
        case .first, .last:
            return stretch(point, m)
        case .create:
            return Layout.pieces([change(point, m)], m)
        }
    }

    // Keep the handle under the pointer while the drop outline fills whole days.
    private func stretch(_ point: CGPoint, _ m: Metrics) -> [Piece] {
        let newEvent = change(point, m)
        let left = action == .first || (event.days == 0 && m.col(point.x) < col && point.x <= m.width)
        let source = pieces.first { $0.from <= col && $0.to >= col }
        let grab =
            action == .first ? start.x - (source?.left ?? start.x) : (source?.right ?? start.x) - start.x
        let pointer = point.x > m.width + 3 ? point.x - m.width : point.x < -3 ? point.x + m.width : point.x
        let target = weekday((left ? newEvent.day : newEvent.last) - m.first)
        let edge = pointer + (left ? -grab : grab)
        let distance = left ? edge - CGFloat(target) * m.day - 4 : CGFloat(target + 1) * m.day - 4 - edge
        let trim = min(distance, m.day - 8)
        let pull = trim * (1 - 0.55 * max(0, 1 - abs(trim) / 12))
        var result = Layout.pieces([newEvent], m)
        for i in result.indices {
            let p = result[i]
            if left && p.from == target {
                let amount = min(pull, p.bands[0].rect.width - 4)
                result[i].bands[0].rect.origin.x += amount
                result[i].bands[0].rect.size.width -= amount
            } else if !left && p.to == target {
                let k = p.bands.count - 1
                result[i].bands[k].rect.size.width = max(4, p.bands[k].rect.width - pull)
            }
        }
        return result
    }
}
