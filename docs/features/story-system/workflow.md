# Workflow sinh chương (state machine)

`statefulOrchestrator.runGenerationFromState` điều phối các phase theo `PHASE_ORDER`:

```
context → writing → tools → post_effects → travel → complete
```

## Chuẩn bị
`prepareChapterGeneration` (chapterPreparation.ts): verify ownership + active, yêu cầu protagonist, load/create UserSettings, xử lý choice `new_arc` của chương trước (đóng arc hiện tại), xác định arc active (không có thì tạo với `arcIndex` = max+1), tạo placeholder chapter (`status:'generating'`).

## Trước vòng lặp phase
- (Bản đồ tối thiểu của world đã được seed lúc tạo lượt chơi — `ensureWorldMapSeeded` ở spawn; pipeline chương không còn bước ensure riêng.)
- `buildWorldSnapshot(...)` — build 1 lần, persist vào `ChapterGenerationState.snapshot` và dùng lại khi resume; dùng cho mọi phase.
- Pre-flight context window: nếu token arc gần nhất ≥ 0.7 × contextWindow → `awaiting_user` (`arc_context_full`).

## Các phase
1. **context** — `runContextPhase`: `runContextAgent(snapshot)` → cache `contextOutput`, persist `metadata.contextTokens`.
2. **writing** — `runWritingPhase`: `runWriterAgent` với `proseOnly` (chỉ Pass 1 prose, streaming) → lưu `chapter.content`, `status:'completed'`. Pass 2 không chạy ở đây.
3. **tools** — `runToolsPhase`: xoá entity tạo bởi chương (idempotent) → `runWriterAgent` Pass 2 (`skipPass1`, tối đa 3 steps) → sinh choices; điền `newCharacters/newItems/newSpecialItems`.
4. **post_effects** — `applyPostChapterEffects`: XP, quests, echoes, story cards, achievements (idempotent qua `appliedEffects`).
5. **travel** — `runTravelPhase`: (1) đến nơi nếu có `travelStatus` từ chương trước; (2) khởi hành: tra `travelTo` trong **choices của chương trước** khớp `playerChoice` → set `travelStatus`, node đích phải cùng world và thuộc scope (world-level hoặc của lượt này), kiểm tra reachability trên graph đã lọc scope.
6. **complete** — emit `chapter:completed`, log.

## Retry / Resume
- `withAgentRetry`: 1 + 3 retries (exponential backoff); log mỗi attempt vào EventLog.
- Hết retry → `awaiting_user` với `error` (failedPhase, provider, model, message).
- `POST /api/story/resume`: reload UserSettings hiện tại, re-run phase lỗi trở đi (phase hoàn tất được skip, idempotent). Phase `context` đã completed nhưng thiếu `contextOutput` (crash giữa complete và cache) được chạy lại thay vì skip. State kẹt `running` quá 20 phút (từ `lastStartedAt` của phase hiện tại) được coi là abandoned và cho resume; lỗi thoát khỏi retry được đánh dấu `awaiting_user` để resume được.

## Model snapshot
`state.modelSnapshot` lưu `aiSettings` lúc bắt đầu; resume reload để áp model/provider mới.