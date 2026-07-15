# Architecture

Ember Commissioner is deliberately smaller than the consumer Ember app. It
has one responsibility: create and write a versioned Ember Home Key to an NFC
sticker, then prove the sticker contains exactly what was generated.

## Components

```text
TypeScript UI
  -> secure Home Key generator and parser
  -> Capacitor CommissionerNfc bridge
       -> Core NFC on iOS
       -> Android NFC reader mode
  -> NDEF write
  -> immediate NDEF read-back
  -> exact URI comparison
```

- `src/homeKey.ts` owns credential generation, serialization, and strict
  parsing.
- `src/nfcWriter.ts` defines the native bridge contract.
- `src/main.ts` owns the session-only UI and write state machine.
- `ios/App/App/CommissionerNfcPlugin.swift` implements Core NFC writing and
  verification.
- `android/app/src/main/java/systems/courier/embercommissioner/CommissionerNfcPlugin.java`
  implements Android NDEF formatting, writing, and verification.

The web layer never sends a generated credential over the network. The app
does not register a controller or create an installation; those operations
belong to the Ember app, controller firmware, and Courier API.

## Native behavior

iOS requires an NDEF-capable tag. Android can format a compatible blank tag;
after formatting, the user removes it and presents it again for the verified
write. Both platforms reject read-only or undersized tags.

The bundle/application ID is `systems.courier.embercommissioner`.

## Security boundary

The generated `tagKey` is an installation bootstrap credential. Commissioner
keeps it only in the current JavaScript session and on the NFC sticker. It is
not persisted, backed up, logged, or uploaded by the app.

Read-back verification protects against incomplete writes and presenting the
wrong tag. It does not prove the physical tag is unclonable; the NFC chip UID
is intentionally not part of the protocol.
