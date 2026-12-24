# Devlog

Screenshots of changes as they land, newest first. Images are named `YYYY-MM-DD-what.png`.
This folder is left out of the Docker image (see `.dockerignore`), so it never ships to the server.

## 2026-12-23 · The pet

![The Focus page with the cat running after a ball of yarn](2026-12-23-pet.png)

- The cat on the timer card is now a pet: click it to pet it, then give it a treat, play, or change it.
- Cat or dog, five coats, a name, and things to wear.
- Seven poses (sitting, loaf, curled up asleep, lying down, on its back, stretching, peeking over the edge). It has moved when you come back after a while, and naps while you focus.
- Stroke it: head, back, tail and belly each get their own answer, and every pet has a secret favourite spot. Its eyes follow the pointer.
- Play fetch by throwing a toy along the card.
- It has a personality, calls you by the name you choose, shows you what it did or found while you were away, and celebrates when you finish a session.
- Friendship is one bar filled by focus minutes, and teaches it tricks: a spin, a high five, a roll.
- Soft stakes: a session stopped early earns no treat, and the pet is sleepy after three days without focus. **Gentle pet** in its settings turns the energy part off.
- It purrs (or pants, for a dog) while you pet it. **Sounds** in its settings turns that off, and Settings → About credits the recordings.
- It sleeps on a rug below the clock while you focus. After a few throws or a minute of petting it gets sleepy and offers **Start focus**.
- Focus sessions of 10 minutes or more earn treats. Weeks with 4 focus days unlock a bell, a bow and a crown, which are never taken away. It cannot get ill or die.

## 2026-12-23 · Focus

![The running Focus timer: end time, clock and tag between the pause and reset buttons](2026-12-23-focus-running-tile.png)

- While a timer runs, the tile holds everything: the end time above the clock, the tag below it, pause on the left and reset (✕) on the right.
- Progress is a rounded stroke round the inside of the tile instead of a flat bar along the bottom.
- Stopping a session early asks whether to save the minutes done or discard them.
- Tomatoes under the clock replace "Session 1 of 4": filled is done, outline is still to do. Timer settings has **Sessions before a long break** (1 to 12).
- New background (`assets/focus-scene.css`): dusty colours, misty hills, a cabin with its lamp on. It still follows the time of day.
- A cat sits on the timer card, and on the wide tile while a timer runs.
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
