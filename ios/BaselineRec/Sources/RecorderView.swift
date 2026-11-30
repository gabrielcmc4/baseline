import AVFoundation
import SwiftUI
import UIKit

struct RecorderView: View {
    @EnvironmentObject var camera: Camera
    @EnvironmentObject var store: Store
    @StateObject private var level = Level()
    @State private var settings = RecSettings.load()
    @State private var showSettings = false
    @State private var showLibrary = false
    @State private var dim = false
    @State private var toast: String?
    @State private var flash = false
    @State private var startedAt: Date?
    @State private var lang = Lang.isPT

    var body: some View {
        ZStack {
            Color.black.ignoresSafeArea()
            PreviewView(camera: camera, onButton: hardwareButton).ignoresSafeArea()
            if settings.guide {
                CourtGuide()
                    .stroke(Color.ball.opacity(0.85), style: StrokeStyle(lineWidth: 1.5, dash: [8, 6]))
                    .aspectRatio(16 / 9, contentMode: .fit)
                    .allowsHitTesting(false)
                    .ignoresSafeArea()
            }
            if settings.level { levelView }
            Rectangle().strokeBorder(Color.ball, lineWidth: 6).opacity(flash ? 1 : 0).ignoresSafeArea().allowsHitTesting(false)
            VStack { topBar; Spacer() }
            HStack { Spacer(); controls }
            if camera.recording && settings.points { VStack { Spacer(); HStack { pointButtons; Spacer() } }.padding() }
            if let t = toast ?? store.message {
                VStack { Text(t).font(.callout).padding(.horizontal, 14).padding(.vertical, 8).background(Color.espresso, in: Capsule()).overlay(Capsule().stroke(Color.tan)).padding(.top, 52); Spacer() }
                    .transition(.opacity).onTapGesture { toast = nil; store.message = nil }
            }
            if !camera.authorized { noAccess }
            if dim { dimmer }
        }
        .sheet(isPresented: $showSettings) { SettingsView(settings: $settings, lang: $lang).environmentObject(camera).environmentObject(store) }
        .sheet(isPresented: $showLibrary) { LibraryView().environmentObject(store) }
        .onChange(of: settings) { _, s in s.save(); camera.configure(s) }
        .onAppear(perform: setUp)
        .onReceive(NotificationCenter.default.publisher(for: UIDevice.orientationDidChangeNotification)) { _ in camera.refreshPreviewRotation() }
        .id(lang)
    }

    // MARK: pieces
    private var topBar: some View {
        HStack(spacing: 12) {
            HStack(spacing: 6) { Circle().fill(Color.ball).frame(width: 12, height: 12); Text("Baseline").font(.system(size: 20, design: .serif)) }
            if camera.recording { Circle().fill(Color.recRed).frame(width: 10, height: 10) }
            TimelineView(.periodic(from: .now, by: 0.5)) { _ in
                Text(fmtDuration(startedAt.map { Date().timeIntervalSince($0) } ?? 0)).font(.system(.headline, design: .monospaced))
            }
            Text(infoLine).font(.caption).foregroundStyle(Color.sand).lineLimit(1)
            Spacer()
        }
        .padding(.horizontal, 16).padding(.vertical, 8)
        .background(LinearGradient(colors: [Color.espresso.opacity(0.85), .clear], startPoint: .top, endPoint: .bottom))
    }

    private var infoLine: String {
        var p = [camera.active]
        if let free = store.freeBytes(settings) { p.append("~" + fmtMinutes(Double(free) * 8 / settings.estimatedBitsPerSecond / 60) + " " + tr("livres", "free")) }
        let b = UIDevice.current.batteryLevel
        if b >= 0 { p.append(tr("bateria", "battery") + " \(Int(b * 100))%" + (UIDevice.current.batteryState == .charging || UIDevice.current.batteryState == .full ? " ⚡" : "")) }
        p.append(settings.dest == "folder" && store.folderName != nil ? "→ " + store.folderName! : "→ iPhone")
        return p.joined(separator: " · ")
    }

    private var controls: some View {
        VStack(spacing: 18) {
            if !camera.recording {
                roundButton("rectangle.stack", tr("Gravações", "Recordings")) { store.refresh(); showLibrary = true }
                roundButton("gearshape", tr("Ajustes", "Settings")) { showSettings = true }
            }
            Button(action: toggle) {
                ZStack {
                    Circle().stroke(Color.white, lineWidth: 4).frame(width: 76, height: 76)
                    RoundedRectangle(cornerRadius: camera.recording ? 8 : 30).fill(Color.recRed).frame(width: camera.recording ? 32 : 60, height: camera.recording ? 32 : 60)
                }
            }.accessibilityLabel(camera.recording ? "Stop" : "Rec")
            if camera.recording {
                Button { highlight() } label: {
                    VStack(spacing: 2) { Image(systemName: "star.fill").font(.title).foregroundStyle(Color.ball); Text(tr("Destaque", "Highlight")).font(.caption2).foregroundStyle(Color.sand) }
                        .frame(width: 86, height: 76)
                        .background(Color.ball.opacity(0.18), in: RoundedRectangle(cornerRadius: 16))
                        .overlay(RoundedRectangle(cornerRadius: 16).stroke(Color.ball))
                        .overlay(alignment: .topTrailing) { Text("\(store.count("hl"))").font(.caption.bold()).foregroundStyle(Color.espresso).padding(.horizontal, 6).background(Color.ball, in: Capsule()).offset(x: 8, y: -8) }
                }
                roundButton("moon.fill", tr("Escurecer", "Dim")) { dim = true }
            }
        }
        .padding(.trailing, 20).padding(.leading, 30)
        .frame(maxHeight: .infinity)
        .background(LinearGradient(colors: [.clear, Color.espresso.opacity(0.85)], startPoint: .leading, endPoint: .trailing))
    }

    private func roundButton(_ icon: String, _ label: String, _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            VStack(spacing: 3) { Image(systemName: icon).font(.title3); Text(label).font(.caption2).foregroundStyle(Color.sand) }
                .frame(width: 70, height: 56)
                .background(Color.espresso.opacity(0.7), in: RoundedRectangle(cornerRadius: 14))
                .overlay(RoundedRectangle(cornerRadius: 14).stroke(Color.tan))
        }.foregroundStyle(.white)
    }

    private var pointButtons: some View {
        HStack(spacing: 10) {
            roundButton("person.fill", tr("Meu ponto", "My point") + " \(store.count("pt", "me"))") { store.mark("pt", "me"); buzz() }
            roundButton("person", tr("Ponto dele", "Their point") + " \(store.count("pt", "opp"))") { store.mark("pt", "opp"); buzz() }
            roundButton("arrow.uturn.backward", tr("Desfazer", "Undo")) { store.undo(); say(tr("Última marca desfeita", "Last mark undone")) }
        }
    }

    private var levelView: some View {
        let ok = abs(level.degrees) < 1
        return VStack(spacing: 6) {
            Rectangle().fill(ok ? Color.ball : Color.white).frame(width: 300, height: ok ? 3 : 2).rotationEffect(.degrees(-level.degrees))
            Text(String(format: "%.1f°", level.degrees)).font(.caption).padding(.horizontal, 8).background(Color.espresso.opacity(0.75), in: Capsule())
        }.allowsHitTesting(false)
    }

    private var dimmer: some View {
        ZStack {
            Color.black.ignoresSafeArea()
            VStack(spacing: 24) {
                TimelineView(.periodic(from: .now, by: 1)) { _ in Text(fmtDuration(startedAt.map { Date().timeIntervalSince($0) } ?? 0)).font(.title.monospaced()).foregroundStyle(Color.saddle) }
                Button { highlight() } label: { Image(systemName: "star.fill").font(.system(size: 54)).foregroundStyle(Color.ball.opacity(0.5)).frame(width: 160, height: 160).overlay(Circle().stroke(Color.ball.opacity(0.4))) }
                Text(tr("Toque duas vezes fora do botão para voltar. Botões de volume também marcam destaque.", "Double-tap outside the button to come back. Volume buttons also mark a highlight.")).font(.footnote).foregroundStyle(Color.saddle).multilineTextAlignment(.center)
            }
        }
        .onTapGesture(count: 2) { dim = false }
        .onAppear { UIScreen.main.brightness = 0.05 }
        .onDisappear { UIScreen.main.brightness = 0.6 }
    }

    private var noAccess: some View {
        VStack(spacing: 12) {
            Text(tr("Sem acesso à câmera", "No camera access")).font(.system(.title, design: .serif))
            Text(tr("Permita câmera e microfone em Ajustes > Baseline Rec.", "Allow camera and microphone in Settings > Baseline Rec.")).foregroundStyle(Color.sand)
            Button(tr("Abrir Ajustes", "Open Settings")) { if let u = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(u) } }.buttonStyle(.borderedProminent).tint(Color.ball).foregroundStyle(Color.espresso)
        }.padding(30).background(Color.espresso, in: RoundedRectangle(cornerRadius: 16))
    }

    // MARK: actions
    private func setUp() {
        UIApplication.shared.isIdleTimerDisabled = true
        UIDevice.current.isBatteryMonitoringEnabled = true
        if settings.level { level.start() }
        camera.onStarted = { url, date in
            startedAt = date
            store.began(url: url, at: date, settings: settings, size: camera.device.map { CMVideoFormatDescriptionGetDimensions($0.activeFormat.formatDescription) }, lens: camera.lenses.first { $0.id == camera.device?.uniqueID }?.name ?? "")
        }
        camera.onFinished = { url, err in
            startedAt = nil
            Task { await store.finished(url: url, error: err); camera.unlock(); if err == nil { say(tr("Gravação salva: ", "Recording saved: ") + url.lastPathComponent) } }
        }
        camera.start(settings)
    }

    private func toggle() {
        if camera.recording { camera.stopRecording(); return }
        let start = Date()
        camera.startRecording(to: store.newURL(settings, start: start), lock: settings.lockOnRec, metadataDate: start)
    }

    private func hardwareButton() { if camera.recording { highlight() } else { toggle() } }

    private func highlight() {
        guard camera.recording else { return }
        store.mark("hl"); buzz()
        flash = true; withAnimation(.easeOut(duration: 0.4)) { flash = false }
        say(tr("Destaque \(store.count("hl")) marcado", "Highlight \(store.count("hl")) marked"))
    }

    private func buzz() { UIImpactFeedbackGenerator(style: .medium).impactOccurred() }

    private func say(_ s: String) {
        withAnimation { toast = s }
        DispatchQueue.main.asyncAfter(deadline: .now() + 2.5) { withAnimation { if toast == s { toast = nil } } }
    }
}
