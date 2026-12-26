import Foundation

let weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
func shortDay(_ d: Int) -> String { String(weekdays[weekday(d)].prefix(3)) }
func weekday(_ d: Int) -> Int { (d % 7 + 7) % 7 }
func clamp<T: Comparable>(_ n: T, _ lo: T, _ hi: T) -> T { max(lo, min(n, hi)) }
func duration(_ mins: Int) -> String {
    let h = mins / 60
    let m = mins % 60
    if m == 0 { return "\(h)h" }
    return (h > 0 ? "\(h)h " : "") + "\(m)m"
}
func clock(_ minute: Int, _ military: Bool, _ short: Bool = false, _ omitPeriod: Bool = false) -> String {
    let h = minute / 60 % 24
    let m = minute % 60
    if military { return String(format: "%02d:%02d", h, m) }
    return String((h + 11) % 12 + 1) + (short && m == 0 ? "" : String(format: ":%02d", m))
        + (omitPeriod ? "" : h >= 12 ? " PM" : " AM")
}

struct Slot: Codable, Equatable {
    var start: Int
    var end: Int
    init(_ start: Int, _ end: Int) {
        self.start = start
        self.end = end
    }
    var length: Int { end - start }
    var valid: Bool { start >= 0 && end <= 1440 && start < end }
    func clipped(_ other: Slot) -> Slot? {
        let result = Slot(max(start, other.start), min(end, other.end))
        return result.valid ? result : nil
    }
    func label(_ military: Bool) -> String {
        clock(start, military, false, start / 720 == end / 720) + " – " + clock(end, military)
    }
    func shifted(_ delta: Int) -> Slot { Slot(start + delta, end + delta) }
}

struct Category: Codable, Identifiable, Equatable {
    var id = UUID().uuidString
    var name: String
    var color: String
    var hidden: Bool? = nil
}

struct Event: Codable, Identifiable, Equatable {
    var id = UUID().uuidString
    var title = ""
    var day: Int
    var days = 0
    var start: Int
    var end: Int
    var calendar: String
    var extraCategories: [String]? = nil
    var icon = ""
    var notes: String? = nil
    var overrides: [Int: Slot]? = nil

    var categories: [String] { [calendar] + (extraCategories ?? []) }
    var base: Slot {
        get { Slot(start, end) }
        set {
            start = newValue.start
            end = newValue.end
        }
    }
    var last: Int { weekday(day + days) }
    var dayList: [Int] { (0...days).map { weekday(day + $0) } }
    func includes(_ d: Int) -> Bool { weekday(d - day) <= days }
    func slot(_ d: Int) -> Slot { overrides?[weekday(d - day)] ?? base }
    mutating func setSlot(_ d: Int, _ time: Slot) {
        if days == 0 {
            base = time
            overrides = nil
            return
        }
        var copy = overrides ?? [:]
        copy[weekday(d - day)] = time == base ? nil : time
        overrides = copy.isEmpty ? nil : copy
    }
    func resized(_ from: Int, _ through: Int) -> Event {
        var e = self
        e.day = weekday(from)
        e.days = weekday(through - from)
        e.overrides = nil
        for d in e.dayList { e.setSlot(d, slot(d)) }
        return e
    }
    func aligned(_ first: Int) -> Event {
        days == 6 && day != first ? resized(first, first + 6) : self
    }
    func moved(_ delta: Int, _ hours: Slot) -> Event {
        var copy = self
        let all = [base] + (overrides ?? [:]).values
        let step = clamp(
            delta, min(0, hours.start - all.map(\.start).min()!), max(0, hours.end - all.map(\.end).max()!))
        copy.base = base.shifted(step)
        copy.overrides = overrides?.mapValues { $0.shifted(step) }
        return copy
    }
    func description(_ military: Bool) -> String {
        var labels: [String] = []
        var from = day
        for d in day...(day + days) {
            if d == day + days || slot(d + 1) != slot(d) {
                labels.append(
                    shortDay(from) + (from == d ? "" : " – " + shortDay(d)) + " · " + slot(d).label(military))
                from = d + 1
            }
        }
        return labels.joined(separator: ", ")
    }
    mutating func chooseMain(_ id: String) {
        extraCategories = extraCategories?.map { $0 == id ? calendar : $0 }
        calendar = id
    }
}

struct Schedule: Codable, Equatable {
    var calendars: [Category] = [
        .init(id: "work", name: "Work", color: "Iris"),
        .init(id: "personal", name: "Personal", color: "Rose"),
        .init(id: "health", name: "Health", color: "Mint"),
        .init(id: "social", name: "Social", color: "Apricot"),
        .init(id: "focus", name: "Focus", color: "Sky"),
    ]
    var events: [Event] = []
    var military = false
    var weekStart: Int? = nil
    var dayHours: Slot? = nil
    var hours: Slot { dayHours ?? Slot(420, 1320) }
    var first: Int { weekStart ?? 1 }
    var order: [Int] { (0..<7).map { weekday(first + $0) } }
    func category(_ id: String) -> Category? { calendars.first { $0.id == id } }
    func visible(_ e: Event) -> Bool { e.categories.contains { category($0)?.hidden != true } }
    var visibleEvents: [Event] { events.filter(visible).map { $0.aligned(first) } }
    func make(_ day: Int? = nil, _ time: Int? = nil) -> Event {
        let t = clamp(time ?? clamp(540, hours.start, hours.end - 60), hours.start, hours.end - 15)
        return Event(
            day: day ?? first, start: t, end: min(hours.end, t + 60),
            calendar: (calendars.first { $0.hidden != true } ?? calendars[0]).id)
    }
    mutating func reveal(_ event: Event) {
        if !visible(event), let i = calendars.firstIndex(where: { $0.id == event.calendar }) {
            calendars[i].hidden = false
        }
    }
    mutating func save(_ event: Event) {
        let e = event.aligned(first)
        if let i = events.firstIndex(where: { $0.id == e.id }) { events[i] = e } else { events.append(e) }
        reveal(e)
    }
    mutating func removeCategory(_ id: String) {
        guard calendars.count > 1 else { return }
        calendars.removeAll { $0.id == id }
        for i in events.indices where events[i].categories.contains(id) {
            let remaining = events[i].categories.filter { $0 != id }
            events[i].calendar = remaining.first ?? calendars[0].id
            events[i].extraCategories = Array(remaining.dropFirst())
        }
    }
}
struct Rhythm: Codable, Equatable, Identifiable {
    var id = UUID().uuidString
    var name = "Weekly rhythm"
    var data = Schedule()
}
struct Library: Codable, Equatable {
    var active: String
    var plans: [Rhythm]
    var version = 2
    init() {
        let initial = Rhythm()
        active = initial.id
        plans = [initial]
    }
    var index: Int { plans.firstIndex { $0.id == active }! }
    var current: Rhythm {
        get { plans[index] }
        set { plans[index] = newValue }
    }

    enum Issue: LocalizedError {
        case invalid
        var errorDescription: String? { "This file contains an invalid rhythm or an unsupported format." }
    }
    func validated() throws -> Library {
        guard version == 2, plans.contains(where: { $0.id == active }),
            Set(plans.map(\.id)).count == plans.count
        else { throw Issue.invalid }
        for p in plans {
            let data = p.data
            let ids = Set(data.calendars.map(\.id))
            guard !ids.isEmpty, ids.count == data.calendars.count, (0...6).contains(data.first),
                data.hours.valid, data.hours.length >= 15,
                Set(data.events.map(\.id)).count == data.events.count
            else { throw Issue.invalid }
            for e in data.events {
                guard (0...6).contains(e.day), (0...6).contains(e.days), e.base.valid,
                    Set(e.categories).isSubset(of: ids), Set(e.categories).count == e.categories.count,
                    (e.overrides ?? [:]).allSatisfy({ (0...e.days).contains($0.key) && $0.value.valid })
                else { throw Issue.invalid }
            }
        }
        return self
    }
    static func decode(_ data: Data) throws -> Library {
        try JSONDecoder().decode(Self.self, from: data).validated()
    }
    mutating func merge(_ incoming: Library) {
        if self == incoming { return }
        if plans.count == 1 && current.name == "Weekly rhythm" && current.data == Schedule() {
            self = incoming
            return
        }
        for var p in incoming.plans {
            let selected = p.id == incoming.active
            if let same = plans.first(where: { $0 == p }) {
                if selected { active = same.id }
                continue
            }
            let name = p.name
            var i = 2
            while plans.contains(where: { $0.name.lowercased() == p.name.lowercased() }) {
                p.name = "\(name) (\(i))"
                i += 1
            }
            if plans.contains(where: { $0.id == p.id }) { p.id = UUID().uuidString }
            plans.append(p)
            if selected { active = p.id }
        }
    }
}
