import AVFoundation
import UIKit

struct Lens: Identifiable, Hashable {
    let id: String
    let name: String
}

/// What the user chose; kept between launches.
struct RecSettings: Codable, Equatable {
    var lensID: String = ""
    var height: Int = 1080          // 720, 1080, 2160 (landscape picture height)
    var fps: Int = 60
    var codec: String = "hevc"      // hevc, h264, prores
    var shutter: Int = 1000         // longest exposure allowed, as 1/x s; 0 = camera decides
    var lockOnRec: Bool = true      // lock focus and white balance when recording starts
    var dest: String = "app"        // app, folder
    var guide: Bool = true
    var level: Bool = true
    var points: Bool = false

    static func load() -> RecSettings {
        guard let d = UserDefaults.standard.data(forKey: "settings"), let s = try? JSONDecoder().decode(RecSettings.self, from: d) else { return RecSettings() }
        return s
    }
    func save() { if let d = try? JSONEncoder().encode(self) { UserDefaults.standard.set(d, forKey: "settings") } }

    /// Rough bitrate of what the phone writes, for the "minutes left" estimate (iPhone HEVC 1080p60 ≈ 16-18 Mb/s).
    var estimatedBitsPerSecond: Double {
        let px = Double(height * 16 / 9 * height) * Double(fps), ref = 1920.0 * 1080 * 60
        let base: Double = codec == "prores" ? 300e6 : codec == "h264" ? 28e6 : 18e6
        return base * px / ref
    }
}

/// The capture side: camera, microphone, movie file. All configuration happens on one serial queue.
final class Camera: NSObject, ObservableObject, AVCaptureFileOutputRecordingDelegate {
    let session = AVCaptureSession()
    private let q = DispatchQueue(label: "baseline.camera")
    private(set) var device: AVCaptureDevice?
    private var videoInput: AVCaptureDeviceInput?
    private var audioInput: AVCaptureDeviceInput?
    private let movie = AVCaptureMovieFileOutput()
    private var rotation: AVCaptureDevice.RotationCoordinator?
    weak var previewLayer: AVCaptureVideoPreviewLayer? { didSet { q.async { self.makeRotation() } } }

    @Published var lenses: [Lens] = []
    @Published var heights: [Int] = []
    @Published var fpsOptions: [Int] = []
    @Published var codecs: [String] = []
    @Published var active = ""              // "1920×1080 · 60 fps · HEVC"
    @Published var recording = false
    @Published var authorized = true
    @Published var error: String?

    var onStarted: ((URL, Date) -> Void)?
    var onFinished: ((URL, Error?) -> Void)?

    // MARK: setup
    func start(_ s: RecSettings) {
        Task {
            let v = await AVCaptureDevice.requestAccess(for: .video)
            _ = await AVCaptureDevice.requestAccess(for: .audio)
            await MainActor.run { self.authorized = v }
            guard v else { return }
            q.async {
                self.findLenses()
                self.configure(s)
                if !self.session.isRunning { self.session.startRunning() }
            }
        }
    }

    private static let types: [AVCaptureDevice.DeviceType] = [.builtInUltraWideCamera, .builtInWideAngleCamera, .builtInTelephotoCamera]
    private func backDevices() -> [AVCaptureDevice] {
        AVCaptureDevice.DiscoverySession(deviceTypes: Self.types, mediaType: .video, position: .back).devices
    }
    private func findLenses() {
        let l = backDevices().map { d -> Lens in
            let n: String
            switch d.deviceType {
            case .builtInUltraWideCamera: n = tr("Ultra-angular 0,5×", "Ultra wide 0.5×")
            case .builtInTelephotoCamera: n = tr("Teleobjetiva", "Telephoto")
            default: n = tr("Principal 1×", "Main 1×")
            }
            return Lens(id: d.uniqueID, name: n)
        }
        DispatchQueue.main.async { self.lenses = l }
    }

    private static func dims(_ f: AVCaptureDevice.Format) -> CMVideoDimensions { CMVideoFormatDescriptionGetDimensions(f.formatDescription) }
    private static func maxFps(_ f: AVCaptureDevice.Format) -> Double { f.videoSupportedFrameRateRanges.map(\.maxFrameRate).max() ?? 0 }
    private static func eightBit(_ f: AVCaptureDevice.Format) -> Bool { CMFormatDescriptionGetMediaSubType(f.formatDescription) == kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange }

    /// Picks the camera format: the asked size, enough frames per second, 8-bit (the ball colour was tuned on 8-bit SDR video).
    private func pickFormat(_ d: AVCaptureDevice, height: Int, fps: Int) -> AVCaptureDevice.Format? {
        let ok = d.formats.filter { Int(Self.dims($0).height) == height && Int(Self.dims($0).width) == height * 16 / 9 && Self.maxFps($0) >= Double(fps) - 0.5 }
        return ok.first(where: { Self.eightBit($0) && !$0.isVideoBinned }) ?? ok.first(where: Self.eightBit) ?? ok.first
    }

    func configure(_ s: RecSettings) {
        q.async { self.configureNow(s) }
    }

    private func configureNow(_ s: RecSettings) {
        guard !movie.isRecording else { return }
        let devs = backDevices()
        guard let d = devs.first(where: { $0.uniqueID == s.lensID }) ?? devs.first(where: { $0.deviceType == .builtInWideAngleCamera }) ?? devs.first else {
            DispatchQueue.main.async { self.error = tr("Nenhuma câmera traseira encontrada.", "No back camera found.") }
            return
        }
        session.beginConfiguration()
        session.sessionPreset = .inputPriority
        if device != d {
            if let vi = videoInput { session.removeInput(vi) }
            if let ni = try? AVCaptureDeviceInput(device: d), session.canAddInput(ni) { session.addInput(ni); videoInput = ni; device = d }
        }
        if audioInput == nil, let mic = AVCaptureDevice.default(for: .audio), let ai = try? AVCaptureDeviceInput(device: mic), session.canAddInput(ai) {
            session.addInput(ai); audioInput = ai
        }
        if !session.outputs.contains(movie), session.canAddOutput(movie) { session.addOutput(movie) }
        movie.movieFragmentInterval = CMTime(seconds: 5, preferredTimescale: 600) // a crash loses at most a few seconds

        // what this lens can do
        let hs = Set(d.formats.compactMap { f -> Int? in let x = Self.dims(f); return Int(x.width) == Int(x.height) * 16 / 9 ? Int(x.height) : nil })
        let heights = [720, 1080, 2160].filter { hs.contains($0) }
        let h = heights.contains(s.height) ? s.height : (heights.contains(1080) ? 1080 : heights.last ?? 1080)
        let fmax = d.formats.filter { Int(Self.dims($0).height) == h }.map(Self.maxFps).max() ?? 30
        let fpsList = [24, 25, 30, 50, 60, 120, 240].filter { Double($0) <= fmax + 0.5 }
        let fps = fpsList.contains(s.fps) ? s.fps : (fpsList.filter { $0 <= 60 }.last ?? 30)

        if let f = pickFormat(d, height: h, fps: fps), (try? d.lockForConfiguration()) != nil {
            d.activeFormat = f
            let dur = CMTime(value: 1, timescale: CMTimeScale(fps))
            d.activeVideoMinFrameDuration = dur
            d.activeVideoMaxFrameDuration = dur
            if f.supportedColorSpaces.contains(.sRGB) { d.activeColorSpace = .sRGB } // no HLG/HDR: colours as on any normal video
            if f.isVideoHDRSupported { d.automaticallyAdjustsVideoHDREnabled = false; d.isVideoHDREnabled = false }
            applyShutter(d, s.shutter)
            if d.isFocusModeSupported(.continuousAutoFocus) { d.focusMode = .continuousAutoFocus }
            if d.isWhiteBalanceModeSupported(.continuousAutoWhiteBalance) { d.whiteBalanceMode = .continuousAutoWhiteBalance }
            d.unlockForConfiguration()
        }
        session.commitConfiguration()

        let codecs = movie.availableVideoCodecTypes.compactMap { c -> String? in
            switch c { case .hevc: return "hevc"; case .h264: return "h264"; case .proRes422: return "prores"; default: return nil } }
        if let c = movie.connection(with: .video) {
            if c.isVideoStabilizationSupported { c.preferredVideoStabilizationMode = .off } // stabilisation warps each picture and breaks the fixed court calibration
            let want: AVVideoCodecType = s.codec == "prores" ? .proRes422 : s.codec == "h264" ? .h264 : .hevc
            if movie.availableVideoCodecTypes.contains(want) { movie.setOutputSettings([AVVideoCodecKey: want], for: c) }
        }
        makeRotation()
        let x = Self.dims(d.activeFormat)
        let label = "\(x.width)×\(x.height) · \(fps) fps · " + (s.codec == "prores" ? "ProRes" : s.codec == "h264" ? "H.264" : "HEVC")
        DispatchQueue.main.async {
            self.heights = heights; self.fpsOptions = fpsList; self.codecs = codecs; self.active = label
        }
    }

    /// Auto exposure, but never a picture longer than 1/shutter s: a fast ball blurs less (ISO goes up instead).
    private func applyShutter(_ d: AVCaptureDevice, _ shutter: Int) {
        guard d.isExposureModeSupported(.continuousAutoExposure) else { return }
        d.exposureMode = .continuousAutoExposure
        if shutter > 0 {
            let want = CMTime(value: 1, timescale: CMTimeScale(shutter))
            let f = d.activeFormat
            d.activeMaxExposureDuration = CMTimeClampToRange(want, range: CMTimeRange(start: f.minExposureDuration, end: f.maxExposureDuration))
        } else {
            d.activeMaxExposureDuration = .invalid
        }
    }

    private func makeRotation() {
        guard let d = device else { return }
        let r = AVCaptureDevice.RotationCoordinator(device: d, previewLayer: previewLayer)
        rotation = r
        DispatchQueue.main.async {
            if let c = self.previewLayer?.connection, c.isVideoRotationAngleSupported(r.videoRotationAngleForHorizonLevelPreview) {
                c.videoRotationAngle = r.videoRotationAngleForHorizonLevelPreview
            }
        }
    }

    func refreshPreviewRotation() { q.async { self.makeRotation() } }

    // MARK: recording
    func startRecording(to url: URL, lock: Bool, metadataDate: Date) {
        q.async {
            guard !self.movie.isRecording else { return }
            if let c = self.movie.connection(with: .video), let r = self.rotation, c.isVideoRotationAngleSupported(r.videoRotationAngleForHorizonLevelCapture) {
                c.videoRotationAngle = r.videoRotationAngleForHorizonLevelCapture
            }
            if lock, let d = self.device, (try? d.lockForConfiguration()) != nil {
                if d.isFocusModeSupported(.locked) { d.focusMode = .locked }
                if d.isWhiteBalanceModeSupported(.locked) { d.whiteBalanceMode = .locked } // the ball keeps one colour all match
                d.unlockForConfiguration()
            }
            let item = AVMutableMetadataItem()
            item.identifier = .quickTimeMetadataCreationDate
            item.value = ISO8601DateFormatter().string(from: metadataDate) as NSString
            self.movie.metadata = [item]
            self.movie.startRecording(to: url, recordingDelegate: self)
        }
    }

    func stopRecording() { q.async { if self.movie.isRecording { self.movie.stopRecording() } } }

    func unlock() {
        q.async {
            guard let d = self.device, (try? d.lockForConfiguration()) != nil else { return }
            if d.isFocusModeSupported(.continuousAutoFocus) { d.focusMode = .continuousAutoFocus }
            if d.isWhiteBalanceModeSupported(.continuousAutoWhiteBalance) { d.whiteBalanceMode = .continuousAutoWhiteBalance }
            d.unlockForConfiguration()
        }
    }

    func fileOutput(_ output: AVCaptureFileOutput, didStartRecordingTo fileURL: URL, from connections: [AVCaptureConnection]) {
        let now = Date()
        DispatchQueue.main.async { self.recording = true; self.onStarted?(fileURL, now) }
    }

    func fileOutput(_ output: AVCaptureFileOutput, didFinishRecordingTo outputFileURL: URL, from connections: [AVCaptureConnection], error: Error?) {
        // an error with "finished successfully" set (e.g. disk full, maximum size) still leaves a playable file
        var err = error
        if let e = error as NSError?, (e.userInfo[AVErrorRecordingSuccessfullyFinishedKey] as? Bool) == true { err = nil }
        DispatchQueue.main.async { self.recording = false; self.onFinished?(outputFileURL, err) }
    }
}
