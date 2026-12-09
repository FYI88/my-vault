# Security Policy

## Supported Versions

My Vault is under active development. Security fixes are applied to the latest
code on `master` and included in the next release.

| Version | Supported |
| ------- | --------- |
| `master` | Yes |
| Older releases | Best effort |

## Reporting a Vulnerability

Please report security issues **privately**. Do not open a public issue with
exploit details before a fix is available.

- Preferred: use GitHub's private vulnerability reporting on the
  [Security tab](https://github.com/FYI88/my-vault/security/advisories/new).
- Alternative: contact the maintainer listed in
  [CODEOWNERS](.github/CODEOWNERS).

Please include:

- A clear description of the issue
- Steps to reproduce
- Impact assessment (what an attacker could read, modify, or delete)
- Any proof-of-concept details needed to validate the report

## Scope

In scope:

- The `.cvault` container format, cryptography, key handling, and recovery flow
- Electron main process, preload bridge, IPC authorization, and CSP
- Tauri backend commands and capabilities
- Renderer flows that could expose plaintext, paths, or decrypted data
- Supply-chain issues in shipped dependencies

Out of scope:

- Physical access to an unlocked machine
- Malware already running with the user's OS privileges
- Denial of service that requires the user to open a maliciously crafted vault
  (still welcome as a hardening report)

## Response Process

- Initial acknowledgement target: within 72 hours
- Triage and validation: as quickly as possible
- Patch and coordinated disclosure: after a fix is ready
- Credit: reporters are credited in the release notes unless they prefer to stay
  anonymous

Thank you for helping keep My Vault users safe.
