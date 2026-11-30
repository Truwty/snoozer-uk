# Historical campaign and coarse traffic reporting

**Reviewed:** 30 November 2026. New profile analytics collection now records aggregate profile views and link clicks only. The current browser client no longer reads campaign query parameters or referrer information, and the event writer no longer creates source, device or campaign rows.

The original campaign schema and reports remain in the repository for historical compatibility. Existing campaign definitions and aggregate traffic rows are not visitor identifiers; they remain subject to the profile's existing retention and deletion rules. They are not extended by new events and should not be presented as current live attribution.

No analytics cookie, browser storage, persistent visitor ID, IP address, raw referrer or full user-agent is used for the current automatic view/click counters. Approximate country reporting is separate and requires an explicit opt-in.
