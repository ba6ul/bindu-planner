# 003 — Respect reduced-motion in the dashboard score count-up

- **Status**: DONE
- **Commit**: 2279e59
- **Severity**: MEDIUM
- **Category**: Accessibility
- **Estimated scope**: 1 file, ~4 lines

## Problem

`public_html/assets/dashboard.css:315-317` turns off the ring and bar transitions for users with
`prefers-reduced-motion: reduce`, but the score number is animated in JavaScript, which CSS media
queries cannot reach. These users still see the 700ms count-up.

```js
// public_html/assets/dashboard.js:380-393 — current
function animateNumber(id, value) {
  const node = $(id);
  if (!node) return;
  const from = lastScore;
  lastScore = value;
  const start = Date.now();
  function frame() {
    const t = Math.min(1, (Date.now() - start) / 700);
    const eased = 1 - Math.pow(1 - t, 3);
    node.textContent = number(Math.round(from + (value - from) * eased));
    if (t < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
```

## Target

```js
// target
function animateNumber(id, value) {
  const node = $(id);
  if (!node) return;
  const from = lastScore;
  lastScore = value;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    node.textContent = number(Math.round(value));
    return;
  }
  const start = Date.now();
  function frame() {
    const t = Math.min(1, (Date.now() - start) / 700);
    const eased = 1 - Math.pow(1 - t, 3);
    node.textContent = number(Math.round(from + (value - from) * eased));
    if (t < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
```

The 700ms duration and cubic ease-out (`1 - (1 - t)^3`) are unchanged for everyone else.

## Repo conventions to follow

- Exemplar: `public_html/finance/assets/scripts/ui.js:6-8` defines `prefersReducedMotion()` using the same `matchMedia` query. Dashboard has no equivalent helper, so inline the check as above (do not import across apps).

## Steps

1. In `public_html/assets/dashboard.js`, inside `animateNumber`, add the `matchMedia` early-return block directly after `lastScore = value;` as shown.

## Boundaries

- Do NOT change `animateRing`, `animateFill`, or any CSS.
- Do NOT change the duration or easing for the normal path.
- If the function doesn't match the excerpt, STOP and report.

## Verification

- **Mechanical**: `node --check public_html/assets/dashboard.js` (if Node is available) or load the dashboard and confirm no console errors.
- **Feel check**:
  - Normal: reload the dashboard; the score still counts up over ~0.7s, decelerating at the end.
  - DevTools → Rendering → "Emulate CSS media feature prefers-reduced-motion: reduce", reload: the score appears at its final value immediately.
- **Done when**: both behaviors above hold.
