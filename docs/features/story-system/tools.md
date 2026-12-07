# Tools (game mechanics)

Factory pattern `makeXxxTool(params)` → Vercel AI SDK `tool()` với Zod schema. Gọi trong Writer Pass 2 (`writerAgent.ts`), tối đa 3 steps để model sửa các call lỗi (tool trả `{updated:false,error}`/danh sách `errors` thay vì báo thành công giả). Thứ tự pha: creators → updates phụ thuộc → `generateChoices` cuối cùng.

| Tool | Mục đích |
|---|---|
| `createCharacter` | Tạo NPC quan trọng (kèm dynamicStats validate/clamp theo template, dot-notation cho object; trả `warnings` + `status` khi đã tồn tại) |
| `createItem` | Tạo item protagonist sở hữu (trả `status` khi đã tồn tại) |
| `createSpecialItem` | Tạo ability/skill protagonist (field lạ bị loại kèm warning; category không khớp template → warning) |
| `updateItem` | Cập nhật item (rarity/desc/status/properties) |
| `updateSpecialItem` | Cập nhật special item (customFields validate theo template khi merge) |
| `updateStats` | Cập nhật dynamicStats nhân vật (gồm pool maxV; key/path không tồn tại → lỗi rõ ràng, giá trị pool không vượt maxV hiện tại) |
| `updateCharacter` | Cập nhật profile (desc/background/personality/goals/appearance/role/status/movement; không bao giờ giết protagonist) |
| `updateEntityStatus` | Đổi status (dead/injured/missing/destroyed/lost/consumed/sealed…; protagonist không thể bị đánh dấu `dead`) |
| `updateRelationship` | Tạo/cập nhật quan hệ (type + intensity CÓ DẤU nhất quán type×dấu + `reason` được lưu và hiện ở snapshot) |
| `plantConsequence` | Gieo consequence trễ (delay 3–10; dedupe theo mô tả chuẩn hoá trong chương) |
| `activateConsequence` | Đánh dấu consequence đã dùng — chỉ trong cửa sổ chín (trigger+delay … +10 chương) |
| `initiateCombat` | Khởi tạo combat encounter (một encounter active duy nhất cho cả lượt; enemy phải tồn tại/sống/không trùng) |
| `resolveEcho` | Đóng một pending echo trong truyện (theo `id`; cổng due-date: chưa tới hạn không đóng được) |
| `summarizeArc` | Tóm tắt, đóng arc hiện tại & mở arc kế (arc lấy từ params; từ chối đóng arc trống) |
| `generateChoices` | Sinh 3–4 lựa chọn (type `continue`/`new_arc`/`custom` có ngữ nghĩa downstream rõ; `travelTo` validate reachable ngay tại tool) |
| `upsertMapNodes` | Tạo/cập nhật node bản đồ theo `id` (merge stats theo key; lỗi theo từng node kèm rollback) |
| `archiveEntity` | Lưu trữ entity không còn xuất hiện (guard: không archive protagonist/combatant/điểm hiện tại/đích đang đi; tên location trùng → yêu cầu `entityId`) |
| `createOrganization` | Tạo tổ chức/faction (merge stat theo template như createCharacter) |
| `updateOrganization` | Cập nhật tổ chức (profile/stats validate theo template — key lạ bị từ chối/member không tồn tại báo lỗi/status) |

## Quy tắc chung
- Không tạo entity tầm thường (guard/loot/place thoáng qua) — chỉ entity quan trọng, ảnh hưởng truyện.
- Item/special item luôn thuộc protagonist.
- `generateChoices` bắt buộc (trừ khi có combat active); nếu thiếu → retry → LLM → static fallback en/vi.
- Mọi ID cho `travelTo`/`upsertMapNodes` lấy từ LOCATION GRAPH (snapshot) — không bịa.
