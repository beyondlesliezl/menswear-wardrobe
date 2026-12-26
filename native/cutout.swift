import Foundation
import CoreImage
import ImageIO
import UniformTypeIdentifiers
import Vision

struct CutoutOutput: Encodable {
    let originalWidth: Int
    let originalHeight: Int
    let cutoutSuccess: Bool
    let cutoutWidth: Int?
    let cutoutHeight: Int?
    let reason: String?
}

func emitJson(_ out: CutoutOutput) {
    let encoder = JSONEncoder()
    if let data = try? encoder.encode(out), let str = String(data: data, encoding: .utf8) {
        print(str)
    }
}

func writeCGImage(_ image: CGImage, to url: URL, type: UTType, quality: Double? = nil) -> Bool {
    guard let dest = CGImageDestinationCreateWithURL(url as CFURL, type.identifier as CFString, 1, nil) else {
        return false
    }
    var props: [CFString: Any] = [:]
    if let q = quality {
        props[kCGImageDestinationLossyCompressionQuality] = q
    }
    CGImageDestinationAddImage(dest, image, props.isEmpty ? nil : (props as CFDictionary))
    return CGImageDestinationFinalize(dest)
}

func addTransparentPadding(to ciImage: CIImage, context: CIContext, padRatio: CGFloat = 0.04) -> CGImage? {
    let extent = ciImage.extent.integral
    guard extent.width > 1 && extent.height > 1 else { return nil }
    let padX = max(4.0, round(extent.width * padRatio))
    let padY = max(4.0, round(extent.height * padRatio))
    let paddedRect = CGRect(
        x: extent.origin.x - padX,
        y: extent.origin.y - padY,
        width: extent.width + padX * 2,
        height: extent.height + padY * 2
    )
    return context.createCGImage(ciImage, from: paddedRect)
}

let args = CommandLine.arguments
guard args.count >= 4 else {
    fputs("Usage: cutout <inputPath> <normalizedJpegOut> <cutoutPngOut>\n", stderr)
    exit(2)
}

let inputURL = URL(fileURLWithPath: args[1])
let normalizedURL = URL(fileURLWithPath: args[2])
let cutoutURL = URL(fileURLWithPath: args[3])

let ciContext = CIContext(options: [.useSoftwareRenderer: false])

guard var ciImage = CIImage(contentsOf: inputURL, options: [.applyOrientationProperty: true]) else {
    fputs("Failed to load input image\n", stderr)
    exit(1)
}

// Translate origin to (0, 0)
ciImage = ciImage.transformed(by: CGAffineTransform(translationX: -ciImage.extent.origin.x, y: -ciImage.extent.origin.y))

let maxDim: CGFloat = 1600.0
let currentMax = max(ciImage.extent.width, ciImage.extent.height)
if currentMax > maxDim {
    let scale = maxDim / currentMax
    ciImage = ciImage.transformed(by: CGAffineTransform(scaleX: scale, y: scale))
}

let normExtent = ciImage.extent.integral
guard let normalizedCG = ciContext.createCGImage(ciImage, from: normExtent) else {
    fputs("Failed to render normalized image\n", stderr)
    exit(1)
}

guard writeCGImage(normalizedCG, to: normalizedURL, type: .jpeg, quality: 0.88) else {
    fputs("Failed to write normalized JPEG\n", stderr)
    exit(1)
}

let origW = normalizedCG.width
let origH = normalizedCG.height

if #available(macOS 14.0, *) {
    let request = VNGenerateForegroundInstanceMaskRequest()
    let handler = VNImageRequestHandler(cgImage: normalizedCG, options: [:])
    do {
        try handler.perform([request])
        guard let observation = request.results?.first, !observation.allInstances.isEmpty else {
            emitJson(CutoutOutput(
                originalWidth: origW,
                originalHeight: origH,
                cutoutSuccess: false,
                cutoutWidth: nil,
                cutoutHeight: nil,
                reason: "未检测到清晰的衣物主体，已自动保留规范化原图"
            ))
            exit(0)
        }

        let maskedBuffer = try observation.generateMaskedImage(
            ofInstances: observation.allInstances,
            from: handler,
            croppedToInstancesExtent: true
        )
        let maskedCI = CIImage(cvPixelBuffer: maskedBuffer)
        if let finalCG = addTransparentPadding(to: maskedCI, context: ciContext),
           writeCGImage(finalCG, to: cutoutURL, type: .png) {
            emitJson(CutoutOutput(
                originalWidth: origW,
                originalHeight: origH,
                cutoutSuccess: true,
                cutoutWidth: finalCG.width,
                cutoutHeight: finalCG.height,
                reason: nil
            ))
            exit(0)
        } else {
            emitJson(CutoutOutput(
                originalWidth: origW,
                originalHeight: origH,
                cutoutSuccess: false,
                cutoutWidth: nil,
                cutoutHeight: nil,
                reason: "抠图导出失败，已保留原图"
            ))
            exit(0)
        }
    } catch {
        emitJson(CutoutOutput(
            originalWidth: origW,
            originalHeight: origH,
            cutoutSuccess: false,
            cutoutWidth: nil,
            cutoutHeight: nil,
            reason: "Apple Vision 抠图跳过：\(error.localizedDescription)"
        ))
        exit(0)
    }
} else {
    emitJson(CutoutOutput(
        originalWidth: origW,
        originalHeight: origH,
        cutoutSuccess: false,
        cutoutWidth: nil,
        cutoutHeight: nil,
        reason: "macOS 版本低于 14，已保留原图"
    ))
    exit(0)
}
