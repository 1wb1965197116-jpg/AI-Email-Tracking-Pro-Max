# AI Email Tracking Pro Max

Privacy-aware, mobile-friendly Node.js + Express + SQLite email activity dashboard.

## Current capabilities
- Owner-protected dashboard and API using HTTP Basic Auth over HTTPS.
- Dashboard, sent-message list, event timeline, summary metrics and clearly marked demo activity.
- SMTP sending when provider-approved credentials are configured.
- Optional per-message transparent open-signal pixel. An open signal is not proof a human read the email.
- Provider guidance for Gmail, Outlook/Hotmail, Yahoo, iCloud/Apple Mail and custom SMTP.

## Render deployment
The included render.yaml defines a Starter web service and a 1 GB persistent disk mounted at /var/data. Review the Render Blueprint plan and approve resource creation. Render generates the owner password. Set APP_BASE_URL to the deployed URL and configure SMTP secrets in Render Environment. Never commit .env.

## Local setup
1. Install Node.js 20+ and run npm install.
2. Copy .env.example to .env and set ADMIN_PASSWORD to a random secret of at least 20 characters.
3. Set DATABASE_PATH=./data/email-tracking.sqlite locally.
4. Run npm start; open http://localhost:3000 and authenticate as owner.

## Provider limitations
- Gmail: production OAuth 2.0 + Gmail API integration is still required; consumer Gmail has no universal sender-side read receipt.
- Outlook / Hotmail / Microsoft 365: Microsoft OAuth + Graph integration is still required; read receipts depend on recipient client and policy.
- Yahoo: approved OAuth or app-password SMTP availability varies; no universal read receipt.
- iCloud / Apple Mail: app-specific password may support SMTP sending; no universal sender-side read confirmation API.
- Other providers: SMTP settings vary; IMAP sync needs a separate provider-specific connector.

## Tracking truthfulness
Pixel loads may be caused by proxies, privacy features, caching or security scanners, and may be blocked. They are not proof that a person read the email. Confirmed read receipts, pixel loads, clicks and replies must remain separate evidence types. No precise location or device fingerprinting is collected.

## Remaining roadmap
Provider OAuth/PKCE, encrypted per-user tokens, webhooks/polling, per-user isolation, CSRF-protected session auth, inbound reply sync, attachment scanning, notifications, export/deletion and independent security review remain future work. This is a single-owner starter, not a multi-user SaaS.
