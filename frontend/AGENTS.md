# Frontend Knowledge Base

**Part of:** Tera-Story monorepo

> Chi tiết ở `docs/frontend/`. **Mỗi thay đổi code phải cập nhật docs trong cùng commit.**

## OVERVIEW
React SPA: Vite + TailwindCSS v4 + Zustand. AI interactive storytelling, world/character management, interactive map, image generation, i18n EN/VI.

## STRUCTURE
```
frontend/src/
├── components/      # Layout, game (7 tabs), story-reader, social, daily, whispers, echoes, fate, world-create, map, journal, worlds
├── pages/           # route pages (lazy)
├── stores/          # Zustand: auth, story, settings, ui, draft, world
├── services/        # axios clients (api.ts, mapApi, storyApi, discoverApi, …)
├── hooks/           # useChapterGeneration, useWhispers, useArchive, useSSE, …
├── types/           # entity/story/combat/theme
├── utils/           # themeBridge, url
├── i18n/            # en/, vi/ (TS modules per namespace)
├── design-system/   # tokens/themes (5×57 từ catalog.json → themes.css) + primitives + colors.ts + themeArtwork.ts
├── lib/             # toast
└── __tests__/       # Vitest + Testing Library
```

## WHERE TO LOOK
| Task | Location | Notes |
|------|----------|-------|
| Add page | `pages/` | React.lazy trong `App.tsx` |
| Add state | `stores/` | Zustand persist cho auth/settings |
| Add API | `services/` | axios `api.ts`; 401 auto-refresh |
| Map | `services/mapApi.ts`, `components/map/MultiverseMapEditor.tsx`, `pages/MapCustomizePage.tsx` (editor cấp world), `pages/PlayMapPage.tsx` (journal trong lúc chơi) | cây MapNode đa tầng (thêm/sửa/xoá node + AI draft ở customizer; read-only journal siêu scope lượt chơi khi chơi) |
| Theme tokens | `design-system/tokens/themes/` | 5×57 từ `catalog.json` → `npm run themes` sinh `themes.css`; contract test |
| Theme bridge | `utils/themeBridge.ts` | ↔ backend enum frozen |
| Colors | `design-system/colors.ts` | rarity/status/relationship/fate/node |
| Game tabs | `components/game/tabs/` | 7 tabs + Memory Inspector lồng trong Director |
| Daily | `components/daily/` | Modal có `title` |
| Reader | `components/story-reader/` | floating action bar |
| Landing | `pages/LandingPage.tsx`, `components/landing/` | Bìa động ở `HeroArt.tsx` và `valleyScene.ts`, bản chơi thử bốn bước EN/VI, màu riêng trong `design-system/tokens/landing.css`, tranh WebP ở `src/assets/landing/`. Xem `docs/frontend/landing.md`. |

## CONVENTIONS
- Code splitting React.lazy + Suspense.
- Zustand; persist auth/settings. Theme local-first (`uiStore`).
- API qua axios `api` (auto refresh). Raw fetch chỉ cho SSE (`storyApi`) + ShareMenu image.
- Styling Tailwind v4; KHÔNG hardcode màu — semantic token; canvas/SVG dùng `var(--token)`.
- Icons Lucide; forms controlled; i18n keys (VI khớp EN shape). **BẮT BUỘC: mọi chuỗi hiển thị phải qua `t.*`; KHÔNG hardcode chuỗi (kể cả tiếng Việt) trong component. Thêm key ở `i18n/en/*` (chuẩn) + `i18n/vi/*` (khớp shape); placeholder `{x}` dùng `.replace('{x}', …)`.**
- Modal luôn `title`. TypeScript strict, `@/`, no `any`.

## APPROVED ADDITIONS (2026)
`@fontsource/fraunces|newsreader|dm-sans|lora` — weight-level CSS import từ `src/main.tsx` (không `index.css`). Dependency khác cần approval + ghi vào mục APPROVED ADDITIONS trong file này.
- `@xyflow/react` (React Flow v12) — tổng quan bản đồ dạng cây trong lượt chơi (`PlayMapPage`, lazy chunk của trang map); đã duyệt khi nâng cấp UI/UX bản đồ (pan/zoom/fitView + custom node cards).

## ANTI-PATTERNS
- KHÔNG inline styles; KHÔNG hardcode Tailwind color.
- KHÔNG import backend code.
- KHÔNG `flex-shrink-0` (dùng `shrink-0`).
- KHÔNG `any`; KHÔNG thêm dependency chưa thảo luận.
- KHÔNG xoá test để pass.

## NOTES
- Vite proxy `/api` → `localhost:3001`. Env `VITE_`.
- 5 themes: `voyage` (Hồng Diệp, mặc định cục bộ), `ink` (Thủy Mặc), `sky` (Thiên Hải), `ember` (Tàn Hỏa), `astra` (Tinh Đồ) qua `data-theme`; nguồn chuẩn là `design-system/tokens/themes/catalog.json` (chạy `npm run themes` để sinh `themes.css`). Backend enum frozen ↔ `themeBridge` (ánh xạ 1-1). `uiStore` persist v4 tự migrate từ v3 (`mist/dusk/library/moon`).
- 57 color tokens/theme (surfaces/text/accent/semantic/highlight/muted/overlay/context hues/rarity/soft/graph/reader/combat) + display font + radius + light/dark mode. Contract test `__tests__/design-system/tokens.test.ts`.
- Banner & minh họa theo theme: `components/worlds/WorldsHeroArt.tsx` + `themeBannerScenes.ts` (canvas động tách lớp nền `*-backdrop.webp` + cắt thực thể vật lý trên `/worlds`, hỗ trợ pause & reduced motion) và `components/journal/` (`ThemeArtwork`, `BookplateFallback`, `BookBrand`, `BrandMark`, `journal.css`) dùng ảnh 16:9 HD trong `src/assets/themes/` và `src/assets/landing/valley.webp`. Cả ảnh tĩnh và lớp động dùng `design-system/painting.ts` để giảm nhiễu, giữ nét và lấy mẫu theo kích thước hiển thị. Giữ khớp tọa độ giữa tranh, lớp nền và mặt nạ chuyển động. Thủy Mặc dùng tranh 1344 × 756, bốn chủ đề khác dùng 1672 × 941. Thiên Hải và Tàn Hỏa có nền cắt riêng cho rồng và áo choàng, Tinh Đồ chỉ dùng ánh sáng động trên tranh chính. Xem `docs/frontend/README.md` để biết tọa độ.
- Fonts self-hosted `@fontsource/*`, weight-level từ `src/main.tsx`.
- Reading font custom (Settings → Typography): `uiStore.readingFont` → `--font-read`.
- Game panel: Reader/Game là hai trạng thái của `/play/:id` tách bằng hash `#section-game` (đồng bộ từ `useLocation().hash` trong StoryReaderPage, ghi hash bằng router `navigate` — KHÔNG `window.history`+`hashchange`, pushState không bắn hashchange). Entry duy nhất là nút `Swords` trong floating dock reader (header segment KHÔNG có tab Game).
- **Map**: cây đa tầng MapNode — `MultiverseMapEditor` + `MapCustomizePage` (sửa cấp world, mặc định chỉ node world-level) và `PlayMapPage` (journal read-only trong lúc chơi, scope world + lượt hiện tại, node `undiscovered` hiện "Unknown"); text-based, hiển thị tier/diện tích/hướng/lân cận; di chuyển Dijkstra (`movementGraph`) + portal edge (giữa các world, cần teleport/sự kiện). Mạng lưới quan hệ (`RelationshipWebModal`) + Bản Đồ Định Mệnh (`FateThreadsPage`) cũng dựng trên `@xyflow/react` — cùng engine với map; `react-force-graph-2d` đã xoá.
- **Tests: 923 / 114 files.** tsc (tsconfig.app.json) + ESLint + build.
- **Movement read-only**: travel capability do AI/truyện quyết định — form tạo nhân vật và modal chi tiết chỉ hiển thị `MovementSummary` + chú thích AI-managed, không có editor/nút sửa, payload tạo không gửi `movement`.
- **World wizard/detail**: cả 3 bước template bắt buộc ≥1 mục hợp lệ mới qua bước/submit/lưu (khuyến khích 3–4 qua gợi ý), lỗi hiển thị inline qua `t.*`.
- **Khi đổi code: cập nhật docs/frontend (và docs/features/story-system nếu ảnh hưởng hiển thị story/map).**
