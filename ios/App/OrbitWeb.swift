import SwiftUI
import WebKit

struct OrbitWeb: View {
    let active: Bool
    @State private var failed = false
    @State private var reloadID = UUID()

    var body: some View {
        ZStack {
            OrbitWebView(active: active, failed: $failed)
                .id(reloadID)
                .opacity(failed ? 0 : 1)
            if failed {
                ContentUnavailableView {
                    Label("Orbit indisponível", systemImage: "wifi.slash")
                } description: {
                    Text("Confira sua conexão e tente carregar de novo.")
                } actions: {
                    Button("Tentar de novo") {
                        failed = false
                        reloadID = UUID()
                    }
                    .buttonStyle(.bordered)
                }
            }
        }
        .background(OrbitStyle.background.ignoresSafeArea())
    }
}

private struct OrbitWebView: UIViewRepresentable {
    let active: Bool
    @Binding var failed: Bool

    func makeCoordinator() -> Coordinator { Coordinator(failed: $failed) }

    func makeUIView(context: Context) -> WKWebView {
        let view = WKWebView()
        view.navigationDelegate = context.coordinator
        view.underPageBackgroundColor = UIColor(OrbitStyle.background)
        view.scrollView.keyboardDismissMode = .interactive
        view.allowsBackForwardNavigationGestures = true
        return view
    }

    func updateUIView(_ view: WKWebView, context: Context) {
        let coordinator = context.coordinator
        guard active, !coordinator.wasActive else {
            coordinator.wasActive = active
            return
        }
        coordinator.wasActive = true
        if view.url == nil && !view.isLoading {
            view.load(URLRequest(url: OrbitEnvironment.webURL))
        } else if view.url?.path == "/" && !view.isLoading {
            view.reload()
        }
    }

    final class Coordinator: NSObject, WKNavigationDelegate {
        @Binding var failed: Bool
        var wasActive = false

        init(failed: Binding<Bool>) { _failed = failed }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            failed = false
        }

        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            showFailure(error)
        }

        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            showFailure(error)
        }

        private func showFailure(_ error: Error) {
            if (error as? URLError)?.code != .cancelled { failed = true }
        }
    }
}
