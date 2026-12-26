import SwiftUI

enum OrbitStyle {
    static let background = Color(red: 0.045, green: 0.06, blue: 0.055)
    static let panel = Color(red: 0.085, green: 0.11, blue: 0.095)
    static let accent = Color(red: 0.42, green: 0.90, blue: 0.60)

    private static let palette: [String: UInt32] = [
        "neon-green": 0x00FF94, "neon-cyan": 0x00F0FF, "electric-blue": 0x2979FF,
        "deep-purple": 0x651FFF, "neon-violet": 0xD500F9, "hot-pink": 0xFF00E6,
        "bright-red": 0xFF1744, "neon-orange": 0xFF6D00, "bright-yellow": 0xFFD600,
        "lime": 0xC6FF00, "cyber-grape": 0x9D00FF, "toxic-green": 0x39FF14,
        "laser-lemon": 0xFFFF00, "plasma-blue": 0x00BFFF, "hacker-green": 0x00FF00,
        "synth-pink": 0xFF0090, "flux-amber": 0xFFBF00, "ultraviolet": 0x7F00FF,
        "radioactive-teal": 0x00FFEF, "matrix-red": 0xFF003C,
    ]

    static func color(named name: String) -> Color {
        guard let value = palette[name] ?? UInt32(name.trimmingCharacters(in: CharacterSet(charactersIn: "#")), radix: 16)
        else { return accent }
        return Color(
            red: Double((value >> 16) & 0xFF) / 255,
            green: Double((value >> 8) & 0xFF) / 255,
            blue: Double(value & 0xFF) / 255
        )
    }
}
