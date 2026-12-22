# Devlog

Screenshots of changes as they land, newest first. Images are named `YYYY-MM-DD-what.png`.
This folder is left out of the Docker image (see `.dockerignore`), so it never ships to the server.

## 2026-12-22 · Focus

![The Focus clock with its progress bar nearly full](2026-12-22-focus-progress-bar.png)

- The clock tile shows how far into the interval you are: a slim bar along the bottom, green for focus and lilac for breaks.
- While a timer runs, the browser tab title shows the time left ("24:31 · Focus").
- Days are counted in the server's configured timezone (`LIFEOS_TIMEZONE`) instead of always Asia/Tehran, so a session finished just after midnight lands on the right day.
- Adding a missed session (and any other "add") works when the app is opened over plain http on a LAN or Tailscale address.
