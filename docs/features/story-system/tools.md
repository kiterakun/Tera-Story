# Tools (game mechanics)

Factory pattern `makeXxxTool(params)` → Vercel AI SDK `tool()` với Zod schema. Gọi trong Writer Pass 2 (`writerAgent.ts`), tối đa 3 steps để model sửa các call lỗi (tool trả `{updated:false,error}`/danh sách `errors` thay vì báo thành công giả). Thứ tự pha: creators → updates phụ thuộc → `generateChoices` cuối cùng.

**Cổng đăng ký entity (chống sinh thừa):** prose nhắc entity KHÔNG đồng nghĩa đăng ký — 4 creator tool (character/item/special/organization) bắt buộc markup token trong prose (`tools/markupEvidence.ts`; item/special phải khớp rarity), `whyItMatters` biện minh, chống trùng tên chuẩn hoá bỏ dấu, và trần cứng mỗi chương (character 3 · item 3 · special 2 · organization 2 — trần không phải quota, prompt khuyến khích tiết chế nhưng vẫn dùng slot khi thật sự nâng chất lượng truyện). `common` item/special được đăng ký khi qua cổng (markup + biện minh + ngân sách) nhưng không tốn ảnh tự động (ảnh chỉ từ `rare`); ảnh tự động chỉ cho character `key` và item/special từ `rare`. Riêng `upsertMapNodes` còn kỷ luật quy mô cha–con: con phải nhỏ hơn cha rõ rệt (tham chiếu ≤1/10 và ≥1/10000 diện tích cha — tool reject con quá nhỏ kèm hướng dẫn nhắc trong prose, service chặn cứng con ≥ cha); địa điểm tí hon (hang, quán trọ trong lòng vùng rộng) chỉ nhắc trong prose/mô tả node cha, không đăng ký node riêng.

| Tool | Mục đích |
|---|---|
| `createCharacter` | Tạo NPC **có markup** `[[char:tên]]` trong prose. `dynamicStats` là **subset AI chọn** (chỉ key được gửi mới lưu trên sheet, dot-notation cho object; pool gửi số thuần = lành lặn `v=maxV`, hoặc `{value,maxV}` khi đã bị thương; clamp theo trần cứng template; key lạ/enum sai → bỏ + `warnings`; **không điền default**) + `status` khi đã tồn tại. Cổng: `significance`(`key`/`supporting`, persist) + `whyItMatters` bắt buộc, trùng tên chuẩn hoá bỏ dấu → trả cũ, trần **3/chương**; ảnh tự động chỉ `key` |
| `createItem` | Tạo item protagonist sở hữu — cổng: markup `[[item:tên:rarity]]` khớp rarity + `whyItMatters` (kể cả `common` khi có đất dùng thật), trần **3/chương**, ảnh tự động từ `rare`; `properties` gửi được ngay lúc tạo (trả `status` khi đã tồn tại/trùng chuẩn hoá) |
| `createSpecialItem` | Tạo ability/skill protagonist — cổng như createItem (markup `[[special:tên:rarity]]` khớp rarity, `common` được phép khi qua cổng, trần **2/chương**, ảnh từ `rare`); category/field key/enum value được **chuẩn hoá (case/diacritic-insensitive) về dạng canonical của template** và lưu category canonical; thiếu field `required` → điền mặc định kèm warning (vẫn tạo item); category không khớp template nào / enum ngoài options sau chuẩn hoá / số không phải số → **reject kèm lý do để resend sửa**; field lạ bị loại kèm warning. Template không dùng được (category/field name rỗng, field trùng, enum không options) bị chặn ngay tại world/template API |
| `updateItem` | Cập nhật item (rarity/desc/status/properties) |
| `updateSpecialItem` | Cập nhật special item (customFields validate theo template khi merge) |
| `updateStats` | Cập nhật dynamicStats nhân vật (gồm pool maxV; **stat thuộc template nhưng sheet chưa có → tự backfill từ template** kể cả child lồng; key không thuộc template nào → lỗi rõ ràng; giá trị pool không vượt maxV hiệu lực) |
| `updateCharacter` | Cập nhật profile (desc/background/personality/goals/appearance/role/status/movement; không bao giờ giết protagonist) |
| `updateEntityStatus` | Đổi status (dead/injured/missing/destroyed/lost/consumed/sealed…; protagonist không thể bị đánh dấu `dead`) |
| `updateRelationship` | Tạo/cập nhật quan hệ (type + intensity CÓ DẤU nhất quán type×dấu + `reason` được lưu và hiện ở snapshot) |
| `plantConsequence` | Gieo consequence trễ (delay 3–10; dedupe theo mô tả chuẩn hoá trong chương) |
| `activateConsequence` | Đánh dấu consequence đã dùng — chỉ trong cửa sổ chín (trigger+delay … +10 chương) |
| `initiateCombat` | Khởi tạo combat encounter (một active duy nhất cho cả lượt; enemy phải tồn tại/sống/không trùng). AI **khai `currentHp/maxHp`** cho protagonist + từng địch: nhân vật cũ có stat máu → sheet thắng + `warnings`; nhân vật tạo cùng chương → tin số khai; không có stat máu → dùng số diễn hoá cho encounter, không phát sinh chỉ số mới trên sheet (xem `combat.md`) |
| `resolveEcho` | Đóng một pending echo trong truyện (theo `id`; cổng due-date: chưa tới hạn không đóng được) |
| `summarizeArc` | Tóm tắt, đóng arc hiện tại & mở arc kế (arc lấy từ params; từ chối đóng arc trống) |
| `generateChoices` | Sinh 3–4 lựa chọn (type `continue`/`new_arc`/`custom` có ngữ nghĩa downstream rõ; `travelTo` validate reachable ngay tại tool) |
| `upsertMapNodes` | Tạo/cập nhật node bản đồ theo `id` (merge stats theo key; lỗi theo từng node kèm rollback) |
| `archiveEntity` | Lưu trữ entity không còn xuất hiện (guard: không archive protagonist/combatant/điểm hiện tại/đích đang đi; tên location trùng → yêu cầu `entityId`) |
| `createOrganization` | Tạo tổ chức/faction — cổng markup `[[org:tên]]` + `whyItMatters`, trần **2/chương**; `type` phải khớp một organization template của world (không khớp → reject kèm danh sách; không còn mượn template đầu tiên), `dynamicStats` là subset của template theo type đó |
| `updateOrganization` | Cập nhật tổ chức (profile/stats validate theo template — key lạ bị từ chối/member không tồn tại báo lỗi/status; đổi `type` sang type không có template → **reject toàn bộ call trước khi chạm field nào** (kể cả description/goals cùng call); pool gửi số thuần chỉ đổi `v` theo cap hiện tại trên sheet — cap chỉ đổi khi gửi `maxV` tường minh; thành công tính theo `appliedKeys` thực ghi, không so với số warning) |

## Quy tắc chung
- Không tạo entity tầm thường (guard/loot/place thoáng qua) — chỉ entity quan trọng, ảnh hưởng truyện.
- Item/special item luôn thuộc protagonist.
- `generateChoices` bắt buộc (trừ khi có combat active); nếu thiếu → retry → LLM → static fallback en/vi.
- Mọi ID cho `travelTo`/`upsertMapNodes` lấy từ LOCATION GRAPH (snapshot) — không bịa.
