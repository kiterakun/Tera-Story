# Backend Knowledge Base

**Part of:** Tera-Story monorepo

## OVERVIEW
Express + MongoDB/Mongoose + TypeScript REST API serving the Tera-Story frontend. 31 route modules, AI agent system via Vercel AI SDK, game mechanic tools, in-memory image generation queue, and interactive world map generation.

## STRUCTURE
```
backend/src/
├── agents/          # AI agents: writer, image, context, support, map
│   └── prompts/     # System prompts (writer, context, support, map)
├── config/          # DB connection + app configuration
├── middleware/       # auth, errorHandler, validate, rateLimiter
├── models/          # Mongoose schemas (User, World, Character, Continent, etc.)
├── providers/       # LLM provider configs (OpenAI, Gemini, Anthropic)
├── routes/          # 31 route modules under /api
├── services/        # Business logic: story, combat, character, image
├── tools/           # Game mechanic tools called by agents (16 tools)
├── types/           # Shared TypeScript types/interfaces
├── utils/           # Utilities (logger, helpers)
└── __tests__/       # Centralized test directory
```

## WHERE TO LOOK
| Task | Location | Notes |
|------|----------|-------|
| Add API route | `routes/` | Mount in `src/index.ts` under `/api`; mount `/api/v1` before broad authenticated `/api` routers so public v1 endpoints remain public |
| Add AI agent | `agents/` | Export function with system prompt; use `prompts/` dir for prompts |
| Add game tool | `tools/` | Must implement `execute()` method; factory function pattern `makeXxxTool()` |
| Add Mongoose model | `models/` | Export interface + schema + model; soft-delete pre hooks |
| Add business logic | `services/` | Called by routes and agents |
| Add middleware | `middleware/` | Apply in `src/index.ts` |
| Debug auth flow | `middleware/auth.ts` | JWT cookie-based; v1 mirrored routers apply auth explicitly in `v1/router.ts` |
| Social contracts | `routes/friends.ts`, `routes/leaderboard.ts`, `v1/share.ts` | Friends blocked list, leaderboard route aliases, share token envelope |
| Map features | `routes/map.ts` | Interactive world map — Voronoi regions, 3-level zoom |
| Whispers | `routes/whispers.ts` | AI-generated world whispers. Sanitizes non-ObjectId `relatedEntityId` (LLM slugs) before caching. |
| Daily check-in | `routes/daily.ts` | Daily login streak, quests, rewards |

## CONVENTIONS
- **Routes**: Resource-based grouping (e.g., `worlds.ts`, `characters.ts`, `playthroughs.ts`)
- **Services**: Class-based, injected via constructor or imported directly
- **Models**: Mongoose with TypeScript interfaces; use `returnDocument: 'after'` and `.lean()` for reads
- **Error handling**: Throw custom errors (`NotFoundError`, `ValidationError`, etc.), handled by error middleware
- **Response format**: `{ status: 'success'|'error', data?: unknown, message?: string }`; `/api/v1` JSON responses are wrapped by `middleware/responseEnvelope.ts`, while binary/file `res.send()` responses bypass the envelope
- **Auth**: JWT in httpOnly cookies; `authLimiter` for login/register, `apiLimiter` for general
- **Social routes**: Friends support accepted friends, pending requests, blocked users, block/unblock. Leaderboards use `/api/leaderboard/:type` with `scope=friends|global` and `period=weekly|alltime`; query `?type=` remains as compatibility. V1 share uses `/api/v1/playthroughs/:id/share` and public `/api/v1/share/token/:token`.
- **Testing**: Vitest + MongoDB Memory Server; centralized `__tests__/` with mirror structure
- **LLM output sanitization**: When caching LLM-generated data with ObjectId fields (e.g. whispers `relatedEntityId`), sanitize non-ObjectId values (slugs like `"gieng_can_dau_lang"`) before persisting — the LLM may return slugs instead of 24-char hex ObjectIds, causing CastError.

## ANTI-PATTERNS
- **DO NOT** import server code from frontend or vice versa
- **DO NOT** commit `.env` files — use `.env.example` as template
- **DO NOT** use `any` type — proper interfaces/types exist in `types/`
- **DO NOT** skip validation — use Mongoose schema validation + Zod for API input
- **DO NOT** persist LLM-generated ObjectId fields without sanitization — LLMs may return slugs (e.g. `"gieng_can_dau_lang"`) that cause CastError

## NOTES
- `uploads/images/` is gitignored; created at runtime
- Rate limits: 15 req/15min for auth, 100 req/15min for API
- ts-node-dev for development with `--respawn --transpile-only`
- **Image providers**: `imageAgent.generateImage` branches on `imageConfig.provider`. `openai`/`custom` → OpenAI-compatible `POST {baseUrl}/images/generations`. `nvidia` → `generateNvidiaImage` posts to `{baseUrl}/{model}` (default base `https://ai.api.nvidia.com/v1/genai`, e.g. model `black-forest-labs/flux-3-image-klein`) with `{prompt,width,height,steps:50}` and parses the image from `artifacts[].base64` (NIM) / `data[].b64_json` (OpenAI-compatible) / `image` (base64 or url) / `b64_json` / `url` / `images[]`. If the safety filter returns an empty artifact (`finishReason=CONTENT_FILTERED`), it degrades to a short `buildMinimalImagePrompt` then a name-free `buildGenericImagePrompt`; on an unrecognised shape it logs the response keys + body preview. `modelCheckService.checkModel` short-circuits `nvidia` (image-only, no chat ping).
- **Image queue dedupe**: `queueImageGeneration` skips a new job when one is already pending/processing for the same `entityType`+`entityId`, or one completed within 2 minutes — preventing duplicate/looping generations. The manual `POST /api/images/regenerate` route passes `force=true` to bypass the guard (intentional re-roll).
- **Image prompt style**: `buildImagePrompt` front-loads a strong `NO_TEXT_LEAD` (diffusion models weight early tokens most), appends a shared `GAME_ART_STYLE` (consistent "Game Art / Art Assets" rendering) and a `NO_TEXT_RULE` to every entity type, so images stay text-free and visually consistent. World art is framed as an establishing matte-painting shot with the world name unquoted (so it isn't rendered as a title) plus no-title/no-typography/no-runes rules. If a provider's safety filter rejects the prompt, `generateNvidiaImage` degrades gracefully: rich → `buildMinimalImagePrompt` (names the entity) → `buildGenericImagePrompt` (no name/description, for when the name trips the filter or the account is rate-limited). The failure log includes the entity name.
- **Masked API keys**: `PUT /api/settings/ai` treats a masked key (`sk-****1234` / `****`, see `isMaskedApiKey`) as "no change" and keeps the stored encrypted key — editing only model/baseUrl must not wipe it.
- **Auth refresh**: a missing/expired access-token cookie yields `401 {code:'token_expired'}` (even "No token provided"); `/auth/refresh` clears stale cookies (`clearAuthCookies`) when the refresh token is invalid.
- **Chapter metadata / new-entity snapshot**: `statefulOrchestrator.runContextPhase` persists `metadata.contextTokens` from the context agent's `usage.inputTokens` (with `totalTokens` → chars/4 estimate fallback so it is never 0). After the tools phase, `runToolsPhase` fills the chapter's `newCharacters` / `newItems` / `newSpecialItems` from entities whose `createdInChapterId` matches the chapter (idempotent — the tools phase deletes/recreates them on retry).
- **Memory inspector endpoint**: `GET /api/v1/playthroughs/:id/memory` returns everything the context agent loads into memory — world + resource templates, arcs (with chapter counts) + current-arc chapters (index/status/contextTokens), characters (with dynamicStats/resources), items, special items, organizations, relationships (resolved names), mature consequences, and the current location. Items/special items are scoped by `playthroughId` only (no `userId` field) — the old query filtered by `userId` and never returned them.
- **Chapter changes endpoint**: `GET /api/playthroughs/:playthroughId/chapters/:chapterId/changes` summarizes what a chapter introduced vs. the previous one — new characters/items/special items/organizations (via `createdInChapterId`) and travel (the destination from the chosen choice's `travelTo`, mirroring `runTravelPhase`). Frontend: `ChapterChangesModal` opened by a "What changed this chapter?" button at the end of the chapter in `ReaderContent`.
- **Items & special items belong to the protagonist**: items and special items are always the protagonist's possessions/abilities (shown together in the reader's Inventory). The `createItem` / `createSpecialItem` / `updateItem` / `updateSpecialItem` tools no longer take `ownerName` (no owner transfer), and the context agent no longer emits `[owned by …]` / an `owner` field. The `ownerId` DB field and the `…/special-items/by-owner/:characterId` route remain for backward compatibility but are no longer written by generation.
