import Foundation
import Capacitor
import CoreNFC

@objc(CommissionerNfcPlugin)
public class CommissionerNfcPlugin: CAPPlugin, CAPBridgedPlugin, NFCNDEFReaderSessionDelegate {
    public let identifier = "CommissionerNfcPlugin"
    public let jsName = "CommissionerNfc"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "isAvailable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "write", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cancel", returnType: CAPPluginReturnPromise)
    ]

    private var readerSession: NFCNDEFReaderSession?
    private var writeCall: CAPPluginCall?
    private var expectedURL = ""

    @objc func isAvailable(_ call: CAPPluginCall) {
        call.resolve([
            "supported": NFCNDEFReaderSession.readingAvailable,
            "enabled": NFCNDEFReaderSession.readingAvailable
        ])
    }

    @objc func write(_ call: CAPPluginCall) {
        guard NFCNDEFReaderSession.readingAvailable else {
            call.reject("NFC writing is not available on this device.", "nfc_unavailable")
            return
        }
        guard writeCall == nil else {
            call.reject("An NFC operation is already in progress.", "nfc_write_in_progress")
            return
        }
        guard let url = call.getString("url"),
              let parsed = URL(string: url),
              parsed.scheme == "https",
              ["emberhome.lighting", "courier.systems"].contains(parsed.host ?? ""),
              parsed.path.hasPrefix("/ember/t/") else {
            call.reject("Home Key URL is invalid.", "nfc_invalid_url")
            return
        }

        expectedURL = url
        writeCall = call
        DispatchQueue.main.async {
            let session = NFCNDEFReaderSession(delegate: self, queue: nil, invalidateAfterFirstRead: false)
            session.alertMessage = "Hold your device near a blank or rewritable NFC sticker."
            self.readerSession = session
            session.begin()
        }
    }

    @objc func cancel(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let pending = self.takeWriteCall()
            self.readerSession?.invalidate()
            self.readerSession = nil
            pending?.reject("NFC write cancelled.", "nfc_cancelled")
            call.resolve()
        }
    }

    public func readerSession(_ session: NFCNDEFReaderSession, didDetectNDEFs messages: [NFCNDEFMessage]) {}

    public func readerSession(_ session: NFCNDEFReaderSession, didDetect tags: [NFCNDEFTag]) {
        guard tags.count == 1, let tag = tags.first else {
            session.alertMessage = "More than one sticker was detected. Present only one."
            session.restartPolling()
            return
        }
        session.connect(to: tag) { error in
            if error != nil {
                self.fail("Could not connect to the NFC sticker. Try again.", code: "nfc_connect_failed")
                return
            }
            self.writeAndVerify(tag: tag)
        }
    }

    public func readerSession(_ session: NFCNDEFReaderSession, didInvalidateWithError error: Error) {
        guard writeCall != nil else { return }
        let readerError = error as? NFCReaderError
        if readerError?.code == .readerSessionInvalidationErrorUserCanceled {
            fail("NFC write cancelled.", code: "nfc_cancelled", invalidate: false)
        } else {
            fail("The NFC operation ended before verification completed.", code: "nfc_write_failed", invalidate: false)
        }
    }

    private func writeAndVerify(tag: NFCNDEFTag) {
        guard let payload = NFCNDEFPayload.wellKnownTypeURIPayload(string: expectedURL) else {
            fail("Could not encode the Home Key URL.", code: "nfc_invalid_url")
            return
        }
        let message = NFCNDEFMessage(records: [payload])
        tag.queryNDEFStatus { status, capacity, error in
            if error != nil || status == .notSupported {
                self.fail("This sticker does not support NDEF records.", code: "nfc_not_supported")
                return
            }
            if status == .readOnly {
                self.fail("This sticker is permanently read-only.", code: "nfc_read_only")
                return
            }
            if message.length > capacity {
                self.fail("This sticker does not have enough capacity for an Ember Home Key.", code: "nfc_too_small")
                return
            }
            tag.writeNDEF(message) { error in
                if error != nil {
                    self.fail("The Home Key could not be written. Keep the sticker still and try again.", code: "nfc_write_failed")
                    return
                }
                tag.readNDEF { readMessage, error in
                    guard error == nil,
                          let verifiedURL = self.firstURL(in: readMessage),
                          verifiedURL == self.expectedURL else {
                        self.fail("The sticker was written, but read-back verification failed.", code: "nfc_verify_failed")
                        return
                    }
                    self.succeed(url: verifiedURL, capacity: capacity)
                }
            }
        }
    }

    private func firstURL(in message: NFCNDEFMessage?) -> String? {
        for record in message?.records ?? [] {
            if let url = record.wellKnownTypeURIPayload() {
                return url.absoluteString
            }
        }
        return nil
    }

    private func succeed(url: String, capacity: Int) {
        DispatchQueue.main.async {
            let pending = self.takeWriteCall()
            self.readerSession?.alertMessage = "Ember Home Key written and verified."
            self.readerSession?.invalidate()
            self.readerSession = nil
            pending?.resolve(["url": url, "capacity": capacity])
        }
    }

    private func fail(_ message: String, code: String, invalidate: Bool = true) {
        DispatchQueue.main.async {
            let pending = self.takeWriteCall()
            if invalidate {
                self.readerSession?.invalidate(errorMessage: message)
            }
            self.readerSession = nil
            pending?.reject(message, code)
        }
    }

    private func takeWriteCall() -> CAPPluginCall? {
        let pending = writeCall
        writeCall = nil
        expectedURL = ""
        return pending
    }
}
