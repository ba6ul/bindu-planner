# 006 — Animate dialogs opening (Kanban, Goals, Habittify)

- **Status**: DONE
- **Commit**: 2279e59
- **Severity**: LOW (missed opportunity)
- **Category**: Missed opportunities
- **Estimated scope**: 3 files, ~20 lines added

## Problem

Every `<dialog>` in these apps appears instantly, with an instant backdrop. Dialogs are occasional UI (not
keyboard-rapid), which is where a short entrance earns its place: it shows the dialog came from the page rather than
teleporting in. Selectors:

- Kanban (`public_html/kanban/assets/styles/style.css`): `.card-modal`, `.board-modal`, `.col-modal` (rule at lines 649-660) and `.move-card-modal` (line 978). The card editor is also `.trello-card` (line 1225).
- Goals (`public_html/goals/assets/styles/style.css:365`): `.wizard-modal`, `.detail-modal`.
- Habittify (`public_html/habittify/static/style.css`, minified line 4): `.edit-dialog`.

None of them currently animates on open (`grep -nE 'dialog|modal' ... | grep animation` finds nothing).

## Target

Enter only (no exit animation; closing stays instant). Modals are centered so `transform-origin` stays the default center.
Never scale from 0: start at `0.96`. 200ms with a strong ease-out. Wrapped so reduced-motion users get no movement
(Habittify has no global reduced-motion rule, so each block carries its own):

```css
:root { --ease-out: cubic-bezier(0.23, 1, 0.32, 1); }   /* only if the file's :root doesn't define --ease-out */

@keyframes dialog-in { from { opacity: 0; transform: scale(0.96); } to { opacity: 1; transform: none; } }
@keyframes dialog-backdrop-in { from { opacity: 0; } to { opacity: 1; } }

@media (prefers-reduced-motion: no-preference) {
  <DIALOG-SELECTORS>[open] { animation: dialog-in 200ms var(--ease-out); }
  <DIALOG-SELECTORS>[open]::backdrop { animation: dialog-backdrop-in 200ms var(--ease-out); }
}
```

`<DIALOG-SELECTORS>` per file:

| File | Selector list |
| --- | --- |
| kanban | `.card-modal, .board-modal, .col-modal, .move-card-modal` (comma separated; repeat `[open]` / `[open]::backdrop` on each) |
| goals | `.wizard-modal, .detail-modal` |
| habittify | `.edit-dialog` |

Write the full expanded selector list; CSS needs `[open]` on each item, e.g.
`.card-modal[open], .board-modal[open], .col-modal[open], .move-card-modal[open] { ... }`.

## Repo conventions to follow

- Each app has its own standalone stylesheet and its own `:root` (kanban line 5, goals line 4, habittify line 2). Add `--ease-out` to the existing `:root` block rather than a second `:root` if the file already has one.
- Place the new CSS right after the existing dialog rules: kanban after line 667, goals after line 378, habittify appended at the end of `static/style.css` (the file is minified; append new lines at the end rather than editing line 4).
- The `@keyframes` names `dialog-in` / `dialog-backdrop-in` must be unique per file; they are.

## Steps

1. Kanban: add the token to `:root` (line 5 block), then the keyframes and media block with the kanban selector list after the `::backdrop` rule.
2. Goals: same, with the goals selector list.
3. Habittify: add `--ease-out` to the existing `:root{...}` (line 2) by appending `;--ease-out:cubic-bezier(0.23, 1, 0.32, 1)` before its closing brace, and append the keyframes + media block at the end of the file.

## Boundaries

- Do NOT add exit animations or `@starting-style`.
- Do NOT change dialog sizing, `margin`, `position`, backdrop colors, or the existing `backdrop-filter`.
- Do NOT touch `settings/`, `growth/`, or `finance/` dialogs.
- If a selector doesn't exist where stated, STOP and report.

## Verification

- **Feel check**: open Kanban → click a card, "+ board", "move card"; Goals → new goal wizard, a goal's detail; Habittify → new habit, edit habit.
  - Each dialog fades in while growing from 96% to 100%, around its center, in about a fifth of a second. The dimmed backdrop fades in with it.
  - Nothing feels slow; open/close repeatedly 10 times quickly: no flicker.
  - DevTools Animations panel at 10%: confirm the dialog does not start from scale 0.
  - With `prefers-reduced-motion: reduce` emulated: dialogs appear instantly.
  - Dialogs with scrolling content (`.card-modal`, `.detail-modal`) still scroll normally.
- **Done when**: all seven dialogs animate in as described and close instantly.
