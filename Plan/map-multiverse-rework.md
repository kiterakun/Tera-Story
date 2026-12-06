# Big Update — Map Đa tầng (Multiverse) & Di chuyển

> Trạng thái: **Đang triển khai**. Chốt kiến trúc 2026-12-06.

## Quyết định đã chốt
1. Số tầng **biến thiên** theo quy mô.
2. **MapNode đệ quy** (1 collection: parentId + level + tierType).
3. World cũ **ẩn/không tương thích** (không migrate) — chỉ world mới.
4. `Character.movement` (field riêng).
5. `Playthrough.travelStatus` + `status='traveling'`; `currentNodeId` giữ nguyên tới khi tới nơi.
6. Tool linh hoạt `upsertMapNodes` (1 node + con cháu/lần).
7. Thang đơn vị diện tích đề xuất (km² → năm ánh sáng).
8. Teleport: `movement.mode='teleport'` (range 0 = ∞) + Portal node/edge đặc biệt.

## Điều chỉnh
- Bỏ `số thế giới`/`số hành tinh` (scale vô hạn, chặn bởi context window).
- Bỏ ràng buộc diện tích ≤ cha ở tầng cao nhất (multiverse/world).
- Di chuyển **giữa các thế giới** cần điều kiện/sự kiện đặc biệt.
- "Tầm di chuyển" → **đơn vị di chuyển tùy biến** (mode + range + unit + costPerKm + conditions).

## Quy mô → tầng
| Quy mô | Số tầng | Tầng |
|---|---|---|
| Đa thế giới | 5 | multiverse→world→planet→region→location |
| Một thế giới | 4 | world→planet→region→location |
| Trong 1 hành tinh | 3 | planet→region→location |
| Siêu lục địa | 3 | region(siêu lục địa)→region→location |

## Chỉ số bắt buộc (mandatory, khoá)
- multiverse: `mức ổn định`, `năng lượng nền`
- world: `kỷ nguyên/thời đại`, `mức năng lượng`
- planet: `khí hậu`, `môi trường`, `mức nguy hiểm`, `dân cư`
- region: `địa hình`, `mức nguy hiểm`, `tài nguyên`, `thế lực kiểm soát`
- location: `loại`, `dân số`, `phòng thủ`, `thủ lĩnh`
- Chung: `name, description, area, areaUnit, pos`

## Đơn vị diện tích
- location: km² (cho phép km², ha)
- region: nghìn km² (km², nghìn km²)
- planet: triệu km² (nghìn, triệu km²)
- world: tỷ km² (triệu, tỷ km², AU)
- multiverse: năm ánh sáng (tỷ km², AU, năm ánh sáng)

## Di chuyển (Dijkstra trọng số)
- `weightKm(u,v)`: edge.weightKm → geo haversine → fallback [0,1]+radius(√(area/π)).
- `reachableWithin(S, movement)`: Dijkstra heap, cắt khi nd>maxCost; range 0 = ∞ (trong context).
- `edgeAllowed`: portal/teleport chỉ khi mode∈{teleport,portal,custom} và conditions thoả.
- `toKm(range, unit)`: m/km/thiên lý/dặm/AU/năm ánh sáng/vũ trụ(∞)/custom.
- Tích hợp: `worldSnapshot` điền `reachableByMovement[]`; `runTravelPhase` validate.

## Thứ tự triển khai
1. ✅ Model: `MapNode`, `World.mapScale`, `Character.movement`, `Playthrough.currentNodeId/travelStatus`.
2. ✅ Types: `agent.types` (mapTree/movement/MapNodeRef/ReachableNode), `story.types` IChoice travelMode.
3. ✅ `movementGraph.ts` (Dijkstra + toKm + weightKm) + test.
4. ✅ `worldSnapshot`: mapTree + movement.reachable.
5. ✅ `mapAgent.generateMapDraft` + `upsertMapNodes`; `mapDraftAgent`.
6. ✅ Tools: `upsertMapNodes` (create/update node), `generateChoices.travelTo(nodeId+mode)`. (`discoverNode` đã gỡ — gộp vào `upsertMapNodes`.)
7. ✅ Context/Writer GEOGRAPHY block (mapTree + movement).
8. ✅ Travel phase: arrive + depart + validate + traveling status.
9. ✅ Routes: map tree CRUD, world create mapScale, generate→draft.
10. ✅ UI: World create chọn quy mô; Map customizer editor cây đa tầng + AI draft; Play thẻ vị trí + badge đang di chuyển (i18n).
11. ✅ Spawn đa tầng + khoá chỉnh sửa world/map khi có playthrough (409).
12. ✅ i18n bắt buộc (en chuẩn + vi khớp shape) + docs/AGENTS cập nhật.
13. ✅ Dọn legacy 4 tầng: xoá model Continent/Region/Location + mapAgent.generateWorldMap/addLocation + tools discoverLocation/updateLocationStats + UI cũ (MapPage/MapTab/HierarchicalMap/...); fork copy MapNode; index unique MapNode thêm worldId.
14. ✅ Audit toàn diện + fix mâu thuẫn: scale `region` → `super-continent` (tierType riêng, cùng cấp planet, chuỗi super-continent → region → location); `MAP_SCALE_TIERS` là nguồn chuẩn (backend + frontend mirror); ẩn `totalArea` ở customizer với multiverse/world; customizer sửa được `dynamicStats` + giữ dynamicStats khi apply draft; sửa PATCH `neighbors`; portal edge (`portalEdgeIds`) nối vào movement graph (world chỉ đi bằng teleport/sự kiện); dọn chuỗi hardcode + text map cũ + `mapPrompt` + tên `initializeNodeDynamicStats`.
15. ✅ `super-continent` **có area** (cùng cấp planet); ladder: region triệu km² → super-continent/planet tỷ km² (world/multiverse unbounded). `weightKm` tier-aware: cha→con = trong khung cha (rẻ), high-tier/cross-branch = không gian vũ trụ (`SPACE_KM`, chỉ range 0/teleport vượt). Tools tạo được super-continent (test).
16. ⬜ Còn lại (tùy chọn): map trực quan playthrough (SVG); UI portal edge trong customizer; enforce con ≤ cha.

## Ghi chú tương thích
- Đã xoá hoàn toàn code legacy 4 tầng (không còn nhánh `!world.mapScale`). Mọi world giờ dùng MapNode đa tầng.
- `World.mapScale` là bắt buộc trên world mới; `totalArea` chỉ nhập cho planet/super-continent (multiverse/world để trống).
- `super-continent` là tierType riêng (level 2, cùng planet) **có area**; scale `super-continent` = siêu lục địa → region → location.