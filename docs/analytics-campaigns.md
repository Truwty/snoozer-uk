# Campaign attribution and coarse traffic reporting

**Reviewed:** 30 November 2026. Profile analytics automatically group published-profile views and link clicks by a small set of traffic categories and approved creator campaigns. There is no analytics consent banner or persistent browser identifier.

## Source and device categories

The client reduces the page referrer to one fixed category: direct, search, social, video, developer, email or other. A small allowlist recognises known source names and referrer hosts. Raw referrer URLs, host/path/query strings and arbitrary UTM values are not sent or stored.

The server reduces the request user-agent to mobile, tablet, desktop or unknown. It does not store the full user-agent string. These broad categories are approximate and should not be used to identify an individual visitor.

## Creator campaign attribution

A creator can create and manage campaigns in Studio → Analytics → Campaigns. A share link may include the campaign UUID as its `utm_campaign` value. The client accepts only a syntactically valid generated UUID; the database attributes it only when it belongs to that profile and is active. Arbitrary campaign names, raw query text, `utm_medium`, `utm_content` and `utm_term` are discarded. Unknown, inactive or another creator's campaign codes are grouped into No campaign.

## Privacy and retention

These records are aggregate profile/day/source/device/campaign totals. The system does not use analytics cookies, local storage, browser IDs, fingerprinting, cross-profile visitor IDs or raw IP addresses for these reports. Views and clicks remain event totals, not unique people. Do Not Track, Global Privacy Control, known crawler, owner-view, origin, publication and replay filters continue to apply.

Campaign and traffic aggregates follow the selected profile's analytics retention and are removed when its profile is deleted. Approximate country reporting remains a separate opt-in and stores only a two-letter country code supplied by the hosting edge.
