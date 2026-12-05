# Interactive profile widgets

**Reviewed:** 4 December 2026

Studio supports twelve creator-managed profile widgets. Their settings are part of the revisioned profile draft and become public only when the matching revision is published. All twelve widgets remain available on Free, Plus, Pro and Studio; this feature does not change subscription entitlements or Checkout.

## Configure widgets

Open Studio → Widgets. Enable the widgets you want, add content and adjust the widget-specific presentation settings. Use the existing widget tabs for the original eight modules and the Widget Library for the four expanded modules. The Widget Canvas controls internal order, five layout presets, spacing, width and alignment. The Page Builder still treats all widgets as one movable Widgets section.

- **FAQ:** up to ten question-and-answer pairs. Visitors can expand questions using native disclosure controls; compact and accordion presentations are available.
- **Testimonials:** up to six creator-curated quotes, author names and optional roles. Stacked and horizontal carousel presentations are available. Only publish feedback you have permission to use.
- **Poll:** two to six choices, optional closing time, open/closed state and configurable result visibility. List and grid option layouts are available. Changing the question or options starts a new poll identifier, leaving earlier votes attached to the previous poll.
- **Guestbook:** visitor messages are held for owner moderation. Owners can configure submission availability and the approved-entry limit, and choose list or compact presentation. The Guestbook remains hidden at the public click-to-enter cover; it renders after entry when the published layout contains the Widgets section.
- **Tabbed Content:** up to five content tabs, each with a title and text. A tab can include one optional HTTP/HTTPS link and button label. Tabs support arrow-key, Home and End navigation.
- **Creator Updates:** up to eight manually ordered updates with a title and description, optional HTTP/HTTPS link and button label. One update can be pinned. The public page shows up to three updates initially and provides an expand control for the remainder.
- **Availability:** a self-reported Available, Limited availability or Unavailable state, a short message, optional next-availability date and compact or detailed presentation. It is not calendar sync, booking confirmation or a verified service guarantee.
- **Profile Reactions:** five fixed reactions (❤️ 🔥 👏 ✨ 👀). A visitor can choose one, change it or remove it. Counts are aggregate; Snoozer does not publish a list of reacting visitors.

- **Events & Schedule:** up to eight creator-managed events with dates, display timezone, optional location and HTTP/HTTPS event link. It is not ticketing, booking or calendar sync.
- **Project Progress:** up to four creator-managed progress indicators with current and target values, optional unit and bar, ring-style or numeric presentation. Values are not independently audited.
- **Milestone Timeline:** up to twelve milestones with dates, descriptions and completed, in-progress or upcoming states. Vertical and horizontal layouts are available.
- **Team & Credits:** up to six collaborators with names, roles and optional HTTP/HTTPS profile links. Grid, list and compact layouts are available.

All content is plain text. External destinations must use HTTP or HTTPS. Profile owners cannot insert HTML, scripts or CSS through widgets.

## Widget Canvas

The Canvas provides five presets: Stacked, Split, Grid, Editorial and Compact. All twelve widgets can be reordered by drag-and-drop or accessible Up/Down controls. Each widget has Full, Half or Third width and Left, Centre or Right alignment. Spacing is Compact, Balanced or Spacious. Multi-column layouts collapse on narrow screens.

## Published profile layout
## Fixed-viewport desktop composition

At desktop widths, the published profile is a fixed-height canvas rather than a vertically expanding page. Up to six visible content items occupy the six fixed positions around the identity/music panel shown in the creator's reference layout. When more than six items are published, the canvas switches to a denser four-column arrangement and calculates enough equal-height rows to keep all cards within the same viewport. The page itself does not gain a vertical scrollbar; long widget content can still scroll inside its own card so interactive controls remain reachable. Tablet and phone layouts retain their responsive page flow.


On desktop, the published profile uses a spacious, twelve-column floating composition. The identity panel sits near the centre when standalone widgets are present; widget cards use their saved Full, Half or Third widths and saved page order. The composition keeps open space between its surfaces so the creator's selected page background remains visible. On tablet the grid narrows, and on mobile the profile returns to a single-column reading order.

The profile identity contains the avatar, username, Discord presence, unlocked badges, bio and the existing profile music player. Music remains driven by the same saved audio links and playback controls. The public canvas is a presentation change: it does not create a second layout store or change draft, publish, revision or entitlement rules.

## Saving and publishing

Widget edits use the normal Studio draft save path, revision checking, autosave, undo/redo and publication snapshots. Editing a draft does not change the public page until it is published. When an existing v1 or v2 configuration is read, the shared schema presents it as v3 with the four new widgets disabled by default, without changing FAQ entries, testimonial content, Guestbook settings, poll identifiers, poll options or historical votes. The database migration does not rewrite historical draft or publication JSON; stored revisions remain unchanged until their owner next saves and publishes an update.

The widgets section remains one movable item in Page Builder. Its internal ordering is saved in the widget configuration, so old page layouts remain valid.

## Visitor limits and privacy

Guestbook submissions and poll votes use random, profile-scoped browser tokens. Profile Reactions use a separate profile-scoped token. Snoozer stores a SHA-256 hash of each token, never the raw token. Reaction records contain the profile reference, token hash, selected preset reaction (or null after withdrawal) and timestamps. They do not contain the visitor's name, account identity or IP address. The token supports a per-browser abuse limit; it is not proof of a unique person. Clearing browser storage or using another browser can permit another interaction.

Reaction counts do not expose visitor identities. Disabling the Reactions widget hides it and blocks new reaction requests; existing anonymous counts are retained if the owner re-enables the widget. A withdrawn reaction stops counting, while its hashed token record remains to enforce the change-rate limit. Records are removed when the associated profile is deleted.

The public reaction and poll endpoints return aggregate data with no-store caching. Reactions can be changed or withdrawn, but changes are rate-limited. No WebSocket or real-time stream is used; the current counts refresh after the visitor's interaction and when the widget is loaded.

Guestbook messages are pending by default. Only approved messages are returned publicly. Owners can approve, reject or delete entries. Rejected messages older than 30 days are removed opportunistically when a new Guestbook submission arrives; approved and pending messages remain until removed by the owner or the profile/account is deleted. Visitors can report an approved Guestbook message through its report link where rendered; signed-in reports enter the restricted Owner moderation queue. The account inbox receives a generic notice when a new message arrives. If the separate account-notification email dispatcher is configured and enabled, the creator may also receive a generic email notice. Neither notice contains the visitor's message, reporter details or moderation notes.

## Important limitations

Polls are for informal engagement, not elections, competitions requiring verified identity or other high-stakes decisions. The one-vote rule applies to a random browser token, not to a person. Reactions are equally browser-scoped and must not be described as unique-person counts. Testimonials are creator-curated and are not independently verified by Snoozer.
