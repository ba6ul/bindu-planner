# 004 — Gate hover movement behind `(hover: hover) and (pointer: fine)`

- **Status**: DONE
- **Commit**: 2279e59
- **Severity**: LOW
- **Category**: Accessibility / touch
- **Estimated scope**: 6 files, 14 rules

## Problem

Hover transforms (lifts, shifts, scales) fire on touch devices when a user taps, then stay stuck until the next tap
elsewhere. There are zero `@media (hover: hover)` uses in the project. Color/border/shadow hover changes are fine to
leave ungated; only the `transform` part is a problem.

Current locations (all in `public_html/`):

```
goals/assets/styles/style.css:158  .btn-primary:hover  { ... transform: translateY(-2px); box-shadow: ... }
goals/assets/styles/style.css:215  .stat-card:hover    { transform:translateY(-4px); border-color:...; box-shadow:... }
goals/assets/styles/style.css:217  .stat-card:hover::after { transform:scale(1.18); }
goals/assets/styles/style.css:223  .stat-card:hover .stat-icon svg { transform:scale(1.12) rotate(-3deg); }
goals/assets/styles/style.css:258-263  .goal-card:hover { transform: translateY(-6px); border-color:...; background:...; box-shadow:... }
goals/assets/styles/style.css:647  .task-item:hover { transform:translateX(3px); border-color:var(--border-strong); }
assets/dashboard.css:68            .dash-metric:hover{transform:translateY(-3px);border-color:var(--accent)}
assets/dashboard.css:327           .growth-open:hover svg,.growth-review a:hover svg{transform:translateX(2px)}
assets/dashboard.css:331           .growth-dim:hover{border-color:...;background:...;transform:translateY(-1px)}
assets/base.css:450                .primary-btn:hover { background: ...; transform: translateY(-1px); box-shadow: ... }
assets/base.css:737                .check-btn:hover { box-shadow: ...; transform: scale(1.08); }
notes/static/style.css:162         .sticky:not(.editing):not(.dragging):hover { transform: translateY(-2px); box-shadow: ... }
notes/static/style.css:218         .swatch button:hover { transform: scale(1.15); }
kanban/assets/styles/style.css:1093 .color-swatch:hover { transform: scale(1.15); }
```

## Target

Pattern: remove only the `transform:` declaration from each hover rule and re-state it in a media block
**placed immediately after the original rule** (so later override rules and `:active` rules keep winning by source order):

```css
@media (hover: hover) and (pointer: fine) {
  .btn-primary:hover { transform: translateY(-2px); }
}
```

Every other declaration (colors, borders, shadows) stays in the original rule. Apply to each site:

| Site | Original keeps | Media block contains |
| --- | --- | --- |
| goals 158 `.btn-primary:hover` | `background`, `box-shadow` | `.btn-primary:hover { transform: translateY(-2px); }` — place BEFORE the `.btn-primary:active` rule at line 159 |
| goals 215 `.stat-card:hover` | `border-color`, `box-shadow` | `.stat-card:hover { transform:translateY(-4px); }` |
| goals 217 | nothing (delete original) | `.stat-card:hover::after { transform:scale(1.18); }` |
| goals 223 | nothing (delete original) | `.stat-card:hover .stat-icon svg { transform:scale(1.12) rotate(-3deg); }` |
| goals 258-263 `.goal-card:hover` | `border-color`, `background`, `box-shadow` | `.goal-card:hover { transform: translateY(-6px); }` — keep before `.goal-card:active` (line 265) |
| goals 647 `.task-item:hover` | `border-color` | `.task-item:hover { transform:translateX(3px); }` |
| dashboard.css 68 | `border-color` | `.dash-metric:hover{transform:translateY(-3px)}` |
| dashboard.css 327 | nothing (delete original) | `.growth-open:hover svg,.growth-review a:hover svg{transform:translateX(2px)}` |
| dashboard.css 331 | `border-color`, `background` | `.growth-dim:hover{transform:translateY(-1px)}` |
| base.css 450 | `background`, `box-shadow` | `.primary-btn:hover { transform: translateY(-1px); }` |
| base.css 737 | `box-shadow` | `.check-btn:hover { transform: scale(1.08); }` |
| notes 162 | `box-shadow` | `.sticky:not(.editing):not(.dragging):hover { transform: translateY(-2px); }` |
| notes 218 | nothing (delete original) | `.swatch button:hover { transform: scale(1.15); }` |
| kanban 1093 | nothing (delete original) | `.color-swatch:hover { transform: scale(1.15); }` |

## Repo conventions to follow

- One-line minified style in `dashboard.css`; keep that style there. Expanded style elsewhere.
- Existing mobile overrides (e.g. `goals/.../style.css:770` `.stat-card:hover{transform:none;...}` and `:780`) come later in the file with equal specificity and must keep winning; that is why the media block goes directly after the original rule.

## Steps

1. For each row, edit the rule as in the table.
2. Re-read the goals file between lines 150-270 after editing to confirm `:active` rules still come after their `:hover` media blocks.

## Boundaries

- Do NOT gate `:active` or `:focus-visible` rules.
- Do NOT change any durations, easing, or values.
- Do NOT touch `finance/`.
- If a rule doesn't match, STOP and report.

## Verification

- **Mechanical**: each of these files contains at least one `@media (hover: hover) and (pointer: fine)` block: `goals/assets/styles/style.css`, `assets/dashboard.css`, `assets/base.css`, `notes/static/style.css`, `kanban/assets/styles/style.css`. Check with `grep -c 'hover: hover' <file>` (each must be > 0). Then, for each of the 14 selectors in the table, `grep` its rule and confirm it no longer sets `transform` outside a media block.
- **Feel check**: desktop browser: every hover lift/shift/scale looks identical to before. Chrome DevTools device mode (touch emulation) → tap a goal card, stat card, dashboard metric, and "primary" buttons: they must not stay lifted/scaled after the tap.
- **Done when**: no hover rule outside a `@media (hover: hover)` block sets `transform`, except finance.
