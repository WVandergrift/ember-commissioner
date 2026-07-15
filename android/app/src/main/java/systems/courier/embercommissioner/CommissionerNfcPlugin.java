package systems.courier.embercommissioner;

import android.content.Context;
import android.nfc.FormatException;
import android.nfc.NdefMessage;
import android.nfc.NdefRecord;
import android.nfc.NfcAdapter;
import android.nfc.Tag;
import android.nfc.tech.Ndef;
import android.nfc.tech.NdefFormatable;
import android.net.Uri;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;

@CapacitorPlugin(name = "CommissionerNfc")
public class CommissionerNfcPlugin extends Plugin {
    private NfcAdapter adapter;
    private PluginCall writeCall;
    private String expectedUrl;

    @PluginMethod
    public void isAvailable(PluginCall call) {
        NfcAdapter currentAdapter = getAdapter();
        JSObject result = new JSObject();
        result.put("supported", currentAdapter != null);
        result.put("enabled", currentAdapter != null && currentAdapter.isEnabled());
        call.resolve(result);
    }

    @PluginMethod
    public synchronized void write(PluginCall call) {
        NfcAdapter currentAdapter = getAdapter();
        if (currentAdapter == null) {
            call.reject("NFC writing is not available on this device.", "nfc_unavailable");
            return;
        }
        if (!currentAdapter.isEnabled()) {
            call.reject("NFC is disabled. Enable it in device settings and try again.", "nfc_disabled");
            return;
        }
        if (writeCall != null) {
            call.reject("An NFC operation is already in progress.", "nfc_write_in_progress");
            return;
        }
        String url = call.getString("url");
        Uri parsed = url == null ? null : Uri.parse(url);
        String host = parsed == null ? null : parsed.getHost();
        if (parsed == null || !"https".equals(parsed.getScheme())
            || !("emberhome.lighting".equals(host) || "courier.systems".equals(host))
            || parsed.getPath() == null || !parsed.getPath().startsWith("/ember/t/")) {
            call.reject("Home Key URL is invalid.", "nfc_invalid_url");
            return;
        }

        expectedUrl = url;
        writeCall = call;
        getActivity().runOnUiThread(() -> currentAdapter.enableReaderMode(
            getActivity(),
            this::writeTag,
            NfcAdapter.FLAG_READER_NFC_A
                | NfcAdapter.FLAG_READER_NFC_B
                | NfcAdapter.FLAG_READER_NFC_F
                | NfcAdapter.FLAG_READER_NFC_V
                | NfcAdapter.FLAG_READER_NFC_BARCODE,
            null
        ));
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            PluginCall pending = takeWriteCall();
            disableReaderMode();
            if (pending != null) pending.reject("NFC write cancelled.", "nfc_cancelled");
            call.resolve();
        });
    }

    @Override
    protected void handleOnPause() {
        PluginCall pending = takeWriteCall();
        disableReaderMode();
        if (pending != null) pending.reject("NFC write cancelled.", "nfc_cancelled");
        super.handleOnPause();
    }

    private void writeTag(Tag tag) {
        String url = currentExpectedUrl();
        if (url == null) return;
        NdefMessage message = new NdefMessage(new NdefRecord[] { NdefRecord.createUri(url) });
        Ndef ndef = Ndef.get(tag);
        if (ndef != null) {
            writeNdefTag(ndef, message);
            return;
        }

        NdefFormatable formatable = NdefFormatable.get(tag);
        if (formatable == null) {
            finishError("This sticker does not support NDEF records.", "nfc_not_supported");
            return;
        }
        try {
            formatable.connect();
            formatable.format(message);
            finishError(
                "Sticker formatted. Remove it, then tap Write and verify again.",
                "nfc_retap_required"
            );
        } catch (IOException | FormatException error) {
            finishError("The sticker could not be formatted for NDEF.", "nfc_format_failed");
        } finally {
            try {
                if (formatable.isConnected()) formatable.close();
            } catch (IOException ignored) {}
        }
    }

    private void writeNdefTag(Ndef ndef, NdefMessage message) {
        try {
            ndef.connect();
            if (!ndef.isWritable()) {
                finishError("This sticker is permanently read-only.", "nfc_read_only");
                return;
            }
            int messageLength = message.toByteArray().length;
            if (messageLength > ndef.getMaxSize()) {
                finishError("This sticker does not have enough capacity for an Ember Home Key.", "nfc_too_small");
                return;
            }
            ndef.writeNdefMessage(message);
            NdefMessage verifiedMessage = ndef.getNdefMessage();
            String verifiedUrl = firstUrl(verifiedMessage);
            String url = currentExpectedUrl();
            if (url == null || !url.equals(verifiedUrl)) {
                finishError("The sticker was written, but read-back verification failed.", "nfc_verify_failed");
                return;
            }
            finishSuccess(verifiedUrl, ndef.getMaxSize());
        } catch (IOException | FormatException | SecurityException error) {
            finishError("The Home Key could not be written. Keep the sticker still and try again.", "nfc_write_failed");
        } finally {
            try {
                if (ndef.isConnected()) ndef.close();
            } catch (IOException ignored) {}
        }
    }

    private String firstUrl(NdefMessage message) {
        if (message == null) return null;
        for (NdefRecord record : message.getRecords()) {
            Uri uri = record.toUri();
            if (uri != null) return uri.toString();
        }
        return null;
    }

    private void finishSuccess(String url, int capacity) {
        getActivity().runOnUiThread(() -> {
            PluginCall pending = takeWriteCall();
            if (pending == null) return;
            disableReaderMode();
            JSObject result = new JSObject();
            result.put("url", url);
            result.put("capacity", capacity);
            pending.resolve(result);
        });
    }

    private void finishError(String message, String code) {
        getActivity().runOnUiThread(() -> {
            PluginCall pending = takeWriteCall();
            if (pending == null) return;
            disableReaderMode();
            pending.reject(message, code);
        });
    }

    private NfcAdapter getAdapter() {
        if (adapter == null) adapter = NfcAdapter.getDefaultAdapter((Context) getContext());
        return adapter;
    }

    private synchronized PluginCall takeWriteCall() {
        PluginCall pending = writeCall;
        writeCall = null;
        expectedUrl = null;
        return pending;
    }

    private synchronized String currentExpectedUrl() {
        return expectedUrl;
    }

    private void disableReaderMode() {
        NfcAdapter currentAdapter = getAdapter();
        if (currentAdapter == null || getActivity() == null) return;
        try {
            currentAdapter.disableReaderMode(getActivity());
        } catch (IllegalStateException ignored) {}
    }
}
