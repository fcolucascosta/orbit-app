import Foundation

@main
struct OrbitDayChecks {
    static func main() throws {
        let iso = ISO8601DateFormatter()
        let brazil = TimeZone(identifier: "America/Sao_Paulo")!
        let saturday = OrbitDay(iso.date(from: "2026-12-27T02:59:00Z")!, timeZone: brazil)
        precondition(saturday.today == "2026-12-26" && saturday.weekStart == "2026-12-20")

        let sunday = OrbitDay(iso.date(from: "2026-12-27T03:00:00Z")!, timeZone: brazil)
        precondition(sunday.today == "2026-12-27" && sunday.weekStart == "2026-12-27")

        let day = OrbitDay(iso.date(from: "2026-12-29T12:00:00Z")!, timeZone: brazil)
        let weekly = OrbitHabit(id: UUID(), name: "Treino", color: "neon-green",
                               period: "weekly", frequencyDays: 2, breakHabit: nil, archived: nil)
        let daily = OrbitHabit(id: UUID(), name: "Ler", color: "neon-cyan",
                              period: nil, frequencyDays: nil, breakHabit: nil, archived: false)
        let archived = OrbitHabit(id: UUID(), name: "Antigo", color: "green",
                                 period: nil, frequencyDays: nil, breakHabit: nil, archived: true)
        let dateKeys = ["2026-12-26", "2026-12-27", "2026-12-27", "2026-12-28", "2026-12-30"]
        let snapshot = OrbitToday(
            userID: UUID(), day: day, habits: [weekly, daily, archived],
            completions: dateKeys.map { OrbitRecord(habitId: weekly.id, date: $0) },
            skips: [OrbitRecord(habitId: daily.id, date: day.today)]
        )
        precondition(snapshot.rows.map(\.id) == [weekly.id, daily.id])
        precondition(snapshot.rows[0].weekCount == 2 && snapshot.rows[0].goalMet && !snapshot.rows[0].done)
        precondition(!snapshot.rows[0].pending && !snapshot.rows[1].pending && snapshot.rows[1].skipped)
        print("Orbit day and habit checks passed.")
    }
}
