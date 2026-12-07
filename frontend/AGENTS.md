# Frontend Knowledge Base

**Part of:** Tera-Story monorepo

> Chi tiết ở `docs/frontend/`. **Mỗi thay đổi code phải cập nhật docs trong cùng commit.**

## OVERVIEW
React SPA: Vite + TailwindCSS v4 + Zustand + d3 (SVG maps). AI interactive storytelling, world/character management, interactive map, image generation, i18n EN/VI.

## STRUCTURE
```
frontend/src/
├── components/      # Layout, game (8 tabs), story-reader, social, daily, whispers, echoes, fate, world-create, map
├── pages/           # route pages (lazy)
├── stores/          # Zustand: auth, story, settings, ui, draft, world
├── services/        # axios clients (api.ts, mapApi, storyApi, discoverApi, …)
├── hooks/           # useMap, useChapterGeneration, useWhispers, …
├── types/           # entity/story/combat/theme
├── utils/           # themeBridge, url
├── i18n/            # en/, vi/ (TS modules per namespace)
├── design-system/   # tokens/themes (4×37) + primitives + colors.ts
├── lib/             # toast
└── __tests__/       # Vitest + Testing Library
```

## WHERE TO LOOK
| Task | Location | Notes |
|------|----------|-------|
| Add page | `pages/` | React.lazy trong `App.tsx` |
| Add state | `stores/` | Zustand persist cho auth/settings |
| Add API | `services/` | axios `api.ts`; 401 auto-refresh |
| Map | `services/mapApi.ts`, `components/map/MultiverseMapEditor.tsx`, `pages/MapCustomizePage.tsx` | cây MapNode đa tầng (thêm/sửa/xoá node + AI draft); `Plan/map-frontend-visualization.md` (chưa làm) |
| Theme tokens | `design-system/tokens/themes/` | 4×37; contract test |
| Theme bridge | `utils/themeBridge.ts` | ↔ backend enum frozen |
| Colors | `design-system/colors.ts` | rarity/status/relationship/fate/node |
| Game tabs | `components/game/tabs/` | 8 tabs |
| Daily | `components/daily/` | Modal có `title` |
| Reader | `components/story-reader/` | floating action bar |

## CONVENTIONS
- Code splitting React.lazy + Suspense.
- Zustand; persist auth/settings. Theme local-first (`uiStore`).
- API qua axios `api` (auto refresh). Raw fetch chỉ cho SSE (`storyApi`) + ShareMenu image.
- Styling Tailwind v4; KHÔNG hardcode màu — semantic token; canvas/SVG dùng `var(--token)`.
- Icons Lucide; forms controlled; i18n keys (VI khớp EN shape). **BẮT BUỘC: mọi chuỗi hiển thị phải qua `t.*`; KHÔNG hardcode chuỗi (kể cả tiếng Việt) trong component. Thêm key ở `i18n/en/*` (chuẩn) + `i18n/vi/*` (khớp shape); placeholder `{x}` dùng `.replace('{x}', …)`.**
- Modal luôn `title`. TypeScript strict, `@/`, no `any`.

## APPROVED ADDITIONS (2026)
`@fontsource/fraunces|newsreader|dm-sans|lora` — weight-level CSS import từ `src/main.tsx` (không `index.css`). Dependency khác cần approval + `Plan/progress.json`.

## ANTI-PATTERNS
- KHÔNG inline styles; KHÔNG hardcode Tailwind color.
- KHÔNG import backend code.
- KHÔNG `flex-shrink-0` (dùng `shrink-0`).
- KHÔNG `any`; KHÔNG thêm dependency chưa thảo luận.
- KHÔNG xoá test để pass.

## NOTES
- Vite proxy `/api` → `localhost:3001`. Env `VITE_`.
- 4 themes: mist/dusk/library/moon qua `data-theme`. Backend enum frozen ↔ themeBridge.
- 37 tokens/theme (surfaces/text/accent/semantic/highlight/muted/overlay/context hues/rarity). Contract test `__tests__/design-system/tokens.test.ts`.
- Fonts self-hosted `@fontsource/*`, weight-level từ `src/main.tsx`.
- Reading font custom (Settings → Typography): `uiStore.readingFont` → `--font-read`.
- Game panel mở qua `#section-game`, floating action bar, hoặc `setGamePanelOpen(true)`.
- **Map**: cây đa tầng MapNode (`MultiverseMapEditor` + `MapCustomizePage`); text-based, hiển thị tier/diện tích/hướng/lân cận; di chuyển Dijkstra (`movementGraph`) + portal edge (giữa các world, cần teleport/sự kiện).
- **Tests: 878 / 109 files.** tsc (tsconfig.app.json) + ESLint + build sạch.
- **Khi đổi code: cập nhật docs/frontend (và docs/features/story-system nếu ảnh hưởng hiển thị story/map).**