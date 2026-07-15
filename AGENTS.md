# Repository guidance for coding agents

## Repository and release hygiene

- Keep verified changes committed and pushed to this repository as work is
  completed.
- Cut a semantic app release for user-facing Commissioner changes. Test-only,
  documentation-only, and internal build changes do not need a release by
  themselves.
- Never move a published tag or replace a published artifact with different
  bytes. Correct a release with a higher semantic-version patch.
- When Commissioner distribution assets are published through a Courier
  subdomain, expose only signed installable artifacts and public metadata;
  never publish Home Key material, signing keys, or build credentials.
- Verify each published asset's byte size and digest before declaring a release
  complete.
