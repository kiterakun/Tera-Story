# Frontend Knowledge Base

**Part of:** Tera-Story monorepo

## OVERVIEW
React SPA built with Vite + TailwindCSS v4 + Zustand + d3 (SVG maps). Consumes backend REST API. Features: AI-generated interactive storytelling, world/character management, interactive world map, image generation, i18n (EN/VI).

## STRUCTURE
```
frontend/src/
├── components/      # Reusable UI (Modals, Cards, etc.)
│   ├── Layout/       # App shell: TopNav, WorldContextBar, PlaythroughContextBar, MobileContextNav
│   ├── game/         # GamePanel + 8 tab components (Character/Companions/Inventory/Relationships/Map/Organizations/Archive/Director) — special items live in the Inventory tab
│   ├── story-reader/ # Modular reader: ReaderHeader, ReaderContent, ReaderMobileNav, ReaderContextDock, ProtagonistGuard
│   ├── social/       # PrivacySettings, LeaderboardWidget, ShareMenu
│   ├── daily/        # DailyCheckInModal, DailyQuestsWidget, StreakBadge, HubDailyStrip
│   ├── whispers/     # WhispersModal
│   ├── echoes/       # EchoIndicator, EchoList
│   ├── fate/         # PeekModal, fateThreadTokens
│   └── world-create/ # World creation wizard steps + editors
├── pages/           # Route pages (lazy-loaded via React.lazy)
├── stores/          # Zustand stores: auth, story, settings, ui, draft, world
├── services/        # API client functions (axios-based)
├── hooks/           # Custom React hooks (useWhispers, useEchoes, useProgression, useChapterGeneration, etc.)
├── types/           # TypeScript type definitions (entities, story, combat, theme)
├── utils/           # Utility functions (themeBridge, url)
├── i18n/            # Translation files (en/, vi/ — TypeScript modules per namespace)
├── design-system/   # Design tokens (tokens/themes/ = one file per theme + template + README, contract.ts), primitives (Modal, Button, Card, Badge, EntityCard, Drawer), colors.ts
├── lib/             # Toast notification utility
└── __tests__/       # Test setup + test-utils
```

## WHERE TO LOOK
| Task | Location | Notes |
|------|----------|-------|
| Add new page | `pages/` | Add to `App.tsx` React.lazy imports |
| Add global state | `stores/` | Zustand with persist for settings/auth |
| Add API call | `services/` | Axios instance configured at `services/api.ts`; social clients include `friendsApi.ts` and `leaderboardApi.ts` |
| Add interactive map | `services/mapApi.ts` | Map data types + API functions |
| Debug auth state | `stores/authStore.ts` | JWT cookie-based auth |
| Debug routing | `App.tsx` | Lazy-loaded route config; `/worlds/:id/map` for MapPage; public share page is `/share/:token`; `/play/:id` for reader; `/drafts` for draft listing |
| Social UI | `pages/FriendsPage.tsx`, `components/social/` | Friends/blocked users, leaderboards, share menu, privacy settings |
| Theme tokens | `design-system/tokens/themes/` (one file per theme + template.ts + README.md) + `index.css` | 4 themes × 37 tokens; contract test enforces parity |
| Theme bridge | `utils/themeBridge.ts` | Maps 4 UI themes ↔ frozen backend enum (light/dark/cyberpunk/sepia/abyssal) |
| Hardcoded colors | `design-system/colors.ts` | Rarity/status/relationship/fate/node palettes — all use CSS `var()` or token classes |
| Game panel tabs | `components/game/tabs/` | 8 tab components (special items shown in Inventory); GameShell provides tab nav |
| Reader context dock | `components/story-reader/ReaderContextDock.tsx` | Right rail: protagonist pools, roster counts, echoes, whispers |
| Daily check-in | `components/daily/DailyCheckInModal.tsx` | Uses `Modal` primitive with `title` prop (no overlap) |

## CONVENTIONS
- **Code splitting**: All pages loaded via `React.lazy()` + `<Suspense>`
- **State**: Zustand stores; persist middleware for auth and settings
- **API calls**: Centralized axios instance (`services/api.ts`) with interceptors; leaderboard client calls `/leaderboard/:type`, friends client uses `/friends`, `/friends/blocked`, request/block/unblock endpoints
- **Styling**: TailwindCSS v4 utility classes; avoid custom CSS files
- **Theme-aware colors**: NEVER use hardcoded Tailwind color classes (`text-emerald-400`, `bg-red-500`, `border-blue-300`, etc.). Always use semantic token classes: `text-success`, `bg-danger-soft`, `border-warning`, `text-highlight`, `text-muted`, `bg-info-soft`, etc. Canvas/SVG may use `var(--token)` strings directly.
- **Icons**: Lucide React exclusively; no custom icon SVGs
- **Forms**: Controlled components with local state; no form library
- **i18n**: Each language has its own directory (`i18n/en/`, `i18n/vi/`) with TypeScript modules per namespace; use keys, not inline strings. VI must match EN namespace shape (enforced by `LocaleShape`/`DeepLocale` types).
- **Social sharing**: `ShareMenu` generates `/share/:token` links (v1 tokens only); do not emit typed `/share/story|card|chronicle/:id` frontend links
- **TypeScript**: Strict mode; `@/` alias for `src/`; no `as any`
- **Modal primitive**: Always pass `title` prop to `Modal` so the close button renders in the header flow (not as an absolute overlay that covers content)
- **Theme is local-first**: `uiStore` theme is the source of truth; server theme is seeded once on boot via `useRef` guard in `App.tsx`. Never re-apply server theme on settings re-fetch (would revert user's theme click).

## APPROVED FRONTEND ADDITIONS (UI rebuild 2026)

The rule "DO NOT add new dependencies without discussion" still applies by default. The following additions were explicitly reviewed and approved (2026-12-01, by the project owner) for the UI/UX rebuild, because the old rule blocked building the new soft-material design system:

| Package | Lý do được duyệt |
|---|---|
| `@fontsource/fraunces` | Display/heading face (token `--font-display`), self-hosted, subset latin + vietnamese |
| `@fontsource/newsreader` | Reading prose face (token `--font-read`), self-hosted |
| `@fontsource/dm-sans` | UI face (token `--font-ui`), self-hosted |
| `@fontsource/lora` | Alternative reading face (Settings → Typography), self-hosted, full vietnamese subset |
| `@fontsource/*` (other faces) | Chỉ khi DESIGN.md đổi token typography; phải pin version |

Rules for these additions:

- **Import the font CSS from the JS entry (`src/main.tsx`), not from `index.css`.** e.g. `import '@fontsource/fraunces/400.css'`. A CSS `@import` inside `index.css` is inlined by Tailwind v4 without rebasing the package `url()`, so Vite emits no font assets and fonts 404 in production (works only in dev). JS imports let Vite bundle the woff2/woff and rewrite urls.
- Import the **weight-level** entry (`<face>/<weight>.css`), never the per-subset files (`<face>/vietnamese-<weight>.css`). The weight-level file declares every subset with a real `unicode-range`; the per-subset files omit it, which makes the last-declared face win for the whole range and drops Vietnamese glyphs (the "dấu sắc" bug). All reading faces (Newsreader, Lora) ship full vietnamese subsets; DM Sans does not (no vietnamese glyphs).
- Import only the weights actually used; do not import every weight (bloats the bundle).
- Keep `font-display: swap` (already in the package CSS); do not re-enable Google Fonts `@import`.
- Any OTHER new dependency (Radix/shadcn primitives, `framer-motion`/`motion`, form library, state library, CSS framework) requires orchestrator approval before install. Record the approval in `Plan/progress.json` `notes`.

## ANTI-PATTERNS
- **DO NOT** use inline styles — Tailwind classes only
- **DO NOT** use hardcoded Tailwind color classes (`text-emerald-400`, `bg-red-500/10`, `border-blue-300`, `from-purple-500/5`, etc.) — use semantic token classes (`text-success`, `bg-danger-soft`, `border-info`, `from-highlight-soft`, etc.)
- **DO NOT** import backend code or share modules across package boundaries
- **DO NOT** use `flex-shrink-0` — use `shrink-0` (Tailwind v4)
- **DO NOT** use `any` type — proper types exist in `types/`
- **DO NOT** add new npm dependencies without discussion
- **DO NOT** remove existing tests to make test suite pass

## NOTES
- Vite proxy forwards `/api` to `http://localhost:3001` in dev
- Environment variables prefixed with `VITE_`
- 4 themes: `mist` (default, light) | `dusk` (warm dark) | `library` (aged paper) | `moon` (cool dark). Switched via `data-theme` on `<html>`. Backend enum is frozen at 5 legacy values; `utils/themeBridge.ts` maps between them.
- Each theme defines 37 tokens: surfaces (bg/surface/surface-2), text (ink/ink-2/line), accent (accent/accent-ink/accent-soft/secondary), semantic (success/warning/danger/info + soft variants), highlight (+soft), muted (+soft), overlay, context hues (arcane/nature/ember/frost + soft), rarity (5 levels + soft variants). Contract test in `__tests__/design-system/tokens.test.ts` enforces parity across all 4 themes.
- Mobile-responsive with Tailwind responsive prefixes
- All page components rendered in `<Suspense fallback={...}>`
- Toast notifications centralized in `lib/toast.ts` (wraps sonner)
- Fonts: self-hosted via `@fontsource/*` (Fraunces display, Newsreader read, DM Sans UI, Lora read-alt), subset latin+vietnamese. No Google Fonts `@import`. Import the weight-level CSS (`<face>/<weight>.css`) **from `src/main.tsx`** (not `index.css` — Tailwind does not rebase `url()` there, which breaks prod fonts) so Vietnamese diacritics get a proper `unicode-range` and Vite emits the woff2 assets.
- Reading font is user-customizable (Settings → Typography): `uiStore.readingFont` (persist `tera-story-ui`, local-first) writes `--font-read` on `<html>`; catalog in `design-system/tokens/typography.ts` (`READING_FONTS`: newsreader/lora/georgia/system — all render Vietnamese).
- Game panel opens via: (1) `#section-game` hash listener in StoryReaderPage (ContextBar/MobileContextNav "Game" tab), (2) the floating action bar (Game / Event log / Echoes / Whispers popup buttons), (3) `setGamePanelOpen(true)` programmatically. The reader uses a floating action bar, not a right-side ContextDock rail.
- Whispers backend sanitizes non-ObjectId `relatedEntityId` values (LLM sometimes returns slugs) before caching — see `backend/src/routes/whispers.ts`.
- **All API calls go through the shared axios `api` client** (`services/api.ts`) so a 401 transparently refreshes the access token and retries. The only intentional raw-`fetch` exceptions: (1) SSE streaming in `services/storyApi.ts` (`generateChapterStream`/`resumeChapterStream`) — the browser axios/XHR adapter cannot stream `response.body`; (2) `ShareMenu` image download — a media asset URL (Cloudinary/CDN), not a backend `/api` route. Do not reintroduce raw `fetch` for ordinary API calls (e.g. director/memory used to fail with "Không tải được …" after the 15-min cookie expired because they bypassed the refresh interceptor).
- World detail image: `WorldDetailPage` polls `fetchWorld` (every 5s, up to ~2 min) while the world has no `imageUrl`, so a freshly generated image appears without a manual refresh — otherwise the placeholder's "Regenerate" button stays visible and gets clicked repeatedly (duplicate generations).
- Tests: 911 across 119 files (Vitest + Testing Library). Production `tsc` (tsconfig.app.json) and ESLint both clean.
