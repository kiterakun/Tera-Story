# Frontend

React SPA: Vite + TailwindCSS v4 + Zustand. Bản đồ hiển thị dạng cây text (editor + journal trong lúc chơi). Consume REST API backend.

## Cấu trúc
```
frontend/src/
├── components/      # Layout, game (7 tabs + Memory Inspector trong Director), story-reader, social, daily, whispers, echoes, fate, world-create, map, journal, worlds
├── pages/           # route pages (lazy)
├── stores/          # Zustand: auth, story, settings, ui, draft, world
├── services/        # axios API clients (api.ts, mapApi, storyApi, discoverApi, …)
├── hooks/           # useChapterGeneration, useWhispers, useArchive, useSSE, …
├── types/           # entity/story/combat/theme types
├── utils/           # themeBridge, url
├── i18n/            # en/, vi/ (TS modules per namespace)
├── design-system/   # tokens/themes (5×57 từ catalog.json → themes.css), primitives, colors.ts, themeArtwork.ts
├── lib/             # toast
└── __tests__/       # Vitest + Testing Library
```

## Điểm quan trọng
- **[Landing page](landing.md)** — Trang chủ công khai có bản chơi thử bốn bước, minh họa màu nước, hỏi đáp và tùy chọn ngôn ngữ cho khách.
- **Map UI**: `components/map/MultiverseMapEditor.tsx` (cây MapNode dạng canvas `@xyflow/react`: click mở modal sửa node/AI draft, chưa khoá mới sửa được; `locked` → read-only), `services/mapApi.ts` (`getMapTree(worldId, playthroughId?)`, `createMapNode/updateMapNode/deleteMapNode/generateMapDraft`), `pages/MapCustomizePage.tsx` (world-level), `pages/PlayMapPage.tsx` (tổng quan cây read-only trong lúc chơi tại `/playthroughs/:playthroughId/map`: `@xyflow/react` + `components/map/MapTreeCanvas/MapNodeCard/MapNodeDetailModal/mapTreeLayout`, pan/zoom/fit, mặc định mở đường tới node hiện tại, node `undiscovered` là thẻ sương mù “Unknown” ẩn subtree, click mở modal chi tiết; không sửa node). `MultiverseMapEditor` tự chuyển read-only khi API tree báo `locked` (world đã có lượt chơi).
- **Layout/nav theo URL**: một header sticky duy nhất (`AppHeader`: hàng global + hàng segment ngữ cảnh 44px khi đang ở world/playthrough; mobile playthrough dùng `MobileContextNav` đáy màn hình thay hàng segment). `Layout` nằm **ngoài** `<Routes>` nên resolve `worldId/playthroughId` từ pathname bằng regex và truyền qua prop cho header (không dựa vào `useParams` trong shell). Chiều cao shell dùng chung qua biến CSS `--shell-h`/`--shell-offset` trong `index.css` — mọi `sticky`/`calc(100dvh-…)` trong trang phải dùng biến này, không hardcode số thần kỳ. Token màu danger có thêm `danger-ink` (chữ trên nền danger, đối lập ≥4.5:1 từng theme) và alias destructive/error trong `tailwind.config.ts`. Phase sinh chapter hiển thị từ `generationState.currentPhase` (poll) đồng bộ vào `streamPhase`, cộng SSE `phase` ở từng mốc từ orchestrator — overlay không kẹt ở `context` khi đang `writing`. Khi đang sinh, cột đọc giữ chương đọc-được gần nhất (placeholder rỗng không thay thế), streaming nối sau nội dung, và khu vực choices được chừa chỗ để không nhảy layout. Tab segment world dạng hash (`#section-overview`/`#section-playthroughs`): React Router điều hướng bằng `pushState` nên trình duyệt không tự nhảy anchor — trang sở hữu section phải tự cuộn bằng `utils/scrollToSection.ts` (WorldDetailPage nghe `location.hash`, kể cả deep-link chờ dữ liệu tải xong nhờ dep `worldLoaded`; bấm lại tab đang active — URL không đổi nên không có effect nào chạy — do chính tab đó xử lý trong `AppHeader`). Reader/Game là hai trạng thái của cùng `/play/:id` phân biệt bằng hash `#section-game` (Game = mở GamePanel drawer, Reader = đóng): StoryReaderPage đồng bộ panel từ `useLocation().hash` với mọi thao tác qua router `navigate` — không dùng `window.history` + listener `hashchange` vì điều hướng `pushState` của React Router không bắn `hashchange` (tab chết không bấm được); `MobileContextNav` cũng chỉ sáng active đúng một trong hai. Header redesign: hàng global là breadcrumb 2 mức (gốc ngữ cảnh › tên entity, mũi tên quay về là link gốc) thay logo khi có ngữ cảnh; hàng segment là pill nổi (`bg-surface` + `shadow-2` + ring accent) thay vì block tô nền. `MobileContextNav` gọn lại: bỏ nút Game (dock reader là entry duy nhất của Game panel), thêm Sợi định mệnh + Biên niên sử, Exit renamed "Về lượt chơi" (reader page tự có đường về thế giới qua header breadcrumb). Header segment playthrough KHÔNG có tab Game — nút Game nằm trong floating dock của reader page (`Swords`, cùng hash `#section-game`). **Bộ đồ hoạ graph thống nhất React Flow**: `RelationshipWebModal` (Mạng lưới quan hệ trong Game panel) và `FateThreadsPage` (Bản Đồ Định Mệnh) đều dựng trên `@xyflow/react` như map — card node + smoothstep edge + pan/zoom/fit, ghost branch hiện cạnh dashed có label choice text, click mở peek; `react-force-graph-2d` đã bị xoá khỏi dependencies. Nút zoom/fit trên `MapTreeCanvas` (playthrough map) thu nhỏ 40→32px (h-8 w-8, icon 14px) cho khỏi che map. `ResizeObserver` stub trong `__tests__/setup.ts` để mọi canvas xyflow mount được dưới jsdom.
- **Multiverse map**: `World.mapScale` (multiverse|world|planet|super-continent, **bắt buộc** — form luôn chọn, mặc định `world`) → `MultiverseMapEditor`. World create có bước chọn quy mô; sau khi tạo world đa tầng → chuyển thẳng `/worlds/:id/map/customize`. Editor world-level dừng ở `region` (không thêm `location`), ẩn ô diện tích cho `multiverse`/`world`.
- **World area**: `World.totalArea` + `areaUnit` (default km²); ô nhập + preset đơn vị ở create form (ẩn với multiverse/world); hiển thị ở WorldDetailPage.
- **Object stats/templates**: `DynamicStatDisplay` render object đệ quy (kèm badge số con, object rỗng vẫn hiện); `ResourceTemplateSummary` render template object đầy đủ ở WorldDetailPage; `ResourceTemplateEditor.ObjectChildrenEditor` cho sửa default/min/max/options của từng trường con. `ResourceTemplateEditor` (create + edit world): pool hiện default + max (không còn rơi xuống input đơn), min/max/progress có hint, và `DisplayFormatField` cho **preview trực tiếp** thay `{v}` bằng default value (không phải tự hiểu `{v}`).
- **Character create stats**: `CharacterStatsEditor` (components/character) cho chỉnh chỉ số ban đầu (number/text/enum/pool/object đệ quy); `characterStats.ts` (`buildDefaultStats`/`mergeSuggestedStats`) mirror default backend; `CharacterCreatePage` gửi `dynamicStats` (backend `buildDynamicStatsFromInput` validate theo template); AI `enrichCharacter` merge `suggestedStats`.
- **Theme**: 5 themes × 57 color tokens + display font + radius + light/dark mode (`voyage`/`ink`/`sky`/`ember`/`astra` — Hồng Diệp mặc định cục bộ, Thủy Mặc, Thiên Hải, Tàn Hỏa, Tinh Đồ); nguồn chuẩn tại `design-system/tokens/themes/catalog.json`, sinh `themes.css` qua `npm run themes`; không hardcode màu; `utils/themeBridge.ts` map 1-1 ↔ backend enum đóng băng; `uiStore` persist v4 tự migrate từ v3. Minh họa 16:9 HD + lớp nền tách thực thể (`*-backdrop.webp`) ở `src/assets/themes/` cho `components/worlds/WorldsHeroArt.tsx` + `themeBannerScenes.ts` (canvas động tách thực thể có nút dừng + reduced motion) và `components/journal/` (`ThemeArtwork`, `BookplateFallback`, `BookBrand`).
- **State**: Zustand; persist cho auth/settings. Theme local-first (`uiStore`).
- **API**: mọi call qua axios `api` (auto refresh 401). Ngoại lệ raw fetch: SSE stream (`storyApi`), ShareMenu image download.
- **Settings AI**: Image Agent có thêm provider `custom` (OpenAI-compatible) — khi chọn Custom, hint dưới ô Base URL giải thích cần endpoint có `POST /images/generations` (`customImageProviderHint`, EN+VI).
- **i18n**: keys, không inline; VI khớp EN shape (`LocaleShape`/`DeepLocale`). **Mọi chuỗi hiển thị phải qua `t.*`; KHÔNG hardcode (kể cả tiếng Việt). Key mới: thêm vào `i18n/en/*` (chuẩn) + `i18n/vi/*` (khớp shape); placeholder `{x}` dùng `.replace('{x}', …)`.**
- **Fonts**: `@fontsource/*` weight-level CSS import từ `src/main.tsx` (không `index.css`).
- **Modal**: luôn truyền `title`.

## Testing
Vitest + Testing Library. Full suite hiện **920 test / 113 files**. `tsc` (tsconfig.app.json) + ESLint + build phải sạch.

## Khi thay đổi
Nếu đụng cách hiển thị dữ liệu story/map, cập nhật docs/backend + docs/features/story-system. Giữ `AGENTS.md` (frontend) đồng bộ.
