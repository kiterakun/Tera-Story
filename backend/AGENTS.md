# Backend Knowledge Base

**Part of:** Tera-Story monorepo

> Chi tiết ở `docs/backend/` và `docs/features/story-system/`. **Mỗi thay đổi code phải cập nhật docs trong cùng commit.**

## OVERVIEW
Express + MongoDB/Mongoose + TypeScript REST API. 32 route modules dưới `/api`; AI agent qua Vercel AI SDK; bản đồ đa tầng MapNode (multiverse/world/planet/super-continent/region/location, cây đệ quy + di chuyển Dijkstra + portal edge). `World.mapScale` bắt buộc; world-level cấm `location` (spawn tự seed skeleton khi rỗng, node cấp world mặc định `undiscovered`); catalogue world template tạm trống (routes/UI giữ nguyên).

## STRUCTURE
```
backend/src/
├── agents/          # writer, context, support, map, image (+ prompts/)
├── config/          # DB + app config
├── jobs/            # scheduled jobs (daily reset)
├── middleware/      # auth, errorHandler, validate, rateLimiter
├── migrations/      # runner + migrations đánh số (npm run migrate)
├── models/          # 28 Mongoose models
├── providers/       # LLM registry (openai/anthropic/google/custom) + reasoning → providerOptions
├── routes/          # 32 route modules
├── scripts/         # migrate / seed entrypoints
├── seed/            # world templates (catalogue tạm trống) + demo seed
├── services/        # story/, mapGeometry, forkService, …
├── tools/           # 19 AI SDK tools cho Writer Pass 2
├── types/           # shared types
├── utils/           # ownership, logger, jsonExtractor, AppError, entityStats
├── v1/              # share tokens + response envelope
└── __tests__/       # Vitest + MongoDB Memory Server
```

## WHERE TO LOOK
| Task | Location | Notes |
|------|----------|-------|
| Story system | `services/story/`, `agents/` | Xem `docs/features/story-system/` |
| Map/Geography | `routes/map.ts`, `agents/mapAgent.ts`, `services/story/mapGeometry.ts` | area ước lượng theo `areaUnit`, toạ độ [0,1], cạnh đối xứng |
| Add route | `routes/` | mount `src/index.ts`; `/api/v1` trước router auth rộng |
| Add agent | `agents/` | prompt ở `prompts/` |
| Add tool | `tools/` | factory `makeXxxTool()` + `execute()` |
| Add model | `models/` | soft-delete pre-hooks |
| Social | `routes/friends.ts`, `routes/leaderboard.ts`, `v1/share.ts` | |
| Whispers | `routes/whispers.ts` | sanitize slug `relatedEntityId` |
| Daily | `routes/daily.ts` | |

## CONVENTIONS
- Routes resource-based; services class/module; models `returnDocument:'after'` + `.lean()`.
- Error: custom errors (AppError…) qua error middleware.
- Response `{status, data, message}`; `/api/v1` JSON bọc `responseEnvelope`, binary passthrough.
- Auth JWT httpOnly cookie; `authLimiter`/`apiLimiter`/`storyLimiter`.
- Testing Vitest + MongoDB Memory Server, `__tests__/` mirror.
- LLM ObjectId fields: sanitize slug trước persist.

## ANTI-PATTERNS
- KHÔNG import server code từ frontend (và ngược lại).
- KHÔNG commit `.env` (dùng `.env.example`).
- KHÔNG `any`.
- KHÔNG bỏ validation (Mongoose + Zod).
- KHÔNG persist ObjectId LLM chưa sanitize.

## NOTES
- `uploads/images/` gitignored.
- Rate limit: auth 15/15min, api 100/15min; `app.set('trust proxy', 1)` key theo IP thật sau proxy Render.
- ts-node-dev `--respawn --transpile-only`.
- **Image**: `imageAgent.generateImage` branch theo provider ảnh (openai → `/images/generations`; google → AI SDK `google.image()`; nvidia → `POST {baseUrl}/{model}`; custom → OpenAI-compatible `POST {baseUrl}/images/generations`, bắt buộc `baseUrl`, chỉ tham số chuẩn OpenAI). Queue dedupe (entityType+entityId, 2 phút). `buildImagePrompt`: NO_TEXT_LEAD + GAME_ART_STYLE lõi (composition/background tách theo từng loại — character bust/1 subject, item+special-item icon trên nền tối, world vista rộng không lặp world-hint, organization luôn crest đối xứng với type truyền qua `category`); description clamp 400 ký tự word-boundary; caller character luôn ghép description+appearance. NVIDIA degrade rich→minimal→generic khi safety filter (provider khác chưa có degrade này).
- **Provider tách nhóm**: LLM agents (context/writer/support) chỉ `openai`/`anthropic`/`google`/`custom` + reasoning (`effort`/`thinkingBudget` → `providerOptions`); imageAgent chỉ `openai`/`google`/`nvidia`/`custom` (custom = endpoint ảnh tương thích OpenAI).
- **Masked API keys**: `PUT /api/settings/ai` giữ key đã lưu khi mask.
- **Auth refresh**: 401 `token_expired`; `/auth/refresh` clear stale cookies.
- **Chapter metadata**: `runContextPhase` persist `metadata.contextTokens`; `runToolsPhase` điền newCharacters/newItems/newSpecialItems. Snapshot tất định được persist vào `ChapterGenerationState.snapshot` và dùng lại khi resume; state kẹt `running` >20 phút được coi là abandoned.
- **Memory inspector**: `GET /api/v1/playthroughs/:id/memory`.
- **Chapter changes**: `GET /api/playthroughs/:pid/chapters/:cid/changes`.
- **Items & special items thuộc protagonist**; context không còn `ownerName`/`owner`.
- **Tests: 837 / 81 files.** tsc/lint/build sạch.
- **World templates bắt buộc**: `POST /worlds` cần cả 3 loại (resource ≥1, organization ≥1 mỗi loại ≥1 stat, special-item categories ≥1); PUT không xoá sạch được loại nào. `enrichWorld` retry 1 lần khi thiếu loại.
- **Stats AI**: NPC/tổ chức = subset (không điền default, giá trị invalid bị loại thì stat trống cũng bị loại khỏi sheet); protagonist qua REST = strict đủ template theo sự hiện diện của key; `mergeAiStatsWithTemplates` (chỉ `updateOrganization` dùng) gửi số thuần cho pool chỉ đổi `v` theo cap hiện tại — cap chỉ đổi khi gửi `maxV`; `createSpecialItem`/`createOrganization` reject khi category/type/required/enum sai (kèm danh sách hợp lệ).
- **`movement` là AI-managed**: REST `POST/PUT /characters` bỏ qua field `movement` từ client (chỉ story tools set); UI chỉ hiển thị read-only.
- **Khi đổi code: cập nhật docs/backend + docs/features/story-system.**