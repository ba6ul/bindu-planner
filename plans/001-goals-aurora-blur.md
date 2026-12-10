# 001 — Remove the full-viewport blur filter from the Goals aurora background

- **Status**: DONE
- **Commit**: 2279e59
- **Severity**: MEDIUM
- **Category**: Performance
- **Estimated scope**: 2 files, ~10 lines

## Problem

The Goals page draws three drifting blobs inside a fixed container that is 140% of the viewport
(`inset: -20%`) and blurs the whole container with `filter: blur(70px)`. The blobs animate
`transform` forever (32s / 38s / 44s). A `filter` on a parent whose children change every frame
makes the browser re-run the blur over the entire oversized area every frame. The blobs are already
`radial-gradient(circle, color, transparent 65%)` so they are soft without the filter.
Finance and Kanban already hide their aurora (`display: none`) for exactly this reason; Goals is the only
page that still shows it.

```css
/* public_html/goals/assets/styles/style.css:81 — current */
.aurora { position: fixed; inset: -20%; z-index: 0; pointer-events: none; filter: blur(70px); }
```

`public_html/assets/base.css:108-115` contains an identical copy of these rules plus the three
`drift-*` keyframes. It is dead code: no page that loads `base.css` (dashboard, growth, settings,
calendar) contains an element with class `aurora`.

## Target

```css
/* public_html/goals/assets/styles/style.css:81 — target */
.aurora { position: fixed; inset: -20%; z-index: 0; pointer-events: none; }
```

Nothing else in the `.aurora` rules (lines 82-88) changes. Durations, easing, and keyframes stay as they are.
Remove only the `filter: blur(70px);` declaration.

If the blobs look too hard-edged after the change (see Feel check), change `transparent 65%` to
`transparent 72%` in the three `radial-gradient(...)` declarations on lines 83-85 and re-check. Do not
re-introduce `filter`.

## Repo conventions to follow

- Reduced motion is already handled in this file: `goals/assets/styles/style.css:656` collapses animations. No change needed.
- Exemplar: `finance/assets/styles/style.css:158-175` shows the decision to drop this effect entirely.

## Steps

1. In `public_html/goals/assets/styles/style.css` line 81, delete ` filter: blur(70px);` from the `.aurora` rule.
2. Dead-code cleanup: confirm nothing uses `.aurora` in the pages that load `base.css`:
   `grep -rln 'aurora' public_html --include=*.html --include=*.js` must list only
   `goals/index.html`, `finance/index.html`, `kanban/index.html`. If it lists anything else, skip this step.
3. If step 2 passed, delete lines 108-115 of `public_html/assets/base.css` (the `.aurora` rules, the three
   `.aurora span:nth-child(n)` rules, and the `@keyframes drift-one/two/three`). Keep the blank lines tidy.

## Boundaries

- Do NOT touch `finance/` or `kanban/` stylesheets.
- Do NOT change blob sizes, positions, colors, durations, or add `will-change`.
- Do NOT add new dependencies.
- If line numbers or code don't match the excerpts above, STOP and report.

## Verification

- **Mechanical**: `grep -n 'blur(70px)' public_html/goals/assets/styles/style.css public_html/assets/base.css` returns nothing.
- **Feel check**: open `/goals/` in dark and light theme.
  - The background glow should look essentially the same: soft, no visible blob edges.
  - In DevTools → Performance, record 5 seconds idle. Compare paint/raster time per frame with the old version (`git stash`); expect it to drop.
  - Toggle `prefers-reduced-motion: reduce` (Rendering panel): blobs stop moving.
- **Done when**: no `filter: blur(70px)` remains on `.aurora`, and the Goals background still looks soft in both themes.
