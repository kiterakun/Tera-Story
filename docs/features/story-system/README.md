# Story System — hệ thống viết truyện (TRỌNG TÂM)

Đây là hệ thống quan trọng nhất: orchestrator điều phối luồng, context agent phân tích trạng thái, writer agent viết prose (Pass 1) + cập nhật state & sinh lựa chọn (Pass 2), tool thay đổi state, WorldSnapshot cung cấp dữ liệu tất định, Map/Geography cho không gian.

## Thành phần

| Thành phần | File | Vai trò |
|---|---|---|
| Orchestrator | `backend/src/services/story/statefulOrchestrator.ts` | State machine: context→writing→tools→post_effects→travel→complete; retry/resume; buildWorldSnapshot (persist khi resume) |
| Chuẩn bị chương | `backend/src/services/story/chapterPreparation.ts` | Validate ownership, protagonist, settings, arc, tạo placeholder chapter |
| WorldSnapshot | `backend/src/services/story/worldSnapshot.ts` | Lắp ráp dữ liệu tất định từ DB (mapTree đã lọc scope + movement + travelStatus + pendingEchoes), persist trong generation state |
| Map geometry | `backend/src/services/story/mapGeometry.ts` | direction, adjacency matrix, invariants (area là ước lượng) |
| Context agent | `backend/src/agents/contextAgent.ts` + `prompts/context.prompt.md` | Diễn giải trạng thái → outline/scene/activeChars |
| Writer agent | `backend/src/agents/writerAgent.ts` + `prompts/writer.prompt.xml`, `writer-tools.prompt.xml` | Pass 1 prose; Pass 2 tools + choices |
| Map agent | `backend/src/agents/mapAgent.ts` (`upsertMapNodes` + seed skeleton lúc spawn) + `mapDraftAgent.ts` (`prompts/map-multiverse.prompt.md`) | Tạo/cập nhật cây node qua rào cản tier; draft bản đồ cho customizer |
| Post effects | `backend/src/services/story/postChapterEffects.ts` | XP, quests, echoes, story cards, achievements |
| Arc phase | `backend/src/services/story/arcPhase.ts` | Nudge kết thúc arc khi ≥30 chương |
| Opening phase | `backend/src/services/story/openingPhase.ts` | Chỉ chương 1: giới thiệu bối cảnh thế giới + nhân vật chính trong một khoảnh khắc; chương 2+ theo CONTINUATION ANCHOR (đuôi chương trước + lựa chọn đã chọn), không còn directive mở đầu |
| Narrative style | `backend/src/services/story/narrativeStyle.ts` | Storytelling/deep/balanced |
| Retry | `backend/src/services/agentRetryService.ts` | withAgentRetry (1 + 3 retries, backoff) |
| Event log | `backend/src/services/eventLogService.ts` | Audit trail mỗi hành động agent |
| Generation state | `backend/src/models/ChapterGenerationState.ts` | State bền vững (phase, contextOutput, snapshot, error) |

## Tài liệu con

- [Context của từng Agent](agent-context.md) — bảng so sánh dữ liệu 3 context.
- [WorldSnapshot](world-snapshot.md) — cấu trúc & phạm vi bản đồ.
- [Map & Geography](map-geography.md) — định lượng, toạ độ, di chuyển đa tầng.
- [Workflow sinh chương](workflow.md) — chi tiết state machine.
- [Tools](tools.md) — danh sách 19 tool và mục đích.
- [Combat](combat.md) — encounter chiến đấu theo lượt, context AI, nối tiếp truyện.

## Bất biến & ràng buộc

- Protagonist phải tồn tại trước khi sinh chương.
- Bản đồ world được seed tối thiểu lúc tạo lượt chơi (`ensureWorldMapSeeded` ở spawn); node cấp world mặc định `undiscovered`, node của lượt chơi mặc định `known`.
- Area là diện tích ước lượng (cùng đơn vị `areaUnit`), prompt agent yêu cầu khớp tổng; cạnh đối xứng; toạ độ ∈ [0,1].
- `generateChoices` phải có 3–4 lựa chọn (retry → LLM → static fallback).
- Item/special item luôn thuộc protagonist; status hiển thị cho writer.
- `undiscovered` location được reveal khi player tới.