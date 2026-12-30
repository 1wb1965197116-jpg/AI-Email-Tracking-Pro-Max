# AI Email Tracking Pro Max

Mobile-friendly, owner-controlled email workspace built with Node.js, Express and SQLite. The application is deployed on Render. The free plan has ephemeral local storage: SQLite data can be lost on restart or redeploy. Scheduled jobs run only while the service is awake.

## Current application modules

### Email sending and activity
- Owner-protected dashboard and API.
- SMTP sending with configurable host, port, secure mode, username, password and sender.
- Compose, schedule and searchable sent-message history.
- Optional open-signal pixel and random-token link redirect tracking.
- CSV activity export and clearly labeled demo records.
- Tracking signals are unconfirmed technical events: privacy proxies, caches, previews and security scanners can trigger them; pixels may be blocked. They are not proof that a human read an email.
- Manual reply event recording is available in the V2 API; it is not inbound mailbox synchronization.

### AI writing assistant
- OpenAI Responses API integration using a server-side API key.
- Draft new messages, follow-ups, shorter versions, professional/friendly rewrites and context summaries.
- Drafts require owner review before sending.

### Contacts and CRM foundation
- Contact book with name, email, company and notes fields.
- Recipient autocomplete and reusable templates.
- Per-contact notes API in V2.

### AI command center
- Natural-language-like search over messages, contacts and open tasks already stored in this application.
- Commands for unanswered/no-reply searches use locally recorded sent messages and manually recorded reply events.
- It cannot search a Gmail, Outlook or other external inbox until a mailbox provider connection and synchronization are implemented.

### Tasks and reminders
- Create, prioritize, due-date and complete tasks.
- Tasks are linked to the workspace and included in reporting. Tasks with a due date can be downloaded as an .ics calendar event for manual import; this is not calendar sync.

### Follow-up automation foundation
- Owner-configurable first and second follow-up delays.
- Rules can be enabled or disabled.
- Automatic sending is intentionally disabled. Current rules are stored configuration and do not yet run a full reply-aware sending sequence.
- Incoming reply synchronization and stop-on-reply logic require mailbox integration.

### Reporting and audit
- Message status, event and task summaries.
- Owner action audit log for command-center searches, task changes, notes and follow-up configuration.
- CSV export for email activity.

### Security and privacy foundation
- HTTP Basic Auth owner gate with a minimum 20-character admin password.
- Helmet security headers and API rate limiting.
- SMTP and OpenAI secrets are read from server environment variables.
- No covert geolocation or device fingerprinting.
- This is not yet a security-audited, multi-user SaaS platform. Two-factor authentication, per-device sessions, encrypted OAuth token storage, CSRF/session hardening, backups, retention workflows, attachment scanning and role-based access remain production-hardening work.

## Provider connection status

- Generic SMTP sending is implemented.
- Gmail OAuth/Gmail API inbox access is not connected.
- Microsoft OAuth/Graph inbox access is not connected.
- Yahoo and iCloud are currently SMTP-only where supported by the account/provider settings.
- Unified inbox, incoming reply sync, provider webhooks, bounce/complaint events, push notifications and provider-confirmed read receipts are not yet implemented.
- Provider connection cards are informational; they do not mean an account is connected.
- OAuth integrations require provider app registrations, redirect URLs, secrets, scopes, account consent, token encryption and synchronization workers.

## Local setup

1. Install Node.js 20 or newer.
2. Run `npm install`.
3. Copy `.env.example` to `.env`.
4. Set `ADMIN_PASSWORD` to a random secret of at least 20 characters.
5. For local use, set `DATABASE_PATH=./data/email-tracking.sqlite`.
6. Add SMTP values to send email and `OPENAI_API_KEY` for AI drafts.
7. Run `npm start` and open `http://localhost:3000`.

## Environment variables

- `ADMIN_USER`, `ADMIN_PASSWORD`: owner login.
- `DATABASE_PATH`: SQLite database path.
- `APP_BASE_URL`: public HTTPS URL used in tracking links and pixels.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`: SMTP settings.
- `OPENAI_API_KEY`, `OPENAI_MODEL`: AI drafting.

## Render deployment notes

The existing `render.yaml` blueprint describes a starter plan with a disk, but the existing service runs on the free plan. Do not apply the blueprint without reviewing possible charges. Free-tier local SQLite is not durable. Configure secrets only in Render Environment, not GitHub. Set `APP_BASE_URL` to the final HTTPS service URL. The previously encountered Render workspace resource cap must be resolved before creating services.

## Validation status

The GitHub source files have been updated, but a dependency install, automated test suite, live SMTP test, OAuth test and production security review have not been run in this build session. Treat this as an expanded development build until those checks are completed.
