# 002 — Replace `transition: all` with named properties

- **Status**: DONE
- **Commit**: 2279e59
- **Severity**: MEDIUM
- **Category**: Performance
- **Estimated scope**: 2 files, 7 declarations

## Problem

`transition: all` animates every property that changes, including ones nobody meant to animate (and
anything added later). Seven live declarations:

```css
/* public_html/kanban/assets/styles/style.css */
210:  transition: all 0.15s;   /* .board-tab */
256:  transition: all 0.15s;   /* .board-add-tab */
288:  transition: all 0.15s;   /* .add-column-btn */
445:  transition: all 0.15s;   /* .add-card-btn */
607:  transition: all 0.15s;   /* .btn-ghost */
637:  transition: all 0.15s;   /* .icon-btn */
```
```css
/* public_html/goals/assets/styles/style.css:430 — .wizard-steps li::before (one long line, ends with this) */
transition:all 260ms cubic-bezier(.16,1,.3,1);
```

(`finance/assets/styles/style.css` also has four, but finance disables all transitions globally. Do not touch it.)

## Target

Keep every duration and easing exactly as-is. Only name the properties that actually change.

```css
/* kanban */
.board-tab      { transition: background 0.15s, color 0.15s, border-color 0.15s; }   /* line 210 */
.board-add-tab  { transition: background 0.15s, color 0.15s, border-color 0.15s; }   /* line 256 */
.add-column-btn { transition: background 0.15s, color 0.15s, border-color 0.15s; }   /* line 288 */
.add-card-btn   { transition: background 0.15s, color 0.15s, border-color 0.15s; }   /* line 445 */
.btn-ghost      { transition: color 0.15s, border-color 0.15s; }                     /* line 607 */
.icon-btn       { transition: color 0.15s, border-color 0.15s; }                     /* line 637 */
```
```css
/* goals line 430: replace only the final declaration */
transition: color 260ms cubic-bezier(.16,1,.3,1), background-color 260ms cubic-bezier(.16,1,.3,1), border-color 260ms cubic-bezier(.16,1,.3,1), box-shadow 260ms cubic-bezier(.16,1,.3,1), transform 260ms cubic-bezier(.16,1,.3,1);
```

Reason for the goals list: the `::before` circle changes `color`, `background`, `border-color`, `box-shadow` and
`transform` between the default, `.is-complete`, and `[aria-current="step"]` states (lines 431-437). Note `content`
changes to "✓" but is not animatable, so it is correctly omitted.

## Repo conventions to follow

- Exemplar of a correct named-property transition in the same file: `kanban/assets/styles/style.css:464`
  `transition: box-shadow 0.15s, transform 0.15s, border-color 0.15s;`
- Do not write the property in the shorthand `transition: 0.15s`.

## Steps

1. For each kanban line above, edit only the `transition:` declaration (use the rule's selector to be sure you are on the right rule; line numbers may shift by a line or two).
2. Before editing each rule, read its `:hover` / `.active` / `:active` rules and confirm they only change the properties listed. If one also changes another animatable property (e.g. `box-shadow`, `opacity`, `transform`), add it to that rule's list.
3. Edit goals line 430 as specified.

## Boundaries

- Do NOT change durations or easing curves.
- Do NOT touch `finance/` or any other `transition:` declaration.
- Do NOT add `:active` states (that is plan 007).
- If a rule doesn't match, STOP and report.

## Verification

- **Mechanical**: `grep -n 'transition: *all' public_html/kanban/assets/styles/style.css public_html/goals/assets/styles/style.css` returns nothing.
- **Feel check**:
  - Kanban: hover each board tab, "+ board", "+ column", "+ add card", ghost button, icon button; colors/borders fade exactly as before.
  - Goals wizard: step through the wizard; the numbered circle grows, recolors, and gets its ring as before.
  - DevTools Animations panel at 10%: only the listed properties animate.
- **Done when**: zero `transition: all` remain in these two files and nothing looks different.
