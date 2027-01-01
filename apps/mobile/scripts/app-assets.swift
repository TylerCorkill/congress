// Draws the app icon (icon.png) and the Android adaptive-icon foreground (adaptive-icon.png)
// into apps/mobile/assets/: the wordmark's capital C in Libre Caslon Text over the
// masthead's double rule, on the masthead colour. splash-icon.png is not drawn here.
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

// scale: 1 for the icon; background: nil leaves the canvas transparent.
func draw(_ name: String, scale: CGFloat, background: CGColor?) {
  let alpha: CGImageAlphaInfo = background == nil ? .premultipliedLast : .noneSkipLast
  let context = CGContext(data: nil, width: canvas, height: canvas, bitsPerComponent: 8, bytesPerRow: 0, space: srgb, bitmapInfo: alpha.rawValue)!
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

  let file = assets.appendingPathComponent(name)
  guard let image = context.makeImage(), let png = CGImageDestinationCreateWithURL(file as CFURL, "public.png" as CFString, 1, nil)
  else { fail("can't write \(name)") }
  CGImageDestinationAddImage(png, image, nil)
  if !CGImageDestinationFinalize(png) { fail("can't write \(name)") }
}

try! FileManager.default.createDirectory(at: assets, withIntermediateDirectories: true)
draw("icon.png", scale: 1, background: masthead)
draw("adaptive-icon.png", scale: adaptiveScale, background: nil)
