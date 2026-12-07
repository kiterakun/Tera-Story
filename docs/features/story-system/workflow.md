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
5. **travel** — `runTravelPhase`: **đến nơi** — nếu `travelStatus` đang pending (đã đăng ký trước snapshot của chương này bởi `registerDepartureIfNeeded`) thì set `currentNodeId` = đích + xoá `travelStatus` trong cùng một update (idempotent khi chạy lại: không còn pending thì bỏ qua). Status `visited` chỉ ghi lên node thuộc chính lượt chơi (node world-level dùng chung không bị lượt khác làm bẩn). Khởi hành **không** còn ở phase này: trước khi build snapshot, orchestrator tra choice đã chọn ở chương **completed** gần nhất (`resolveChosenChoice` — field có cấu trúc trên generation state thắng khớp text), validate đích cùng world/đúng scope/reachable theo movement của protagonist (kèm `travelMode` nếu choice khai), rồi mới set `travelStatus` — nhờ vậy chương mở đầu bằng lựa chọn di chuyển chính là chương hành trình (snapshot có `travelStatus`), đến nơi ở cuối chương đó. Đích không hợp lệ/không tới được → lưu `travelSkippedReason` + emit `location:travel {skipped}` thay vì im lặng; `currentNodeId` sai/thiếu được sửa tại chỗ trước khi tính reachable.
6. **complete** — emit `chapter:completed`, log.

## Retry / Resume
- `withAgentRetry`: 1 + 3 retries (exponential backoff); log mỗi attempt vào EventLog.
- Hết retry → `awaiting_user` với `error` (failedPhase, provider, model, message).
- `POST /api/story/resume`: reload UserSettings hiện tại, re-run phase lỗi trở đi (phase hoàn tất được skip, idempotent). Phase `context` đã completed nhưng thiếu `contextOutput` (crash giữa complete và cache) được chạy lại thay vì skip. State kẹt `running` quá 20 phút (từ `lastStartedAt` của phase hiện tại) được coi là abandoned và cho resume; lỗi thoát khỏi retry được đánh dấu `awaiting_user` để resume được.

## Model snapshot
`state.modelSnapshot` lưu `aiSettings` lúc bắt đầu; resume reload để áp model/provider mới.