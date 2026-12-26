import AppKit

private func text(
    _ string: String, _ x: CGFloat, _ y: CGFloat, _ width: CGFloat, _ size: CGFloat, _ color: NSColor,
    _ weight: NSFont.Weight = .regular, _ align: NSTextAlignment = .left
) {
    guard width > 1 else { return }
    let style = NSMutableParagraphStyle()
    style.alignment = align
    style.lineBreakMode = .byTruncatingTail
    let attrs: [NSAttributedString.Key: Any] = [
        .font: NSFont.systemFont(ofSize: size, weight: weight), .foregroundColor: color,
        .paragraphStyle: style,
    ]
    (string as NSString).draw(in: CGRect(x: x, y: y, width: width, height: size + 5), withAttributes: attrs)
}

extension Piece {
    var shape: NSBezierPath {
        var corners: [CGPoint] = []
        for (i, band) in bands.enumerated() {
            let r = band.rect
            corners += [
                CGPoint(x: r.minX - (incoming && i == 0 ? 12 : 0), y: r.minY),
                CGPoint(x: r.maxX + (outgoing && i == bands.count - 1 ? 12 : 0), y: r.minY),
            ]
        }
        for (i, band) in bands.enumerated().reversed() {
            let r = band.rect
            corners += [
                CGPoint(x: r.maxX + (outgoing && i == bands.count - 1 ? 12 : 0), y: r.maxY),
                CGPoint(x: r.minX - (incoming && i == 0 ? 12 : 0), y: r.maxY),
            ]
        }
        let path = NSBezierPath()
        func near(_ a: CGPoint, _ b: CGPoint) -> CGPoint {
            CGPoint(x: a.x + clamp((b.x - a.x) / 2, -9, 9), y: a.y + clamp((b.y - a.y) / 2, -9, 9))
        }
        for (i, p) in corners.enumerated() {
            let a = near(p, corners[(i + corners.count - 1) % corners.count])
            let b = near(p, corners[(i + 1) % corners.count])
            if i == 0 { path.move(to: a) } else { path.line(to: a) }
            path.curve(to: b, controlPoint1: p, controlPoint2: p)
        }
        path.close()
        return path
    }
}

extension WeekView {
    func render() {
        let m = metrics
        let w = m.width
        let h = m.height
        guard w > 1, h > 1 else { return }
        let line = NSColor(rgb: 0x382e4d)
        let muted = NSColor(rgb: 0xb0a5c8)
        let amber = NSColor(rgb: 0xffbc58)
        NSGraphicsContext.saveGraphicsState()
        defer { NSGraphicsContext.restoreGraphicsState() }
        var transform = AffineTransform()
        transform.translate(x: Self.gutter, y: 0)
        (transform as NSAffineTransform).concat()
        let moving = travel >= 1 ? tracking : nil
        let target = moving?.change(dragPoint, m)
        for i in 0...6 {
            let rect = CGRect(x: CGFloat(i) * m.day, y: 0, width: m.day, height: h)
            if target?.includes(data.order[i]) == true {
                amber.withAlphaComponent(0.065).setFill()
                rect.fill()
            }
            line.setFill()
            CGRect(x: rect.minX, y: 0, width: 1, height: h).fill()
        }
        var prior: CGFloat = -100
        let spacing = m.hour >= 180 ? 15 : m.hour >= 110 ? 30 : 60
        for t in m.hours.start...m.hours.end where t == m.hours.start || t == m.hours.end || t % spacing == 0
        {
            let y = m.y(t)
            guard y >= -10 && y <= h + 10 else { continue }
            let major = t % 60 == 0 || t == m.hours.start || t == m.hours.end
            (major ? line : line.withAlphaComponent(0.42)).setFill()
            CGRect(x: 0, y: (y * 2).rounded() / 2, width: w, height: 1).fill()
            if major && (t == m.hours.end || (y - prior >= 17 && m.y(m.hours.end) - y >= 17)) {
                text(
                    clock(t, data.military, true), -Self.gutter, y - 7, Self.gutter, 12, muted, .medium,
                    .center)
                prior = y
            }
        }
        CGRect(x: 0, y: 0, width: w, height: h).clip()
        if let target, let moving {
            let others = data.visibleEvents.filter { $0.id != target.id }
            for p in Layout.pieces(others + [target], m) {
                if p.event.id == target.id {
                    let path = p.shape
                    amber.withAlphaComponent(0.14).setFill()
                    path.fill()
                    amber.setStroke()
                    path.setLineDash([4, 3], count: 2, phase: 0)
                    path.stroke()
                } else {
                    paint(p)
                }
            }
            for p in moving.preview(dragPoint, m) {
                paint(p, lifted: true, shift: moving.action == .move ? target.start - moving.event.start : 0)
            }
            let message = target.description(data.military)
            let width = min(
                w - 20,
                (message as NSString).size(withAttributes: [
                    .font: NSFont.systemFont(ofSize: 13, weight: .medium)
                ]).width + 30)
            let rect = CGRect(
                x: (w - width) / 2, y: dragPoint.y > h - 70 ? 12 : h - 46, width: width, height: 33)
            NSColor(rgb: 0x49395e).setFill()
            NSBezierPath(roundedRect: rect, xRadius: 10, yRadius: 10).fill()
            text(message, rect.minX + 6, rect.minY + 8, width - 12, 13, .white, .medium, .center)
        } else {
            for p in pieces { paint(p) }
        }
    }

    private func paint(_ p: Piece, lifted: Bool = false, shift: Int = 0) {
        let path = p.shape
        let e = p.event
        let hot = !lifted && hover.map { p.contains($0) } == true
        let color = Dusk.color(data.category(e.calendar)?.color ?? "Iris")
        let canvas = NSColor(rgb: 0x130f20)
        func mix(_ other: NSColor, _ amount: CGFloat) -> NSColor {
            color.blended(withFraction: amount, of: other) ?? color
        }
        let accent = mix(.white, 0.31)
        NSGraphicsContext.saveGraphicsState()
        defer { NSGraphicsContext.restoreGraphicsState() }
        if lifted {
            let shadow = NSShadow()
            shadow.shadowOffset = CGSize(width: 0, height: -5)
            shadow.shadowBlurRadius = 14
            shadow.shadowColor = NSColor.black.withAlphaComponent(0.35)
            shadow.set()
        }
        mix(canvas, hot || lifted ? 0.60 : 0.70).setFill()
        path.fill()
        (lifted || flash == e.id ? accent : mix(canvas, hot ? 0.30 : 0.53)).setStroke()
        path.lineWidth = lifted || flash == e.id ? 1.8 : 1
        path.stroke()
        path.addClip()
        for (i, band) in p.bands.enumerated() {
            let r = band.rect
            if r.maxY < 0 || r.minY > bounds.height || r.height < 11 { continue }
            let leading = i == 0 && !p.incoming
            if leading {
                let inset = min(9, r.height * 0.16)
                accent.setFill()
                NSBezierPath(
                    roundedRect: CGRect(
                        x: r.minX + 6, y: r.minY + inset, width: 3, height: r.height - 2 * inset), xRadius: 2,
                    yRadius: 2
                ).fill()
            }
            if p.incoming && i == 0 && band.time == e.slot(weekday(data.first + 6)) { continue }
            let x = r.minX + (leading ? 17 : 9)
            let width = r.maxX - x - 7
            let size: CGFloat = r.height < 34 ? 12 : 14
            let showTime = r.height >= 40
            var y = r.minY + (showTime ? min((r.height - 35) / 2, 11) : (r.height - size - 2) / 2)
            if leading, !e.icon.isEmpty, r.height > 78,
                let icon = NSImage(systemSymbolName: Dusk.symbol(e.icon), accessibilityDescription: nil)
            {
                let config = NSImage.SymbolConfiguration(paletteColors: [accent])
                icon.withSymbolConfiguration(config)?.draw(
                    in: CGRect(x: x, y: y, width: 18, height: 18), from: .zero, operation: .sourceOver,
                    fraction: 1, respectFlipped: true, hints: nil)
                y += 23
            }
            if leading {
                let title = e.title.isEmpty ? "New event" : e.title
                let dots = e.extraCategories ?? []
                let titleWidth = max(0, width - CGFloat(dots.count) * 11)
                text(title, x, y, titleWidth, size, mix(.white, 0.82), .semibold)
                let measured = (title as NSString).size(withAttributes: [
                    .font: NSFont.systemFont(ofSize: size, weight: .semibold)
                ]).width
                for (j, id) in dots.enumerated() {
                    Dusk.color(data.category(id)?.color ?? "").setFill()
                    NSBezierPath(
                        ovalIn: CGRect(
                            x: x + min(measured, titleWidth) + 5 + CGFloat(j) * 11, y: y + size / 2 - 2,
                            width: 7, height: 7)
                    ).fill()
                }
                y += 19
            }
            if showTime || !leading {
                text(band.time.shifted(shift).label(data.military), x, y, width, 12, mix(.white, 0.56))
            }
        }
        if hot {
            for (x, i) in [(p.left + 3, 0), (p.right - 6, p.bands.count - 1)] {
                let r = p.bands[i].rect
                if x == p.left + 3 && data.order[p.from] != e.day { continue }
                if x == p.right - 6 && data.order[p.to] != e.last { continue }
                let s = min(20, r.height * 0.5)
                accent.setFill()
                NSBezierPath(
                    roundedRect: CGRect(x: x, y: r.midY - s / 2, width: 3, height: s), xRadius: 2, yRadius: 2
                ).fill()
            }
        }
    }
}
