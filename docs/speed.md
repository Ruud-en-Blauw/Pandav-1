# Speed notes — BriefReady (2026-12-16)

Method: Lighthouse 12.8.2 via npx, mobile preset, performance only, production build (`pnpm build && pnpm start -p 3100`), 3 runs per page, median reported. /interview and /dashboard measured with an empty brief store.

| Page | Score before → after | LCP ms | CLS | TBT ms |
|---|---|---|---|---|
| / | 91 → 89 | 3299 → 3177 | 0.010 → 0.114 | 122 → 0 |
| /intake | 85 → 89 | 3943 → 3631 | 0.001 → 0.002 | 136 → 0 |
| /interview | 87 → 88 | 3809 → 3783 | 0.001 → 0.000 | 142 → 0 |
| /dashboard | 84 → 83 | 3089 → 3322 | 0.189 → 0.189 | 9 → 0 |

## Fixes applied
- Fonts: removed undefined `Capri` / `Red Velvet` references (`src/app/globals.css`); Pinyon limited to latin-400.
- Code splitting with `next/dynamic`: AdvisorBuddy, BuddyChatPanel, TokenEstimator, AppShell dialogs, landing menu dialog.
- Autosave serialises the collection once (`src/engine/store/BriefProvider.tsx`); workflow state and exports memoised (`AppShell.tsx`, `HandoffPanel.tsx`).
- API: `Cache-Control: no-store` on `/api/*` (`next.config.ts`, `src/lib/routeHelper.ts`); `maxDuration = 45` on AI routes; upstream AI fetch aborted on client abort and timeout (`src/ai/provider.ts`, `routeHelper.ts`); Upstash rate-limit fetch has a 500 ms timeout.
- Homepage demo is CSS-only (no JS), hero text server-rendered.

## Open
- `/` CLS rose to 0.114 with the new homepage demo panel; `/dashboard` CLS 0.189 unchanged. Both need reserved space for late-mounting content.
- LCP still above 2.5 s on all pages on throttled mobile.

## Not applicable / declined
- Images: the app ships no raster images.
- Database query items: no database (briefs live in localStorage).
- CDN/region: deploy region not changed (needs your approval).
- `liquid-glass-react`: unused dependency, kept until you approve removal.
