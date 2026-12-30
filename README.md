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
- Gmail OAuth/Gmail API inbox connection and recent message previews are implemented when configured.
- Microsoft OAuth/Graph inbox connection and recent message previews are implemented when configured.
- Yahoo and iCloud are currently SMTP-only where supported by the account/provider settings.
- Unified inbox shows up to 20 recent inbox messages per connected account. Incoming reply sync, provider webhooks, bounce/complaint events, push notifications and provider-confirmed read receipts are not yet implemented.
- Connection status appears in the unified inbox; the old provider cards are informational.
- OAuth requires provider app registrations and account consent. Refresh tokens are encrypted using a key derived from ADMIN_PASSWORD; changing it requires reconnecting accounts. The free plan uses ephemeral SQLite, so a restart or redeploy can erase connections and other data. Use durable storage before relying on it. OAuth mail-send and calendar permissions are requested for future use; sending remains through configured Resend or SMTP and calendar sync is not implemented.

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

## Unified inbox setup

Google Cloud: enable Gmail API and Google Calendar API, configure OAuth consent and test users, and create a Web application OAuth client with redirect URI `https://ai-email-tracking-pro-max.onrender.com/auth/google/callback`. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in Render. Requested scopes: `openid`, `email`, `https://www.googleapis.com/auth/gmail.readonly`, `https://www.googleapis.com/auth/gmail.send`, `https://www.googleapis.com/auth/calendar.readonly`. Google may require verification or a security assessment for restricted scopes, and testing-mode grants may expire.

Microsoft Entra: register an app supporting personal and organizational accounts, add Web redirect URI `https://ai-email-tracking-pro-max.onrender.com/auth/microsoft/callback`, add delegated Microsoft Graph permissions `User.Read`, `Mail.Read`, `Mail.Send`, `Calendars.Read`, and create a client secret. Set `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`, and optionally `MICROSOFT_TENANT` (defaults to `common`) in Render. Requested scopes: `openid email offline_access User.Read Mail.Read Mail.Send Calendars.Read`. Organizational administrators may need to consent.

After configuration open Unified inbox and connect each account. Never place secrets in source control. The secure OAuth cookie requires HTTPS.
