# PROJECT KNOWLEDGE BASE

**Part of:** Tera-Story monorepo · **Branch:** master

> Chi tiết kiến trúc & tính năng nằm ở `docs/`. **Mỗi thay đổi code phải cập nhật docs tương ứng trong cùng commit.** Xem [docs/README.md](docs/README.md).

## OVERVIEW
Tera-Story — nền tảng truyện tương tác AI. Backend (Express + MongoDB/Mongoose + TS) phục vụ React SPA (Vite + TailwindCSS v4 + Zustand). AI agent (writer, context, support, map, image) qua Vercel AI SDK. Địa lý là cây đa tầng MapNode (parentId + level tuyệt đối + tierType: multiverse/world/planet/super-continent/region/location; quy mô world.multiverse|world|planet|super-continent; area ước lượng theo đơn vị tuỳ chỉnh, toạ độ lồng [0,1], cạnh đối xứng + portal edge cho di chuyển đặc biệt).

## STRUCTURE
```
Tera-Story/
├── backend/   # Express REST API (xem backend/AGENTS.md, docs/backend/)
├── frontend/  # React SPA (xem frontend/AGENTS.md, docs/frontend/)
└── docs/      # Tài liệu kiến trúc & tính năng (docs/README.md)
```

## WHERE TO LOOK
| Task | Location |
|------|----------|
| Kiến trúc tổng quan | `docs/architecture.md` |
| Story System (agent/tool/workflow/context/snapshot/map) | `docs/features/story-system/` |
| Backend routes/models/services | `docs/backend/README.md` |
| Frontend pages/components/stores | `docs/frontend/README.md` |
| Landing page, truyện đọc thử và ảnh minh họa | `docs/frontend/landing.md` |
| Map đa tầng (đã triển khai) | `docs/features/story-system/map-geography.md` |

## CORE SYSTEMS (tóm tắt — chi tiết ở docs/features/story-system/)
- **WorldSnapshot**: nguồn sự thật tất định, build 1 lần/chương và persist vào generation state để resume dùng lại; chỉ gồm node world-level + node của lượt hiện tại (+ `travelStatus`, `pendingEchoes`); dùng chung Context + Writer P1/P2 qua `buildMapGeographyBlock`.
- **Luồng**: prepare → buildSnapshot (persist để resume dùng lại) → context → writing → tools → post_effects → travel → complete.
- **Map**: cây MapNode đa tầng (multiverse/world/planet/super-continent/region/location); `area` ước lượng theo `areaUnit` (region triệu km² → super-continent/planet tỷ km²; world/multiverse unbounded), pos [0,1] lồng, neighbor đối xứng; undiscovered = tồn tại nhưng player chưa biết; di chuyển Dijkstra tier-aware (cha→con rẻ, high-tier/cross-branch = không gian vũ trụ `SPACE_KM`, chỉ range 0/teleport vượt) + portal edge; **rào cản tạo node**: không vượt trần world, đúng 1 bậc dưới cha, cha cùng world.
- **Context/Writer**: Context diễn giải; Writer P1 viết prose (có GEOGRAPHY + status); Writer P2 tools + choices (có LOCATION GRAPH ID). Cả 3 dùng chung `mapTreeRender.buildMapGeographyBlock()` → in **toàn bộ cây map** + dynamicStats/mandatory của node hiện tại, tổ tiên và node cùng bậc.
- **Dynamic stats**: number/text/progress/enum/pool/object; init từ `resourceTemplates` + `organizationTemplates` (snapshot giữ cấu trúc `IStatRef`: pool `v/maxV`, object lồng nhau). Pool: `template.max` là trần cứng, `maxV` là tối đa hiện tại của từng thực thể. **World bắt buộc có cả 3 loại template ≥1** (resource/organization/special-item categories; khuyến khích 3–4). **Protagonist đủ toàn bộ template** (strict build); **NPC/tổ chức là subset AI chọn** (chỉ key được gửi mới lưu, pool gửi số thuần = `v=maxV`, `{value,maxV}` khi đã thương). `updateStats` backfill stat thuộc template mà sheet chưa có. **Combat**: AI khai HP lúc `initiateCombat` — sheet nhân vật cũ thắng, nhân vật tạo cùng chương tin số khai, không có stat máu thì dùng số diễn hoá cho encounter **không phát sinh chỉ số mới** (`resolveHealthStat`: pool máu → number máu; không fallback pool đầu). Sync cuối combat ghi cả `currentHp` + trần.
- **Entity archive**: archivedAt null (pre-hooks); archive/restore.
- **Organization**: dynamicStats, memberIds, goals, structure, status.
- **Two-pass writer**: P1 prose (entity markup, dừng ở đây), P2 tools (19 tools, tối đa 3 steps để sửa call lỗi) + generateChoices (retry/LLM/static fallback).
- **Resumable state machine**: ChapterGenerationState; withAgentRetry; resume; postChapterEffects idempotent.
- **Theme**: 5 themes × 57 color tokens + font/radius/mode (`voyage`/`ink`/`sky`/`ember`/`astra` — Hồng Diệp, Thủy Mặc, Thiên Hải, Tàn Hỏa, Tinh Đồ) sinh từ `catalog.json` → `themes.css`; backend enum FROZEN (5 mã wire cũ) ↔ `themeBridge`; `uiStore` persist v4 tự migrate từ v3.

## CONVENTIONS
- TypeScript strict, `noUncheckedIndexedAccess`; path alias `@/` → `src/`.
- Mongoose: `returnDocument:'after'`, `.lean()`; soft-delete pre-hooks.
- API response `{status, data, message}`; `/api/v1` dùng responseEnvelope.
- Zustand persist cho settings/auth.
- Tailwind v4; KHÔNG hardcode màu — dùng semantic token classes.
- Git commit `type: description` (feat/fix/refactor/chore).
- AI tools: factory `makeXxxTool(params)` → `tool()` + Zod.
- LLM output: sanitize ObjectId slug trước khi persist.

## SECURITY (enforced)
- Ownership mọi resource playthrough qua `utils/ownership.ts`.
- Progression derive `userId` từ JWT, không tin body.
- SSE auth đọc claim `id`; verify ownership.
- Idempotency combat/achievement/postChapterEffects.
- Rate limit: auth 15/15min, api 100/15min, story limiter.

## APPROVED FRONTEND ADDITIONS (2026)
`@fontsource/fraunces`, `@fontsource/newsreader`, `@fontsource/dm-sans`, `@fontsource/lora` (self-hosted, weight-level CSS từ `src/main.tsx`). Dependency khác cần orchestrator approval + ghi vào mục APPROVED FRONTEND ADDITIONS trong file này.

## ANTI-PATTERNS
- KHÔNG dùng `new: true` (dùng `returnDocument:'after'`).
- KHÔNG `as any`/`@ts-ignore`/`@ts-expect-error`.
- KHÔNG `flex-shrink-0` (dùng `shrink-0`).
- KHÔNG hardcode Tailwind color.
- KHÔNG thêm dependency chưa thảo luận.
- KHÔNG xoá test để suite pass.
- KHÔNG tạo entity tầm thường trong tools.
- KHÔNG dùng `Modal` thiếu `title`.

## COMMANDS
```bash
cd backend && npm run dev | build | lint | test
cd frontend && npm run dev | build | lint | test
```

## NOTES
- CI: GitHub Actions (lint+test+build, Node 22).
- Backend tests: MongoDB Memory Server. **Backend 837 test / 81 files; Frontend 920 test / 113 files.**
- Per-user provider keys từ `UserSettings.aiSettings` (mã hoá `ENCRYPTION_KEY`).
- i18n EN/VI custom hook. **MỌI chuỗi hiển thị cho người dùng PHẢI qua `t.*` (i18n), KHÔNG hardcode chuỗi (kể cả tiếng Việt) trong component.** Thêm key ở `i18n/en/*` (nguồn chuẩn) + `i18n/vi/*` (khớp shape). Placeholder như `{name}` dùng `.replace('{name}', …)`.
- **Khi đổi code: cập nhật docs/ + AGENTS.md; docs và codebase luôn khớp.**
