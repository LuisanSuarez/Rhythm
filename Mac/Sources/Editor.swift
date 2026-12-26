import SwiftUI

struct SheetTitle: View {
    let title: String
    @Environment(\.dismiss) var dismiss
    init(_ title: String) { self.title = title }
    var body: some View {
        HStack {
            Text(title).font(.title2.bold())
            Spacer()
            Tool("xmark", "Close") { dismiss() }.keyboardShortcut(.cancelAction)
        }
    }
}
struct ColorGrid: View {
    let choices: [Category]
    let selected: String
    let choose: (String) -> Void
    var body: some View {
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 32))], alignment: .leading, spacing: 10) {
            ForEach(choices) { c in
                Button {
                    choose(c.id)
                } label: {
                    Circle().fill(c.tint).frame(width: 27, height: 27)
                        .overlay {
                            if c.id == selected {
                                Image(systemName: "checkmark").fontWeight(.bold).foregroundStyle(Dusk.canvas)
                            }
                        }
                        .overlay(
                            Circle().strokeBorder(c.id == selected ? Dusk.text : .clear, lineWidth: 1.5)
                                .padding(-3))
                }.buttonStyle(.plain).help(c.name).accessibilityLabel(c.name)
            }
        }
    }
}
struct TimeInput: View {
    let title: String
    @Binding var value: Int
    let military: Bool
    let end: Bool
    var body: some View {
        let date = Binding<Date>(
            get: { Date(timeIntervalSinceReferenceDate: Double(value % 1440) * 60) },
            set: { date in
                let minute = Int(date.timeIntervalSinceReferenceDate / 60 + 1440 * 7) % 1440
                value = end && minute == 0 ? 1440 : minute
            })
        VStack(alignment: .leading, spacing: 6) {
            Text(title).foregroundStyle(Dusk.muted)
            HStack {
                DatePicker(title, selection: date, displayedComponents: .hourAndMinute)
                    .datePickerStyle(.stepperField).labelsHidden()
                    .environment(\.timeZone, TimeZone(secondsFromGMT: 0)!)
                    .environment(\.locale, Locale(identifier: military ? "en_GB" : "en_US"))
                Spacer()
            }.padding(7).background(Dusk.canvas, in: RoundedRectangle(cornerRadius: 8))
        }
    }
}

struct EventEditor: View {
    @ObservedObject var store: Store
    @State var event: Event
    @State private var offset = -1
    @State private var icons = false
    @FocusState private var titleFocus: Bool
    var data: Schedule { store.schedule }
    var editing: Bool { data.events.contains { $0.id == event.id } }
    var day: Int { weekday(event.day + offset) }
    var current: Slot { offset < 0 ? event.base : event.slot(day) }
    var name: String { event.title.trimmingCharacters(in: .whitespacesAndNewlines) }
    var valid: Bool { event.base.valid && event.dayList.allSatisfy { event.slot($0).valid } }
    func editTime(_ start: Bool, _ value: Int) {
        let old = current
        var next = old
        if start {
            next.start = value
            if offset < 0 && old.valid {
                next.end = min(max(data.hours.end, old.end, value + 15), min(1440, value + old.length))
            }
        } else {
            next.end = value
        }
        if offset < 0 {
            event.base = next
            for (key, t) in event.overrides ?? [:] {
                event.setSlot(
                    event.day + key,
                    Slot(t.start == old.start ? next.start : t.start, t.end == old.end ? next.end : t.end))
            }
        } else {
            event.setSlot(day, next)
        }
    }
    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            SheetTitle(editing ? "Edit event" : "New event")
            ScrollView {
                VStack(alignment: .leading, spacing: 15) {
                    HStack {
                        Button {
                            icons.toggle()
                        } label: {
                            Image(systemName: Dusk.symbol(event.icon)).font(.title3).foregroundStyle(
                                data.category(event.calendar)?.tint ?? Dusk.amber
                            )
                            .frame(width: 33, height: 33).background(
                                Dusk.canvas, in: RoundedRectangle(cornerRadius: 8))
                        }.buttonStyle(.plain).help("Choose an icon")
                        TextField("Event title", text: $event.title).font(.title3.weight(.semibold))
                            .textFieldStyle(.plain).focused($titleFocus)
                    }
                    if icons {
                        LazyVGrid(columns: [GridItem(.adaptive(minimum: 30))]) {
                            Tool("xmark", "No icon") {
                                event.icon = ""
                                icons = false
                            }
                            ForEach(Dusk.icons, id: \.0) { k in
                                Tool(k.1, k.0) {
                                    event.icon = k.0
                                    icons = false
                                }
                            }
                        }
                    }
                    HStack {
                        Picker("First day", selection: $event.day) {
                            ForEach(data.order, id: \.self) { d in Text(shortDay(d)).tag(d) }
                        }
                        Picker(
                            "Last day",
                            selection: Binding(
                                get: { event.last },
                                set: { last in
                                    event.days = weekday(last - event.day)
                                    if offset > event.days { offset = -1 }
                                })
                        ) { ForEach(data.order, id: \.self) { d in Text(shortDay(d)).tag(d) } }
                    }
                    if event.days > 0 {
                        Picker("Hours", selection: $offset) {
                            Text("Default").tag(-1)
                            ForEach(0...event.days, id: \.self) { i in
                                Text(shortDay(event.day + i) + (event.overrides?[i] != nil ? "•" : "")).tag(i)
                            }
                        }.pickerStyle(.segmented).labelsHidden()
                    }
                    HStack {
                        TimeInput(
                            title: "Start time",
                            value: Binding(get: { current.start }, set: { editTime(true, $0) }),
                            military: data.military, end: false)
                        TimeInput(
                            title: "End time",
                            value: Binding(get: { current.end }, set: { editTime(false, $0) }),
                            military: data.military, end: true)
                    }.id(offset)
                    if !valid {
                        Text("Choose an end after the start on each day.").foregroundStyle(Dusk.rose)
                    } else if current.clipped(data.hours) != current {
                        Text("Some of this time is outside your visible hours.").foregroundStyle(Dusk.muted)
                    }
                    if offset >= 0 {
                        Button("Use default times for " + shortDay(day)) { event.setSlot(day, event.base) }
                            .buttonStyle(.link)
                    } else if event.days > 0 {
                        Text("Select a day to change just its hours.").font(.callout).foregroundStyle(
                            Dusk.muted)
                    }
                    HStack {
                        Text("Main category")
                        Text(data.category(event.calendar)?.name ?? "").foregroundStyle(Dusk.muted)
                    }
                    ColorGrid(choices: data.calendars, selected: event.calendar) { event.chooseMain($0) }
                    if data.calendars.count > 1 {
                        Text("Secondary categories").foregroundStyle(Dusk.muted)
                        LazyVGrid(
                            columns: [GridItem(.adaptive(minimum: 115))], alignment: .leading, spacing: 8
                        ) {
                            ForEach(data.calendars.filter { $0.id != event.calendar }) { c in
                                let selected = event.categories.contains(c.id)
                                Button {
                                    var extra = event.extraCategories ?? []
                                    if selected { extra.removeAll { $0 == c.id } } else { extra.append(c.id) }
                                    event.extraCategories = extra
                                } label: {
                                    HStack(spacing: 6) {
                                        Image(systemName: selected ? "checkmark.circle.fill" : "circle")
                                            .foregroundStyle(c.tint)
                                        Text(c.name).lineLimit(1)
                                        Spacer(minLength: 0)
                                    }.padding(8).background(
                                        selected ? c.tint.opacity(0.16) : Dusk.canvas,
                                        in: RoundedRectangle(cornerRadius: 8))
                                }.buttonStyle(.plain).help(c.name)
                            }
                        }
                    }
                    TextField(
                        "Add notes", text: Binding(get: { event.notes ?? "" }, set: { event.notes = $0 }),
                        axis: .vertical
                    ).lineLimit(2...6).textFieldStyle(.plain).padding(10).background(
                        Dusk.canvas, in: RoundedRectangle(cornerRadius: 9))
                }.padding(4)
            }.frame(maxHeight: 475)
            HStack {
                if editing {
                    Tool("trash", "Delete event") {
                        store.sheet = nil
                        store.update("Event deleted") { $0.events.removeAll { $0.id == event.id } }
                    }.foregroundStyle(Dusk.rose)
                    Tool("doc.on.doc", "Duplicate event") {
                        event.id = UUID().uuidString
                        event.title += " (copy)"
                        titleFocus = true
                    }
                }
                Spacer()
                Button("Cancel") { store.sheet = nil }.buttonStyle(.plain)
                Button(editing ? "Save changes" : "Create event") {
                    event.title = name
                    store.save(event.resized(event.day, event.last))
                }.buttonStyle(Amber()).disabled(!valid || name.isEmpty).opacity(
                    !valid || name.isEmpty ? 0.55 : 1
                ).keyboardShortcut(.defaultAction)
            }
        }.frame(width: 435).onAppear { titleFocus = true }
    }
}
