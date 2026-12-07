# 007 — Add press feedback to Kanban and Habittify buttons

- **Status**: DONE
- **Commit**: 2279e59
- **Severity**: LOW (missed opportunity)
- **Category**: Physicality
- **Estimated scope**: 2 files, ~15 lines added
- **Depends on**: 002 (it rewrites the same `transition:` lines in kanban; do 002 first)

## Problem

Buttons in Kanban and Habittify have hover color changes but nothing that confirms a press. The only
`:active` rules in the project are `cursor: grabbing` ones, apart from Goals' `.btn-primary:active`
(`goals/assets/styles/style.css:159`, which already does `scale(.97)` — leave Goals alone, it is the exemplar).

## Target

On press, a subtle `scale(0.97)` that eases back on release, 160ms, strong ease-out. Skip disabled buttons.
Movement is gated for reduced-motion users.

```css
/* kanban: extend each button's transition list with transform, then add the :active rule */
@media (prefers-reduced-motion: no-preference) {
  .btn-primary:active:not(:disabled),
  .btn-ghost:active:not(:disabled),
  .btn-danger:active:not(:disabled),
  .icon-btn:active:not(:disabled),
  .add-card-btn:active:not(:disabled) { transform: scale(0.97); }
}
```

Kanban transitions must include `transform 160ms var(--ease-out)`. After plan 002, the lists are:

```css
.btn-primary { transition: background 0.15s, border-color 0.15s, transform 160ms var(--ease-out); }   /* line ~588 */
.btn-ghost   { transition: color 0.15s, border-color 0.15s, transform 160ms var(--ease-out); }        /* line ~607 */
.icon-btn    { transition: color 0.15s, border-color 0.15s, transform 160ms var(--ease-out); }        /* line ~637 */
.add-card-btn{ transition: background 0.15s, color 0.15s, border-color 0.15s, transform 160ms var(--ease-out); } /* line ~445 */
```
`.btn-danger` (line 614): read its current `transition:`; if none, add `transition: transform 160ms var(--ease-out);` (if it
already lists properties, append `, transform 160ms var(--ease-out)`).

Habittify (append at the end of `public_html/habittify/static/style.css`; the file is minified so do not edit line 4):

```css
.primary-btn, .ghost-btn, .icon-btn { transition: transform 160ms var(--ease-out); }
@media (prefers-reduced-motion: no-preference) {
  .primary-btn:active:not(:disabled), .ghost-btn:active:not(:disabled), .icon-btn:active:not(:disabled) { transform: scale(0.97); }
}
```

Add `--ease-out: cubic-bezier(0.23, 1, 0.32, 1);` to each file's existing `:root` (kanban line 5 block; habittify line 2, append
`;--ease-out:cubic-bezier(0.23, 1, 0.32, 1)` before the closing brace) unless already defined (plan 006 may have added it).

## Repo conventions to follow

- Exemplar: `goals/assets/styles/style.css:159` `.btn-primary:active { transform: translateY(0) scale(.97); ... }`.
- Kanban: keep the `:active` block directly after the last button rule (`.icon-btn:hover`, line ~639) so it sits with the button styles.

## Steps

1. Check `grep -n -- '--ease-out' public_html/kanban/assets/styles/style.css public_html/habittify/static/style.css`; add the token where missing.
2. Kanban: update the four/five `transition:` lists, add the `@media` `:active` block.
3. Habittify: append the block at the end of the file.

## Boundaries

- Do NOT add press feedback to `.card` (draggable cards have their own drag styling), tabs, or Goals buttons.
- Do NOT change hover styles or durations of the existing properties.
- Do NOT use a scale below 0.95 or above 0.98.
- If rules don't match, STOP and report.

## Verification

- **Feel check**: click and hold each button type in Kanban (new card, "Add card", cancel, delete, icon) and Habittify (new habit, edit, cancel, ×). The button should shrink slightly under the cursor immediately and spring back on release; it must not jitter if you move the cursor off while held. Disabled buttons do nothing. With `prefers-reduced-motion: reduce` emulated: no scaling.
- **Done when**: all listed buttons show the press, none of the existing hover effects changed.

## Implementation notes

- `.btn-danger` was left out of both the transition list and the `:active` list. It is only ever used as `class="btn-ghost btn-danger"` (`kanban/index.html:97`), and giving `.btn-danger` its own `transition` would have overridden `.btn-ghost`'s color fade. `.btn-ghost` already covers that button.
