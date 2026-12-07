# Animation plans — LifeOS

Stamped at commit `2279e59`. Produced by the `improve-animations` skill (Emil Kowalski). Each plan is self-contained.

| # | Title | Severity | Status |
| --- | --- | --- | --- |
| 001 | Remove the full-viewport blur filter from the Goals aurora | MEDIUM | DONE |
| 002 | Replace `transition: all` with named properties | MEDIUM | DONE |
| 003 | Respect reduced-motion in the dashboard score count-up | MEDIUM | DONE |
| 004 | Gate hover movement behind `(hover: hover) and (pointer: fine)` | LOW | DONE |
| 005 | Tighten the dashboard entrance animation | LOW | DONE |
| 006 | Animate dialogs opening (Kanban, Goals, Habittify) | LOW (opportunity) | DONE |
| 007 | Add press feedback to Kanban and Habittify buttons | LOW (opportunity) | DONE |

## Recommended order

001 → 002 → 003 → 005 → 004 → 006 → 007

## Dependencies

- 007 must run after 002 (both edit the same kanban `transition:` lines).
- 006 and 007 may both add `--ease-out` to the same `:root`; whichever runs second must check it isn't already defined.
- 001, 003, 004, 005 are independent.

## Deliberately not planned

- **Finance motion**: `finance/assets/styles/style.css:169-174` switches off all animation/transitions on purpose (performance). About 10 keyframes there are dead code. Left alone pending a decision.
- **Progress bars `width` → `scaleX`**: bars are 4–8px tall and scaling distorts their rounded ends; not worth it.
- **Repo-wide easing-token sweep**: existing curves (`.22,1,.36,1`, `.16,1,.3,1`) are already strong ease-outs. No visible change. New plans define `--ease-out` locally.
- **Reduced-motion consolidation**: the per-app rules already behave the same.
