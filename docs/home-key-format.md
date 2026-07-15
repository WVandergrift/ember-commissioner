# Ember Home Key format

Commissioner writes one NDEF URI record:

```text
https://emberhome.lighting/ember/t/<tagId>#k=<tagKey>&v=1
```

| Field | Encoding | Purpose |
|---|---|---|
| `tagId` | 16 random bytes as 32 lowercase hexadecimal characters | Public identifier used to associate a sticker and controller |
| `tagKey` | 32 random bytes as 43 unpadded base64url characters | Secret presented locally during ownership proof |
| `v` | Decimal protocol version; currently `1` | Enables strict parsing and future migrations |

The URI origin and path are validated exactly. New stickers use
`emberhome.lighting`; the legacy `courier.systems` origin remains accepted for
stickers already in the field. Duplicate or malformed fragment fields are
rejected.

The secret is placed after `#`, so scanning the sticker can open the HTTPS
landing page without sending `tagKey` to Courier in the HTTP request. The
consumer Ember app reads the full NDEF URI and transfers the credential to the
nearby controller over the onboarding channel.

Courier persists the public `tagId` to controller association during
registration. Courier does not receive or persist `tagKey`.

The NFC chip's factory UID is not used. This keeps the format portable across
supported NDEF stickers and makes the generated credential—not a vendor-
specific hardware identifier—the ownership factor.
