# Owner notification email delivery

**Reviewed:** 6 December 2026. The private account-notification inbox remains the durable user-facing record; email is a separately configured delivery channel. Transactional Owner messages are sent through the Resend HTTPS API from `no-reply@snoozer.uk`, with replies directed to `support@snoozer.uk`. The `security@snoozer.uk` inbox is reserved for security reports and is not an automated sender.

The outbox migration `20261122082150_owner_notification_delivery.sql` queues new account notices when they are inserted, including generic achievement award, restoration and revocation notices (older notices are not automatically remailed). Achievement notice bodies never contain award reasons or private moderation details. Delivery uses claim leases, a five-attempt limit and exponential retry backoff. Provider requests use a stable Resend idempotency key per outbox job so a retry of the same logical notice does not normally create a duplicate API send. In-app notices remain available when email delivery is unconfigured.

## Required server-only Render settings

- `RESEND_API_KEY`: domain-restricted, send-only Resend key for the verified `snoozer.uk` domain. Keep it server-side; never use `NEXT_PUBLIC_` and never commit it.
- `OWNER_EMAIL_DISPATCH_TOKEN`: independent, randomly generated secret of at least 32 characters. It authenticates the internal dispatch endpoint and is not the Resend API key.

The verified sending identity is `Snoozer <no-reply@snoozer.uk>`; `support@snoozer.uk` is the Reply-To address. `security@snoozer.uk` is reserved for security correspondence. Do not create additional Snoozer inboxes or use `support@` as an automated sender.

The route `POST /api/internal/owner-notices/dispatch` returns 404 without the bearer token. Do not copy the dispatch token into GitHub issues, logs or client code. An Owner with AAL2 can send a test to their own confirmed account email or manually process a small batch from `/owner/system`.

## Resend readiness

The application uses the Resend HTTPS API on port 443; it does not depend on outbound SMTP ports from Render. The readiness check fails closed when `RESEND_API_KEY` is absent. A successful API response means Resend accepted the message, not that the receiving mailbox displayed it. Check the Resend email record and delivery events for final status.

The key is restricted to email sending for the Snoozer domain. It must not be a full-access API key. Never expose the key in browser code, logs or test output.

## Supabase Auth is separate

Supabase Auth verification, magic-link and password-reset messages do **not** use this application mailer. They use the SMTP configuration under Supabase Dashboard → Authentication → SMTP Settings (or the Supabase Management API `/v1/projects/{ref}/config/auth`). Keep email confirmations enabled.

For Resend SMTP use:
- SMTP host: `smtp.resend.com`
- Port: `465` (SSL) or `587` (STARTTLS)
- Username: `resend`
- Password: the Resend API key
- Sender email: `no-reply@snoozer.uk`
- Sender name: `Snoozer`

The current repository/Render connectors do not expose Supabase Auth SMTP write access. Do not claim that password-reset and confirmation emails are restored until the SMTP settings are confirmed in Supabase and a real controlled test arrives. Never disable email confirmations to work around SMTP problems.

## Scheduled delivery

The scheduled workflow is `.github/workflows/owner-notice-dispatch.yml`. It calls the fixed Render service hostname `https://snoozer-uk-staging.onrender.com/api/internal/owner-notices/dispatch` directly; the service hostname still carries the historical staging slug even though it serves the production branch. The bearer token must not follow redirects.

The workflow remains disabled until both GitHub Actions settings are deliberately configured:
1. Repository secret `OWNER_EMAIL_DISPATCH_TOKEN` must exactly match the server-only Render value.
2. Repository variable `OWNER_EMAIL_SCHEDULE_ENABLED=true`.

Only enable after a controlled test email reaches the expected inbox. The job checks the API result and failure count and opens/closes a GitHub issue for actionable failures. It does not log recipient addresses or credentials. Scheduled GitHub Actions runs may be delayed; this is not a hard real-time delivery SLA. Avoid overlapping cron workers because the queue already uses leases.

The optional queue-health RPC `service_owner_notice_queue_health()` returns aggregate counts without addresses or message content. The protected health endpoint and its GitHub Actions gate remain independent of email sender readiness. Keep that health gate disabled until the protected route is deployed and verified.

## Verification

1. Verify `snoozer.uk` is verified in Resend and both sending and receiving are enabled.
2. Send a controlled test from `no-reply@snoozer.uk` and check the Resend record for final delivery status.
3. Create a test account notice in a controlled account, dispatch it with Owner MFA, and verify the outbox state and destination inbox.
4. Simulate a provider rejection or timeout in tests; verify that the job remains retryable and the stable idempotency key is reused.
5. Confirm unauthenticated requests to the dispatcher return 404 and ordinary users cannot call service-role claim/finalize functions.
6. Separately configure and test Supabase Auth SMTP: signup confirmation, resend confirmation, password reset and email change. Keep email confirmation enabled.
7. Keep newsletter bulk sending disabled until its separate provider, sender, webhook and database switch are explicitly verified.

Do not send sensitive moderation reasons or audit notes by email. Only generic titles and bodies are delivered.

## Transactional versus bulk email

The Resend API transport is for one-to-one transactional messages: Owner notices, external appeal verification, purchase/service notices and creator newsletter double-opt-in confirmations. Creator bulk campaigns use a separate Zoho Campaigns integration and remain disabled by default. The application must never use the support or security inbox for creator bulk sends.
