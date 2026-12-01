# Snoozer Studio 2.0 — Preservation matrix and regression checklist

**Audit date:** 30 November 2026  
**Applies to:** all Studio 2.0 implementation phases  
**Baseline:** main at 2ac4b7dddbe8ebcb1bc9bc1fee6332233b40b467  
**Working branch:** feature/snoozer-studio-2.0-phase0

This matrix defines the minimum behaviour that the redesign must preserve. It is deliberately written in product terms and implementation terms. A page is not accepted merely because it looks similar; its underlying action, ownership boundary, state transitions and data contract must still work.

## A. Profile identity and selection

| Capability | Protected behaviour | Required regression |
|---|---|---|
| Claim profile | Claim availability and existing claim transaction | Claim valid and invalid username; quota and conflict paths |
| Username | Canonical rules, reserved names, cooldown and verified change flow | Valid change, invalid input, already-used name, cooldown |
| Profile selector | Switch only among profiles owned by the current account | Cross-account selection denied; query context updated |
| Context persistence | Keep selected profile through navigation and command search | Navigate every Studio group and return to same profile |
| UID | Stable numeric profile reference | Display-only; must not be editable |
| Aliases | Current alias quotas, redirects and retirement rules | Create, list, remove and verify routing |
| Custom domains | DNS challenge, verification state, expiry and safe routing | Pending, valid, invalid and removed states |
| Profile deletion | Existing confirmation and server-side deletion/cleanup | Wrong profile/revision rejected; deletion status and queue preserved |

## B. Profile content and page structure

| Capability | Protected behaviour | Required regression |
|---|---|---|
| Display name | 60-character bounded display value and shared public rendering | Save, reload, preview and publish |
| Biography | 280-character bounded plain text | Special characters, line breaks and mobile wrap |
| Social links | Provider catalogue and category/search behaviour | Add supported providers, search, filter and reorder |
| Custom URLs | HTTP/HTTPS validation and safe-link policy | Reject unsafe scheme and malformed URL |
| Custom icons | Existing private, processed asset references | Upload, choose, remove and publish |
| Link visibility | Hidden links remain draft-owned but are omitted publicly | Hide, publish and restore |
| Link limit | Database-backed plan quota; never only a disabled button | At limit, over limit after downgrade, save and publish |
| Legacy sections | Maximum six; Text, Callout, Quote, Countdown and Project | Add, edit, hide, lock, reorder, publish and restore |
| Typed blocks | Maximum 32; validated block type and bounded schema | Add, duplicate, edit, hide, lock, reorder and delete |
| Unified page layout | Sections, Links and widgets retain current cross-category order | Reorder each type and mixed order |
| Hidden content | Hidden content not sent to public render | Ensure preview and public snapshot behave correctly |
| Locked content | Locked fields and remove/reorder constraints remain | Cannot edit/remove until unlocked |
| Preview | Same ProfileCard renderer as published page | Compare preview and public output for same revision |

## C. Appearance and design

| Capability | Protected behaviour | Required regression |
|---|---|---|
| Themes | Existing built-in theme set and profile palettes | Theme change survives save/publish/restore |
| Layout | Centred, Editorial and Portfolio | Wide and narrow preview |
| Density | Compact, Balanced and Airy | Preview and published rendering |
| Corners | Square, Soft and Round | Preview and published rendering |
| Typography | System, Sans, Serif and Mono options as accepted by schema | Font is valid and bounded |
| Colours | Approved named accents and validated custom hex colours | Invalid token rejected; contrast checked |
| Background image | One private selected image reference | Upload, processing, save, publish and clear |
| Background video | Silent looping accepted formats; mutually exclusive with image | Upload and clear; cannot select both |
| Background adjustments | Validated zoom, position, brightness, contrast, saturation, overlay, blur and fit | Boundaries and persisted values |
| Avatar | Upload/replacement/fallback and deletion flow | Avatar state in draft/publication |
| Avatar frame | Only registered styles and bounded tokens | Tier check, preview, reduced motion |
| Effects | Existing effect catalogue and plan access | Invalid/unentitled effect rejected server-side |
| Entrance animations | Supported targets, durations, delays, easing and reduced-motion behaviour | Content remains visible without animation |
| Link presentation | URL-bound design key, not list position | Reorder links without moving styling to another URL |
| Custom cursor | Existing private media reference | Does not leak across profiles or into portable code |
| Saved themes | Existing account ownership and tier limits | Create/apply/duplicate/export/import/delete |
| Appearance codes | Versioned transfer with backward compatibility | Import old v1 and current v2; exclude private media IDs |
| Template application | Applies appearance without replacing profile content or media | Preserve links, widgets, blocks, sections, SEO and publication |
| Community templates | Existing moderation, report and approval state | No unreviewed template becomes public |

## D. Media and Image Host

| Capability | Protected behaviour | Required regression |
|---|---|---|
| Private media storage | Private buckets and server-issued references | No direct public bucket or cross-owner access |
| Upload validation | Server validates type, size, signature and ownership | Reject malformed or oversized file |
| Background/image library | Existing item ownership, processing and folder rules | Upload, processing, list and select |
| Audio library | Existing track metadata and private media | Add track to profile and retain cover art |
| Video | Silent supported formats and quota controls | Upload, select, publish and clear |
| User-created badges | Feature intentionally retired; user-created badge records and artwork are removed by the staged migration | No custom badge editor or artwork endpoint; no user-created badge appears publicly |
| Folder management | Existing folder ownership and movement rules | Create, rename, move and remove |
| Image Host add-on | One-time payment verification and account entitlement | Pending, active, cancelled, failed and unavailable |
| Text pastes | Maximum 25 pastes and 16 KB each | Create, update, delete and safe public read |
| Storage quota | Current plan quota and usage source | Quota reflects backend values, not optimistic client totals |

## E. Widgets and external integrations

| Capability | Protected behaviour | Required regression |
|---|---|---|
| FAQ | Up to ten validated question/answer pairs | Save and render disclosure |
| Testimonials | Up to six creator-supplied quotes | Save order and public visibility |
| Poll | Two to six options, unique poll identity on changed question/options, close rules | Vote, close and changed poll isolation |
| Guestbook | Existing public renderer is gated by the click-to-enter experience and the profile Widgets layout item; owner moderation remains separate | Verify hidden before entry, rendered only when the Widgets layout item is present, and owner-approved messages remain moderated |
| YouTube | Existing validated official embed path | Valid and invalid URLs |
| Twitch | Existing validated official embed path | Valid and invalid URLs |
| Spotify | Official embed only; playback controlled by Spotify | Song/album/playlist/artist/show/episode URLs |
| Discord identity | Separate login connection from Presence connection | Link and unlink identity without conflating presence |
| Discord Presence | Optional, consent-controlled public fields | Connected, saved, paused, disconnected and worker-unavailable states |
| Provider availability | Never imply live readiness based only on saved settings | Backend/worker state reflected accurately |

## F. Publishing, history and revision lifecycle

| Capability | Protected behaviour | Required regression |
|---|---|---|
| Autosave | Existing valid-edit debounce (one second) | Confirm server response; no false Saved state |
| Manual save | Server-side revision check and profile ownership | Save current revision and reject stale revision |
| Undo/redo | Local edit stack, current draft only | Undo/redo across field and layout changes |
| Failed save | Preserve typed edits and show recovery | Simulate network/server failure |
| Conflict | Do not overwrite; preserve local edits | Concurrent revision update and reload recovery |
| Before unload | Warn while unsaved edits exist | Navigate away with pending edits |
| Publish | Immutable snapshot and atomic live revision update | Public profile reads published snapshot |
| Unpublish | Current live profile goes offline through existing action | Confirm, public read and draft retained |
| History | Owner-scoped recent snapshots and protected live/scheduled ones | List, preview and pagination/empty state |
| Restore | Restore into draft only; never auto-publish | Preview old snapshot, restore, then separately publish |
| Schedule | Frozen snapshot, one active schedule, explicit UTC | Create, replace, cancel, due, blocked and downgrade |
| Scheduler readiness | Server-side pg_cron or explicit unavailable state | Simulated unavailable scheduler; no fake success |
| Publication quotas | Current entitlement and account-wide controls | Multiple profiles and entitlement changes |

## G. Analytics, discovery and growth

| Capability | Protected behaviour | Required regression |
|---|---|---|
| Profile views | Aggregate event count, not unique people | Valid view and excluded owner/bot/privacy signal |
| Link clicks | Must match current published position and URL | Published URL increments; stale/forged URL does not |
| Source/device | Fixed coarse categories only | No raw referrer or full user agent stored |
| Country reporting | Separate opt-in and minimum cohort threshold | Off by default, threshold enforced |
| Retention | Plan-dependent retention and purge behaviour | Free/Plus/Pro/Studio boundary tests |
| CSV export | Authenticated, owner-scoped, no-store attachment | Unauthorized, wrong owner and valid export |
| Campaigns | UUID attribution with bounded metadata | Valid/invalid campaign UUID; no free-form UTM store |
| Discover | Directory opt-in, category, up to five tags, recommendations | Disabled by default and public only when eligible |
| Referral | Verified account counts and stated reporting window | No invented rewards, names or unique-person claims |
| Official awards | Historical award rows and catalogue retained privately for controlled migration | No legacy public payload or legacy management RPC access; verify no history loss |
| Leaderboard | Current automatic participation/exclusion rules | All-time/monthly ranking, zero views and exclusions |

Analytics must continue to describe event counts. Do not add visitor fingerprints, persistent visitor IDs, cross-profile tracking or unique-human estimates to improve the dashboard appearance.

## H. Account, security, billing and privacy

| Capability | Protected behaviour | Required regression |
|---|---|---|
| Email and password | Existing Supabase Auth flows | Change/reset and reauthentication paths |
| Google | Identity linking and safe unlink condition | Do not remove last sign-in method |
| Discord | Identity linking and safe unlink condition | Sign-in identity separate from Presence |
| Yapper | Existing linked identity and unlink restrictions | Yapper-only account cannot unlink only method |
| MFA | Verified TOTP factor and AAL2 gates | Setup, verify, disable, recovery |
| Recovery codes | Hashed, single-use, regenerated securely | Single-use and invalid/replayed code |
| Sessions | Current session identification and revoke other sessions | Revoke only selected non-current session |
| Language | Current locale selection and labels | Preference persists across sessions |
| Marketing | Account opt-in and timestamp | Save preference and unavailable email state |
| Gifts | Existing gift status and redemption state | Ready, held, redeemed, revoked, expired |
| Privacy export | Existing declared scope and archive process | Never label limited snapshot a complete statutory export |
| Account deletion | Existing reviewed request and fulfilment process | Do not replace with unsafe immediate deletion |
| Plans | get_my_plan and database-backed capabilities/quotas | UI, Server Action and database enforcement |
| LIVE billing | Existing products, prices, checkout, webhooks and portal | No config/prices/webhook or gating changes |
| Staff diagnostics | Owner/staff authorization | Ordinary creator cannot access staff tools |

## I. Navigation and shell

The redesigned navigation must:
- expose all ordinary creator features in a predictable category;
- keep profile-specific and account-wide configuration distinct;
- preserve old URLs or redirects until all callers have moved;
- retain the selected profile context through sidebar links and command-palette results;
- retain Ctrl+K, Escape, focus return and keyboard navigation;
- remain operable with a collapsed sidebar and on mobile;
- keep the Help Centre and public-profile shortcut;
- exclude staff-only routes and environment-only tools from normal creator navigation;
- accurately label paused, unavailable or conditional features;
- never make an action appear successful merely because the user clicked a control.

## J. Responsive and accessibility regression set

At minimum test 320, 360, 390, 430, 768, 1024, 1366, 1440, 1920 and 2560 CSS pixels.

Every route family must be checked for:
- no horizontal page overflow;
- all buttons, dropdowns and controls remain reachable;
- focus indication and keyboard operation;
- mobile menu focus/escape behaviour;
- dialog size, internal scrolling and focus management;
- preview size that remains usable;
- no sticky toolbar obscuring content;
- proper labels and live status feedback;
- chart alternatives and table access;
- reduced-motion support;
- content wrapping for long usernames, URLs, labels and filenames.

## K. Migration-history drift register (read-only baseline)

The 200 repository SQL files and 200 production migration records do not match by version/name. Do not replay or rewrite them. These affected groups were observed:

| Migration name | Repository version(s) | Production version(s) |
|---|---|---|
| owner_extended_account_archive | 20261122200000 | 20261122203206, 20261122203209 |
| owner_privacy_preflight | 20261122201000 | 20261122202436 |
| owner_notice_queue_health | 20261122202000 | 20261122202438 |
| private_media_export | 20261122210000 | 20261122210315 |
| live_billing_export | 20261122213000 | 20261122211157 |
| owner_privacy_fulfilment_evidence | 20261122214000 | 20261122213115 |
| owner_provider_preflight_privacy_inventory | 20261122220600 | 20261122220952 |
| owner_safe_privacy_erasure | 20261122222400 | 20261122224213 |
| owner_privacy_completion_integrity | 20261122234000 | 20261122232426 |
| spotify_readonly_connections | 20261123002500 | 20261123003717 |
| remove_spotify_oauth | 20261123013000 | 20261123013657 |
| discord_presence | 20261123025000 | 20261123024924 |
| interactive_profile_widgets | 20261123030000 | 20261123094933 |
| profile_page_layout | 20261123040000 | 20261123215130 |
| public_badge_visibility_and_owner_collection | 20261125114500 | Not listed |
| profile_template_style | 20261125120000 | Not listed |
| discord_bot_reliability_and_cooldowns | 20261128101500 | Not listed |
| discord_bot_poll_results_and_member_summary_fix | 20261128091500 | 20261128091702 |
| automatic_profile_analytics_leaderboard | 20261130074852, 20261130074904 | 20261130074852 |
| profile_leaderboard_exclusions_and_zero_view_rows | 20261130081900 | 20261130083206 |
| discord_bot_ticket_preflight | Not listed | 20261128112832 |
| database_performance_and_integrity_fixes | Not listed | 20261130043222 |
| presence_subscriptions_readonly_stable | Not listed | 20261130043502 |

The two automatic_profile_analytics_leaderboard files have identical contents and identical Git blob SHA. Production lists only the 20261130074852 version. This is a repository-history anomaly to reconcile separately, not an instruction to delete or apply anything during Studio 2.0.

## L. Acceptance rule

A feature is considered preserved only when:
1. its user-visible workflow exists in the redesigned interface;
2. its existing server-side handler/data contract is still connected;
3. its security, ownership and entitlement restrictions still hold;
4. its tests have been updated or extended to exercise the new entry point;
5. it works at the supported responsive sizes; and
6. any provider-dependent behaviour has been verified at the correct evidence level.

A screenshot, passing static source assertion or locally mocked provider response alone is not hosted acceptance.
