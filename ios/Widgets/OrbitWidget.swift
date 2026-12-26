import SwiftUI
import WidgetKit

private enum OrbitWidgetState {
    case sample, today(OrbitToday), signedOut, unavailable, missingGroup
}

private struct OrbitEntry: TimelineEntry {
    let date: Date
    let state: OrbitWidgetState
}

private struct OrbitProvider: TimelineProvider {
    func placeholder(in context: Context) -> OrbitEntry { OrbitEntry(date: .now, state: .sample) }

    func getSnapshot(in context: Context, completion: @escaping (OrbitEntry) -> Void) {
        if context.isPreview {
            completion(placeholder(in: context))
        } else {
            Task { completion(await entry()) }
        }
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<OrbitEntry>) -> Void) {
        Task {
            let entry = await entry()
            let date = entry.date
            let calendar = Calendar.current
            let midnight = calendar.date(byAdding: .day, value: 1, to: calendar.startOfDay(for: date))
                ?? date.addingTimeInterval(1800)
            let refresh = min(date.addingTimeInterval(1800), midnight)
            let nextDay = OrbitEntry(date: midnight, state: .unavailable)
            completion(Timeline(entries: [entry, nextDay], policy: .after(refresh)))
        }
    }

    private func entry() async -> OrbitEntry {
        let state: OrbitWidgetState
        if OrbitEnvironment.sharedContainer == nil {
            state = .missingGroup
        } else {
            do {
                state = .today(try await OrbitStore.shared.today())
            } catch OrbitError.signedOut {
                state = .signedOut
            } catch {
                state = .unavailable
            }
        }
        return OrbitEntry(date: .now, state: state)
    }
}

private struct OrbitWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: OrbitEntry

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 6) {
                Image(systemName: "circle.dotted.circle")
                    .foregroundStyle(OrbitStyle.accent)
                    .widgetAccentable()
                Text("Orbit")
                    .font(.subheadline.bold())
                Spacer(minLength: 0)
                if family == .systemMedium {
                    Text("Hoje").font(.caption.weight(.medium)).foregroundStyle(.secondary)
                }
            }
            Spacer(minLength: 0)
            switch entry.state {
            case .sample:
                sample
            case .today(let snapshot):
                today(snapshot).privacySensitive()
            case .signedOut:
                message("Entre no Orbit", detail: "Abra o app para conectar seus hábitos.")
            case .missingGroup:
                message("Abra o Orbit", detail: "A assinatura atual não habilitou o acesso do widget.")
            case .unavailable:
                message("Atualizando", detail: "Abra o Orbit para ver seus hábitos de hoje.")
            }
            Spacer(minLength: 0)
        }
        .foregroundStyle(.white)
        .widgetURL(OrbitEnvironment.todayLink)
        .containerBackground(OrbitStyle.panel, for: .widget)
    }

    private var sample: some View {
        VStack(alignment: .leading, spacing: 5) {
            Text("1 de 3 feitos").font(.headline)
            ProgressView(value: 1, total: 3).tint(OrbitStyle.accent)
            Text("Beber água").font(.caption).foregroundStyle(.secondary)
        }
    }

    private func today(_ snapshot: OrbitToday) -> some View {
        let total = snapshot.rows.count
        let done = snapshot.rows.filter(\.done).count
        let pending = snapshot.rows.filter(\.pending)
        let displayed = pending + snapshot.rows.filter { !$0.pending }
        return VStack(alignment: .leading, spacing: 5) {
            if total == 0 {
                message("Seus hábitos", detail: "Adicione um hábito no Orbit.")
            } else {
                Text("\(done) de \(total) feitos")
                    .font(family == .systemSmall ? .headline : .caption.weight(.semibold))
                    .monospacedDigit()
                    .invalidatableContent()
                if family == .systemSmall {
                    ProgressView(value: Double(done), total: Double(total))
                        .tint(OrbitStyle.accent)
                        .padding(.bottom, 3)
                }
                ForEach(displayed.prefix(family == .systemSmall ? 1 : 3)) { row in
                    habit(row, in: snapshot)
                }
            }
        }
    }

    private func habit(_ row: OrbitRow, in snapshot: OrbitToday) -> some View {
        HStack(spacing: 6) {
            Circle().fill(OrbitStyle.color(named: row.habit.color))
                .frame(width: 6, height: 6)
                .accessibilityHidden(true)
            Text(row.habit.name).font(.caption).lineLimit(1)
            Spacer(minLength: 1)
            if family != .systemSmall, let goal = row.weeklyGoal {
                Text("\(row.weekCount)/\(goal)")
                    .font(.caption2.monospacedDigit())
                    .foregroundStyle(.secondary)
                    .accessibilityLabel("\(row.weekCount) de \(goal) na semana")
            }
            if row.skipped {
                Image(systemName: "minus.circle").foregroundStyle(.secondary)
                    .accessibilityLabel("Pulado")
                    .frame(width: 28)
            } else {
                Button(intent: SetOrbitCompletion(row: row, snapshot: snapshot)) {
                    Image(systemName: row.done ? "checkmark.circle.fill" : "circle")
                        .font(.system(size: 16, weight: .semibold))
                        .foregroundStyle(row.done ? OrbitStyle.accent : .white)
                        .frame(width: 28, height: 23)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(row.done ? "Desmarcar \(row.habit.name)" : "Marcar \(row.habit.name)")
            }
        }
        .invalidatableContent()
    }

    private func message(_ title: String, detail: String) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(title).font(.headline)
            Text(detail).font(.caption).foregroundStyle(.secondary)
        }
    }
}

@main
struct OrbitWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: OrbitEnvironment.widgetKind, provider: OrbitProvider()) { entry in
            OrbitWidgetView(entry: entry)
        }
        .configurationDisplayName("Orbit · Hoje")
        .description("Veja os hábitos de hoje e marque direto da Tela de Início.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}
