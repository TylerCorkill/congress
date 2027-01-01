// Draws the app's art into apps/mobile/assets/ in Libre Caslon Text over the masthead's
// double rule: the app icon (icon.png) and the Android adaptive-icon foreground
// (adaptive-icon.png), the wordmark's capital C; and the splash image (splash-icon.png),
// the whole word, transparent so app.config.ts can put it on the masthead colour.
//
//   swift apps/mobile/scripts/app-assets.swift   (macOS, from the repo root, after npm install)

import CoreText
import Foundation
import ImageIO

let root = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
let assets = root.appendingPathComponent("apps/mobile/assets")
let fontName = "LibreCaslonText_400Regular.ttf"
let fontPath = "node_modules/@expo-google-fonts/libre-caslon-text/400Regular/\(fontName)"

func fail(_ message: String) -> Never {
  FileHandle.standardError.write(Data("app-assets: \(message)\n".utf8))
  exit(1)
}

// Read from the file itself, so a missing font can't fall back to a system one.
guard let descriptors = CTFontManagerCreateFontDescriptorsFromURL(root.appendingPathComponent(fontPath) as CFURL) as? [CTFontDescriptor],
  let descriptor = descriptors.first
else { fail("missing font \(fontName): expected \(fontPath) (run npm install, from the repo root)") }

// Sizes in pixels of the 1024 canvas. The whole block (C, gap, two rules) is centred.
let canvas = 1024
let capHeight: CGFloat = 400
let gapBelowC: CGFloat = 64 // from the C's lowest point to the rule
let ruleLine: CGFloat = 24 // each of the two lines, and the space between them
let ruleWidth: CGFloat = 440
// The splash: the word across most of the canvas, the rule as wide as the word.
let splashWordWidth: CGFloat = 0.9
let tracking: CGFloat = -0.03 // em, the wordmark's
let splashGap: CGFloat = 24 // from the foot of the g to the rule
let splashRuleLine: CGFloat = 8 // each of the two lines, and the space between them
// Android may cut an adaptive icon to a circle 625 of these pixels across.
let adaptiveScale: CGFloat = 0.8

let srgb = CGColorSpace(name: CGColorSpace.sRGB)!
func color(_ hex: UInt32) -> CGColor {
  CGColor(colorSpace: srgb, components: [CGFloat((hex >> 16) & 0xff) / 255, CGFloat((hex >> 8) & 0xff) / 255, CGFloat(hex & 0xff) / 255, 1])!
}
let masthead = color(0x292b32) // colors.light.masthead
let onMasthead = color(0xffffff) // colors.light.onMasthead
let goldRule = color(0xa08a52) // colors.light.goldRule

// The C as an outline, at the size that gives the font this cap height.
let probe = CTFontCreateWithFontDescriptor(descriptor, 1000, nil)
let font = CTFontCreateWithFontDescriptor(descriptor, 1000 * capHeight / CTFontGetCapHeight(probe), nil)
var character: UniChar = 0x43 // C
var glyph = CGGlyph()
guard CTFontGetGlyphsForCharacters(font, &character, &glyph, 1), let letter = CTFontCreatePathForGlyph(font, glyph, nil)
else { fail("\(fontName) has no C") }
let ink = letter.boundingBoxOfPath

func write(_ context: CGContext, _ name: String) {
  let file = assets.appendingPathComponent(name)
  guard let image = context.makeImage(), let png = CGImageDestinationCreateWithURL(file as CFURL, "public.png" as CFString, 1, nil)
  else { fail("can't write \(name)") }
  CGImageDestinationAddImage(png, image, nil)
  if !CGImageDestinationFinalize(png) { fail("can't write \(name)") }
}

func canvasContext(_ alpha: CGImageAlphaInfo) -> CGContext {
  CGContext(data: nil, width: canvas, height: canvas, bitsPerComponent: 8, bytesPerRow: 0, space: srgb, bitmapInfo: alpha.rawValue)!
}

// scale: 1 for the icon; background: nil leaves the canvas transparent.
func draw(_ name: String, scale: CGFloat, background: CGColor?) {
  let alpha: CGImageAlphaInfo = background == nil ? .premultipliedLast : .noneSkipLast
  let context = canvasContext(alpha)
  let size = CGFloat(canvas)
  if let background {
    context.setFillColor(background)
    context.fill(CGRect(x: 0, y: 0, width: size, height: size))
  }
  // The rule is put on whole pixels, so its edges stay sharp.
  let line = (ruleLine * scale).rounded()
  let width = (ruleWidth * scale).rounded()
  let above = (gapBelowC * scale).rounded()
  let height = 3 * line + above + ink.height * scale
  let bottom = ((size - height) / 2).rounded()
  context.setFillColor(goldRule)
  for y in [bottom, bottom + 2 * line] {
    context.fill(CGRect(x: ((size - width) / 2).rounded(), y: y, width: width, height: line))
  }
  context.translateBy(x: (size - ink.width * scale) / 2 - ink.minX * scale, y: bottom + 3 * line + above - ink.minY * scale)
  context.scaleBy(x: scale, y: scale)
  context.addPath(letter)
  context.setFillColor(onMasthead)
  context.fillPath()
  write(context, name)
}

// The wordmark as one outline, set with its own letter spacing and the font's kerning.
func wordmark(_ word: String) -> CGPath {
  let size: CGFloat = 1000
  let set = CTFontCreateWithFontDescriptor(descriptor, size, nil)
  let attributes: [CFString: Any] = [kCTFontAttributeName: set, kCTTrackingAttributeName: tracking * size]
  let line = CTLineCreateWithAttributedString(CFAttributedStringCreate(nil, word as CFString, attributes as CFDictionary)!)
  let path = CGMutablePath()
  for run in CTLineGetGlyphRuns(line) as! [CTRun] {
    for i in 0..<CTRunGetGlyphCount(run) {
      var glyph = CGGlyph()
      var at = CGPoint.zero
      CTRunGetGlyphs(run, CFRange(location: i, length: 1), &glyph)
      CTRunGetPositions(run, CFRange(location: i, length: 1), &at)
      if let letter = CTFontCreatePathForGlyph(set, glyph, nil) {
        path.addPath(letter, transform: CGAffineTransform(translationX: at.x, y: at.y))
      }
    }
  }
  return path
}

func drawSplash(_ name: String) {
  let context = canvasContext(.premultipliedLast)
  let size = CGFloat(canvas)
  let word = wordmark("Congress")
  let ink = word.boundingBoxOfPath
  let width = (size * splashWordWidth).rounded()
  let scale = width / ink.width
  let x = ((size - width) / 2).rounded()
  let height = 3 * splashRuleLine + splashGap + ink.height * scale
  let bottom = ((size - height) / 2).rounded()
  context.setFillColor(goldRule)
  for y in [bottom, bottom + 2 * splashRuleLine] {
    context.fill(CGRect(x: x, y: y, width: width, height: splashRuleLine))
  }
  // ink.minY is the foot of the g.
  context.translateBy(x: x - ink.minX * scale, y: bottom + 3 * splashRuleLine + splashGap - ink.minY * scale)
  context.scaleBy(x: scale, y: scale)
  context.addPath(word)
  context.setFillColor(onMasthead)
  context.fillPath()
  write(context, name)
}

try! FileManager.default.createDirectory(at: assets, withIntermediateDirectories: true)
draw("icon.png", scale: 1, background: masthead)
draw("adaptive-icon.png", scale: adaptiveScale, background: nil)
drawSplash("splash-icon.png")
