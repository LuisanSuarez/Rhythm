import SwiftUI

struct RhythmCommands: Commands {
    @ObservedObject var store: Store
    var body: some Commands {
        CommandGroup(replacing: .newItem) {
            Button("New Event") { store.sheet = .event(store.schedule.make()) }.keyboardShortcut("n")
            Button("Your Rhythms…") { store.sheet = .rhythms }.keyboardShortcut(
                "r", modifiers: [.command, .shift])
            Divider()
            Button("Import Rhythms…") { store.importFile() }.keyboardShortcut("o")
            Button("Export Rhythms…") { store.export() }.keyboardShortcut("e", modifiers: [.command, .shift])
        }
        CommandGroup(replacing: .appSettings) {
            Button("Settings…") { store.sheet = .settings }.keyboardShortcut(",")
        }
        CommandGroup(replacing: .undoRedo) {
            Button("Undo") {
                if let field = NSApp.keyWindow?.firstResponder as? NSTextView {
                    field.undoManager?.undo()
                } else if store.sheet == nil {
                    store.undo()
                }
            }.keyboardShortcut("z").disabled(store.sheet == nil && !store.history.canUndo)
            Button("Redo") {
                if let field = NSApp.keyWindow?.firstResponder as? NSTextView {
                    field.undoManager?.redo()
                } else if store.sheet == nil {
                    store.redo()
                }
            }.keyboardShortcut("z", modifiers: [.command, .shift]).disabled(
                store.sheet == nil && !store.history.canRedo)
        }
        CommandGroup(after: .toolbar) {
            Button("Find Event…") { store.sheet = .search }.keyboardShortcut("f")
            Button("Time Totals") { store.sheet = .totals(0) }.keyboardShortcut("t")
            Button("Fit Entire Day") { store.fitToken += 1 }.keyboardShortcut("0")
            Button(store.collapsed ? "Show Navigation" : "Hide Navigation") { store.collapsed.toggle() }
                .keyboardShortcut("b")
        }
    }
}
@main struct RhythmApp: App {
    @NSApplicationDelegateAdaptor(AppDelegate.self) var delegate
    var body: some Scene {
        Window("Rhythm", id: "rhythm") { Home(store: delegate.store) }
            .defaultSize(width: 1320, height: 850)
            .commands { RhythmCommands(store: delegate.store) }
    }
}
