# Ember Commissioner

<img src="assets/app-icon.png" alt="Ember Commissioner icon" width="128">

Ember Commissioner is a separate iOS and Android companion app for preparing
blank Ember Home Key stickers. It is intentionally isolated from the consumer
Ember app and has its own bundle ID:

```text
systems.courier.embercommissioner
```

The app:

1. generates a random 128-bit `tagId` and 256-bit `tagKey` on-device;
2. encodes them as the version 1 Ember Home Key HTTPS URI;
3. writes one URI NDEF record to a blank or rewritable sticker;
4. reads the record back and requires an exact match before reporting success.

It does not contact Courier, store generated credentials, register controllers,
or permanently lock NFC stickers. Keep the app open until the write succeeds.
The sticker itself becomes the durable copy of the Home Key secret.

## Requirements

- Node.js 22 or newer
- Xcode 26 or newer for iOS
- Android Studio and JDK 21 for Android
- A physical NFC-capable phone or tablet
- A blank or rewritable NDEF-compatible NFC sticker

## Development

Install, test, build, and synchronize the native projects:

```sh
npm install
npm test
npm run sync
npm run open:ios
npm run open:android
```

Use `npm run dev` for browser-only UI work. NFC is unavailable in that build.
Run `npm test` before changing the Home Key format or native bridge contract.

NFC is unavailable in iOS simulators and most Android emulators; writing and
verification must be tested on a physical device.

On Android, an NFC tag that has never been NDEF-formatted is formatted during
the first tap. Remove it and tap **Write and verify sticker** once more to
perform read-back verification. iOS requires an NDEF-formatted sticker.

Do not make a sticker permanently read-only until the complete controller
pairing and Courier enrollment flow has been validated. This app deliberately
does not expose a lock operation.

## Security model

- Credentials are generated with the platform cryptographic random source.
- Credentials remain only in memory until written to the sticker.
- Every write is read back and compared byte-for-byte at the URI level.
- The NFC chip UID is not used as an ownership credential.
- The app never uploads or logs the Home Key secret.

Treat a generated Home Key like a physical key. Anyone who can read or copy an
uncommissioned sticker may possess the onboarding credential.

## Documentation

- [Architecture and security boundary](docs/architecture.md)
- [Home Key NDEF format](docs/home-key-format.md)
- [Main Ember app and controller firmware](https://github.com/WVandergrift/ember-core)
- [Courier API](https://github.com/WVandergrift/courier-api)

## Release checklist

1. Run `npm ci`, `npm test`, and `npm run build`.
2. Run `npm run sync` and build both native projects.
3. Verify generation, write, and read-back on physical iOS and Android devices.
4. Confirm the app icon and NFC usage description in archived builds.
5. Increment the app version in `package.json` and the native projects before
   distributing a build.
