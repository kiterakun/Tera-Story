# Workflow sinh chương (state machine)

`statefulOrchestrator.runGenerationFromState` điều phối các phase theo `PHASE_ORDER`:

```
context → writing → tools → post_effects → travel → complete
```

## Chuẩn bị
`prepareChapterGeneration` (chapterPreparation.ts): verify ownership + active, yêu cầu protagonist, **chặn tạo chương mới khi đang có generation `running` (chưa stale) hoặc `awaiting_user`** (phải resume trước), load/create UserSettings, xử lý choice `new_arc` của chương **completed** gần nhất (đóng arc hiện tại chỉ khi arc đó có chương; summary đóng arc bằng **LLM summary** qua `arcLLMSummary.summarizeArcWithLLM` (cùng helper với summary thủ công; input là excerpt `arcSummary.buildArcExcerpt` kèm choices từng chương), fail thì fallback excerpt), xác định arc active (không có thì tạo với `arcIndex` = max+1), tạo placeholder chapter (`status:'generating'`). Route nhận choice dạng object có cấu trúc `{text,type,travelTo,travelMode}` (chuỗi thuần vẫn hỗ trợ) và persist xuống generation state (`chosenChoiceType/chosenTravelTo/chosenTravelMode`) — mọi logic downstream (đóng arc, di chuyển, gieo echo) ưu tiên field này thay vì khớp text.

## Trước vòng lặp phase
- (Bản đồ tối thiểu của world đã được seed lúc tạo lượt chơi — `ensureWorldMapSeeded` ở spawn; pipeline chương không còn bước ensure riêng.)
- `buildWorldSnapshot(...)` — build 1 lần, persist vào `ChapterGenerationState.snapshot` và dùng lại khi resume; dùng cho mọi phase.
- Pre-flight context window: nếu token arc gần nhất ≥ 0.7 × contextWindow của **context model** → `awaiting_user` (`arc_context_full`); thêm ước lượng thô cho **writer model** (kích thước snapshot serialize + đầu ra dự phòng) theo cùng trần 70%. Trên resume, `modelSnapshot` trong bộ nhớ được đồng bộ với settings vừa reload trước khi preflight.

## Các phase
1. **context** — `runContextPhase`: `runContextAgent(snapshot)` → cache `contextOutput`, persist `metadata.contextTokens`.
2. **writing** — `runWritingPhase`: `runWriterAgent` với `proseOnly` (chỉ Pass 1 prose, streaming) → lưu `chapter.content` (**giữ `status:'generating'`** — chapter chỉ thành `completed` ở bước complete sau tools/travel, để snapshot/maturity không coi chương thiếu tools là beat đã xong) + cache prose vào generation state ngay trong operation retry (crash giữa chừng không stream lại bản khác). Pass 2 không chạy ở đây.
3. **tools** — `runToolsPhase`: **mỗi attempt** đều chạy cleanup trước khi gọi Pass 2 (`skipPass1`, tối đa 3 steps): xoá entity/node map tạo bởi chương, huỷ kích hoạt consequence đã activate trong chương, mở lại echo đã resolve trong cửa sổ generation, hoàn tác việc tool `summarizeArc` đóng arc/mở arc kế trong attempt fail (mở lại arc cũ, xoá arc kế rỗng mới tạo), trừ lại counter special item — rồi sinh choices; điền `newCharacters/newItems/newSpecialItems`; usage Pass 2 cộng vào `metadata.writer*Tokens`.
4. **post_effects** — `applyPostChapterEffects`: XP, quests, echoes, story cards, achievements (idempotent qua `appliedEffects`).
5. **travel** — `runTravelPhase`: **đến nơi** — nếu `travelStatus` đang pending (đã đăng ký trước snapshot của chương này bởi `registerDepartureIfNeeded`) thì set `currentNodeId` = đích + xoá `travelStatus` trong cùng một update (idempotent khi chạy lại: không còn pending thì bỏ qua). Status `visited` chỉ ghi lên node thuộc chính lượt chơi (node world-level dùng chung không bị lượt khác làm bẩn). Khởi hành **không** còn ở phase này: trước khi build snapshot, orchestrator tra choice đã chọn ở chương **completed** gần nhất (`resolveChosenChoice` — field có cấu trúc trên generation state thắng khớp text), validate đích cùng world/đúng scope/reachable theo movement của protagonist (kèm `travelMode` nếu choice khai), rồi mới set `travelStatus` — nhờ vậy chương mở đầu bằng lựa chọn di chuyển chính là chương hành trình (snapshot có `travelStatus`), đến nơi ở cuối chương đó. Đích không hợp lệ/không tới được → lưu `travelSkippedReason` + emit `location:travel {skipped}` thay vì im lặng; `currentNodeId` sai/thiếu được sửa tại chỗ trước khi tính reachable.
6. **complete** — set `chapter.status='completed'`, emit `chapter:completed`, log. (Chương có prose nhưng tools fail bị hạ về `status:'generating'` + `toolsStatus:'failed'`, không giữ `completed`.)

## Retry / Resume
- `withAgentRetry`: 1 + 3 retries (exponential backoff); log mỗi attempt vào EventLog.
- Hết retry → `awaiting_user` với `error` (failedPhase, provider, model, message).
- `POST /api/story/resume`: reload UserSettings hiện tại, re-run phase lỗi trở đi (phase hoàn tất được skip, idempotent) — **chỉ reset phase chưa `completed`** trong DB (trước đây reset vô điều kiện khiến phase vừa xong bị chạy lại và prose bị viết lại). Phase `context` đã completed nhưng thiếu `contextOutput` (crash giữa complete và cache) được chạy lại thay vì skip. State kẹt `running` quá 20 phút (từ `lastStartedAt` của phase hiện tại) được coi là abandoned và cho resume; lỗi thoát khỏi retry được đánh dấu `awaiting_user` để resume được. `GET generation-state` trả thêm `stale`/`resumable` để client hiện Resume cho state kẹt. `POST retry`/`retry-tools` resume đúng generation state của `chapterId` yêu cầu (không phải state mới nhất) và đều qua guard `activeGenerations` như generate/resume; `summarize-arc` cũng bị chặn 429 khi đang generation.

## Model snapshot
`state.modelSnapshot` lưu `aiSettings` lúc bắt đầu; resume reload để áp model/provider mới.