// Draws the placeholder app icon, Android adaptive-icon foreground and splash image into
// apps/mobile/assets/ from the design tokens: a Source Serif 4 "C" over a gold rule on the
// masthead navy. Placeholders until the release issue (#31) brings final artwork.
//
//   swift apps/mobile/scripts/placeholder-assets.swift   (macOS, from the repo root)

import AppKit
import CoreText

let root = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
let assets = root.appendingPathComponent("apps/mobile/assets")
let fontURL = root.appendingPathComponent("node_modules/@expo-google-fonts/source-serif-4/600SemiBold/SourceSerif4_600SemiBold.ttf")
CTFontManagerRegisterFontsForURL(fontURL as CFURL, .process, nil)

func color(_ hex: UInt32) -> NSColor {
  NSColor(srgbRed: CGFloat((hex >> 16) & 0xff) / 255, green: CGFloat((hex >> 8) & 0xff) / 255, blue: CGFloat(hex & 0xff) / 255, alpha: 1)
}
let navy = color(0x142d55) // colors.light.navy (blue-900)
let gold = color(0xcda655) // colors.light.goldRule (gold-400)
let white = color(0xffffff)

// size: canvas; scale: glyph size relative to the canvas (adaptive icons keep to the
// middle 66%); background: nil for transparent.
func draw(_ name: String, size: Int, scale: CGFloat, background: NSColor?) {
  let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: size, pixelsHigh: size, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
  NSGraphicsContext.saveGraphicsState()
  NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
  let s = CGFloat(size)
  if let bg = background {
    bg.setFill()
    NSRect(x: 0, y: 0, width: s, height: s).fill()
  }
  let glyph = s * scale
  let font = NSFont(name: "SourceSerif4-SemiBold", size: glyph * 0.9) ?? NSFont.systemFont(ofSize: glyph * 0.9, weight: .semibold)
  let text = NSAttributedString(string: "C", attributes: [.font: font, .foregroundColor: white])
  // The "C" and the rule below it, centred together: cap height, a gap, the rule.
  let rule = glyph * 0.035
  let gap = glyph * 0.1
  let block = font.capHeight + gap + rule
  let baseline = (s - block) / 2 + rule + gap
  text.draw(at: NSPoint(x: (s - text.size().width) / 2, y: baseline + font.descender))
  gold.setFill()
  let ruleWidth = glyph * 0.62
  NSRect(x: (s - ruleWidth) / 2, y: (s - block) / 2, width: ruleWidth, height: rule).fill()
  NSGraphicsContext.restoreGraphicsState()
  let png = rep.representation(using: .png, properties: [:])!
  try! png.write(to: assets.appendingPathComponent(name))
}

try! FileManager.default.createDirectory(at: assets, withIntermediateDirectories: true)
draw("icon.png", size: 1024, scale: 0.62, background: navy)
draw("adaptive-icon.png", size: 1024, scale: 0.42, background: nil)
draw("splash-icon.png", size: 512, scale: 0.8, background: nil)
