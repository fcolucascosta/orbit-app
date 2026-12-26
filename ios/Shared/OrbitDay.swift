import Foundation

struct OrbitDay {
    let today: String
    let weekStart: String

    init(_ date: Date = .now, timeZone: TimeZone = .current) {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = timeZone
        let weekday = calendar.component(.weekday, from: date)
        let sunday = calendar.date(byAdding: .day, value: 1 - weekday, to: date) ?? date
        let formatter = DateFormatter()
        formatter.calendar = calendar
        formatter.timeZone = timeZone
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.dateFormat = "yyyy-MM-dd"
        today = formatter.string(from: date)
        weekStart = formatter.string(from: sunday)
    }
}

struct OrbitHabit: Decodable, Identifiable {
    let id: UUID
    let name: String
    let color: String
    let period: String?
    let frequencyDays: Int?
    let breakHabit: Bool?
    let archived: Bool?
}

struct OrbitRecord: Decodable {
    let habitId: UUID
    let date: String
}

struct OrbitRow: Identifiable {
    let habit: OrbitHabit
    let done: Bool
    let skipped: Bool
    let weekCount: Int

    var id: UUID { habit.id }
    var weeklyGoal: Int? {
        habit.period == "weekly" ? habit.frequencyDays : nil
    }

    var goalMet: Bool { weeklyGoal.map { weekCount >= $0 } ?? done }
    var pending: Bool { !done && !skipped && !goalMet }
}

struct OrbitToday {
    let userID: UUID
    let date: String
    let rows: [OrbitRow]

    init(userID: UUID, day: OrbitDay, habits: [OrbitHabit], completions: [OrbitRecord], skips: [OrbitRecord]) {
        self.userID = userID
        date = day.today

        let completedDays = Dictionary(grouping: completions, by: \.habitId)
            .mapValues { Set($0.map(\.date)) }
        let skippedToday = Set(skips.filter { $0.date == day.today }.map(\.habitId))
        rows = habits.filter { $0.archived != true }.map { habit in
            let days = completedDays[habit.id] ?? []
            let done = days.contains(day.today)
            return OrbitRow(
                habit: habit,
                done: done,
                skipped: !done && skippedToday.contains(habit.id),
                weekCount: days.filter { $0 >= day.weekStart && $0 <= day.today }.count
            )
        }
    }
}
