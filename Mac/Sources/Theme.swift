import SwiftUI

extension NSColor {
    convenience init(rgb: Int) {
        self.init(
            srgbRed: CGFloat((rgb >> 16) & 255) / 255, green: CGFloat((rgb >> 8) & 255) / 255,
            blue: CGFloat(rgb & 255) / 255, alpha: 1)
    }
}
enum Dusk {
    static let canvas = Color(nsColor: NSColor(rgb: 0x181327)), panel = Color(nsColor: NSColor(rgb: 0x251d39))
    static let text = Color(nsColor: NSColor(rgb: 0xf7f3ff)), muted = Color(nsColor: NSColor(rgb: 0xb0a5c8))
    static let line = Color(nsColor: NSColor(rgb: 0x49395e)), amber = Color(nsColor: NSColor(rgb: 0xffbc58))
    static let plum = Color(nsColor: NSColor(rgb: 0x2b1830)), rose = Color(nsColor: NSColor(rgb: 0xff9eac))
    static let colors: [(String, Int)] = [
        ("Iris", 0x7567ed), ("Rose", 0xf07195), ("Mint", 0x29b68b), ("Apricot", 0xf59a3b), ("Sky", 0x4c9bec),
        ("Coral", 0xed7058), ("Violet", 0xb569e3), ("Lime", 0x85b143), ("Slate", 0x7e8caa),
    ]
    static func color(_ name: String) -> NSColor {
        NSColor(rgb: colors.first { $0.0 == name }?.1 ?? colors[0].1)
    }
    static let icons: [(String, String)] = [
        ("Video", "video"), ("PenTool", "pencil"), ("Coffee", "cup.and.saucer"), ("Dumbbell", "dumbbell"),
        ("BookOpen", "book"), ("Headphones", "headphones"), ("Utensils", "fork.knife"), ("Users", "person.2"),
        ("Flower2", "camera.macro"), ("ShoppingBag", "bag"), ("Laptop", "laptopcomputer"), ("Trees", "tree"),
        ("Film", "film"), ("Bike", "bicycle"), ("Wine", "wineglass"), ("Palette", "paintpalette"),
        ("BriefcaseBusiness", "briefcase"), ("Layers", "square.3.layers.3d"), ("Footprints", "figure.walk"),
        ("Gamepad2", "gamecontroller"), ("CodeXml", "chevron.left.forwardslash.chevron.right"),
        ("Heart", "heart"), ("Cake", "birthday.cake"), ("Sun", "sun.max"), ("Plane", "airplane"),
        ("Phone", "phone"), ("Camera", "camera"), ("Music", "music.note"), ("Activity", "waveform.path.ecg"),
    ]
    static func symbol(_ icon: String) -> String { icons.first { $0.0 == icon }?.1 ?? "circle.fill" }
}
extension Category { var tint: Color { Color(nsColor: Dusk.color(color)) } }
struct Background: View {
    var body: some View {
        Canvas { context, size in
            let rect = CGRect(origin: .zero, size: size)
            let sky = Gradient(stops: [
                .init(color: Color(nsColor: NSColor(rgb: 0x201730)), location: 0),
                .init(color: Color(nsColor: NSColor(rgb: 0x36234f)), location: 0.45),
                .init(color: Color(nsColor: NSColor(rgb: 0x85505c)), location: 0.66),
                .init(color: Color(nsColor: NSColor(rgb: 0xf8af56)), location: 0.77),
            ])
            context.fill(
                Path(rect),
                with: .linearGradient(sky, startPoint: .zero, endPoint: CGPoint(x: 0, y: size.height)))
            let hills: [(Int, [CGFloat])] = [
                (
                    0x58384c,
                    [
                        0, 768, 86, 718, 220, 786, 380, 724, 806, 874, 1210, 746, 1430, 800, 1550, 751, 1600,
                        775,
                    ]
                ), (0x382542, [0, 816, 142, 885, 342, 833, 905, 925, 1290, 826, 1437, 875, 1600, 798]),
                (0x21182f, [0, 915, 193, 969, 362, 948, 900, 1000, 1468, 940, 1600, 897]),
            ]
            for (color, points) in hills {
                var p = Path()
                p.move(to: CGPoint(x: 0, y: size.height))
                for i in stride(from: 0, to: points.count, by: 2) {
                    p.addLine(
                        to: CGPoint(x: points[i] * size.width / 1600, y: points[i + 1] * size.height / 1000))
                }
                p.addLine(to: CGPoint(x: size.width, y: size.height))
                p.closeSubpath()
                context.fill(p, with: .color(Color(nsColor: NSColor(rgb: color))))
            }
        }
    }
}
struct Mark: View {
    var body: some View {
        RoundedRectangle(cornerRadius: 9).fill(Dusk.amber)
            .overlay(
                Image(systemName: "waveform").font(.system(size: 18, weight: .bold)).foregroundStyle(
                    Dusk.plum)
            )
            .frame(width: 32, height: 32)
    }
}
struct Amber: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label.font(.system(size: 13, weight: .semibold)).foregroundStyle(Dusk.plum).padding(
            .horizontal, 14
        ).frame(height: 33)
            .background(
                LinearGradient(
                    colors: [
                        Color(nsColor: NSColor(rgb: 0xffce74)), Dusk.amber,
                        Color(nsColor: NSColor(rgb: 0xffad52)),
                    ], startPoint: .topLeading, endPoint: .bottomTrailing),
                in: RoundedRectangle(cornerRadius: 9)
            ).opacity(configuration.isPressed ? 0.78 : 1)
    }
}
struct Tool: View {
    let symbol: String, title: String
    var action: () -> Void
    @State private var hover = false
    init(_ symbol: String, _ title: String, _ action: @escaping () -> Void) {
        self.symbol = symbol
        self.title = title
        self.action = action
    }
    var body: some View {
        Button(action: action) {
            Image(systemName: symbol).font(.system(size: 14, weight: .medium)).frame(width: 28, height: 28)
                .background(.white.opacity(hover ? 0.09 : 0), in: RoundedRectangle(cornerRadius: 7))
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain).help(title).accessibilityLabel(title).onHover { hover = $0 }
    }
}
