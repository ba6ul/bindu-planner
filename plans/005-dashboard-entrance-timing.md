# 005 — Tighten the dashboard entrance animation

- **Status**: DONE
- **Commit**: 2279e59
- **Severity**: LOW
- **Category**: Easing & duration
- **Estimated scope**: 1 file, 3 lines

## Problem

The home dashboard's charts and insight rows enter with `animation: dashRise .5s both` and
`dashFade .55s both`: no easing (so the default `ease`) and 500-550ms, over the 300ms budget for UI entrances.
This is the first screen opened most sessions, so it is seen constantly.

```css
/* public_html/assets/dashboard.css:145-146 — current */
.rise{animation:dashRise .5s both}
.fade{animation:dashFade .55s both}
```
`dashRise` is `from{opacity:0;transform:translateY(10px)}` (line 147). The insight rows add a 60ms stagger
via inline `animation-delay:${i * 60}ms` (`public_html/assets/dashboard.js:526`); that stagger is fine and stays.

## Target

```css
.rise{animation:dashRise 300ms var(--ease-out) both}
.fade{animation:dashFade 300ms var(--ease-out) both}
```

and add this token once at the very top of `public_html/assets/dashboard.css` (line 1), unless `--ease-out` is already defined there:

```css
:root{--ease-out:cubic-bezier(0.23, 1, 0.32, 1)}
```

## Repo conventions to follow

- Reduced motion already neutralises `.rise` / `.fade` at `dashboard.css:315-317`. No change needed.
- `dashboard.css` is minified-style (one rule per line); keep that.

## Steps

1. Add the `:root{...}` line at the top of `public_html/assets/dashboard.css` (check first with `grep -n -- '--ease-out' public_html/assets/dashboard.css public_html/assets/base.css`).
2. Replace the two rules on lines 145-146 as shown.

## Boundaries

- Do NOT change `@keyframes dashRise`/`dashFade`, the 60ms stagger, or the ring/bar transitions (`transition: width 800ms ...`).
- If lines don't match, STOP and report.

## Verification

- **Feel check**: reload `/` and open the dashboard. The charts and insight rows should settle quickly with a soft deceleration, not drift in. Throttle CPU 4x in DevTools and confirm nothing feels laggy. At 10% playback speed, insight rows start 60ms apart and ease out (fast start, slow end).
- **Done when**: both rules use 300ms and `var(--ease-out)`.
