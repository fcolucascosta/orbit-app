import Darwin
import Foundation
import Security

enum OrbitError: LocalizedError {
    case configuration, signedOut, staleWidget, skipped, unavailable, storage
    case server(Int, String?)

    var errorDescription: String? {
        switch self {
        case .configuration: "A conexão com o Orbit ainda não foi configurada."
        case .signedOut: "Entre na sua conta do Orbit."
        case .staleWidget: "A lista mudou. Atualize o Orbit e tente de novo."
        case .skipped: "Este hábito foi pulado hoje. Você pode alterar isso na aba Completo."
        case .unavailable: "O Orbit está indisponível. Tente de novo em instantes."
        case .storage: "Não foi possível acessar a sessão neste dispositivo."
        case .server(400, "invalid_credentials"): "E-mail ou senha incorretos."
        case .server(_, "email_not_confirmed"): "Confirme seu e-mail para entrar."
        case .server: "Não foi possível sincronizar com o Orbit. Tente de novo."
        }
    }
}

enum OrbitEnvironment {
    static let widgetKind = "OrbitToday"
    static let todayLink = URL(string: "orbit-habits://today")!
    static let webURL = URL(string: "https://orbit-woad-seven.vercel.app")!

    static let appGroup: String = {
        // iLoader inserts its team suffix before the extension's .widgets suffix.
        let bundleID = Bundle.main.bundleIdentifier ?? "dev.lucas.orbit"
        let suffix = ".widgets"
        let hostID = bundleID.hasSuffix(suffix) ? String(bundleID.dropLast(suffix.count)) : bundleID
        return "group." + hostID
    }()

    static let sharedContainer = FileManager.default.containerURL(
        forSecurityApplicationGroupIdentifier: appGroup
    )

    static let configuration: Config? = {
        guard let url = Bundle.main.url(forResource: "Supabase", withExtension: "plist"),
              let data = try? Data(contentsOf: url),
              let config = try? PropertyListDecoder().decode(Config.self, from: data),
              let endpoint = URL(string: config.url), endpoint.scheme == "https",
              endpoint.host != nil, !config.key.isEmpty else { return nil }
        return config
    }()

    struct Config: Decodable {
        let url: String
        let key: String
    }
}

private struct OrbitSession: Codable {
    struct User: Codable {
        let id: UUID
    }

    let accessToken: String
    let refreshToken: String
    let expiresAt: TimeInterval
    let user: User
}

private struct SessionResponse: Decodable {
    let accessToken: String
    let refreshToken: String
    let expiresAt: TimeInterval?
    let expiresIn: TimeInterval
    let user: OrbitSession.User

    var session: OrbitSession {
        OrbitSession(
            accessToken: accessToken,
            refreshToken: refreshToken,
            expiresAt: expiresAt ?? Date.now.timeIntervalSince1970 + expiresIn,
            user: user
        )
    }
}

private enum SessionKeychain {
    static let query: [String: Any] = {
        var query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: "dev.lucas.orbit.supabase",
            kSecAttrAccount as String: "session",
        ]
        if OrbitEnvironment.sharedContainer != nil {
            query[kSecAttrAccessGroup as String] = OrbitEnvironment.appGroup
        }
        return query
    }()

    static func read() throws -> OrbitSession? {
        var search = query
        search[kSecReturnData as String] = true
        var item: CFTypeRef?
        let status = SecItemCopyMatching(search as CFDictionary, &item)
        if status == errSecItemNotFound { return nil }
        guard status == errSecSuccess, let data = item as? Data else { throw OrbitError.storage }
        return try JSONDecoder().decode(OrbitSession.self, from: data)
    }

    static func save(_ session: OrbitSession) throws {
        let data = try JSONEncoder().encode(session)
        let attributes = [kSecValueData as String: data]
        let status = SecItemUpdate(query as CFDictionary, attributes as CFDictionary)
        if status == errSecSuccess { return }
        guard status == errSecItemNotFound else { throw OrbitError.storage }
        var item = query
        item[kSecValueData as String] = data
        item[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        guard SecItemAdd(item as CFDictionary, nil) == errSecSuccess else { throw OrbitError.storage }
    }

    static func clear() throws {
        let status = SecItemDelete(query as CFDictionary)
        guard status == errSecSuccess || status == errSecItemNotFound else { throw OrbitError.storage }
    }
}

actor OrbitStore {
    static let shared = OrbitStore()

    private let decoder: JSONDecoder = {
        let decoder = JSONDecoder()
        decoder.keyDecodingStrategy = .convertFromSnakeCase
        return decoder
    }()
    private var sessionOperation: Task<OrbitSession?, Error>?

    func signIn(email: String, password: String) async throws {
        _ = try await changeSession {
            let session = try await self.exchange(
                grant: "password", body: ["email": email, "password": password]
            )
            try SessionKeychain.save(session)
            return session
        }
    }

    func signOut() async throws {
        _ = try await changeSession {
            let session = try SessionKeychain.read()
            try SessionKeychain.clear()
            if let session {
                _ = try? await self.request(
                    "auth/v1/logout", parameters: ["scope": "local"], method: "POST",
                    accessToken: session.accessToken
                )
            }
            return nil
        }
    }

    func today() async throws -> OrbitToday {
        let session = try await currentSession()
        let day = OrbitDay()
        let user = "eq." + session.user.id.uuidString
        async let habits = records(
            OrbitHabit.self, table: "habits", session: session,
            parameters: ["select": "id,name,color,period,frequency_days,break_habit,archived",
                         "user_id": user, "or": "(archived.is.null,archived.eq.false)", "order": "position.asc,id.asc"]
        )
        async let completions = records(
            OrbitRecord.self, table: "habit_completions", session: session,
            parameters: ["select": "habit_id,date", "user_id": user,
                         "and": "(date.gte.\(day.weekStart),date.lte.\(day.today))"]
        )
        async let skips = records(
            OrbitRecord.self, table: "habit_skips", session: session,
            parameters: ["select": "habit_id,date", "user_id": user, "date": "eq." + day.today]
        )
        return try await OrbitToday(
            userID: session.user.id, day: day, habits: habits, completions: completions, skips: skips
        )
    }

    func setCompletion(habitID: UUID, userID: UUID, date: String, done: Bool) async throws {
        let session = try await currentSession()
        guard session.user.id == userID, OrbitDay().today == date else { throw OrbitError.staleWidget }

        let filters = [
            "habit_id": "eq." + habitID.uuidString,
            "user_id": "eq." + userID.uuidString,
            "date": "eq." + date,
        ]
        if done {
            let rows = try await records(
                OrbitHabit.self, table: "habits", session: session,
                parameters: ["select": "id,name,color,archived", "id": "eq." + habitID.uuidString,
                             "user_id": "eq." + userID.uuidString]
            )
            guard let habit = rows.first, habit.archived != true else { throw OrbitError.staleWidget }
            let skips = try await records(
                OrbitRecord.self, table: "habit_skips", session: session,
                parameters: filters.merging(["select": "habit_id,date"]) { _, new in new }
            )
            guard skips.isEmpty else { throw OrbitError.skipped }
            _ = try await request(
                "rest/v1/habit_completions", parameters: ["on_conflict": "habit_id,date"],
                method: "POST", accessToken: session.accessToken,
                body: ["habit_id": habitID.uuidString, "user_id": userID.uuidString, "date": date],
                prefer: "resolution=ignore-duplicates,return=minimal"
            )
        } else {
            _ = try await request(
                "rest/v1/habit_completions", parameters: filters, method: "DELETE",
                accessToken: session.accessToken
            )
        }
    }

    private func currentSession() async throws -> OrbitSession {
        if let pending = sessionOperation { _ = try await pending.value }
        guard let session = try SessionKeychain.read() else { throw OrbitError.signedOut }
        if session.expiresAt > Date.now.timeIntervalSince1970 + 60 { return session }

        let refreshed = try await changeSession {
            guard let latest = try SessionKeychain.read() else { return nil }
            if latest.expiresAt > Date.now.timeIntervalSince1970 + 60 { return latest }
            do {
                let session = try await self.exchange(
                    grant: "refresh_token", body: ["refresh_token": latest.refreshToken]
                )
                try SessionKeychain.save(session)
                return session
            } catch OrbitError.server(400, _), OrbitError.server(401, _) {
                try SessionKeychain.clear()
                return nil
            }
        }
        guard let refreshed else { throw OrbitError.signedOut }
        return refreshed
    }

    // Serialize refresh rotation and sign-out across both targets.
    private func changeSession(
        _ change: @escaping @Sendable () async throws -> OrbitSession?
    ) async throws -> OrbitSession? {
        while let pending = sessionOperation {
            _ = try? await pending.value
            await Task.yield()
        }
        let task = Task {
            let lock = try await acquireSessionLock()
            defer { if let lock { close(lock) } }
            return try await change()
        }
        sessionOperation = task
        defer { sessionOperation = nil }
        return try await task.value
    }

    private func acquireSessionLock() async throws -> Int32? {
        guard let container = OrbitEnvironment.sharedContainer else { return nil }
        let lock = open(container.appendingPathComponent("session.lock").path, O_CREAT | O_RDWR, 0o600)
        guard lock >= 0 else { throw OrbitError.storage }
        do {
            for _ in 0..<120 {
                if flock(lock, LOCK_EX | LOCK_NB) == 0 { return lock }
                guard errno == EWOULDBLOCK || errno == EINTR else { throw OrbitError.storage }
                try await Task.sleep(for: .milliseconds(100))
            }
            throw OrbitError.unavailable
        } catch {
            close(lock)
            throw error
        }
    }

    private func exchange(grant: String, body: [String: String]) async throws -> OrbitSession {
        let data = try await request(
            "auth/v1/token", parameters: ["grant_type": grant], method: "POST", body: body
        )
        return try decoder.decode(SessionResponse.self, from: data).session
    }

    private func records<T: Decodable>(
        _ type: T.Type, table: String, session: OrbitSession, parameters: [String: String]
    ) async throws -> [T] {
        let data = try await request("rest/v1/" + table, parameters: parameters, accessToken: session.accessToken)
        return try decoder.decode([T].self, from: data)
    }

    private func request(
        _ path: String, parameters: [String: String] = [:], method: String = "GET",
        accessToken: String? = nil, body: [String: String]? = nil, prefer: String? = nil
    ) async throws -> Data {
        guard let config = OrbitEnvironment.configuration, let endpoint = URL(string: config.url),
              var components = URLComponents(url: endpoint.appendingPathComponent(path), resolvingAgainstBaseURL: false)
        else { throw OrbitError.configuration }
        components.queryItems = parameters.sorted { $0.key < $1.key }.map {
            URLQueryItem(name: $0.key, value: $0.value)
        }
        guard let url = components.url else { throw OrbitError.configuration }
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 10)
        request.httpMethod = method
        request.setValue(config.key, forHTTPHeaderField: "apikey")
        if let accessToken {
            request.setValue("Bearer " + accessToken, forHTTPHeaderField: "Authorization")
        }
        if let body {
            request.httpBody = try JSONEncoder().encode(body)
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        }
        if let prefer { request.setValue(prefer, forHTTPHeaderField: "Prefer") }

        let (data, response) = try await URLSession.shared.data(for: request)
        guard let response = response as? HTTPURLResponse else { throw OrbitError.unavailable }
        guard (200..<300).contains(response.statusCode) else {
            let payload = try? JSONDecoder().decode([String: String].self, from: data)
            throw OrbitError.server(response.statusCode, payload?["error_code"])
        }
        return data
    }
}
