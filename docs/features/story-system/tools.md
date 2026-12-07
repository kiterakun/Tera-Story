# Tools (game mechanics)

Factory pattern `makeXxxTool(params)` → Vercel AI SDK `tool()` với Zod schema. Gọi trong Writer Pass 2 (`writerAgent.ts`), tối đa 3 steps để model sửa các call lỗi (tool trả `{updated:false,error}`/danh sách `errors` thay vì báo thành công giả).

| Tool | Mục đích |
|---|---|
| `createCharacter` | Tạo NPC quan trọng (kèm dynamicStats) |
| `createItem` | Tạo item protagonist sở hữu |
| `createSpecialItem` | Tạo ability/skill protagonist |
| `updateItem` | Cập nhật item (rarity/desc/status/properties) |
| `updateSpecialItem` | Cập nhật special item (customFields/rarity/status) |
| `updateStats` | Cập nhật dynamicStats nhân vật (gồm pool maxV) |
| `updateCharacter` | Cập nhật profile (desc/background/personality/goals/appearance/role/status) |
| `updateEntityStatus` | Đổi status (dead/injured/missing/destroyed/lost/consumed/sealed…) |
| `updateRelationship` | Tạo/cập nhật quan hệ (type/intensity) |
| `plantConsequence` | Gieo consequence trễ (delay/impact) |
| `activateConsequence` | Đánh dấu consequence đã dùng (theo `id` trong snapshot) |
| `initiateCombat` | Khởi tạo combat encounter |
| `resolveEcho` | Đóng một pending echo trong truyện (theo `id` trong PENDING ECHOES) |
| `summarizeArc` | Tóm tắt, đóng arc hiện tại & mở arc kế (arc lấy từ params, không cần `arcId`) |
| `generateChoices` | Sinh 3–4 lựa chọn (có `travelTo` optional) |
| `upsertMapNodes` | Tạo/cập nhật node bản đồ (kèm cạnh cha↔con hai chiều; idempotent) |
| `archiveEntity` | Lưu trữ entity không còn xuất hiện |
| `createOrganization` | Tạo tổ chức/faction |
| `updateOrganization` | Cập nhật tổ chức (power/membership/status/stats) |

## Quy tắc chung
- Không tạo entity tầm thường (guard/loot/place thoáng qua) — chỉ entity quan trọng, ảnh hưởng truyện.
- Item/special item luôn thuộc protagonist.
- `generateChoices` bắt buộc (trừ khi có combat active); nếu thiếu → retry → LLM → static fallback en/vi.
- Mọi ID cho `travelTo`/`upsertMapNodes` lấy từ LOCATION GRAPH (snapshot) — không bịa.