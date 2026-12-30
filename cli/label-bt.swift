// Hilfsprogramm für label: verbindet stdin/stdout mit dem Druckkanal (SPP) des PT-E560BT.
// Bauen (in diesem Ordner): swiftc -O -o label-bt label-bt.swift
import Foundation
import IOBluetooth
import PDFKit

func fail(_ s: String) -> Never { FileHandle.standardError.write((s + "\n").data(using: .utf8)!); exit(1) }

// label-bt --pdf datei.pdf seite  ->  Seitenzahl auf stderr, Seite als PNG auf stdout
if CommandLine.arguments.count == 4, CommandLine.arguments[1] == "--pdf" {
  guard let doc = PDFDocument(url: URL(fileURLWithPath: CommandLine.arguments[2])), !doc.isLocked else { fail("PDF nicht lesbar") }
  guard let n = Int(CommandLine.arguments[3]), n >= 1, n <= doc.pageCount, let page = doc.page(at: n - 1)
  else { fail("Seite nicht vorhanden, das PDF hat \(doc.pageCount) Seite(n)") }
  let b = page.bounds(for: .cropBox), k = 3000 / max(b.width, b.height)
  let turned = page.rotation % 180 != 0
  let size = NSSize(width: (turned ? b.height : b.width) * k, height: (turned ? b.width : b.height) * k)
  guard let tiff = page.thumbnail(of: size, for: .cropBox).tiffRepresentation,
        let png = NSBitmapImageRep(data: tiff)?.representation(using: .png, properties: [:]) else { fail("PDF nicht darstellbar") }
  FileHandle.standardOutput.write(png)
  FileHandle.standardError.write("\(doc.pageCount)".data(using: .utf8)!)
  exit(0)
}

final class Link: NSObject, IOBluetoothRFCOMMChannelDelegate {
  var opened: IOReturn?
  func rfcommChannelOpenComplete(_ c: IOBluetoothRFCOMMChannel!, status e: IOReturn) { opened = e }
  func rfcommChannelData(_ c: IOBluetoothRFCOMMChannel!, data p: UnsafeMutableRawPointer!, length n: Int) {
    FileHandle.standardOutput.write(Data(bytes: p, count: n))
  }
  func rfcommChannelClosed(_ c: IOBluetoothRFCOMMChannel!) { fail("Bluetooth-Verbindung getrennt") }
}

guard let dev = (IOBluetoothDevice.pairedDevices() as? [IOBluetoothDevice])?
  .first(where: { ($0.name ?? "").hasPrefix("PT-E560BT") }) else { fail("Kein PT-E560BT gekoppelt") }
let spp = (dev.services as? [IOBluetoothSDPServiceRecord])?
  .first { $0.hasService(from: [IOBluetoothSDPUUID(uuid16: 0x1101)!]) }   // SPP; der Dienstname fehlt manchmal
var id: BluetoothRFCOMMChannelID = 0
guard let spp = spp, spp.getRFCOMMChannelID(&id) == kIOReturnSuccess else { fail("Druckkanal nicht gefunden") }

let link = Link()
var channel: IOBluetoothRFCOMMChannel?
guard dev.openRFCOMMChannelAsync(&channel, withChannelID: id, delegate: link) == kIOReturnSuccess,
      let ch = channel else { fail("Bluetooth-Verbindung fehlgeschlagen") }
let end = Date() + 12
while link.opened == nil && Date() < end { RunLoop.main.run(mode: .default, before: Date() + 0.05) }
guard link.opened == kIOReturnSuccess else { fail("Drucker nicht erreichbar (eingeschaltet?)") }

let mtu = max(1, Int(ch.getMTU()))
Thread.detachNewThread {
  while true {
    let data = FileHandle.standardInput.availableData
    if data.isEmpty { DispatchQueue.main.async { ch.setDelegate(nil); ch.close(); dev.closeConnection(); exit(0) }; return }
    DispatchQueue.main.sync {
      var bytes = [UInt8](data), i = 0
      while i < bytes.count {
        let n = min(mtu, bytes.count - i)
        let r = bytes.withUnsafeMutableBytes { ch.writeSync($0.baseAddress! + i, length: UInt16(n)) }
        if r != kIOReturnSuccess { fail("Senden fehlgeschlagen (\(r))") }
        i += n
      }
    }
  }
}
RunLoop.main.run()
