import SwiftUI

struct CategoryEditor: View {
    @ObservedObject var store: Store
    @State var category: Category
    @State private var deleting = false
    var editing: Bool { store.schedule.category(category.id) != nil }
    var body: some View {
        VStack(alignment: .leading, spacing: 20) {
            SheetTitle(editing ? "Edit category" : "New category")
            TextField("Category name", text: $category.name).textFieldStyle(.roundedBorder)
            ColorGrid(
                choices: Dusk.colors.map { Category(id: $0.0, name: $0.0, color: $0.0) },
                selected: category.color
            ) { category.color = $0 }
            if deleting {
                Text(
                    "Events keep their other categories. Events with none left move to the first remaining category."
                ).foregroundStyle(Dusk.muted)
            }
            HStack {
                if editing && store.schedule.calendars.count > 1 {
                    if deleting {
                        Button("Remove category") {
                            store.sheet = nil
                            store.update("Category removed") { $0.removeCategory(category.id) }
                        }.foregroundStyle(Dusk.rose)
                    } else {
                        Tool("trash", "Remove category") { deleting = true }.foregroundStyle(Dusk.rose)
                    }
                }
                Spacer()
                Button("Cancel") { store.sheet = nil }
                Button(editing ? "Save changes" : "Create category") {
                    store.sheet = nil
                    category.name = category.name.trimmingCharacters(in: .whitespacesAndNewlines)
                    store.update("Category saved") { data in
                        if let i = data.calendars.firstIndex(where: { $0.id == category.id }) {
                            data.calendars[i] = category
                        } else {
                            data.calendars.append(category)
                        }
                    }
                }.buttonStyle(Amber()).keyboardShortcut(.defaultAction).disabled(
                    category.name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
            }
        }.frame(width: 400)
    }
}

struct Preferences: View {
    @ObservedObject var store: Store
    @State private var confirm = false
    var data: Schedule { store.schedule }
    func hours(_ start: Bool) -> some View {
        Picker(
            start ? "Day starts at" : "Day ends at",
            selection: Binding(
                get: { start ? data.hours.start : data.hours.end },
                set: { t in
                    let hours = start ? Slot(t, data.hours.end) : Slot(data.hours.start, t)
                    store.update { $0.dayHours = hours }
                })
        ) {
            ForEach(0...96, id: \.self) { n in
                let t = n * 15
                if start ? t < data.hours.end : t > data.hours.start { Text(clock(t, data.military)).tag(t) }
            }
        }
    }
    var body: some View {
        VStack(alignment: .leading, spacing: 17) {
            SheetTitle("Settings")
            Form {
                Picker(
                    "Week starts on",
                    selection: Binding(get: { data.first }, set: { v in store.update { $0.weekStart = v } })
                ) {
                    ForEach([1, 2, 3, 4, 5, 6, 0], id: \.self) { i in Text(weekdays[i]).tag(i) }
                }
                Picker(
                    "Time format",
                    selection: Binding(get: { data.military }, set: { v in store.update { $0.military = v } })
                ) {
                    Text("12 hours").tag(false)
                    Text("24 hours").tag(true)
                }
                hours(true)
                hours(false)
            }
            Text("Time totals cover these hours. Events outside them stay saved and searchable.")
                .foregroundStyle(Dusk.muted)
            Divider()
            HStack {
                Background().frame(width: 54, height: 37).clipShape(RoundedRectangle(cornerRadius: 8))
                Text("Amber Dusk")
                Spacer()
                Button("Save theme") { store.export(theme: true) }
            }
            Divider()
            Text("Rhythm saves changes on this Mac.").foregroundStyle(Dusk.muted)
            HStack {
                Button("Import rhythms…") {
                    store.sheet = nil
                    DispatchQueue.main.async { store.importFile() }
                }
                Button("Export rhythms…") { store.export() }
            }
            if !data.events.isEmpty {
                Button(confirm ? "Confirm deleting all events" : "Delete all events") {
                    if confirm {
                        store.sheet = nil
                        store.update("All events deleted") { $0.events = [] }
                    } else {
                        confirm = true
                    }
                }.foregroundStyle(Dusk.rose)
            }
        }.frame(width: 395)
    }
}

struct Search: View {
    @ObservedObject var store: Store
    @State private var term = ""
    @FocusState private var focus: Bool
    var data: Schedule { store.schedule }
    func names(_ e: Event) -> String {
        e.categories.compactMap { data.category($0)?.name }.joined(separator: ", ")
    }
    var matches: [Event] {
        data.events.map { $0.aligned(data.first) }.filter { e in
            term.isEmpty
                || [e.title, e.notes ?? "", names(e)].joined(separator: " ").localizedCaseInsensitiveContains(
                    term)
        }.sorted { a, b in
            a.day == b.day ? a.start < b.start : weekday(a.day - data.first) < weekday(b.day - data.first)
        }
    }
    func pick(_ e: Event) {
        store.update { $0.reveal(e) }
        store.sheet = nil
        if e.dayList.contains(where: { e.slot($0).clipped(data.hours) != nil }) {
            store.revealID = e.id
        } else {
            DispatchQueue.main.async { store.sheet = .event(e) }
        }
    }
    var body: some View {
        VStack(spacing: 12) {
            SheetTitle("Search events")
            TextField("Search titles, notes, and categories", text: $term).textFieldStyle(.roundedBorder)
                .focused($focus).onSubmit { if let e = matches.first { pick(e) } }
            ScrollView {
                VStack(alignment: .leading) {
                    ForEach(matches) { e in
                        Button {
                            pick(e)
                        } label: {
                            HStack {
                                Circle().fill(data.category(e.calendar)?.tint ?? Dusk.amber).frame(
                                    width: 10, height: 10)
                                VStack(alignment: .leading, spacing: 4) {
                                    Text(e.title).fontWeight(.semibold)
                                    Text(e.description(data.military) + " · " + names(e)).foregroundStyle(
                                        Dusk.muted
                                    ).font(.callout)
                                }
                                Spacer()
                            }.padding(10).background(Dusk.canvas, in: RoundedRectangle(cornerRadius: 10))
                        }.buttonStyle(.plain)
                    }
                    if matches.isEmpty { Text("No events found").foregroundStyle(Dusk.muted) }
                }
            }
        }.frame(width: 440, height: 405).onAppear { focus = true }
    }
}

struct Rhythms: View {
    @ObservedObject var store: Store
    enum Action: String {
        case copy = "Save as new rhythm"
        case blank = "New blank rhythm"
        case rename = "Rename rhythm"
        case delete = "Delete rhythm"
    }
    @State private var action: Action?
    @State private var name = ""
    @State private var target = ""
    var clean: String { name.trimmingCharacters(in: .whitespacesAndNewlines) }
    var duplicate: Bool {
        store.library.plans.contains {
            (action != .rename || $0.id != target) && $0.name.lowercased() == clean.lowercased()
        }
    }
    func accept(_ action: Action) {
        store.sheet = nil
        store.change(action == .delete ? "Rhythm deleted" : "Rhythm saved") { lib in
            switch action {
            case .delete:
                guard lib.plans.count > 1 else { return }
                lib.plans.removeAll { $0.id == target }
                if lib.active == target { lib.active = lib.plans[0].id }
            case .rename:
                if let i = lib.plans.firstIndex(where: { $0.id == target }) { lib.plans[i].name = clean }
            case .copy, .blank:
                var plan = Rhythm(name: clean, data: lib.current.data)
                if action == .blank {
                    plan.data.events = []
                    for i in plan.data.calendars.indices { plan.data.calendars[i].hidden = false }
                }
                lib.plans.append(plan)
                lib.active = plan.id
            }
        }
    }
    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            SheetTitle(action?.rawValue ?? "Your rhythms")
            if let action {
                if action == .delete {
                    Text("Delete “\(name)” and all its events?")
                } else {
                    TextField("Rhythm name", text: $name).textFieldStyle(.roundedBorder)
                    if duplicate {
                        Text("You already have a rhythm with that name.").foregroundStyle(Dusk.rose)
                    }
                }
                HStack {
                    Spacer()
                    Button("Back") { self.action = nil }
                    Button(action == .delete ? "Delete rhythm" : "Save rhythm") { accept(action) }
                        .buttonStyle(Amber()).disabled(action != .delete && (clean.isEmpty || duplicate))
                        .keyboardShortcut(.defaultAction)
                }
            } else {
                ScrollView {
                    VStack {
                        ForEach(store.library.plans) { p in
                            HStack {
                                Button {
                                    store.sheet = nil
                                    store.change { $0.active = p.id }
                                } label: {
                                    HStack {
                                        Image(
                                            systemName: store.library.active == p.id
                                                ? "checkmark.circle.fill" : "circle"
                                        ).foregroundStyle(Dusk.amber)
                                        VStack(alignment: .leading) {
                                            Text(p.name).lineLimit(1).fontWeight(.semibold)
                                            Text(
                                                duration(Period("Week", p.data.order, p.data).planned)
                                                    + " planned"
                                            ).font(.callout).foregroundStyle(Dusk.muted)
                                        }
                                        Spacer()
                                    }.contentShape(Rectangle())
                                }.buttonStyle(.plain)
                                Tool("pencil", "Rename " + p.name) {
                                    name = p.name
                                    target = p.id
                                    action = .rename
                                }
                                if store.library.plans.count > 1 {
                                    Tool("trash", "Delete " + p.name) {
                                        name = p.name
                                        target = p.id
                                        action = .delete
                                    }
                                }
                            }.padding(10).background(Dusk.canvas, in: RoundedRectangle(cornerRadius: 10))
                        }
                    }
                }.frame(height: min(310, CGFloat(store.library.plans.count) * 64))
                HStack {
                    Button("Save as new rhythm") {
                        name = ""
                        action = .copy
                    }.buttonStyle(Amber())
                    Button("New blank rhythm") {
                        name = ""
                        action = .blank
                    }
                }
                Text("Changes save automatically to the selected rhythm.").foregroundStyle(Dusk.muted)
            }
        }.frame(width: 425)
    }
}
