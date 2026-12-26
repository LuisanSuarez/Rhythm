import SwiftUI

struct Summary: View {
    @ObservedObject var store: Store
    @State var selected: Int
    var data: Schedule { store.schedule }
    func amounts(_ f: Focus, _ split: Bool) -> some View {
        HStack(spacing: 6) {
            Text(f.main > 0 ? duration(f.main) : "–").frame(width: 69, alignment: .trailing)
            if split {
                Text(f.secondary > 0 ? duration(f.secondary) : "–").frame(width: 75, alignment: .trailing)
                    .foregroundStyle(Color(nsColor: NSColor(rgb: 0xc6b4f8)))
            }
        }
    }
    func breakdown(_ p: Period) -> some View {
        let split = p.secondary > 0
        return ScrollView {
            VStack(alignment: .leading, spacing: 13) {
                Text(p.days.count == 1 ? weekdays[p.days[0]] : p.id).font(.headline)
                HStack(spacing: 24) {
                    VStack(alignment: .leading, spacing: 3) {
                        Text(duration(p.planned)).font(.title2.bold()).foregroundStyle(Dusk.amber)
                        Text("planned").foregroundStyle(Dusk.muted)
                    }
                    VStack(alignment: .leading, spacing: 3) {
                        Text(duration(p.free)).font(.title2.bold())
                        Text("free").foregroundStyle(Dusk.muted)
                    }
                }
                if split {
                    Text("Your planned time includes \(duration(p.secondary)) with a secondary focus.")
                        .foregroundStyle(Dusk.muted).font(.callout)
                    HStack {
                        Text("Category")
                        Spacer()
                        Text("Main").frame(width: 69, alignment: .trailing)
                        Text("Secondary").frame(width: 75, alignment: .trailing)
                    }.foregroundStyle(Dusk.muted).font(.callout)
                }
                ForEach(p.breakdown) { row in
                    if let c = data.category(row.id) {
                        Divider()
                        DisclosureGroup {
                            ForEach(row.titles, id: \.self) { title in
                                HStack {
                                    Text(title)
                                    Spacer(minLength: 0)
                                    amounts(row.items[title]!, split)
                                }.font(.callout).foregroundStyle(Dusk.muted).padding(.vertical, 3)
                            }
                        } label: {
                            HStack {
                                Circle().fill(c.tint).frame(width: 9, height: 9)
                                Text(c.name)
                                Spacer(minLength: 0)
                                amounts(row.focus, split)
                            }.fontWeight(.medium)
                        }
                    }
                }
                if p.free > 0 {
                    Divider()
                    DisclosureGroup {
                        ForEach(p.freeSlots.indices, id: \.self) { i in
                            let (d, t) = p.freeSlots[i]
                            HStack {
                                Text(shortDay(d) + " · " + t.label(data.military))
                                Spacer()
                                Text(duration(t.length))
                            }.font(.callout).foregroundStyle(Dusk.muted).padding(.vertical, 3)
                        }
                    } label: {
                        HStack {
                            Text("Free time")
                            Spacer()
                            Text(duration(p.free))
                        }
                    }
                }
                if p.booked > p.planned {
                    Text("Events overlap. Planned time counts each minute once.").font(.callout)
                        .foregroundStyle(Dusk.muted)
                }
            }.padding(16)
        }.background(Dusk.canvas, in: RoundedRectangle(cornerRadius: 14)).id(selected)
    }
    var body: some View {
        let totals = Period.all(data)
        VStack(alignment: .leading, spacing: 14) {
            SheetTitle("Time totals")
            HStack(spacing: 18) {
                VStack(spacing: 1) {
                    HStack {
                        Text("Period")
                        Spacer()
                        Text("Planned").frame(width: 78, alignment: .trailing)
                        Text("Free").frame(width: 78, alignment: .trailing)
                    }.foregroundStyle(Dusk.muted).font(.callout).padding(.horizontal, 10).padding(.bottom, 4)
                    ForEach(totals.indices, id: \.self) { i in
                        let p = totals[i]
                        if i == 3 { Divider().padding(.vertical, 5) }
                        Button {
                            selected = i
                        } label: {
                            HStack {
                                Text(p.id).frame(width: 100, alignment: .leading)
                                GeometryReader { g in
                                    Capsule().fill(Dusk.line)
                                    Capsule().fill(Dusk.amber).frame(
                                        width: g.size.width * CGFloat(p.planned) / CGFloat(p.free + p.planned)
                                    )
                                }.frame(height: 6)
                                Text(duration(p.planned)).frame(width: 78, alignment: .trailing)
                                Text(duration(p.free)).frame(width: 78, alignment: .trailing).foregroundStyle(
                                    selected == i ? Dusk.amber : Dusk.muted)
                            }.padding(.horizontal, 10).frame(maxHeight: .infinity)
                                .foregroundStyle(selected == i ? Dusk.amber : Dusk.text)
                                .background(
                                    selected == i ? Dusk.amber.opacity(0.1) : .clear,
                                    in: RoundedRectangle(cornerRadius: 8)
                                ).contentShape(Rectangle())
                        }.buttonStyle(.plain)
                    }
                }.frame(width: 365)
                breakdown(totals[selected])
            }
            Text(
                clock(data.hours.start, data.military, true) + " to "
                    + clock(data.hours.end, data.military, true)
                    + " each day. Business days are Monday through Friday."
                    + (data.calendars.contains { $0.hidden == true } ? " Includes hidden categories." : "")
            ).foregroundStyle(Dusk.muted).font(.callout)
        }.monospacedDigit().frame(width: 735, height: 465)
    }
}
