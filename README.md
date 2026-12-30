# AI Email Tracking Pro Max

Owner-only, mobile-friendly email workspace built with Node.js, Express and SQLite. This repository is the source code; Render is intentionally not connected/deployed yet.

## Included in this build
- Password-protected owner dashboard and API using HTTP Basic Auth.
- Dashboard summary for sent messages, open signals, tracked link activity and scheduled messages.
- Compose and send through an owner-configured SMTP service.
- Optional transparent open-signal pixel and random-token tracked links.
- Scheduled sending queue for future-dated messages (requires SMTP to be configured and the service running).
- Searchable sent-message history and CSV activity export.
- Contact book with add/delete and recipient autocomplete.
- Reusable email templates with one-tap loading into the composer.
- AI email drafting actions (new email, follow-up, shorten, professional, friendly and summarize) using a server-side OpenAI API key.
- Demo activity clearly labeled as sample data.
- Responsive layout designed for mobile and desktop.
- Persistent SQLite storage when DATABASE_PATH points to a persistent disk.

## Important limitations
- This is an expanded single-owner foundation, not a multi-user SaaS product.
- SMTP sending is implemented; the selected provider dropdown is a label and does not itself connect an account.
- Gmail OAuth/Gmail API, Microsoft OAuth/Graph, Yahoo OAuth, iCloud mailbox sync, inbound reply synchronization, and provider-confirmed read-receipt integration are not implemented in this build. Those require provider app registrations, secrets, scopes, account consent and additional integration work.
- A tracking pixel request is only an open signal. It may be caused by a proxy, cache, preview or automated scanner, and it may be blocked. It cannot prove a person read an email.
- Link tracking records a redirect request; security scanners may follow links automatically.
- No precise recipient geolocation, covert device fingerprinting or hidden monitoring is collected.
- AI drafts must be reviewed by the owner before sending.

## Local setup
1. Install Node.js 20 or newer.
2. Run `npm install`.
3. Copy `.env.example` to `.env`.
4. Set `ADMIN_PASSWORD` to a random secret of at least 20 characters.
5. Set `DATABASE_PATH=./data/email-tracking.sqlite` for local use.
6. Run `npm start` and open `http://localhost:3000`.

## Environment variables
- `ADMIN_USER` and `ADMIN_PASSWORD`: dashboard login.
- `DATABASE_PATH`: SQLite database path.
- `APP_BASE_URL`: public app URL used in tracking links and pixels.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`: SMTP sender settings.
- `OPENAI_API_KEY` and optional `OPENAI_MODEL`: AI drafting.

## Render later
The `render.yaml` blueprint is still present. Before deploying, review the plan, persistent disk and expected charges in Render. Set secrets only in Render Environment, never in GitHub. `APP_BASE_URL` must be set to the final HTTPS service URL for tracking to work. The previous workspace capacity limit must be resolved before service creation.

## Security and production roadmap
Before broader use: add provider OAuth/PKCE and encrypted token storage, per-user isolation, session-based auth with CSRF protection, inbound reply sync, delivery/bounce webhooks, notification preferences, attachment scanning, audit log, data retention/deletion controls, automated tests, backup/restore and an independent security review.