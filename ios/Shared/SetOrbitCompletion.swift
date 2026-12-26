import AppIntents
import Foundation

struct SetOrbitCompletion: AppIntent {
    static let title: LocalizedStringResource = "Registrar hábito"
    static let isDiscoverable = false

    @Parameter(title: "Hábito") var habitID: String
    @Parameter(title: "Conta") var userID: String
    @Parameter(title: "Dia") var day: String
    @Parameter(title: "Feito") var done: Bool

    init() {}

    init(row: OrbitRow, snapshot: OrbitToday) {
        habitID = row.id.uuidString
        userID = snapshot.userID.uuidString
        day = snapshot.date
        done = !row.done
    }

    func perform() async throws -> some IntentResult {
        guard let habitID = UUID(uuidString: habitID), let userID = UUID(uuidString: userID) else {
            throw OrbitError.staleWidget
        }
        try await OrbitStore.shared.setCompletion(habitID: habitID, userID: userID, date: day, done: done)
        return .result()
    }
}
