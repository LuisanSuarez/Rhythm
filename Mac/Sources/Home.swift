import SwiftUI

struct Home: View {
    @ObservedObject var store: Store
    var body: some View {
        GeometryReader { geo in
            let side = min(geo.size.width * 0.06, max(16, (geo.size.width - 920) / 2))
            let data = store.schedule
            let totals = Period.all(data)
            VStack(spacing: 0) {
                if !store.collapsed {
                    navbar(data).frame(height: clamp(geo.size.height * 0.09, 62, 92))
                } else {
                    Color.clear.frame(height: 24)
                }
                VStack(spacing: 0) {
                    header(totals[0])
                    rule
                    HStack(spacing: 0) {
                        Color.clear.frame(width: WeekView.gutter)
                        ForEach(0...6, id: \.self) { i in
                            let t = totals[3 + i]
                            Button {
                                store.sheet = .totals(i + 3)
                            } label: {
                                VStack(spacing: 3) {
                                    Text(t.id).font(.system(size: 14, weight: .semibold))
                                    Text(duration(t.planned) + " · " + duration(t.free) + " free")
                                        .font(.system(size: 11)).foregroundStyle(Dusk.muted)
                                        .lineLimit(1).minimumScaleFactor(0.8)
                                }.frame(maxWidth: .infinity, maxHeight: .infinity).contentShape(Rectangle())
                            }.buttonStyle(.plain).help(t.balance)
                        }
                    }.frame(height: 49)
                    rule
                    Board(store: store)
                }
                .background(Dusk.canvas)
                .clipShape(RoundedRectangle(cornerRadius: 22))
                .overlay(RoundedRectangle(cornerRadius: 22).strokeBorder(Dusk.line))
                .shadow(color: .black.opacity(0.25), radius: 25, y: 10)
            }
            .frame(maxWidth: 1680)
            .padding(.horizontal, side).padding(.bottom, max(20, geo.size.height * 0.06))
            .frame(maxWidth: .infinity)
        }
        .background(Background().ignoresSafeArea())
        .foregroundStyle(Dusk.text).tint(Dusk.amber).preferredColorScheme(.dark)
        .frame(minWidth: 850, minHeight: 550)
        .overlay(alignment: .bottom) {
            if let toast = store.toast {
                HStack {
                    Text(toast)
                    if store.history.canUndo { Button("Undo") { store.undo() }.foregroundStyle(Dusk.amber) }
                    Tool("xmark", "Dismiss") { store.toast = nil }
                }.buttonStyle(.plain).padding(.leading, 14).padding(.trailing, 5).padding(.vertical, 4)
                    .background(Dusk.panel, in: Capsule()).overlay(Capsule().stroke(Dusk.line))
                    .shadow(radius: 10).padding(.bottom, 5)
            }
        }
        .sheet(item: $store.sheet) { sheet in
            Group {
                switch sheet {
                case .event(let event): EventEditor(store: store, event: event)
                case .category(let category): CategoryEditor(store: store, category: category)
                case .settings: Preferences(store: store)
                case .search: Search(store: store)
                case .rhythms: Rhythms(store: store)
                case .totals(let index): Summary(store: store, selected: index)
                }
            }.padding(22).foregroundStyle(Dusk.text).background(Dusk.panel).tint(Dusk.amber)
                .preferredColorScheme(.dark)
        }
        .alert(
            "Rhythm", isPresented: Binding(get: { store.error != nil }, set: { if !$0 { store.error = nil } })
        ) {
            Button("OK") { store.error = nil }
        } message: {
            Text(store.error ?? "")
        }
    }
    private var rule: some View { Rectangle().fill(Dusk.line.opacity(0.68)).frame(height: 1) }
    func navbar(_ data: Schedule) -> some View {
        HStack(spacing: 12) {
            Mark()
            Text("Rhythm").font(.system(size: 23, weight: .bold)).tracking(-0.8)
            Spacer(minLength: 0)
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(data.calendars) { c in
                        CategoryButton(store: store, category: c)
                    }
                    Tool("plus", "New category") {
                        let color =
                            Dusk.colors.first { pair in !data.calendars.contains { $0.color == pair.0 } }?.0
                            ?? "Iris"
                        store.sheet = .category(Category(name: "", color: color))
                    }
                }.fixedSize()
            }.defaultScrollAnchor(.center, for: .alignment).frame(height: 35)
            Spacer(minLength: 0)
            Tool("magnifyingglass", "Search events   ⌘F") { store.sheet = .search }
            Tool("slider.horizontal.3", "Settings   ⌘,") { store.sheet = .settings }
            Divider().frame(height: 18)
            Tool("chevron.up", "Collapse navigation") { store.collapsed = true }
        }
    }
    func header(_ weekly: Period) -> some View {
        HStack(spacing: 12) {
            if store.collapsed { Tool("chevron.down", "Expand navigation") { store.collapsed = false } }
            Button {
                store.sheet = .rhythms
            } label: {
                HStack(spacing: 7) {
                    Text(store.rhythm.name).font(.system(size: 20, weight: .bold)).tracking(-0.6).lineLimit(1)
                    Image(systemName: "chevron.down").foregroundStyle(Dusk.muted)
                }
            }.buttonStyle(.plain).help("Manage rhythms")
            Spacer()
            Button {
                store.sheet = .totals(0)
            } label: {
                HStack(spacing: 9) {
                    Image(systemName: "chart.bar").foregroundStyle(Dusk.amber)
                    Text("Time totals").fontWeight(.medium)
                    Divider().frame(height: 14)
                    Text(weekly.balance).foregroundStyle(Dusk.muted).font(.system(size: 12))
                }.fixedSize()
            }.buttonStyle(.plain)
            Button {
                store.sheet = .event(store.schedule.make())
            } label: {
                Label("New event", systemImage: "plus")
            }.buttonStyle(Amber()).help("New event   ⌘N")
        }.padding(.horizontal, 18).frame(height: 50)
    }
}

struct CategoryButton: View {
    @ObservedObject var store: Store
    let category: Category
    @State private var hover = false
    var body: some View {
        HStack(spacing: 3) {
            Button {
                store.update { data in
                    if let i = data.calendars.firstIndex(where: { $0.id == category.id }) {
                        data.calendars[i].hidden = category.hidden != true
                    }
                }
            } label: {
                HStack(spacing: 6) {
                    RoundedRectangle(cornerRadius: 5).fill(category.hidden == true ? .clear : category.tint)
                        .overlay(
                            RoundedRectangle(cornerRadius: 5).strokeBorder(category.tint, lineWidth: 1.5)
                        )
                        .overlay {
                            if category.hidden != true {
                                Image(systemName: "checkmark").font(.system(size: 10, weight: .bold))
                                    .foregroundStyle(Dusk.canvas)
                            }
                        }
                        .frame(width: 17, height: 17)
                    Text(category.name).fontWeight(.medium).lineLimit(1).opacity(
                        category.hidden == true ? 0.6 : 1)
                }
            }.buttonStyle(.plain)
            Button {
                store.sheet = .category(category)
            } label: {
                Image(systemName: "ellipsis").font(.system(size: 11)).frame(width: 18, height: 24)
                    .contentShape(Rectangle())
            }.buttonStyle(.plain).opacity(hover ? 1 : 0.35).help("Edit " + category.name)
        }.onHover { hover = $0 }.contextMenu { Button("Edit category") { store.sheet = .category(category) } }
    }
}
