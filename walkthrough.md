# Security Summary & Production Verification Walkthrough

## Security Summary

1. **Encrypted FreeLLMAPI Dual-Key Storage & Zero Secret Leakage**
   - FreeLLMAPI Key 1 and Key 2 are encrypted at rest inside `admin_settings` (`ai_config`) using AES-256-GCM (`server/freellmapi.ts`) keyed from `AI_ENCRYPTION_KEY` / `SESSION_SECRET` (or a persisted `0600` random key at `data/.enc_key`).
   - API responses and Admin Control Center endpoints (`GET /api/admin/overview`, `GET /api/admin/ai-status`, `PUT /api/admin/ai-config`, `POST /api/admin/ai-test`) return only `key1Masked` / `key2Masked`, boolean configuration flags, and sanitized statuses. Raw API keys are never transmitted to the client or persisted in `localStorage`.
   - `sanitizeSecretText()` strips Bearer headers and matching key substrings from upstream error messages before saving status or writing logs.

2. **Safe Failover & Bounded Retries**
   - `executeFreeLlmChat()` attempts enabled valid slots sequentially (`Key 1` -> `Key 2`) with a strict 18-second `AbortController` timeout per call and zero unbounded loops.
   - `401`/`403` authentication failures mark the slot `invalid` so subsequent production requests skip the broken key until an administrator replaces or re-tests it.

3. **Session & Authentication Hardening**
   - Creator sessions carry a numeric `tokenVersion` (`users.token_version`) verified by `requireCreator`. Calling `POST /api/auth/logout` or `PATCH /api/auth/password` or completing a password reset atomically increments `token_version`, revoking prior JWTs server-side.
   - Email verification (`email_verify`) and password reset (`password_reset`) tokens are stored only as SHA-256 digests in `auth_tokens` with strict expiration and single-use `used_at` invalidation.
   - `SESSION_SECRET` falls back to a persisted `0600` secret file (`data/.session_secret`) instead of a hardcoded static fallback string.

4. **Rate Limiting, Security Headers & Input/Billing Integrity**
   - Sliding-window rate limiters guard `/api/auth/*`, `/api/admin/login`, `/api/admin/bootstrap`, and `/api/ai/*`.
   - Express sets `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: SAMEORIGIN`, and `Permissions-Policy`.
   - Public demo accounts (`demo@kordia.app`), `?autostart=1`, sandbox payment verification flags (`sandboxOutcome`), and fabricated revenue figures have been removed; `/api/billing/checkout` returns `503` when `UDDOKTAPAY_API_KEY` is unconfigured, and `/api/billing/verify` always validates directly against UddoktaPay.

## PoC Verification

- **Unit Tests (`npx --yes tsx --test src/utils/*.test.ts`)**: Verified AES-256-GCM round-trip + wrong-key rejection, key masking, error secret redaction, Base URL scheme validation, 401 primary-to-backup key failover without retry loops, rate-limit exhaustion termination, SHA-256 auth token hashing, and sliding-window rate limiting alongside existing finance utility tests.
- **TypeScript & Lint (`compile_applet` + `lint_applet`)**: Verified clean client production bundle and server compilation.
- **Live Browser Inspection (`playwright-cli` against `http://localhost:3000`)**:
  - Public landing page verified with zero demo login CTAs, zero fabricated preview revenue numbers, and no `"Super Admin Control Center"` footer link.
  - Creator registration -> onboarding -> clean empty state -> brand & deal creation -> Deal Workspace / Analytics / Integrations / Settings security panels tested end-to-end with zero console or 5xx errors.
  - `/control-center` admin login gate verified intact via direct route navigation.
