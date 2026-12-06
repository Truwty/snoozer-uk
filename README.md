# Snoozer.uk

**Own your corner of the internet.**

Snoozer is a profile and publishing platform. Creators build a public profile, manage its design and content in Studio, publish versioned pages, and manage their account, privacy and Snoozer subscription.

> **Project status:** active development, pre-v1.0. The public application is live. The default branch is the deployed release line; an open pull request or feature branch is not production until it has passed review and been released.

## What Snoozer includes

- Public profile pages with draft editing, immutable publication snapshots, revision history, profile links, sections, typed content blocks, themes, media and custom domains.
- Studio for profile design, templates, widgets, scheduled publishing, discovery settings, analytics and creator newsletters with double opt-in audiences and campaign drafts.
- Account security including verified email, OAuth sign-in/linking, optional authenticator MFA, recovery codes and session management.
- First-party aggregate profile views and link clicks, campaign/source reporting, optional country totals and public views leaderboards. Counts are events, not unique people.
- An achievement programme with public achievement marks and an Owner-managed cosmetic catalogue. The storefront currently reports no cosmetics listed; code existing is not evidence that live checkout is available.
- Snoozer-owned Plus, Pro and Studio subscriptions. Creator seller onboarding, marketplace checkout and Stripe Connect are retired.
- Optional Discord Presence and separate Discord/Yapper community workers.
- Official third-party embeds and bounded public metadata widgets. Provider availability, policy and the visitor experience remain controlled by each provider.

Snoozer does not guarantee that external links or third-party embeds are safe. It does not accept arbitrary profile HTML, CSS or JavaScript.

## Technology and hosting

| Area | Implementation |
| --- | --- |
| Web application | Next.js App Router, React and TypeScript |
| Authentication | Supabase Auth, server-side session validation, OAuth/PKCE and optional TOTP MFA |
| Data | Supabase PostgreSQL, timestamped SQL migrations, RLS and transactional RPCs |
| Media | Private Supabase Storage and server-validated uploads |
| Payments | Stripe Billing for Snoozer-owned subscriptions |
| Quality | ESLint, TypeScript, Vitest, PGlite, disposable Supabase and Playwright |
| Main website | Render Node web service in Frankfurt; Free plan at the last provider check |
| Status page | Separate Render service and repository: Truwty/snoozer-status |
| Community workers | Discord and Yapper worker processes can run alongside the main Node service when their server-side feature flags and credentials are configured |

The main Render service is named **snoozer-uk-production**. Its generated Render hostname still contains the word “staging”; the service name, slug and URL are different identifiers. See [deployment state](docs/deploy-render.md) before changing provider settings.

## Run locally

### Requirements

- Node.js 24, pinned by .node-version.
- npm.
- Docker for the disposable local Supabase stack.
- Git.

### Setup

~~~sh
git clone https://github.com/Truwty/snoozer-uk.git
cd snoozer-uk
npm ci
npx --yes supabase@3.1.0 start
cp .env.example .env.local
npx --yes supabase@3.1.0 status
npm run dev
~~~

Populate the ignored .env.local from the **local** Supabase status output. Use http://localhost:3000 for NEXT_PUBLIC_SITE_URL. Keep service-role keys and provider secrets server-side. Never use production credentials in local tests.

Local Auth emails are available through the disposable Supabase mail catcher. Never run db reset against a hosted project.

## Quality checks

Run the same checks defined by the repository's CI workflow:

~~~sh
npm ci
npm run audit
npm run lint
npm run typecheck
npm test
npm run build
~~~

For browser tests:

~~~sh
npx playwright install chromium
npm run test:e2e
~~~

Provider-backed tests must use disposable local Supabase, the test-only environment flag and test credentials. CI runs isolated browser shards against disposable Supabase instances. A successful aggregate CI result may use the workflow's merged-PR fast path; check the individual jobs before claiming that every test shard ran on a particular commit.

## Documentation

Start with the [documentation index](docs/README.md).

- [Current release and provider state](docs/PROGRESS.md)
- [Feature ledger](docs/feature-ledger.md)
- [Architecture decisions](docs/architecture-decisions.md)
- [Security policy](SECURITY.md), [security audit](docs/security-audit.md) and [threat model](docs/threat-model.md)
- [Render deployment](docs/deploy-render.md) and [Supabase operations](docs/setup-supabase.md)
- [Billing operations](docs/billing-operations.md) and [LIVE subscription safeguards](docs/premium-live-launch.md)

## Security

Report vulnerabilities privately. Do not publish exploit details, credentials, customer data or proof-of-concept attacks against the live service. Read [SECURITY.md](SECURITY.md) first.

## Licence

Snoozer is distributed under the [MIT Licence](LICENSE).
