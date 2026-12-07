# Workflow sinh chương (state machine)

`statefulOrchestrator.runGenerationFromState` điều phối các phase theo `PHASE_ORDER`:

```
context → writing → tools → post_effects → travel → complete
```

## Chuẩn bị
`prepareChapterGeneration` (chapterPreparation.ts): verify ownership + active, yêu cầu protagonist, load/create UserSettings, xác định arc hiện tại, tạo placeholder chapter (`status:'generating'`).

## Trước vòng lặp phase
- (Bản đồ tối thiểu của world đã được seed lúc tạo lượt chơi — `ensureWorldMapSeeded` ở spawn; pipeline chương không còn bước ensure riêng.)
- `buildWorldSnapshot(...)` — build 1 lần, persist vào `ChapterGenerationState.snapshot` và dùng lại khi resume; dùng cho mọi phase.
- Pre-flight context window: nếu token arc gần nhất ≥ 0.7 × contextWindow → `awaiting_user` (`arc_context_full`).

## Các phase
1. **context** — `runContextPhase`: `runContextAgent(snapshot)` → cache `contextOutput`, persist `metadata.contextTokens`.
2. **writing** — `runWritingPhase`: `runWriterAgent` Pass 1 (prose, streaming) → lưu `chapter.content`, `status:'completed'`.
3. **tools** — `runToolsPhase`: xoá entity tạo bởi chương (idempotent) → `runWriterAgent` Pass 2 (`skipPass1`) → sinh choices; điền `newCharacters/newItems/newSpecialItems`.
4. **post_effects** — `applyPostChapterEffects`: XP, quests, echoes, story cards, achievements (idempotent qua `appliedEffects`).
5. **travel** — `runTravelPhase`: đọc `choices[].travelTo` khớp `playerChoice` → di chuyển 3 tầng + reveal; set `currentLocationId`.
6. **complete** — emit `chapter:completed`, log.

## Retry / Resume
- `withAgentRetry`: 1 + 3 retries (exponential backoff); log mỗi attempt vào EventLog.
- Hết retry → `awaiting_user` với `error` (failedPhase, provider, model, message).
- `POST /api/story/resume`: reload UserSettings hiện tại, re-run phase lỗi trở đi (phase hoàn tất được skip, idempotent).

## Model snapshot
`state.modelSnapshot` lưu `aiSettings` lúc bắt đầu; resume reload để áp model/provider mới.