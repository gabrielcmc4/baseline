import AVFoundation
import AVKit
import CoreMotion
import SwiftUI

final class PreviewUIView: UIView {
    override class var layerClass: AnyClass { AVCaptureVideoPreviewLayer.self }
    var preview: AVCaptureVideoPreviewLayer { layer as! AVCaptureVideoPreviewLayer }
}

/// Camera picture, plus the phone's hardware buttons (volume buttons, Camera Control, a Bluetooth remote) as a shutter:
/// one press starts recording; while recording each press marks a highlight.
struct PreviewView: UIViewRepresentable {
    let camera: Camera
    var onButton: () -> Void

    final class Coordinator { var onButton: () -> Void = {} }
    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> PreviewUIView {
        let v = PreviewUIView()
        v.backgroundColor = .black
        v.preview.session = camera.session
        v.preview.videoGravity = .resizeAspect
        camera.previewLayer = v.preview
        context.coordinator.onButton = onButton
        if #available(iOS 17.2, *) {
            let c = context.coordinator
            let i = AVCaptureEventInteraction { ev in if ev.phase == .ended { c.onButton() } }
            v.addInteraction(i)
        }
        return v
    }

    func updateUIView(_ v: PreviewUIView, context: Context) { context.coordinator.onButton = onButton }
}

/// Tilt of the phone against the horizon, from gravity.
final class Level: ObservableObject {
    @Published var degrees: Double = 0
    private let m = CMMotionManager()
    func start() {
        guard m.isDeviceMotionAvailable, !m.isDeviceMotionActive else { return }
        m.deviceMotionUpdateInterval = 1.0 / 20
        m.startDeviceMotionUpdates(to: .main) { [weak self] d, _ in
            guard let g = d?.gravity, abs(g.x) > 0.05 else { return }
            self?.degrees = atan(g.y / g.x) * 180 / .pi // landscape: gravity runs along the phone's long side
        }
    }
    func stop() { m.stopDeviceMotionUpdates() }
}

/// Outline of a court seen from behind the baseline, to frame the shot.
struct CourtGuide: Shape {
    func path(in r: CGRect) -> Path {
        var p = Path()
        let P = { (x: CGFloat, y: CGFloat) in CGPoint(x: r.minX + r.width * x, y: r.minY + r.height * y) }
        p.move(to: P(0.06, 0.90)); p.addLine(to: P(0.94, 0.90)); p.addLine(to: P(0.66, 0.30)); p.addLine(to: P(0.34, 0.30)); p.closeSubpath()
        p.move(to: P(0.18, 0.72)); p.addLine(to: P(0.82, 0.72))
        p.move(to: P(0.50, 0.72)); p.addLine(to: P(0.50, 0.44))
        p.move(to: P(0.27, 0.44)); p.addLine(to: P(0.73, 0.44))
        return p
    }
}
