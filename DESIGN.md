# BriefReady design system

Codifies and refines the existing LUNA look. Nothing here replaces the palette, the frosted glass or the bundled fonts. Source of truth for values: `src/styles/tokens.css` (raw colours live only there) and `src/app/globals.css`. If this file and the tokens disagree, fix the tokens or this file in the same change.

## 1. Principles

1. **Evidence first.** Every claim in a brief shows where it came from. Status is never colour alone: glyph + word + colour.
2. **One job per screen, one primary action.** Exactly one filled primary CTA per page or dialog.
3. **Calm, not cold.** LUNA aqua/navy, soft glass, serif display. Quiet surfaces, strong text contrast.
4. **Glass is seasoning.** Glass only on floating or layered surfaces. Reading surfaces are solid enough to hit 4.5:1 on any backdrop.
5. **Honest copy.** Plain words, real examples, no placeholder text, no lorem, no fake logos or metrics.

## 2. Color tokens

LUNA ramp (decorative and source of semantic values): `--luna-light-aqua #A7EBF2`, `--luna-aqua #54ACBF`, `--luna-teal #26658C`, `--luna-navy #023859`, `--luna-midnight #011C40`.

Targets: body text >= 4.5:1, large text (>= 24px, or >= 19px bold) and UI boundaries/focus >= 3:1. Ratios below were computed against the stated surface.

| Role | Token | Light | Dark | Notes |
|---|---|---|---|---|
| background | `--background` | #f2fbfc | #011C40 | page canvas |
| surface | `--card` / `--popover` | #ffffff | #023859 | solid cards, menus |
| elevated | `--elevated` | #e6f6f9 | #0a466b | hover rows, inset wells |
| glass | `--glass` / `--glass-thick` | card 74% / 86% | card 68% / 82% | blurred; see section 6 |
| glass border | `--glass-border` | fg 14% | rgba(167,235,242,.18) | 1px |
| glass highlight | `--glass-highlight` | rgba(255,255,255,.72) | rgba(167,235,242,.14) | inset top edge |
| text | `--foreground` | #011C40 (16.1:1 on bg) | #eaf8fa (15.6:1 on bg, 11.3:1 on card) | |
| muted text | `--muted-foreground` | #1e4d6b (8.6:1) | #A7EBF2 (12.7:1) | secondary copy only |
| muted surface | `--muted`/`--secondary` | #dcf2f6 | #0a466b | chips, tracks |
| primary | `--primary` / `-foreground` | #023859 / #fff (12.3:1) | #A7EBF2 / #011C40 (12.7:1) | the one filled CTA |
| accent | `--accent` | #cdecf2 | #13547c | selected rows, soft emphasis; decorative aqua `#54ACBF` never carries text |
| border | `--border` | rgba(1,28,64,.13) | rgba(167,235,242,.18) | decorative dividers |
| input border | `--input` | rgba(1,28,64,.28) | rgba(167,235,242,.30) | must reach 3:1 against its surface in practice: keep a visible 1px edge plus inner fill |
| success | `--status-confirmed` | #2f6e40 (6.1:1 on white) | #8fc498 (6.1:1 on card) | "Confirmed" |
| warn | `--status-unclear` | #8a5600 (6.2:1) | #f0ca72 (7.8:1) | "Unclear" |
| danger | `--status-missing` / `--destructive` | #ad3b24 (6.1:1) | #fbbca8 (7.5:1 on card, 5.6:1 as text on its 15% chip, 4.7:1 on elevated) | "Missing", errors, delete |
| focus ring | `--ring` | #26658C (6.0:1 on bg) | #54ACBF (6.5:1 on bg, 4.7:1 on card) | 2px ring + 2px offset |

Rules: status tints are 8% (light) / 15% (dark) of the status colour over the card. Never use `--luna-aqua` as text on light backgrounds (fails 4.5:1). Never put muted text on glass thinner than `--glass-thick`.

## 3. Type scale

Families (all bundled locally via `@fontsource`, no network fetch):

- **Display:** Cormorant Garamond Variable (`--font-display`, `Capri` first if licensed file present). Headings and hero only.
- **Body/UI:** Source Sans 3 Variable (`--font-sans`). Everything else.
- **Mono:** JetBrains Mono Variable (`--font-mono`). Hand-off files, file names, IDs, code.
- Montserrat (`--font-sub`) and Pinyon/Red Velvet (`--font-accent`) are legacy. Montserrat is tolerated only for 12px uppercase eyebrow labels; script accent is not used in product UI. Target is two families plus mono: retire both when touched.

| Step | Size / line | Weight | Use |
|---|---|---|---|
| display-xl | 56 / 60 (40/44 below 640px) | 600 display | home hero H1 only |
| display | 40 / 46 (32/38 mobile) | 600 display | page titles |
| h2 | 28 / 34 | 600 display | section titles |
| h3 | 20 / 28 | 600 body | card titles |
| body-lg | 18 / 28 | 400 | lead paragraph |
| body | 16 / 26 | 400 | default; never below 16px for inputs (prevents iOS zoom) |
| small | 14 / 20 | 400/600 | helper text, table cells |
| caption | 12 / 16 | 600, +0.04em | badges, eyebrows (>= 12px, never lower) |
| mono | 14 / 22 | 400 | code and hand-off previews |

Measure: 60-72ch for prose. Letter-spacing -0.01em on display sizes only. Tabular numbers for any column of figures.

## 4. Spacing (4px base)

Scale: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 96, 128. Component padding: 12/16 compact, 16/24 default. Stack gaps inside cards 12-16; between cards 16-24; between page sections 64 (mobile 48), hero to next section 96. Pick from the scale only; no 5px/7px values.

## 5. Radii

Base `--radius: 0.875rem` (14px). Derived: sm 8px (chips, inline code), md 11px (inputs, buttons), lg 14px (cards), xl 20px (glass panels, dialogs), 2xl+ (hero media). Pills (`9999px`) only for badges and nav toggles. Nested radius = outer minus padding.

## 6. Elevation and glass

- **Levels:** 0 flat canvas; 1 solid card (`--border` + faint shadow); 2 glass panel (`--glass`, 18px blur, saturate 1.55, `--glass-shadow`, inset highlight); 3 glass-thick (24px blur, saturate 1.65) for dialogs, sheets, popovers, sticky nav.
- **When glass:** nav, dialogs/sheets, toasts, floating toolbars, hero feature panel. **Never:** dense text tables, form bodies, long prose, nested glass inside glass.
- **Backdrop:** the page carries the three ambient tints (`--ambient-1..3`) so blur has something to refract; do not add imagery behind text panels.
- **Border:** every glass surface has a 1px `--glass-border` and the inset top highlight. The border carries the edge in both themes.
- **Fallback:** `@supports not (backdrop-filter: blur(1px))` and `prefers-reduced-transparency: reduce` switch glass to opaque `--card` with `--border`. Text contrast must hold in the fallback (verify in WebKit and with blur disabled).
- Max one blurred layer per viewport region; keep blur <= 24px for performance on mobile.

## 7. Components

**Button.** Heights: sm 36 (desktop only), md 44, lg 52; min tap target 44x44. Radius md. Label 16px/600.
- Primary: `--primary` fill, `--primary-foreground` text. One per page/dialog.
- Secondary: `--secondary` fill, 1px `--border`. Ghost: text only, `--accent` on hover. Destructive: `--destructive` text/outline, filled only inside a confirm dialog.
- States: hover = fill shifts 8% toward foreground (no movement); pressed = `transform: scale(0.97)`; focus-visible = 2px `--ring` + 2px offset (never remove outline, never on mouse focus); disabled = 45% opacity, `aria-disabled`, no hover, still legible 3:1 for the label's container; loading = spinner replaces icon, label stays, width locked, `aria-busy="true"`, click ignored.

**Card.** Solid `--card`, 1px `--border`, radius lg, padding 24 (16 mobile). Title h3, one primary action max, interactive cards get hover `--elevated` and a full-card focus ring. Evidence cards show source quote + status badge.

**Input.** 44px high, 16px text, `--input` border, radius md, `--card` fill. Label always visible above (no placeholder-as-label). Focus: ring. Inline error: border `--destructive`, message below in danger colour with an alert glyph, linked by `aria-describedby`, `aria-invalid="true"`; message states what to do ("Add a client name"), not "Invalid". Helper text 14px muted. Counters for length caps appear at 80% of the cap.

**Badge.** 12px/600, pill, status tint bg + status fg, always glyph + word (Confirmed, Unclear, Missing, On hold). Not interactive; if clickable it becomes a button with a 44px target.

**Nav.** Desktop: sticky glass-thick bar, logo left, 3-4 links, one primary CTA right, active link underlined (2px `--primary`) plus `aria-current`. Mobile (< 768px): logo + menu button (44px); menu opens a full-width glass-thick sheet from the top, links at 52px rows, CTA pinned at bottom, focus trapped, Esc and outside tap close, body scroll locked, focus returns to the button.

**Dialog / sheet.** Glass-thick, radius xl, max 560px (sheet: bottom on mobile, radius top only, drag handle). Scrim `rgba(1,28,64,.5)`. Title, one-sentence body, actions right-aligned with primary last; Esc closes; focus trapped and restored; destructive confirmations name the object.

**Toast.** Glass-thick, bottom-centre (mobile) or bottom-right, max 380px, 5s auto-dismiss (errors persist until dismissed), `role="status"` (errors `role="alert"`), glyph + word, optional single Undo action, pause on hover/focus. Never the only place an error appears.

## 8. Motion

Duration 150-250ms, `cubic-bezier(0.2, 0, 0, 1)` (ease-out). Micro (hover, press) 150ms; enter (dialog, sheet, toast) 200-250ms; exit 150ms. Animate only `transform`, `opacity`, colour. Press feedback `scale(0.97)`. No parallax, no looping decoration. `@media (prefers-reduced-motion: reduce)`: remove transforms and slides, keep opacity fades <= 100ms or none, no auto-playing demo loops (show the final state).

## 9. Layout

- Max widths: prose 720px; app content 1120px; marketing 1200px; full-bleed only for background tints. Gutters 16 (mobile), 24 (tablet), 32 (desktop).
- Grid: 12 columns desktop, 8 tablet, 4 mobile, 24px gap. Cards in 1/2/3 columns by breakpoint.
- Breakpoints: 640, 768, 1024, 1280. Design at 375, 768, 1440; test 200% zoom and 375x667.
- One primary CTA per page; repeat the same CTA label in hero and closing section only.
- Tap targets >= 44x44px with >= 8px between neighbours. No hover-only affordances.
- Light and dark are first-class; test both for every component. Respect `prefers-color-scheme` until the user chooses.

## 10. Content rules

- One-line value prop (<= 12 words) directly under or in the H1: what goes in, what comes out. Working line: "Turn a messy client request into a brief your team can start from."
- Name the four outputs consistently: project brief, client questions, team plan, AI hand-off files.
- No placeholder copy: no lorem ipsum, "Coming soon", "Feature one", fake testimonials, invented numbers or logos. Empty states say what to do next.
- Buttons are verb + object ("Create brief"). Errors say what happened and how to fix it. Sentence case everywhere. Evidence labels use "Confirmed / Unclear / Missing".
- No em dashes or filler in UI copy; keep sentences under 20 words.

## 11. References

Captured 2026-12-15 at `~/.claude/run/council/2026-12-15-briefready-prod/design-refs/`. Looked at = viewed the screenshot; measured = read computed styles from the DOM; captured = file saved but not studied.

- **Linear** (looked at): confident 2-line H1 left-aligned over a dark canvas, a pale pill primary CTA next to a ghost secondary, product UI as the hero image. Took: product-as-proof hero, pill CTA contrast, tight line-height on display.
- **Notion** (looked at): centred two-line headline at roughly 80px with tight tracking, one-line subhead, black pill primary next to a soft grey secondary. Took: one filled CTA plus one quiet secondary, generous space above the fold, plain subhead.
- **Cal.com** (looked at): oversized bold headline with inline UI chips replacing words, dark filled primary CTA beside an outlined secondary, tiny reassurance line under CTAs ("No credit card required"). Took: reassurance microcopy, inline product chips as a motif for our status badges.
- **Tally** (looked at): single centred H1, two-line subhead, one blue CTA, "No signup required" under it, then a framed live product mock. Took: minimal single-CTA flow, trust line directly under the button, bordered product frame.
- **Attio** (measured): H1 64px / 600 in a display cut of Inter on white, text #1c1d1f. Took: 64px hero size at weight 600, near-black not pure black.
- **Plane** (measured): H1 58px, weight ~430 in Satoshi, two-line promise naming the audience. Took: lighter weight display with a long, specific headline.
- **Raycast** (captured only) and **Vercel** (captured only): screenshots saved, not analysed. No claims taken.
- **Skipped:** Typeform and Height (timeouts / connection closed within 15s).

## 12. Homepage mockup directions

**A. "Paste and watch" (product-led)**
- Split hero: left H1 "Turn a messy client request into a project brief" + value line + one primary CTA "Create a brief" and a trust line ("No account needed. Your text stays in your browser.").
- Right: live glass panel with a real sample client email on top, extracted brief fields below, each with Confirmed / Unclear / Missing badges.
- Below: 3-step strip (Paste, Review evidence, Hand off) in solid cards.
- Then four outputs as a 2x2 grid: brief, client questions, team plan, AI hand-off files.
- Closing band repeating the single CTA. Dark mode default hero tint.

**B. "Before and after" (editorial, serif-led)**
- Centred display-xl serif H1 on a calm aqua gradient with ambient glass blobs; one subhead; one CTA.
- Directly under: wide before/after: a messy WhatsApp-style request left, the finished structured brief right, joined by an arrow.
- Section: "What you get" as four horizontally scrolling output cards (mobile: stacked).
- Section: evidence trail close-up showing quote-to-requirement linking.
- Section: for freelancers vs for agencies, two plain columns.
- Footer CTA plus a one-line FAQ accordion (3 items).

**C. "Questions first" (client-conversation angle)**
- Left-aligned H1 "Stop guessing what the client meant." + value line + CTA "Find the gaps".
- Hero visual: stack of 3 glass question cards ("What is the launch date?", "Who approves copy?") with Missing badges flipping to Confirmed.
- Section: scope risk meter, showing what the request leaves unclear before work starts.
- Section: team plan timeline strip (roles, hours, hand-offs).
- Section: AI hand-off files with a mono-font file preview (brief.md, tasks.md).
- Sticky mobile bottom CTA bar (44px+), closing section with the same CTA.
