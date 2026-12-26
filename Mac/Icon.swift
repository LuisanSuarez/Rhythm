import AppKit

let folder = URL(fileURLWithPath: CommandLine.arguments[1])
for size in [16, 32, 128, 256, 512] {
    for scale in [1, 2] {
        let pixels = size * scale
        let bmp = NSBitmapImageRep(
            bitmapDataPlanes: nil, pixelsWide: pixels, pixelsHigh: pixels, bitsPerSample: 8,
            samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0,
            bitsPerPixel: 0)!
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: bmp)
        let ctx = NSGraphicsContext.current!.cgContext
        ctx.scaleBy(x: CGFloat(pixels) / 1024, y: CGFloat(pixels) / 1024)
        let tile = NSBezierPath(
            roundedRect: CGRect(x: 100, y: 100, width: 824, height: 824), xRadius: 187, yRadius: 187)
        NSGraphicsContext.saveGraphicsState()
        let shadow = NSShadow()
        shadow.shadowBlurRadius = CGFloat(pixels) * 0.03
        shadow.shadowOffset = CGSize(width: 0, height: -CGFloat(pixels) * 0.012)
        shadow.shadowColor = NSColor.black.withAlphaComponent(0.25)
        shadow.set()
        NSColor.orange.setFill()
        tile.fill()
        NSGraphicsContext.restoreGraphicsState()
        NSGradient(
            starting: NSColor(srgbRed: 1, green: 0.58, blue: 0.25, alpha: 1),
            ending: NSColor(srgbRed: 1, green: 0.84, blue: 0.49, alpha: 1))!.draw(in: tile, angle: 75)
        let bars = NSBezierPath()
        for (i, h) in [150, 330, 550, 250, 420, 175, 90].enumerated() {
            bars.appendRoundedRect(
                CGRect(x: 196 + i * 95, y: 512 - h / 2, width: 63, height: h), xRadius: 31, yRadius: 31)
        }
        NSColor(srgbRed: 0.16, green: 0.08, blue: 0.21, alpha: 1).setFill()
        bars.fill()
        NSGraphicsContext.restoreGraphicsState()
        let name = "icon_\(size)x\(size)" + (scale == 2 ? "@2x" : "") + ".png"
        try bmp.representation(using: .png, properties: [:])!.write(to: folder.appendingPathComponent(name))
    }
}
