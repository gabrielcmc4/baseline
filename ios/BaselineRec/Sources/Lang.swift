import Foundation

/// Portuguese / English, same switch as the website (stored choice, else the phone's language).
enum Lang {
    static var isPT: Bool {
        if let s = UserDefaults.standard.string(forKey: "lang") { return s == "pt" }
        return (Locale.preferredLanguages.first ?? "pt").lowercased().hasPrefix("pt")
    }
    static func set(pt: Bool) { UserDefaults.standard.set(pt ? "pt" : "en", forKey: "lang") }
}

func tr(_ pt: String, _ en: String) -> String { Lang.isPT ? pt : en }

func fmtDuration(_ s: TimeInterval) -> String {
    let t = max(0, Int(s.rounded())), h = t / 3600, m = (t / 60) % 60, x = t % 60
    return h > 0 ? String(format: "%d:%02d:%02d", h, m, x) : String(format: "%d:%02d", m, x)
}

func fmtMinutes(_ min: Double) -> String {
    if min >= 90 { return String(format: Lang.isPT ? "%.1f h" : "%.1f h", min / 60).replacingOccurrences(of: ".", with: Lang.isPT ? "," : ".") }
    return "\(max(0, Int(min.rounded()))) min"
}

func fmtBytes(_ b: Int64) -> String {
    b >= 1_000_000_000 ? String(format: "%.1f GB", Double(b) / 1e9) : "\(b / 1_000_000) MB"
}
