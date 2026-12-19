# KairoOS Security & Privacy Architecture

## Credential & Key Management
- Passwords are hashed using `bcrypt` (12 rounds).
- Access tokens are short-lived HS256 JWTs; refresh tokens are rotated on every refresh and stored server-side only as SHA-256 digests (`user_sessions.refresh_token_hash`).
- User-supplied AI provider API keys are encrypted at rest with Fernet (`cryptography.fernet`) using `KAIROOS_VAULT_MASTER_KEY`.
- Plaintext API keys are **never** returned by any API endpoint after saving (only `key_masked`) and **never** sent to web JavaScript or Android clients.
- Provider error strings redact any in-memory credential before logging or returning sanitized error messages.

## SSRF & Outbound Request Protection
- Custom AI provider URLs and browser capture URLs are validated with `validate_outbound_url()`:
  - Non-HTTP(S) schemes are blocked; HTTPS is enforced in production.
  - Loopback (`localhost`, `127.0.0.1`, `::1`), RFC1918 private networks (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`), link-local / cloud metadata (`169.254.0.0/16`), and embedded URL credentials are blocked.
  - Outbound HTTP clients disable automatic redirects (`follow_redirects=False`) and enforce request timeouts.

## Data Isolation & Untrusted Inputs
- Every workspace resource query filters by `workspace_id == ctx.workspace.id`, verified against `WorkspaceMember`.
- Browser captures and uploaded files are treated as untrusted external data (`trust_level: untrusted_external_web`) and cannot elevate agent permissions.
- Android Kairo Browser private mode disables saving history or sending captures to cloud storage.
