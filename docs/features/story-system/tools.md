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
| `updateRelationship` | Tạo/cập nhật quan hệ (type/intensity/reason) |
| `plantConsequence` | Gieo consequence trễ (delay/impact) |
| `activateConsequence` | Đánh dấu consequence đã dùng |
| `initiateCombat` | Khởi tạo combat encounter |
| `summarizeArc` | Tóm tắt & đóng arc hiện tại |
| `generateChoices` | Sinh 3–4 lựa chọn (có `travelTo` optional) |
| `discoverLocation` | Tạo location mới (regionId optional; connectedTo; reveal seed; merge-on-retry) |
| `archiveEntity` | Lưu trữ entity không còn xuất hiện |
| `updateLocationStats` | Cập nhật stats location (danger/population…) |
| `createOrganization` | Tạo tổ chức/faction |
| `updateOrganization` | Cập nhật tổ chức (power/membership/status/stats) |

## Quy tắc chung
- Không tạo entity tầm thường (guard/loot/place thoáng qua) — chỉ entity quan trọng, ảnh hưởng truyện.
- Item/special item luôn thuộc protagonist.
- `generateChoices` bắt buộc trong cùng step (trừ khi có combat active); nếu thiếu → retry → LLM → static fallback en/vi.
- `discoverLocation` chỉ tạo trong region hiện tại (mặc định) hoặc region lân cận (regionId truyền vào); nối 2 chiều; idempotent theo tên; reveal nếu là seed undiscovered.
- Mọi ID cho `travelTo`/`connectedTo` lấy từ LOCATION GRAPH (snapshot) — không bịa.