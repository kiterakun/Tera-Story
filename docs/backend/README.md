# Backend

Express + MongoDB/Mongoose + TypeScript REST API. AI agent qua Vercel AI SDK. 32 route modules mount dưới `/api`; `/api/v1` mount trước router auth rộng để endpoint public (share) vẫn public.

## Cấu trúc
```
backend/src/
├── agents/          # writer, context, support, map, image (+ prompts/)
├── config/          # DB + app config
├── jobs/            # scheduled jobs (daily reset)
├── middleware/      # auth, errorHandler, validate, rateLimiter
├── migrations/      # migration runner + các migration đã đánh số (chạy bằng `npm run migrate`)
├── models/          # 28 Mongoose models
├── providers/       # LLM registry (openai/anthropic/google/custom) + reasoning mapping; image provider tách riêng
├── routes/          # 32 route modules
├── scripts/         # migrate / seed entrypoints
├── seed/            # world templates (catalogue tạm trống) + demo seed
├── services/        # business logic (story/, mapGeometry, forkService, …)
├── tools/           # 19 AI SDK tools cho Writer Pass 2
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
- **Per-user keys**: provider key từ `UserSettings.aiSettings` (mã hoá `ENCRYPTION_KEY`), không dùng env server. Tách hai nhóm provider: **LLM agents** (context/writer/support: `openai`/`anthropic`/`google`/`custom`, kèm tuỳ chỉnh **reasoning** `effort` + `thinkingBudget` map sang `providerOptions` theo provider trong `providers/registry.ts`) và **image agent** (`openai`/`google`/`nvidia`/`custom`).
- **Image**: queue in-memory; provider openai (`/images/generations`), google (AI SDK `google.image()`), nvidia (`POST {baseUrl}/{model}`), custom (endpoint tương thích OpenAI bất kỳ: `POST {baseUrl}/images/generations`, bắt buộc `baseUrl`, chỉ gửi tham số ảnh chuẩn OpenAI — không `num_inference_steps`/`response_format` như nhánh openai). Prompt: `buildImagePrompt` với NO_TEXT đầu/cuối + style lõi dùng chung, composition/background riêng theo loại entity (character: bust giữa khung + 1 subject; item/special-item: icon giữa khung trên nền tối, category của special-item nằm trong subject; world: vista rộng, không lặp lại world-hint vì entity chính là world; organization: luôn crest đối xứng giữa khung, type của org truyền qua `category`); description được clamp 400 ký tự tại word boundary; caller character/script luôn ghép `description + appearance` để portrait dùng đúng ngoại hình đã mô tả. Degrade rich→minimal→generic khi safety filter hiện chỉ có ở NVIDIA.
- **Character stats**: `POST /playthroughs/:id/characters` nhận `dynamicStats` (tùy chọn) → `characterService.buildDynamicStatsFromInput` validate theo `world.resourceTemplates` (number range, enum options, pool maxV, object con đệ quy); thiếu thì dùng default.

## Testing
Vitest + MongoDB Memory Server. Test tập trung `__tests__/` mirror cấu trúc. Full suite hiện **793 test / 75 files**. `tsc`, `eslint`, `build` phải sạch.

## Khi thay đổi
Cập nhật docs/features/story-system nếu đụng agent/tool/workflow/map. Giữ `AGENTS.md` (backend) đồng bộ.