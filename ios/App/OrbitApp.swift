import Combine
import SwiftUI
import WidgetKit

@main
struct OrbitApp: App {
    var body: some Scene {
        WindowGroup {
            OrbitHome()
                .preferredColorScheme(.dark)
                .tint(OrbitStyle.accent)
        }
    }
}

private struct OrbitHome: View {
    enum Tab: Hashable { case today, web }

    @Environment(\.scenePhase) private var scenePhase
    @State private var tab = Tab.today

    var body: some View {
        TabView(selection: $tab) {
            TodayView(active: tab == .today && scenePhase == .active)
                .tabItem { Label("Hoje", systemImage: "checkmark.circle") }
                .tag(Tab.today)
            OrbitWeb(active: tab == .web && scenePhase == .active)
                .tabItem { Label("Completo", systemImage: "calendar") }
                .tag(Tab.web)
        }
        .onOpenURL { url in
            if url == OrbitEnvironment.todayLink { tab = .today }
        }
    }
}

private struct TodayView: View {
    let active: Bool
    @State private var snapshot: OrbitToday?
    @State private var signedOut = false
    @State private var busy = false
    @State private var refreshing = false
    @State private var email = ""
    @State private var password = ""
    @State private var message: String?

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    if signedOut {
                        loginForm
                    } else if let snapshot {
                        if let message { status(message) }
                        dashboard(snapshot)
                    } else if let message {
                        status(message)
                        Button("Tentar de novo") { Task { await reload() } }
                            .buttonStyle(.bordered)
                    } else {
                        ProgressView("Carregando hábitos…")
                    }
                }
                .frame(maxWidth: 540, alignment: .leading)
                .padding(20)
                .frame(maxWidth: .infinity, alignment: .center)
            }
            .background(OrbitStyle.background.ignoresSafeArea())
            .navigationTitle("Orbit")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                if snapshot != nil {
                    ToolbarItem(placement: .topBarTrailing) {
                        Menu {
                            Button("Sair da conta", role: .destructive) {
                                Task { await signOut() }
                            }
                        } label: {
                            Image(systemName: "person.crop.circle")
                        }
                        .accessibilityLabel("Conta")
                        .disabled(busy)
                    }
                }
            }
            .refreshable { await reload() }
            .task(id: active) {
                guard active else { return }
                await reload()
            }
            .onReceive(NotificationCenter.default.publisher(for: .NSCalendarDayChanged)) { _ in
                if active { Task { await reload() } }
            }
        }
    }

    private var loginForm: some View {
        VStack(alignment: .leading, spacing: 16) {
            Image("OrbitMark")
                .resizable()
                .scaledToFit()
                .frame(width: 58, height: 58)
                .accessibilityHidden(true)
            Text("Seus hábitos")
                .font(.largeTitle.bold())
            Text("Entre com a conta que você já usa no Orbit.")
                .foregroundStyle(.secondary)
            TextField("E-mail", text: $email)
                .textContentType(.username)
                .keyboardType(.emailAddress)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .padding(14)
                .background(OrbitStyle.panel, in: RoundedRectangle(cornerRadius: 14))
            SecureField("Senha", text: $password)
                .textContentType(.password)
                .padding(14)
                .background(OrbitStyle.panel, in: RoundedRectangle(cornerRadius: 14))
                .onSubmit { if canSignIn { Task { await signIn() } } }
            if let message { status(message) }
            Button {
                Task { await signIn() }
            } label: {
                Group {
                    if busy { ProgressView().tint(.black) }
                    else { Text("Entrar").fontWeight(.semibold) }
                }
                .frame(maxWidth: .infinity, minHeight: 26)
            }
            .buttonStyle(.borderedProminent)
            .foregroundStyle(.black)
            .disabled(!canSignIn)
        }
        .padding(.top, 18)
    }

    private var canSignIn: Bool {
        !email.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && !password.isEmpty && !busy
    }

    private func dashboard(_ snapshot: OrbitToday) -> some View {
        let done = snapshot.rows.filter(\.done).count
        return VStack(alignment: .leading, spacing: 18) {
            VStack(alignment: .leading, spacing: 9) {
                Text(Date.now, format: .dateTime.weekday(.wide).day().month().locale(Locale(identifier: "pt_BR")))
                    .font(.subheadline)
                    .foregroundStyle(OrbitStyle.accent)
                Text("Hoje")
                    .font(.largeTitle.bold())
                if !snapshot.rows.isEmpty {
                    ProgressView(value: Double(done), total: Double(snapshot.rows.count))
                        .padding(.top, 4)
                    Text("\(done) de \(snapshot.rows.count) feitos hoje")
                        .font(.subheadline.monospacedDigit())
                        .foregroundStyle(.secondary)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(20)
            .background(OrbitStyle.panel, in: RoundedRectangle(cornerRadius: 24))

            if snapshot.rows.isEmpty {
                Text("Crie um hábito na aba Completo para começar.")
                    .foregroundStyle(.secondary)
            }

            VStack(spacing: 8) {
                ForEach(snapshot.rows) { row in
                    Button {
                        Task { await toggle(row, in: snapshot) }
                    } label: {
                        habitRow(row)
                    }
                    .buttonStyle(.plain)
                    .disabled(busy || row.skipped)
                    .accessibilityHint(row.skipped ? Text("Pulado hoje") : Text(row.done ? "Desmarcar" : "Marcar como feito"))
                }
            }
        }
    }

    private func habitRow(_ row: OrbitRow) -> some View {
        let color = OrbitStyle.color(named: row.habit.color)
        return HStack(spacing: 12) {
            Circle()
                .fill(color)
                .frame(width: 9, height: 9)
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 4) {
                Text(row.habit.name)
                    .font(.headline)
                if row.skipped {
                    Text("Pulado hoje").font(.caption).foregroundStyle(.secondary)
                } else if let goal = row.weeklyGoal {
                    Text("\(row.weekCount) de \(goal) na semana").font(.caption).foregroundStyle(.secondary)
                } else if row.habit.breakHabit == true {
                    Text("Hábito a evitar").font(.caption).foregroundStyle(.secondary)
                }
            }
            Spacer()
            Image(systemName: row.done ? "checkmark.circle.fill" : row.skipped ? "minus.circle" : "circle")
                .font(.system(size: 25))
                .foregroundStyle(row.done ? color : .secondary)
                .accessibilityHidden(true)
        }
        .padding(14)
        .frame(minHeight: 54)
        .background(OrbitStyle.panel, in: RoundedRectangle(cornerRadius: 16))
        .contentShape(Rectangle())
    }

    private func status(_ text: String) -> some View {
        Label(text, systemImage: "info.circle")
            .font(.footnote)
            .foregroundStyle(.secondary)
    }

    private func signIn() async {
        guard canSignIn else { return }
        busy = true
        message = nil
        defer { busy = false; password = "" }
        do {
            try await OrbitStore.shared.signIn(email: email.trimmingCharacters(in: .whitespacesAndNewlines), password: password)
            signedOut = false
            await reload()
        } catch {
            message = error.localizedDescription
        }
    }

    private func signOut() async {
        busy = true
        defer { busy = false }
        do {
            try await OrbitStore.shared.signOut()
            snapshot = nil
            signedOut = true
            message = nil
            WidgetCenter.shared.reloadTimelines(ofKind: OrbitEnvironment.widgetKind)
        } catch {
            message = error.localizedDescription
        }
    }

    private func reload() async {
        guard !refreshing else { return }
        refreshing = true
        defer { refreshing = false }
        do {
            snapshot = try await OrbitStore.shared.today()
            signedOut = false
            message = nil
            WidgetCenter.shared.reloadTimelines(ofKind: OrbitEnvironment.widgetKind)
        } catch OrbitError.signedOut {
            snapshot = nil
            signedOut = true
            message = nil
        } catch is CancellationError {
            return
        } catch {
            message = error.localizedDescription
            if snapshot?.date != OrbitDay().today { snapshot = nil }
        }
    }

    private func toggle(_ row: OrbitRow, in snapshot: OrbitToday) async {
        guard !busy else { return }
        busy = true
        defer { busy = false }
        do {
            try await OrbitStore.shared.setCompletion(
                habitID: row.id, userID: snapshot.userID, date: snapshot.date, done: !row.done
            )
            WidgetCenter.shared.reloadTimelines(ofKind: OrbitEnvironment.widgetKind)
            await reload()
        } catch {
            await reload()
            message = error.localizedDescription
        }
    }
}
