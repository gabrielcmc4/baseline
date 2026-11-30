import SwiftUI
import UniformTypeIdentifiers

struct SettingsView: View {
    @EnvironmentObject var camera: Camera
    @EnvironmentObject var store: Store
    @Binding var settings: RecSettings
    @Binding var lang: Bool
    @Environment(\.dismiss) private var dismiss
    @State private var pickFolder = false

    var body: some View {
        NavigationStack {
            Form {
                cameraSection
                saveSection
                screenSection
                Section(tr("Como gravar", "How to record")) { Text(tips).font(.footnote) }
            }
            .navigationTitle(tr("Ajustes", "Settings"))
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button(tr("Fechar", "Close")) { dismiss() } } }
            .fileImporter(isPresented: $pickFolder, allowedContentTypes: [.folder]) { r in if case .success(let u) = r { store.setFolder(u) } }
        }
        .tint(Color.ball)
    }

    private var tips: String {
        tr("Celular fixo atrás da linha de fundo, o mais alto possível (3 m ou mais), na horizontal, com as duas linhas de fundo no quadro. Lente 1×, ou 0,5× se a quadra não couber. Em jogos longos, ligue o celular num power bank. Durante a gravação os botões de volume (e o Controle da Câmera) marcam destaques.",
           "Phone fixed behind the baseline, as high as you can (3 m or more), in landscape, with both baselines in frame. 1× lens, or 0.5× if the court does not fit. For long matches, plug the phone into a power bank. While recording, the volume buttons (and Camera Control) mark highlights.")
    }

    private func codecName(_ c: String) -> String {
        switch c {
        case "hevc": return "HEVC"
        case "h264": return "H.264 (" + tr("abre em qualquer lugar", "opens anywhere") + ")"
        default: return "ProRes (" + tr("arquivos enormes", "huge files") + ")"
        }
    }

    private func fpsName(_ f: Int) -> String { f == 60 ? "60 (" + tr("recomendado", "recommended") + ")" : "\(f)" }

    @ViewBuilder private var cameraPickers: some View {
        Picker(tr("Lente", "Lens"), selection: $settings.lensID) {
            ForEach(camera.lenses) { l in Text(l.name).tag(l.id) }
        }
        Picker(tr("Resolução", "Resolution"), selection: $settings.height) {
            ForEach(camera.heights, id: \.self) { h in Text(h == 2160 ? "4K" : "\(h)p").tag(h) }
        }
        Picker(tr("Quadros por segundo", "Frames per second"), selection: $settings.fps) {
            ForEach(camera.fpsOptions, id: \.self) { f in Text(fpsName(f)).tag(f) }
        }
        Picker(tr("Formato", "Format"), selection: $settings.codec) {
            ForEach(camera.codecs, id: \.self) { c in Text(codecName(c)).tag(c) }
        }
    }

    @ViewBuilder private var exposureControls: some View {
        Picker(tr("Obturador máximo", "Slowest shutter"), selection: $settings.shutter) {
            Text(tr("Automático", "Automatic")).tag(0)
            Text("1/500").tag(500)
            Text("1/1000").tag(1000)
            Text("1/2000").tag(2000)
        }
        Toggle(tr("Travar foco e cor ao gravar", "Lock focus and colour when recording"), isOn: $settings.lockOnRec)
    }

    private var cameraSection: some View {
        Section {
            cameraPickers
            exposureControls
        } header: {
            Text(tr("Câmera", "Camera"))
        } footer: {
            Text(tr("Obturador rápido deixa a bola menos borrada (a câmera sobe o ISO para compensar). A estabilização fica desligada e o vídeo sai em SDR de 8 bits, como o Baseline espera.", "A fast shutter blurs the ball less (the camera raises ISO to make up). Stabilisation stays off and the video is 8-bit SDR, as Baseline expects."))
        }
    }

    private var folderLabel: String { store.folderName.map { tr("Pasta: ", "Folder: ") + $0 } ?? tr("Escolher pasta…", "Choose folder…") }

    private var saveSection: some View {
        Section {
            Picker(tr("Destino", "Destination"), selection: $settings.dest) {
                Text("iPhone").tag("app")
                Text(tr("Pasta no SSD / pendrive", "Folder on SSD / USB drive")).tag("folder")
            }
            .pickerStyle(.segmented)
            if settings.dest == "folder" {
                Button(folderLabel) { pickFolder = true }
            }
        } header: {
            Text(tr("Onde salvar", "Where to save"))
        } footer: {
            Text(tr("Os vídeos do iPhone aparecem no app Arquivos em No meu iPhone > Baseline Rec. Cada vídeo leva um arquivo .baseline.json com a hora de início e os destaques, para casar com o relógio.", "iPhone videos show in the Files app under On My iPhone > Baseline Rec. Each video gets a .baseline.json file with the start time and highlights, to line up with the watch."))
        }
    }

    private var screenSection: some View {
        Section(tr("Tela", "Screen")) {
            Toggle(tr("Guia da quadra", "Court guide"), isOn: $settings.guide)
            Toggle(tr("Nível", "Level"), isOn: $settings.level)
            Toggle(tr("Botões de ponto (meu / dele)", "Point buttons (mine / theirs)"), isOn: $settings.points)
            Picker(tr("Idioma", "Language"), selection: $lang) {
                Text("Português").tag(true)
                Text("English").tag(false)
            }
            .onChange(of: lang) { _, v in Lang.set(pt: v) }
        }
    }
}

struct LibraryView: View {
    @EnvironmentObject var store: Store
    @Environment(\.dismiss) private var dismiss
    @State private var busy: URL?

    var body: some View {
        NavigationStack {
            List {
                if store.items.isEmpty { Text(tr("Nenhuma gravação ainda.", "No recordings yet.")).foregroundStyle(.secondary) }
                ForEach(store.items) { it in
                    VStack(alignment: .leading, spacing: 6) {
                        Text(it.url.lastPathComponent).font(.subheadline.weight(.medium)).lineLimit(1).truncationMode(.middle)
                        Text(line(it)).font(.caption).foregroundStyle(.secondary)
                        HStack {
                            ShareLink(items: shareItems(it)) { Label(tr("Compartilhar", "Share"), systemImage: "square.and.arrow.up") }
                            if !it.external && store.folderName != nil {
                                Button { busy = it.url; Task { await store.moveToFolder(it); busy = nil } } label: {
                                    if busy == it.url { ProgressView() } else { Label(tr("Mover p/ SSD", "Move to SSD"), systemImage: "externaldrive") }
                                }
                            }
                        }.buttonStyle(.bordered).font(.caption)
                    }
                    .swipeActions { Button(tr("Apagar", "Delete"), role: .destructive) { store.delete(it) } }
                }
                Section {
                    Link(tr("Abrir o Baseline para analisar", "Open Baseline to analyse"), destination: URL(string: "https://gabrielcmc4.github.io/baseline/")!)
                } footer: {
                    Text(tr("No Baseline, escolha o vídeo e o arquivo .baseline.json juntos para os destaques aparecerem.", "In Baseline, pick the video and its .baseline.json file together so the highlights show up."))
                }
            }
            .navigationTitle(tr("Gravações", "Recordings"))
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button(tr("Fechar", "Close")) { dismiss() } } }
            .refreshable { store.refresh() }
        }
        .tint(Color.ball)
    }

    private func shareItems(_ it: RecItem) -> [URL] {
        let s = Store.sidecarURL(it.url)
        return FileManager.default.fileExists(atPath: s.path) ? [it.url, s] : [it.url]
    }

    private func line(_ it: RecItem) -> String {
        let f = DateFormatter(); f.dateStyle = .short; f.timeStyle = .short
        var p = [f.string(from: it.date), fmtBytes(it.size)]
        if let d = it.side?.durationMs { p.append(fmtDuration(Double(d) / 1000)) }
        if let m = it.side?.marks { p.append("\(m.filter { $0.k == "hl" }.count) " + tr("destaques", "highlights")) }
        p.append(it.external ? "SSD" : "iPhone")
        return p.joined(separator: " · ")
    }
}
