import SwiftUI
import UniformTypeIdentifiers

enum Sheet: Identifiable {
    case event(Event)
    case category(Category)
    case settings, search, rhythms
    case totals(Int)
    var id: String {
        switch self {
        case .event(let e): return "event" + e.id
        case .category(let c): return "category" + c.id
        case .settings: return "settings"
        case .search: return "search"
        case .rhythms: return "rhythms"
        case .totals: return "totals"
        }
    }
}

struct History {
    private var past: [Library] = [], future: [Library] = []
    private(set) var library: Library
    init(_ library: Library) { self.library = library }
    var canUndo: Bool { !past.isEmpty }
    var canRedo: Bool { !future.isEmpty }
    mutating func apply(_ next: Library) {
        guard next != library else { return }
        past.append(library)
        if past.count > 150 { past.removeFirst() }
        future.removeAll()
        library = next
    }
    mutating func undo() {
        guard let last = past.popLast() else { return }
        future.append(library)
        library = last
    }
    mutating func redo() {
        guard let last = future.popLast() else { return }
        past.append(library)
        library = last
    }
}

@MainActor final class Store: ObservableObject {
    static let location = URL.applicationSupportDirectory.appending(path: "Rhythm/Library.json")
    let location: URL
    @Published private(set) var history: History
    @Published var sheet: Sheet?
    @Published var collapsed = false
    @Published var error: String?
    @Published var toast: String?
    @Published var revealID: String?
    @Published var fitToken = 0
    private var dismissTask: Task<Void, Never>?
    private var unreadable = false
    var library: Library { history.library }
    var rhythm: Rhythm { library.current }
    var schedule: Schedule { rhythm.data }

    init(file: URL) {
        location = file
        var lib = Library()
        if FileManager.default.fileExists(atPath: file.path) {
            do { lib = try Library.decode(Data(contentsOf: file)) } catch {
                unreadable = true
                self.error =
                    "Could not open \(file.path). The original file is untouched. \(error.localizedDescription)"
            }
        }
        history = History(lib)
    }
    func persist(_ next: History, _ label: String?) {
        do {
            guard !unreadable else { throw Library.Issue.invalid }
            let data = try JSONEncoder().encode(next.library.validated())
            try FileManager.default.createDirectory(
                at: location.deletingLastPathComponent(), withIntermediateDirectories: true,
                attributes: [.posixPermissions: 0o700])
            try data.write(to: location, options: .atomic)
            history = next
            if let label { notify(label) }
        } catch { self.error = "Could not save changes. \(error.localizedDescription)" }
    }
    func change(_ label: String? = nil, _ body: (inout Library) -> Void) {
        var copy = library
        body(&copy)
        guard copy != library else { return }
        var h = history
        h.apply(copy)
        persist(h, label)
    }
    func update(_ label: String? = nil, _ body: (inout Schedule) -> Void) {
        change(label) { body(&$0.current.data) }
    }
    func undo() {
        guard history.canUndo else { return }
        var h = history
        h.undo()
        persist(h, nil)
        toast = nil
    }
    func redo() {
        guard history.canRedo else { return }
        var h = history
        h.redo()
        persist(h, nil)
        toast = nil
    }
    func notify(_ text: String) {
        dismissTask?.cancel()
        toast = text
        dismissTask = Task {
            try? await Task.sleep(for: .seconds(5))
            if !Task.isCancelled { toast = nil }
        }
    }
    func save(_ event: Event, drag: Bool = false) {
        sheet = nil
        update(schedule.events.contains { $0.id == event.id } ? "Event updated" : "Event created") {
            $0.save(event)
        }
        if !drag { revealID = event.id }
    }
    func load(_ url: URL) throws {
        let imported = try Library.decode(Data(contentsOf: url))
        change("Rhythms imported") { $0.merge(imported) }
    }
    func importFile() {
        let panel = NSOpenPanel()
        panel.allowedContentTypes = [.json]
        panel.title = "Import rhythms"
        panel.message = "Import a Rhythm export. Existing rhythms stay saved."
        if panel.runModal() == .OK, let url = panel.url {
            do { try load(url) } catch { self.error = error.localizedDescription }
        }
    }
    func export(theme: Bool = false) {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = theme ? "amber-dusk.css" : "Rhythm.json"
        guard panel.runModal() == .OK, let url = panel.url else { return }
        do {
            if theme {
                guard let source = Bundle.main.url(forResource: "amber-dusk", withExtension: "css") else {
                    throw CocoaError(.fileNoSuchFile)
                }
                try Data(contentsOf: source).write(to: url, options: .atomic)
            } else {
                try JSONEncoder().encode(library).write(to: url, options: .atomic)
            }
        } catch { self.error = error.localizedDescription }
    }
}
