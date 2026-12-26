import Foundation

struct Focus {
    var main = 0, secondary = 0
    mutating func add(_ minutes: Int, primary: Bool) {
        if primary { main += minutes } else { secondary += minutes }
    }
    func before(_ other: Focus) -> Bool {
        main == other.main ? secondary > other.secondary : main > other.main
    }
}
struct Breakdown: Identifiable {
    let id: String
    var focus = Focus()
    var items: [String: Focus] = [:]
    var titles: [String] { items.keys.sorted { items[$0]!.before(items[$1]!) } }
}

struct Period: Identifiable {
    let id: String
    let days: [Int]
    var planned = 0, free = 0, secondary = 0, booked = 0
    var freeSlots: [(Int, Slot)] = []
    var breakdown: [Breakdown] = []
    var balance: String { "\(duration(planned)) planned · \(duration(free)) free" }
    static func gaps(_ times: [Slot], _ hours: Slot) -> [Slot] {
        var cursor = hours.start
        var free: [Slot] = []
        for t in times.sorted(by: { $0.start < $1.start }) {
            if t.start > cursor { free.append(Slot(cursor, t.start)) }
            cursor = max(t.end, cursor)
        }
        if cursor < hours.end { free.append(Slot(cursor, hours.end)) }
        return free
    }
    init(_ label: String, _ days: [Int], _ data: Schedule) {
        id = label
        self.days = days
        var categories: [String: Breakdown] = [:]
        for day in days {
            var occupied: [Slot] = []
            var shared: [Slot] = []
            for event in data.events where event.includes(day) {
                guard let time = event.slot(day).clipped(data.hours) else { continue }
                occupied.append(time)
                booked += time.length
                if event.categories.count > 1 { shared.append(time) }
                for id in event.categories {
                    var row = categories[id] ?? Breakdown(id: id)
                    row.focus.add(time.length, primary: id == event.calendar)
                    row.items[event.title, default: Focus()].add(time.length, primary: id == event.calendar)
                    categories[id] = row
                }
            }
            let gaps = Self.gaps(occupied, data.hours)
            free += gaps.reduce(0) { $0 + $1.length }
            freeSlots += gaps.map { (day, $0) }
            secondary += data.hours.length - Self.gaps(shared, data.hours).reduce(0) { $0 + $1.length }
        }
        planned = days.count * data.hours.length - free
        breakdown = data.calendars.compactMap { categories[$0.id] }.sorted { $0.focus.before($1.focus) }
    }
    static func all(_ data: Schedule) -> [Period] {
        let order = data.order
        return [
            Period("Full week", order, data),
            Period("Business days", order.filter { (1...5).contains($0) }, data),
            Period("Weekend", order.filter { $0 == 0 || $0 == 6 }, data),
        ] + order.map { Period(shortDay($0), [$0], data) }
    }
}
