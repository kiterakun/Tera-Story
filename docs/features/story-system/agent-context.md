# Context của từng Agent (bảng so sánh)

Ba "context" trong luồng sinh chương: **Context agent** (phân tích), **Writer Pass 1** (viết prose), **Writer Pass 2** (game controller).

Legend: ✅ đầy đủ · 🟡 một phần / gián tiếp · ❌ không có

| Nhóm dữ liệu | Context Agent | Writer Pass 1 (prose) | Writer Pass 2 (tools) |
|---|---|---|---|
| Thế giới (name/genre/desc/totalArea/areaUnit) | ✅ | ✅ | 🟡 gián tiếp |
| Resource templates (character stats) | ✅ | ❌ | ✅ |
| Location resource templates | ✅ | ❌ | ✅ |
| Special item categories | ✅ | ❌ | ✅ |
| Nhân vật (name/role/status/desc/stats/bg/personality/goals/appearance) | ✅ | ✅ | ✅ |
| sceneRelevant flag | ✅ (tính) | ✅ (ưu tiên) | ❌ |
| Items (name/rarity/**status**) | ✅ | ✅ (kèm status) | ✅ |
| Special items (name/category/rarity/**status**) | ✅ | ✅ (kèm status) | ✅ |
| Tổ chức (type/status/desc/goals/structure/stats/members) | ✅ | ✅ | ✅ |
| Relationships (A↔B/type/intensity) | ✅ | ✅ | ✅ |
| Mature consequences (đã chín, chưa activate) | ✅ | ✅ | ✅ |
| Active combat | ✅ | ✅ | ✅ |
| Map L2 (continents+regions, id/area/center) | ✅ | ✅ | ✅ (id) |
| Region hiện tại (id/danger/area) | ✅ | ✅ | ✅ |
| Location hiện tại L0 (id/type/desc/status/area/pos) | ✅ | ✅ | ✅ |
| Reachable L0 (connectedLocations, id) | ✅ | ✅ | ✅ (cho travelTo) |
| Nearby L1 (cùng region) | ✅ | ✅ | ✅ |
| Adjacent regions L3 (neighborRegions, id) | ✅ | 🟡 tên | ✅ (cho discoverLocation regionId) |
| undiscoveredCount | ✅ | ✅ | ✅ |
| Arc memory (chương full + bridge + tóm tắt arc cũ) | ✅ đầy đủ | 🟡 qua outline/scene | ❌ |
| Premise / Director settings | ✅ | ✅ | ❌ |
| Player choice | ✅ | 🟡 | ✅ (đối chiếu travel) |
| Opening/arc-phase/narrative instructions | ✅ | ✅ | ❌ |
| **Output** | outline, filteredContext, currentScene, relevantPlotPoints, activeCharacters(sceneRelevant), geography(tên) | prose 800–1500 từ | cập nhật game state + generateChoices |

## Khác biệt cốt lõi

- **Context = bộ nhớ + phân tích**: thấy L0→L3, quyết định cái gì quan trọng cho chương này; là "story bible analyst".
- **Writer Pass 1 = người viết**: thấy L0–L2 + entity (kèm status) để viết đúng không gian, đúng trạng thái; không thấy template/ID (không cần).
- **Writer Pass 2 = game master**: thấy LOCATION GRAPH (ID thật) + templates để cập nhật state và sinh choice có `travelTo`/`connectedTo` hợp lệ.

## Nguồn dữ liệu

- Context & 2 pass Writer đều nhận `WorldSnapshot` (cố định 1 lần/chương, cache trên `ChapterGenerationState.contextOutput`).
- Context agent không còn tự query DB; mọi truy vấn nằm trong `buildWorldSnapshot`.
- Writer không bao giờ nhận ID rác: `travelTo`/`connectedTo` lấy từ `snapshot.geography` (reachable/adjacent).