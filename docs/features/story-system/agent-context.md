# Context của từng Agent (bảng so sánh)

Ba "context" trong luồng sinh chương: **Context agent** (phân tích), **Writer Pass 1** (viết prose), **Writer Pass 2** (game controller).

Legend: ✅ đầy đủ · 🟡 một phần / gián tiếp · ❌ không có

| Nhóm dữ liệu | Context Agent | Writer Pass 1 (prose) | Writer Pass 2 (tools) |
|---|---|---|---|
| Thế giới (name/genre/desc/totalArea/areaUnit) | ✅ | ✅ | 🟡 gián tiếp |
| Resource templates (character stats) | 🟡 (danh sách key+type) | ❌ | ✅ |
| Location resource templates | ❌ (không render trong prompt) | ❌ | ❌ (không render — template chỉ đi qua snapshot/contextOutput) |
| Special item categories | ✅ | ❌ | ✅ |
| Nhân vật (name/role/status/desc/stats/bg/personality/goals/appearance) | ✅ | ✅ | ✅ |
| sceneRelevant flag | ✅ (tính) | ✅ (ưu tiên) | ❌ |
| Items (name/rarity/**status**) | ✅ | ✅ (kèm status) | ✅ |
| Special items (name/category/rarity/**status**) | ✅ | ✅ (kèm status) | ✅ |
| Tổ chức (type/status/desc/goals/structure/stats/members) | ✅ | ✅ | ✅ |
| Relationships (A↔B/type/intensity) | ✅ | ✅ | ✅ |
| Mature consequences (đã chín, trong cửa sổ 10 chương, kèm id) | ✅ | ✅ | ✅ (activate bằng id) |
| Pending echoes (hậu quả trễ sắp đến hạn, kèm id) | ✅ | 🟡 gián tiếp qua outline | ✅ (resolveEcho bằng id) |
| Active combat | ✅ | ✅ | ✅ |
| Cây bản đồ đầy đủ (mọi tier, id/area/status; focus kèm mô tả + mandatory + stats) | ✅ | ✅ | ✅ |
| Reachable theo movement | ✅ (cap 16) | ✅ (cap 12) | ✅ (không cap) |
| Đang di chuyển (travelStatus: from→to) | ✅ | ✅ | ✅ |
| Arc memory (chương full + bridge + tóm tắt arc cũ) | ✅ đầy đủ | 🟡 outline/scene + **prose chương liền trước** (block PREVIOUS CHAPTER, giữ phần cuối 6000 ký tự) | ❌ |
| Premise / Director settings | ✅ | ✅ | ❌ |
| Player choice | ✅ | 🟡 | ✅ (đối chiếu travel) |
| Opening/arc-phase/narrative instructions | ✅ | ✅ | ❌ |
| **Output** | outline, filteredContext, currentScene, sceneBeats, endingHook, relevantPlotPoints, activeCharacters(sceneRelevant) + activeCharacterNotes(motivation/attitude) | prose 800–1500 từ, **POV 3 giới hạn theo protagonist**, kết tại endingHook (không tự quyết) | cập nhật game state + generateChoices |

> **POV cứng**: Writer luôn viết Third-Person Limited, chỉ neo vào protagonist (không head-hop). **Player agency**: kết chương tại điểm quyết định chưa giải quyết (endingHook) — không tự chọn hành động thay người chơi. **Clichés** inject theo `{{language}}` (vi/en) qua `{{cliches}}`. **activeCharacters** chỉ đánh dấu nhân vật **đã có** (sceneRelevant), KHÔNG tạo nhân vật (việc tạo là tool `createCharacter`).

> **Opening phase**: 4 chương đầu mỗi chương một nhiệm vụ KHÁC NHAU (không lặp chỉ thị) — ch1 world → ch2 protagonist → ch3 inciting incident → ch4 rising action → ch5+ normal. Writer Pass 1 còn nhận block "PREVIOUS CHAPTER" (prose chương liền trước) + luật "không kể lại" để tránh lặp cốt truyện.

## Khác biệt cốt lõi

- **Context = bộ nhớ + phân tích**: thấy toàn bộ cây bản đồ đã lọc scope (world + lượt hiện tại) cùng hồ sơ nhân vật/tổ chức đầy đủ, quyết định cái gì quan trọng cho chương này; là "story bible analyst".
- **Writer Pass 1 = người viết**: thấy geography block (cây đầy đủ, reachable cap 12, travelStatus) + entity kèm status để viết đúng không gian, đúng trạng thái; không thấy resource templates.
- **Writer Pass 2 = game master**: thấy LOCATION GRAPH (ID thật của node trong scope) + templates để cập nhật state, đóng pending echo/consequence theo id và sinh choice có `travelTo` hợp lệ.

## Nguồn dữ liệu

- Context & 2 pass Writer đều nhận `WorldSnapshot` (build 1 lần/chương, persist trong `ChapterGenerationState.snapshot` và dùng lại khi resume; `contextOutput` cũng được cache trong generation state).
- Context agent không còn tự query DB; mọi truy vấn nằm trong `buildWorldSnapshot`.
- Writer không bao giờ nhận ID rác: `travelTo` lấy từ LOCATION GRAPH trong geography block (`snapshot.mapTree`, đã lọc scope theo lượt chơi).