# Security Policy

## Supported Versions

Security fixes are applied to the latest minor release on `main`:

| Version | Supported |
|---|---|
| `1.4.x` / `1.5.x` | Yes |
| `< 1.4.0` | No |

## Reporting a Vulnerability

Please report security vulnerabilities privately through GitHub Private Vulnerability Reporting:

<https://github.com/cisma-blog/cisma-theme/security/advisories/new>

Do **not** open a public GitHub issue for suspected security vulnerabilities.

When reporting, include:

- The affected template, script, or build artifact (and commit or version tag).
- Steps to reproduce or a minimal proof of concept.
- Potential impact (for example, XSS, open redirect, data exposure, or supply-chain risk).

You can expect an acknowledgment and triage decision through the advisory thread. Once a fix is
verified and released, credit can be included in the advisory upon request.

## Verifying Releases

GitHub Releases attach `cisma.zip`, `cisma.zip.sha256`, and SLSA build provenance attestations
generated via `actions/attest` in [`release.yml`](.github/workflows/release.yml):

```bash
sha256sum --strict -c cisma.zip.sha256
gh attestation verify cisma.zip --repo cisma-blog/cisma-theme
```
