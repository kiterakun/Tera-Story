# Backend

Express + MongoDB/Mongoose + TypeScript REST API. AI agent qua Vercel AI SDK. 31 route modules mount dưới `/api`; `/api/v1` mount trước router auth rộng để endpoint public (share) vẫn public.

## Cấu trúc
```
backend/src/
├── agents/          # writer, context, support, map, image (+ prompts/)
├── config/          # DB + app config
├── middleware/      # auth, errorHandler, validate, rateLimiter
├── models/          # 30+ Mongoose models
├── providers/       # LLM registry (openai/anthropic/google/custom) + reasoning mapping; image provider tách riêng
├── routes/          # 31 route modules
├── services/        # business logic (story/, mapGeometry, forkService, …)
├── tools/           # 16+ AI SDK tools
├── types/           # shared types
├── utils/           # ownership, logger, jsonExtractor, AppError, entityStats
├── v1/              # share tokens + response envelope
└── __tests__/       # Vitest + MongoDB Memory Server
```

## Điểm quan trọng
- **Story System** (agent/tool/workflow/context/snapshot/map): xem [docs/features/story-system](../features/story-system/README.md).
- **Response**: `{status, data?, message?}`; `/api/v1` JSON bọc `responseEnvelope`, binary `res.send()` passthrough.
- **Auth**: JWT httpOnly cookie; `authLimiter`/`apiLimiter`/`storyLimiter`.
- **Ownership**: mọi resource theo playthrough verify qua `utils/ownership.ts`.
- **Models**: `returnDocument:'after'`, `.lean()` cho read; soft-delete pre-hooks (`deletedAt`/`archivedAt`).
- **LLM sanitization**: ObjectId fields (vd whispers `relatedEntityId`) sanitize slug trước khi persist.
- **Per-user keys**: provider key từ `UserSettings.aiSettings` (mã hoá `ENCRYPTION_KEY`), không dùng env server. Tách hai nhóm provider: **LLM agents** (context/writer/support: `openai`/`anthropic`/`google`/`custom`, kèm tuỳ chỉnh **reasoning** `effort` + `thinkingBudget` map sang `providerOptions` theo provider trong `providers/registry.ts`) và **image agent** (`openai`/`google`/`nvidia`).
- **Image**: queue in-memory; provider openai (`/images/generations`), google (AI SDK `google.image()`), nvidia (`POST {baseUrl}/{model}`).
- **Character stats**: `POST /playthroughs/:id/characters` nhận `dynamicStats` (tùy chọn) → `characterService.buildDynamicStatsFromInput` validate theo `world.resourceTemplates` (number range, enum options, pool maxV, object con đệ quy); thiếu thì dùng default.

## Testing
Vitest + MongoDB Memory Server. Test tập trung `__tests__/` mirror cấu trúc. Full suite hiện **745 test / 65 files**. `tsc`, `eslint`, `build` phải sạch.

## Khi thay đổi
Cập nhật docs/features/story-system nếu đụng agent/tool/workflow/map. Giữ `AGENTS.md` (backend) đồng bộ.