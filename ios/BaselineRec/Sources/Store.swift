import AVFoundation
import UIKit

/// One mark: same shape as the watch and the web recorder (format "baseline-marks"): epoch ms, kind, who won the point.
struct Mark: Codable, Hashable {
    var t: Int64
    var k: String          // "hl" highlight, "pt" point
    var w: String? = nil   // "me" / "opp" for points
    var src: String? = nil
}

/// The time file written next to each video: "<video>.baseline.json", format "baseline-rec" v1 (same as rec.html).
struct Sidecar: Codable {
    var format = "baseline-rec"
    var v = 1
    var file: String
    var startMs: Int64
    var durationMs: Int64?
    var fps: Int
    var width: Int
    var height: Int
    var tzOffsetMin: Int
    var device: String
    var app = "ios"
    var codec: String
    var lens: String
    var shutterMax: Int?
    var source = "phone"
    var marks: [Mark]
}

struct RecItem: Identifiable {
    var id: URL { url }
    let url: URL
    let side: Sidecar?
    let size: Int64
    let date: Date
    let external: Bool
}

@MainActor
final class Store: ObservableObject {
    @Published var folderName: String?
    @Published var items: [RecItem] = []
    @Published var current: Sidecar?
    @Published var message: String?
    private var currentURL: URL?
    private var folderURL: URL?

    let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]

    init() { _ = resolveFolder() }

    // MARK: external folder (SSD), chosen once and remembered as a security-scoped bookmark
    func setFolder(_ url: URL) {
        guard url.startAccessingSecurityScopedResource() else { message = tr("Sem permissão para esta pasta.", "No permission for this folder."); return }
        folderURL?.stopAccessingSecurityScopedResource()
        folderURL = url
        folderName = url.lastPathComponent
        if let b = try? url.bookmarkData(options: [], includingResourceValuesForKeys: nil, relativeTo: nil) { UserDefaults.standard.set(b, forKey: "folder") }
        refresh()
    }

    @discardableResult func resolveFolder() -> URL? {
        if let f = folderURL { return f }
        guard let b = UserDefaults.standard.data(forKey: "folder") else { return nil }
        var stale = false
        guard let url = try? URL(resolvingBookmarkData: b, options: [], relativeTo: nil, bookmarkDataIsStale: &stale), url.startAccessingSecurityScopedResource() else { return nil }
        if stale, let nb = try? url.bookmarkData(options: [], includingResourceValuesForKeys: nil, relativeTo: nil) { UserDefaults.standard.set(nb, forKey: "folder") }
        folderURL = url
        folderName = url.lastPathComponent
        return url
    }

    /// The folder actually usable now: the SSD folder if chosen, plugged in and writable, else the app's own folder (visible in Files).
    func target(_ s: RecSettings) -> (URL, Bool) {
        if s.dest == "folder", let f = resolveFolder() {
            let probe = f.appendingPathComponent(".baseline-probe")
            if FileManager.default.createFile(atPath: probe.path, contents: Data([1])) {
                try? FileManager.default.removeItem(at: probe)
                return (f, true)
            }
            message = tr("O SSD não está acessível: gravando no iPhone.", "The SSD is not reachable: recording on the iPhone.")
        }
        return (docs, false)
    }

    func freeBytes(_ s: RecSettings) -> Int64? {
        let (dir, ext) = target(s)
        let v = try? dir.resourceValues(forKeys: [.volumeAvailableCapacityForImportantUsageKey, .volumeAvailableCapacityKey])
        if ext, let c = v?.volumeAvailableCapacity { return Int64(c) }
        return v?.volumeAvailableCapacityForImportantUsage ?? v?.volumeAvailableCapacity.map(Int64.init)
    }

    // MARK: recording
    static func stamp(_ d: Date) -> String {
        let f = DateFormatter(); f.dateFormat = "yyyyMMdd-HHmmss"; f.locale = Locale(identifier: "en_US_POSIX"); return f.string(from: d)
    }

    /// File name carries the start time too ("_bl<epoch ms>"), so a video separated from its time file can still be matched.
    func newURL(_ s: RecSettings, start: Date) -> URL {
        let (dir, _) = target(s)
        let ms = Int64((start.timeIntervalSince1970 * 1000).rounded())
        return dir.appendingPathComponent("baseline-\(Self.stamp(start))_bl\(ms).mov")
    }

    static var model: String {
        var u = utsname(); uname(&u)
        return withUnsafeBytes(of: &u.machine) { p in String(decoding: p.prefix { $0 != 0 }, as: UTF8.self) }
    }

    func began(url: URL, at start: Date, settings s: RecSettings, size: CMVideoDimensions?, lens: String) {
        currentURL = url
        let ms = Int64((start.timeIntervalSince1970 * 1000).rounded())
        current = Sidecar(file: url.lastPathComponent, startMs: ms, durationMs: nil, fps: s.fps, width: Int(size?.width ?? Int32(s.height * 16 / 9)), height: Int(size?.height ?? Int32(s.height)), tzOffsetMin: TimeZone.current.secondsFromGMT(for: start) / 60, device: Self.model, codec: s.codec, lens: lens, shutterMax: s.shutter > 0 ? s.shutter : nil, marks: [])
        writeSidecar()
    }

    func mark(_ k: String, _ w: String? = nil) {
        guard current != nil else { return }
        current!.marks.append(Mark(t: Int64((Date().timeIntervalSince1970 * 1000).rounded()), k: k, w: w))
        writeSidecar()
    }

    func undo() { guard current != nil, !current!.marks.isEmpty else { return }; current!.marks.removeLast(); writeSidecar() }

    func count(_ k: String, _ w: String? = nil) -> Int { current?.marks.filter { $0.k == k && (w == nil || $0.w == w) }.count ?? 0 }

    func finished(url: URL, error: Error?) async {
        guard var c = current else { return }
        if let d = try? await AVURLAsset(url: url).load(.duration), d.isNumeric { c.durationMs = Int64((d.seconds * 1000).rounded()) }
        current = c
        writeSidecar()
        current = nil; currentURL = nil
        if let e = error { message = tr("A gravação parou com erro: ", "Recording stopped with an error: ") + e.localizedDescription }
        refresh()
    }

    static func sidecarURL(_ video: URL) -> URL { video.deletingPathExtension().appendingPathExtension("baseline.json") }

    private func writeSidecar() {
        guard let c = current, let url = currentURL else { return }
        let enc = JSONEncoder(); enc.outputFormatting = [.prettyPrinted, .sortedKeys]
        if let d = try? enc.encode(c) { try? d.write(to: Self.sidecarURL(url), options: .atomic) }
    }

    // MARK: library
    func refresh() {
        var out: [RecItem] = []
        var dirs: [(URL, Bool)] = [(docs, false)]
        if let f = resolveFolder() { dirs.append((f, true)) }
        for (dir, ext) in dirs {
            guard let files = try? FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: [.fileSizeKey, .creationDateKey], options: [.skipsHiddenFiles]) else { continue }
            for f in files where ["mov", "mp4"].contains(f.pathExtension.lowercased()) {
                let v = try? f.resourceValues(forKeys: [.fileSizeKey, .creationDateKey])
                let side = (try? Data(contentsOf: Self.sidecarURL(f))).flatMap { try? JSONDecoder().decode(Sidecar.self, from: $0) }
                let date = side.map { Date(timeIntervalSince1970: Double($0.startMs) / 1000) } ?? v?.creationDate ?? .distantPast
                out.append(RecItem(url: f, side: side, size: Int64(v?.fileSize ?? 0), date: date, external: ext))
            }
        }
        items = out.sorted { $0.date > $1.date }
    }

    func delete(_ it: RecItem) {
        try? FileManager.default.removeItem(at: it.url)
        try? FileManager.default.removeItem(at: Self.sidecarURL(it.url))
        refresh()
    }

    /// Copies a recording (and its time file) from the iPhone to the SSD folder, then removes the iPhone copy.
    func moveToFolder(_ it: RecItem) async {
        guard let f = resolveFolder(), !it.external else { return }
        let dst = f.appendingPathComponent(it.url.lastPathComponent), sd = Self.sidecarURL(it.url)
        do {
            try await Task.detached {
                try FileManager.default.copyItem(at: it.url, to: dst)
                if FileManager.default.fileExists(atPath: sd.path) { try? FileManager.default.copyItem(at: sd, to: f.appendingPathComponent(sd.lastPathComponent)) }
            }.value
            delete(it)
        } catch { message = tr("Não consegui copiar: ", "Could not copy: ") + error.localizedDescription }
        refresh()
    }
}
