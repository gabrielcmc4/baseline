import SwiftUI

@main
struct BaselineRecApp: App {
    @StateObject private var camera = Camera()
    @StateObject private var store = Store()
    var body: some Scene {
        WindowGroup {
            RecorderView()
                .environmentObject(camera)
                .environmentObject(store)
                .preferredColorScheme(.dark)
                .statusBarHidden(true)
                .persistentSystemOverlays(.hidden)
        }
    }
}

extension Color {
    static let espresso = Color(red: 0.169, green: 0.114, blue: 0.082)
    static let saddle = Color(red: 0.478, green: 0.322, blue: 0.212)
    static let sand = Color(red: 0.863, green: 0.804, blue: 0.741)
    static let tan = Color(red: 0.702, green: 0.576, blue: 0.463)
    static let ball = Color(red: 0.796, green: 0.890, blue: 0.227)
    static let recRed = Color(red: 0.878, green: 0.251, blue: 0.165)
}
