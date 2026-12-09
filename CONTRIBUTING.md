# Contributing to My Vault

Thanks for your interest in improving My Vault. This project is open source
under the [MIT License](LICENSE).

## Security-First Contribution Rules

- No direct pushes to `master`; all changes go through pull requests.
- Keep pull requests small and focused.
- Do not add telemetry, analytics, tracking, or external network calls.
- Do not weaken cryptography, key handling, or unlock/lock flows.
- Any crypto or security-sensitive change must include tests and a clear
  explanation of the security impact.
- Never commit vault files (`*.cvault`), passphrases, recovery seeds, real user
  data, API keys, or other secrets.

## Development Setup

1. Fork the repository and clone your fork.
2. Create a branch from `master`.
3. Install dependencies in `pcvault/` with `npm ci`.
4. Run `npm test` before opening your pull request.
5. For the desktop shell, run `npm start` from `pcvault/`.

The CI workflow runs the same test suite on Windows.

## Pull Request Checklist

- [ ] I ran `npm test` in `pcvault/` and it passes.
- [ ] I did not add hidden network behavior or telemetry.
- [ ] I explained the security impact (or stated that there is none).
- [ ] I updated documentation when behavior changed.
- [ ] I agree to the contribution terms below.

## Contribution Terms

By submitting a contribution (code, documentation, assets, or other material),
you agree that:

1. You have the right to submit the contribution.
2. You keep copyright ownership of your contribution.
3. You license your contribution to the project and its users under the same
   MIT License that covers this repository (inbound = outbound).

No separate copyright assignment or relicensing permission is required.

## Code Style

- Plain JavaScript (ES modules where the existing code uses them); no build step
  for the renderer.
- Follow the surrounding style: two-space indentation, single quotes, semicolons.
- Run `node --check <file>` after editing JavaScript.
- Keep the renderer free of inline styles and inline event handlers; the app ships
  a strict Content Security Policy.
- Accessibility matters: preserve keyboard navigation, focus states, and
  reduced-motion behavior.

## Reporting Bugs and Requesting Features

Use the GitHub issue templates. For security vulnerabilities, follow
[SECURITY.md](SECURITY.md) instead of opening a public issue.
