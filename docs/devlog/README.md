# Devlog

Screenshots of changes as they land, newest first. Images are named `YYYY-MM-DD-what.png`.
This folder is left out of the Docker image (see `.dockerignore`), so it never ships to the server.

## 2026-12-23 · Focus

![The running Focus timer: end time, clock and tag between the pause and reset buttons](2026-12-23-focus-running-tile.png)

- While a timer runs, the tile holds everything: the end time above the clock, the tag below it, pause on the left and reset (✕) on the right.
- Progress is a rounded stroke round the inside of the tile instead of a flat bar along the bottom.
- Stopping a session early asks whether to save the minutes done or discard them.
- Tomatoes under the clock replace "Session 1 of 4": filled is done, outline is still to do. Timer settings has **Sessions before a long break** (1 to 12).
- New background (`assets/focus-scene.css`): dusty colours, misty hills, a cabin with its lamp on. It still follows the time of day.
- Focus page: timer on the left, music alone on the right with its track list always open. Timer settings moved to a round button next to reset.
- The focus history card unfolds and folds smoothly, and so do the sections that open and close on Overview, Growth, Finance, Todo and Habittify (`assets/fold.css`).
- Nothing on the Focus page moves when you click: Timer settings open over the page, and messages keep their space.
- Focus page layout: one gap between all cards, and both columns end on the same line.
- The Focus page asks its questions in the app's own style (`assets/ask.js`) instead of the browser's box, and its heading is just "Focus".
- The add-a-tag pop-up is no longer hidden behind the history panel, and opens upwards when there is no room below.
- Timer settings has **Start breaks automatically** (off by default).
- Starting the timer morphs the clock and its buttons into the wide tile, and back.
- Settings → Preferences has a **Time format** choice, 12-hour (the default) or 24-hour, used wherever a time is shown.

## 2026-12-22 · Focus

![The Focus clock with its progress bar nearly full](2026-12-22-focus-progress-bar.png)

- The clock tile shows how far into the interval you are: a slim bar along the bottom, green for focus and lilac for breaks.
- While a timer runs, the browser tab title shows the time left ("24:31 · Focus").
- Days are counted in the server's configured timezone (`LIFEOS_TIMEZONE`) instead of always Asia/Tehran, so a session finished just after midnight lands on the right day.
- Adding a missed session (and any other "add") works when the app is opened over plain http on a LAN or VPN address.
