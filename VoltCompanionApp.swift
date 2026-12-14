import SwiftUI

@main
struct VoltCompanionApp: App {
    var body: some Scene {
        WindowGroup { VoltRootView() }
    }
}

struct VoltRootView: View {
    @State private var selected = 0
    var body: some View {
        TabView(selection: $selected) {
            OverviewView().tabItem { Label("Home", systemImage: "bolt.fill") }.tag(0)
            BuildsView().tabItem { Label("Builds", systemImage: "square.stack.3d.up") }.tag(1)
            AccountView().tabItem { Label("Account", systemImage: "person.crop.circle") }.tag(2)
        }
        .tint(Color.voltLime)
        .preferredColorScheme(.dark)
    }
}

struct OverviewView: View {
    var body: some View {
        NavigationStack {
            ZStack {
                Color.voltBackground.ignoresSafeArea()
                ScrollView {
                    VStack(alignment: .leading, spacing: 22) {
                        HStack { Text("ϟ VOLT").font(.system(size: 26, weight: .black, design: .rounded)).foregroundStyle(Color.voltLime); Spacer(); Text("COMPANION").font(.system(size: 10, weight: .bold, design: .monospaced)).foregroundStyle(.secondary) }
                        VStack(alignment: .leading, spacing: 10) {
                            Text("YOUR NETWORK.").font(.system(size: 13, weight: .bold, design: .monospaced)).foregroundStyle(Color.voltLime)
                            Text("Everything\nin one place.").font(.system(size: 36, weight: .bold, design: .rounded))
                            Text("Stay connected to VOLT builds, community updates, and your account.").font(.callout).foregroundStyle(.secondary)
                        }
                        .padding(22).frame(maxWidth: .infinity, alignment: .leading).background(LinearGradient(colors: [Color.voltPanel, Color.voltPanel.opacity(0.55)], startPoint: .topLeading, endPoint: .bottomTrailing)).clipShape(RoundedRectangle(cornerRadius: 20))
                        VStack(alignment: .leading, spacing: 12) {
                            Label("Platform status", systemImage: "waveform.path").font(.headline)
                            HStack { Circle().fill(Color.voltLime).frame(width: 8, height: 8); Text("Companion interface ready").font(.subheadline); Spacer(); Text("VOLT").font(.caption.monospaced()).foregroundStyle(.secondary) }
                        }.padding(18).frame(maxWidth: .infinity, alignment: .leading).background(Color.voltPanel).clipShape(RoundedRectangle(cornerRadius: 16))
                    }.padding(20)
                }
            }.toolbar(.hidden, for: .navigationBar)
        }
    }
}

struct BuildsView: View {
    @State private var builds: [VoltBuild] = []
    @State private var error: String?
    var body: some View {
        NavigationStack {
            ZStack {
                Color.voltBackground.ignoresSafeArea()
                Group {
                    if let error { ContentUnavailableView("Unable to load builds", systemImage: "wifi.exclamationmark", description: Text(error)) }
                    else if builds.isEmpty { ContentUnavailableView("No published builds", systemImage: "square.stack.3d.up", description: Text("Published VOLT builds will appear here once the service is configured.")) }
                    else { List(builds) { build in VStack(alignment: .leading, spacing: 5) { Text(build.name).font(.headline); Text("\(build.version) · \(build.platform)").font(.caption).foregroundStyle(.secondary); Text(build.description).font(.subheadline).foregroundStyle(.secondary) }.listRowBackground(Color.voltPanel) } .scrollContentBackground(.hidden) }
                }
            }.navigationTitle("Build Library").task { await load() }
        }
    }
    private func load() async {
        do { builds = try await VoltAPI.shared.fetchBuilds() }
        catch { self.error = error.localizedDescription }
    }
}

struct AccountView: View {
    @AppStorage("volt_access_token") private var accessToken = ""
    var body: some View {
        NavigationStack {
            ZStack {
                Color.voltBackground.ignoresSafeArea()
                VStack(alignment: .leading, spacing: 18) {
                    Image(systemName: "person.crop.circle.fill").font(.system(size: 54)).foregroundStyle(Color.voltLime)
                    Text("VOLT account").font(.title.bold())
                    Text("Connect through the VOLT website to link your Discord identity. Native OAuth callback configuration is required before enabling sign-in here.").font(.subheadline).foregroundStyle(.secondary)
                    Link("Open VOLT dashboard", destination: URL(string: "https://YOUR-VOLT-DOMAIN.example")!).buttonStyle(.borderedProminent).tint(Color.voltLime).foregroundStyle(.black)
                    Spacer()
                }.padding(24).frame(maxWidth: .infinity, alignment: .leading)
            }.navigationTitle("Account")
        }
    }
}

struct VoltBuild: Decodable, Identifiable {
    let id: String
    let name: String
    let version: String
    let platform: String
    let description: String
    let download_url: URL?
}

final class VoltAPI {
    static let shared = VoltAPI()
    // Replace these placeholders with your Supabase project URL and anon key.
    private let projectURL = URL(string: "https://YOUR-PROJECT.supabase.co")!
    private let anonKey = "YOUR_SUPABASE_ANON_KEY"
    func fetchBuilds() async throws -> [VoltBuild] {
        var request = URLRequest(url: projectURL.appending(path: "/rest/v1/builds?select=id,name,version,platform,description,download_url&published=eq.true&order=created_at.desc"))
        request.setValue(anonKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(anonKey)", forHTTPHeaderField: "Authorization")
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        let (data, response) = try await URLSession.shared.data(for: request)
        guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode) else { throw URLError(.badServerResponse) }
        return try JSONDecoder().decode([VoltBuild].self, from: data)
    }
}

extension Color {
    static let voltLime = Color(red: 0.74, green: 0.95, blue: 0.42)
    static let voltBackground = Color(red: 0.035, green: 0.045, blue: 0.06)
    static let voltPanel = Color(red: 0.075, green: 0.095, blue: 0.115)
}
