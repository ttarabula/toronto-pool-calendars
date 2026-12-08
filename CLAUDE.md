# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this repo does

Generates a static site of subscribable ICS calendars — one per (Toronto aquatic centre × drop-in swim course) — from the city's open data, and publishes it via GitHub Pages. Users subscribe in Apple/Google/Outlook Calendar using `webcal://` or a Google `cid=` link; the city's schedule updates flow through automatically because calendar apps repoll the URL.

## Running

```
python3 build_calendars.py --output-dir public
```

Python 3.9+ standard library only (uses `zoneinfo`). Everything under `public/` except `CNAME`, `style.css`, `schedule.js` and `icon.svg` (favicon + header mark) is generated (new checked-in files there also need a `.gitignore` exception): `index.html`, `pools/<id>/index.html` per-pool pages, `pools/<id>/<slug>.ics` feeds, `pools/<id>/all.ics` combined feeds, `pools.json`, `sitemap.xml`, `robots.txt`. Local preview: `python3 -m http.server --directory public` then `http://localhost:8000`.

There's no test suite — verify changes by running the build and inspecting the output (counts on stderr, generated files, the local preview). The build is the only check.

At the end of every run, `sanity_check()` calls `sys.exit(1)` if the output shape looks structurally broken: fewer than 40 pools, fewer than 150 calendars, or more than 10 pools that fell back to `Location <id>` placeholder names (a sign the facilities join broke). A build that fails with "Sanity check failed" is hitting this guardrail intentionally — thresholds are tuned to catch structural collapse (renamed columns, broken join, empty CSV) while still absorbing seasonal lows. The annual low is Labour Day, when Toronto's outdoor pools close en masse (in 2026 that dropped the fleet from 184 → 58 pools overnight), so floors have to sit well under indoor-only counts.

### Templates

`templates/index.html` and `templates/pool.html` are checked in. Placeholders use HTML-comment syntax — e.g. `<!-- {{pools_html}} -->` — so they don't collide with CSS `{}` or template engines. `build_calendars.py`'s `_render()` does plain string substitution; if you add a placeholder, make sure the exact string matches. The index page lists all pools as collapsed `<details>` blocks (SSR'd so crawlers see the content in HTML), each with today's sessions and its calendar links; per-pool pages are standalone landing pages for SEO and shareable deep-links, with a 7-day schedule.

Schedules are baked in at build time, but builds land at unpredictable times and pages are served all day, so `public/schedule.js` trims them in the browser against the current Toronto time: drops past days, dims finished sessions, relabels Today/Tomorrow, honours `data-days` (the index ships 3 days and shows 1), and fills each collapsed index row's now/next status line (the SSR fallback is the program count). The index's "Sort by distance" button uses browser geolocation against each pool's `data-lat`/`data-lng`; location never leaves the browser.

## Deployment

`.github/workflows/build.yml` runs twice daily (~6am and ~6pm Toronto — GitHub routinely starts scheduled runs 8–20h late or drops them, so the second cron is redundancy), on push to `main`, and on manual dispatch. `deploy-pages` intermittently fails with "No artifacts named github-pages" right after a successful upload; the workflow waits 30s and retries the deploy once. It executes `build_calendars.py`, uploads `public/` as the Pages artifact, and deploys via `actions/deploy-pages` — no `gh-pages` branch, no commit spam. One-time: **Settings → Pages → Source: GitHub Actions**.

## Data pipeline

Two Toronto Open Data CSVs, joined on Location ID:

- **drop-in.csv** (`DROP_IN_CSV_URL`): session-level rows across all programs city-wide. Columns of note: `Location ID`, `Course Title`, `First Date`, `Start Hour`/`Start Minute`, `End Hour`/`End Min` (note the asymmetric name — comes from upstream, don't "fix" it), `_id` (stable session identifier).
- **parks-and-recreation-facilities-4326.csv** (`FACILITIES_CSV_URL`): supplies `ASSET_NAME` (location name), `ADDRESS`, the canonical Toronto.ca `URL`, and a `geometry` cell (GeoJSON `Point`/`MultiPoint`) that `_parse_coords()` turns into `[lat, lng]` for the map links. Values arrive UPPERCASE; `prettify()` title-cases them with a `Mc` fix for Toronto's many `McConnell`/`McCormick`-style names. Several fields can arrive as the literal string `"None"` (URL, address) — treated as empty.

The join key column is named differently in each CSV: `Location ID` (with a space) in drop-in.csv, `LOCATIONID` (no space) in the facilities CSV. The facilities dict is keyed on `LOCATIONID`.

Map links: if coords are present they point at exact lat/lng (`?query=<lat>,<lng>`); otherwise they fall back to a text search of `"<pool name>, <address>, Toronto"`.

Filters, in order: swim-related course title (`title.lower()` contains any of `swim`, `aqua`, `water`, `pool`, `dive`); date is today or later; drop exact-duplicate slots (upstream lists some sessions twice under different `Section`s, e.g. "Swim - Drop-In" and "Reserve a Spot - …"; the lowest `_id` wins); group by `(location_id, course_title)`. This keyword-based filter intentionally replaces the old single-pool `Course Title == "Lane Swim"` exact match — variants like "Lane Swim: Older Adult" are now their own calendars rather than being excluded.

Not every location in drop-in.csv is present in the facilities CSV (a handful drop through on any given day). The script falls back to `Location <id>` with no address when the join fails — don't hard-require facility data.

## ICS details

- Events are timezone-aware (`TZID=America/Toronto`) and the ICS file embeds a full `VTIMEZONE` with DST rules so importers don't resolve the zone themselves.
- Event UIDs are deterministic: `uuid5(UID_NAMESPACE, row["_id"])`. Same underlying session → same UID → calendar clients update in place rather than duplicating on re-subscribe. The combined `all.ics` feed (only for pools with 2+ courses) salts with `"all:"` so its UIDs don't collide with the per-course feeds; per-course UIDs must stay unsalted or existing subscribers get duplicates.
- `escape_ics` expects **real `\n` newlines** in its input and emits the ICS `\n` escape. Don't pre-escape newlines before passing through — that was a bug during initial development (double-escape produced literal `\\n` in the output).

## Subscription URL forms (for the index page)

- Apple/iOS/Outlook: `webcal://host/path.ics` — swap the `https` scheme for `webcal` on the absolute URL.
- Google Calendar: `https://calendar.google.com/calendar/r?cid=<url-encoded https ICS URL>`.
- Plain download: the `https://` URL served by Pages.

## Attribution

The Open Government Licence – Toronto requires attribution. It's embedded in each ICS event's `DESCRIPTION` and in the site footer; keep it in both if you refactor.
