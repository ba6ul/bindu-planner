# Development guide

[← Project overview](../README.md)

## Local application

Configure the application following [Quick start](../README.md#quick-start), then run:

```sh
php -S localhost:8000 -t public_html server.php
```

The browser application uses vanilla JavaScript without a frontend build step. Install the optional MCP server dependencies before running its checks:

```sh
npm ci --prefix mcp
```

## Verification

Account ownership and schema version 3 are described in the [accounts guide](accounts.md). Personal data helpers require the authenticated request identity; operator CLI commands default to the original account. Existing pre-version-3 SQLite fixtures do not include ownership columns and must be updated before they can exercise the current schema.

Session write endpoints share `life_os_require_csrf()` in `auth.php`. Its optional failure callback preserves an endpoint's existing error response or API exception; returning from that callback still rejects the request with HTTP `403`. It validates the session token with `hash_equals` and does not create a missing token.

The browser Habittify endpoint (`GET /habittify/api.php?route=logs&start=YYYY-MM-DD&end=YYYY-MM-DD`) requires both dates to be real, zero-padded ISO calendar dates and `start <= end`. Missing, malformed, impossible or reversed dates return HTTP `400` with the existing `{ "error": "..." }` shape before querying logs. Valid ranges remain inclusive; a single-day range is allowed. This session-authenticated endpoint is separate from the bearer-token API.

Authentication backend failures return an unauthenticated result and write a `LifeOS authentication failed:` diagnostic to PHP's error log with the exception type, code and source location. Exception messages and traces are omitted because they can contain credentials. Ordinary expired or invalid sessions do not produce this diagnostic.

Settings includes a **Sign out** button that sends `POST /logout.php` with the session's `X-CSRF-Token`. Other methods return `405` with `Allow: POST`; a missing or invalid token returns `403` without ending the session. A valid request destroys the session and expires its cookie, returning `{ "ok": true }` when `Accept: application/json` is sent, or a `303` redirect to `/login.php` otherwise. The logout HTTP tests use a temporary PHP server and disposable sessions without loading application configuration or connecting to MySQL.

Tests never load the repository config.php or production credentials:

```sh
node --test tests/*.test.mjs
composer install
vendor/bin/phpunit
php tests/proxy_test.php
php tests/api_test.php
php tests/obligations_test.php
php tests/activity_log_test.php
php tests/logout_test.php
php tests/credentials_test.php
php tests/habittify_logs_test.php
php tests/habittify_rollback_test.php
php tests/habittify_category_activity_test.php
cd mcp && npm test
```

PHP tests require PDO SQLite and mbstring. They exercise auth, JSON validation, rollback/revisions, goals CRUD, both task sources, habits, finance totals and secret notes. Node tests cover schemas, mocked errors, malformed responses, timeout, credential redaction and a real SDK stdio handshake. Optional API integration is skipped unless LIFEOS_TEST_BASE_URL is set.

For actual MySQL verification, start a disposable localhost MySQL/MariaDB instance on port 3308 with a test-only root account and empty password:

```sh
php tests/mysql_fixture.php 3308
php tests/api_mysql_test.php
# In the temporary app directory printed by the fixture command:
php -S localhost:8000 -t public_html server.php
# From the repository, with LIFEOS_TEST_BASE_URL=http://localhost:8000:
cd mcp && npm test
```

The fixture creates a random lifeos_api_test_* database and an app copy in system temp, synthetic sign-in (`api-fixture` / `fixture-only-password`), and a random token saved only in ignored .secrets/api-test-context.json. MySQL tests run concurrent workers. Integration verifies HTTP CRUD, habits, finance persistence through browser state, stale-write conflict and a real MCP process against local API. Stop test processes afterward and remove the disposable database/app copy. Do not run fixtures against a shared or production instance.

PHP syntax checks (POSIX shell):

```sh
php -l api.php
php -l api_auth.php
for file in lib/*.php; do php -l "$file"; done
```


### PowerShell syntax checks

```powershell
php -l api.php
php -l api_auth.php
Get-ChildItem lib/*.php | ForEach-Object { php -l $_.FullName }
```

### Integration environment on Windows

Set the test URL in the repository shell before running the MCP integration checks:

```powershell
$env:LIFEOS_TEST_BASE_URL = "http://localhost:8000"
npm test --prefix mcp
Remove-Item Env:LIFEOS_TEST_BASE_URL
```

Use the disposable fixture server described above. These checks do not verify production Apache configuration or every supported PHP version.

## Implementation boundaries

### Migrations and operator settings

Run `php migrate.php` before serving an upgrade (in Docker, use
`docker compose exec web php migrate.php`). Requests also apply pending versions
under a database advisory lock for shared-host compatibility; current installs
only read the schema version. Migration history is in `schema_migrations`.
Migrations preserve existing state, IDs and credentials, and seed default habits
only when creating the habits table. Deleting every habit never reseeds it.
Back up the database before deployment; MySQL DDL is not transactionally reversible.

After first setup, remove `username`/`password` from config.php or clear
`LIFEOS_USERNAME`/`LIFEOS_PASSWORD` in Docker. Existing sessions with the old
plaintext fingerprint must sign in again. Credentials are stored in MySQL.

`timezone`, `weather_latitude`, `weather_longitude`, and `weather_location` can
be configured in config.php; the `LIFEOS_TIMEZONE`, `LIFEOS_WEATHER_LATITUDE`,
`LIFEOS_WEATHER_LONGITUDE`, and `LIFEOS_WEATHER_LOCATION` environment variables
override them. The timezone controls server `api_today()` and weather forecasts.
Existing browser calendar views still use Tehran dates.

Run `php tests/migrations_test.php 3308` against an isolated local MySQL server
(set `LIFEOS_TEST_DB_PASSWORD` if required) to verify upgrade preservation and
one-time seeding. It creates and removes only randomly named test databases.

See [ownership.md](ownership.md) for the single-owner design decision and the
prerequisites for per-user OAuth integrations.

### Browser scripts

`assets/html-escape.js` supplies the shared text encoder. Classic scripts load it
before application scripts; ES modules import it. Kanban loads its state,
rendering, editing, drag/drop and card modules in the explicit HTML order, then
initializes in app.js. Finance loads state, UI, import, actions, modals and render
scripts sequentially after storage is ready, then initializes in script.js.
Public action handlers retain their names for existing HTML event handlers.

Authenticated HTML/API responses are not cached. Static assets use private
one-hour caching, or one-year immutable caching with a version query. Always
change the version when changing an asset or its imported modules.

- Keep browser and API representations compatible; preserve existing metadata when updating records.
- Deploy revision-aware state handling and its browser client together.
- Keep real configuration, tokens, fixtures, and private uploads out of Git.
- Use a disposable database for destructive integration checks.

## Focus soundtrack

`public_html/assets/focus-audio.js` owns the Focus playlist and audio lifecycle. Users select built-in tracks in a collapsed checkbox picker; selections play in the order they were chosen, advance on `ended`, and repeat the queue. A single selected track repeats itself. Play/Pause resumes the same track position; Next advances without starting playback when paused. Removing the current track advances during playback; removing all tracks stops it.

Built-in selection order and volume are saved as `soundtrack: {tracks: string[], volume: number}` within the existing `edi_focus_v1` document, preserving timer/history fields. New users keep the original first-track default. Multiple local files can be appended via the file picker. Blob URLs remain session-only and are revoked when the page is unloaded, so file bytes and temporary URLs are never sent to the state API. Failed tracks are skipped once per playback attempt; if every selected track fails, playback pauses with a retry message. Autoplay restrictions require a user Play action.

## Focus history heat map

The Focus page shows past sessions as a GitHub-style heat map, in a panel under the timer. It is read-only: it draws what is already in `edi_focus_v1`, so it adds no storage and no API.

- `public_html/assets/focus-heatmap.js` is pure (no DOM): it turns `history` into the cells of a **yearly** (default, a rolling 53 weeks), **monthly** or **weekly** grid, with per-day minutes, session counts, a per-tag split, intensity levels 0–4 relative to the busiest day on screen, and range totals. Day keys are `YYYY-MM-DD` strings and all date maths runs in UTC on those strings, so the app's fixed Asia/Tehran day boundary (`day()` in `os.js`) decides which cell a session lands in, never the browser's timezone. Weeks start on Sunday, like the Calendar page.
- `public_html/assets/focus-heatmap-view.js` renders it and handles the range switch, previous/next, the tag filter (the grid takes the tag's colour; the weekly bars are split by tag colour), the day detail line and arrow-key navigation (one tab stop; arrows move between days).
- The panel is **minimised by default** and can be expanded with the chevron by its title. Minimised, it is one slim row: sessions and minutes focused today (these used to sit on the timer card), and this month's focus time at the far end (`glance()` in `focus-heatmap.js`). Those numbers cover all tags and ignore the range and tag filter of the full view, and the grid is not drawn while minimised. The choice is a per-device preference in `localStorage` (`edi_focus_heat_collapsed`: `'0'` expanded, `'1'` minimised, unset means minimised), not part of the synced `edi_focus_v1` document.
- Tests: `tests/focus-heatmap.test.mjs`. Styling: a neutral block at the end of `os.css`, restyled for the scrapbook theme at the end of `scrapbook-focus.css`. Classes use the `fh-` prefix because the Overview dashboard already owns `.heat-*`.

### Session records

Each finished focus session is appended to `history` as `{day, minutes, at?, tag?}`:

- `day` is the `YYYY-MM-DD` the session ended on.
- `at` is the epoch-millisecond time it **ended** (the timer's deadline, so it is correct even if the tab was closed at that moment). The session began about `minutes` earlier. It exists so the Calendar page can show sessions on a timeline; nothing reads it yet. Records saved before it was added have no `at` and still count towards their `day`.
- `tag` is the focus tag id, when one was selected.

Stopping a Pomodoro with ✕ / reset after a minute or more asks whether to save it: the record's `minutes` is then the whole minutes done, and it does not count towards the sessions before a long break. How many that is comes from `sessions` on the focus document (1 to 12, 4 by default; Timer settings → Sessions before a long break); `sessionsDone()` in `timer.mjs` works out how many tomatoes under the clock are filled. `autoBreak: true` on the focus document (Timer settings → Start breaks automatically, off by default) starts the break as soon as a session ends, unless the app was closed at the time.

## Focus mode

While a timer is running (any interval) on the Focus tab, everything except the clock steps aside so nothing competes for attention: the sidebar and mobile header, the page heading, the mode buttons, tags and status line, the soundtrack card, the Timer settings button, and the history heat map. What stays is one wide clock tile over the animated scene: the time the interval ends, the clock and the picked tag (or "Focus" / the break's name) in the middle, with pause on one side and reset (✕) on the other. The session tomatoes come back with the rest of the page. `drawClockStroke()` draws the progress stroke that runs round the inside of the tile, in and out of focus mode. Music keeps playing; only its controls are tucked away.

`syncFocusMode()` in `os.js` drives it from the timer state (`data.deadline`) and the current tab, and is called on every render and route change, so it follows pause, completion, the keyboard shortcut, another tab or device, and navigating away. It sets `html[data-focus-mode]` through `fading` (the extras fade out, 300 ms), `on` (they are removed, the sidebar's reserved space is released, and `focusFlip()` morphs the clock tile and its two buttons into the wide tile) and `returning` (they fade back in, 450 ms). The CSS is the "Focus mode" block at the end of `os.css`, with the scrapbook look at the end of `scrapbook-focus.css`. `prefers-reduced-motion` skips the fades and the slide. Pausing (or `timer.toggle`), resetting, or the "Show everything" pill leaves the mode; the sidebar's own keyboard navigation shortcuts still work.

## The pet

A cat or dog sits on the timer card, and on the wide tile while a timer runs.

- `public_html/assets/pet-state.js` is pure (no DOM): defaults, treats, streaks and which pose comes next. `pet-art.js` draws the poses as SVG, `pet.js` handles clicks, the menu and the settings, and `pet.css` styles it.
- Click or stroke the pet to pet it. The drawing marks its head, back, tail and belly with `data-spot`, and each answers differently. The menu that opens gives a treat, starts a game of fetch, asks for a trick, or opens its settings (cat or dog, its name, what it calls you, coat, something to wear, Gentle pet). While a focus session runs it sleeps on a rug in the lower third of the screen, and a tap only makes it stir.
- Fetch: drag the toy and let go, or tap it. Escape or 12 seconds without a throw ends it. After about 5 throws (`THROWS`) or a minute of petting the pet gets sleepy for 3 minutes, and its menu offers **Start focus** instead.
- Each pet gets a trait (which makes some poses more likely and changes a line it says) and a favourite spot, drawn once in `petDefaults()`. The spot stays secret until it is found.
- **Soft stakes.** Stopping a session early marks its record `stopped: true`: the minutes count, but it earns no treat, and the pet looks puzzled and curls up again.
- Energy (`energy()`) follows the days with a finished session among the last three: sleepy, normal or playful. It changes poses and how long it plays. Gentle pet keeps it normal.
- Friendship is one bar filled by focus minutes. It starts 20% full, `LEVELS` are the minutes for each level and `TRICKS` the level that teaches each trick. `credit()` adds what is new in the history and remembers how much it has counted, so deleting history takes nothing back.
- Sounds (`pet-sound.js`, files and licences in `assets/sfx/`): a purr or happy panting that lasts as long as the petting, and a small mew or bark for the favourite spot, a high five and a treat. Never during a focus session or in a hidden tab, and **Sounds** in its settings turns them off. New sound files must be credited in Settings → About.
- After 5 minutes or more away it tells you one small thing it did, or brings a find (`FINDS`, kept in its settings) if a session was finished since the last time. Never write a line about having been missed. The last visit is per device (`bindu_pet_visit`).
- It celebrates a finished session once somebody is looking at the page. One in four brings 2 extra treats; the interface never mentions this.
- It takes another pose when a focus session starts or stops, on page load, and when you come back after 5 minutes or more away. The last pose is kept in `localStorage` (`bindu_pet_pose`), so it is per device.
- It starts with 3 treats, and each finished focus session of 10 minutes or more logged after it arrived earns one.
- A week (Sunday to Saturday) with 4 focus days (`WEEK_GOAL`) counts towards things to wear: 1 week for the bell, 3 for the bow, 8 for the crown (`WEAR`). The weeks need not be in a row. What the earlier streak rule unlocked is kept in `owned`. **Nothing is ever lost**: the pet does not get ill or die, and a missed day or week takes nothing back.
- Saved per account in `edi_pet_v1`. It is not in the activity log.
- Tests: `tests/pet-state.test.mjs`. To add a pose, add it to `POSES` and to `DRAW` (`run` and `wave` are only for games and tricks); keep it resting on y = 81.

## Activity log

Every save of a tracked document (`StateStore::compareAndSwap()` and `StateStore::mutate()`) adds a row to `activity_log` in the same transaction, with the document as it was before the change (deflated, base64). Rapid saves from one browser to one document within 90 seconds merge into one row that keeps the earliest version. Theme keys and attachments are not tracked. Notes, Notepad, Growth, Calendar and Settings are log-only (`activity_log_only()`): their entries name what changed but cannot be rewound, and only the newest entry per document keeps an old copy, so bursts of saves still merge into one summary. Habittify's own tables are logged per entity by `lib/habit_activity.php`: `habit:<id>` (the habit, with its check-ins when deleted), `habit:<id>:<date>` (one day's check-in) and `habitcat:<id>` (a category and its habits); rewinding one puts back only that entity. Rows older than 60 days, and beyond 3,000 per account, are pruned. The browser sends `X-Client-Id` (a random per-browser id) so its edits group together; the device label comes from the User-Agent, and bearer-token writes show as "API / MCP".

`GET /activity.php` lists entries newest first (`before`, `section`) and, on the first page, scoreboard totals. `POST /activity.php {entry, expectedRevision}` with the session CSRF token restores that entry's document; the restore is logged too, so it can be undone. The Activity page (`public_html/activity/`) works out levels, streaks and stickers from these totals.

