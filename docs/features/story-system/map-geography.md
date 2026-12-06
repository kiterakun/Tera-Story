# Map & Geography

## Spawn & khoá chỉnh sửa (world mới)
- **Spawn đa tầng**: `POST /worlds/:worldId/playthroughs` — nếu world có `mapScale`, tạo node `location` "Starting Point" (parent = node top hoặc `spawnNodeId`), set `currentNodeId`; legacy world dùng `spawnRegionId` như cũ.
- **Khoá chỉnh sửa**: khi world có ≥1 playthrough → `PUT /worlds/:id` và mọi CRUD map (`/map/:worldId/generate`, continent/region/node create/update/delete) trả **409** (không sửa được world/map để tránh lỗi lượt chơi).
- **Play**: `PlaythroughPage` hiển thị thẻ "Vị trí hiện tại" (node hiện tại + tier + area) và badge "Đang di chuyển" (khi `travelStatus` set) — dùng i18n `t.playthrough.*`.

## Mô hình đa tầng (Multiverse — world mới)

- **MapNode** (`models/MapNode.ts`): 1 collection đệ quy (parentId + level + tierType). `tierType ∈ {multiverse, world, planet, region, location}`; `level` = chỉ số tuyệt đối (0=multiverse … 4=location).
- **Quy mô** (`World.mapScale`): `multiverse` (5 tầng) / `world` (4) / `planet` (3) / `region`=siêu lục địa (3). Khoá tầng trên; số tầng biến thiên. World không có `mapScale` = legacy 4 tầng (ẩn khỏi map mới).
- **Chỉ số**: `mandatory` (khoá theo tier, agent không tạo) + `dynamicStats` (agent chỉ sinh phần này). `defaultMandatory()`/`defaultAreaUnit()` trong `mapAgent.ts`.
- **Diện tích**: thang đơn vị theo tầng (location km² → multiverse năm ánh sáng); con ≤ cha, tầng cao nhất không chặn.
- **Sinh map**: `mapDraftAgent.generateMapDraft()` → draft JSON cho customizer (không persist); `mapAgent.upsertMapNodes()` → tạo 1 node + con cháu trong 1 lần (không ép sâu).
- **Di chuyển**: `services/story/movementGraph.ts` — Dijkstra trọng số (km) trên `connectedNodeIds`; `reachableWithin(start, movement, graph)`; portal/teleport gate; `toKm(range, unit)`. `Character.movement` (mode/range/unit/costPerKm/conditions).
- **Snapshot**: `worldSnapshot` điền `mapTree` (toàn node) + `movement.reachable[]` (kèm costKm, direction, path) khi world có `mapScale`.
- **Playthrough**: `currentNodeId` (node bất kỳ tầng) + `travelStatus {fromNodeId,toNodeId,mode}`; node `status='traveling'` = đang trên đường.

## Định lượng diện tích (legacy 4 tầng)

- `World.totalArea` (magnitude trong đơn vị `World.areaUnit`; mapAgent tự sinh nếu trống, theo genre).
- Continent/Region/Location: `area` + `areaUnit` riêng — **diện tích ước lượng tự nhập**, mỗi thực thể có đơn vị riêng (mặc định theo world, có thể khác).
- **Location luôn dùng đơn vị nhỏ, non-zero**: `addLocation`/`generateWorldMap` mặc định `areaUnit='km²'` (KHÔNG kế thừa đơn vị world-scale như "năm ánh sáng"/AU) và area mặc định theo type (`defaultLocationArea`: town 5, dungeon 2, wilderness 50, ruin 3, sanctuary/crossroad 1) → không bao giờ hiển thị "0 năm ánh sáng".
- Không dẫn xuất km²: mỗi cấp lưu thẳng `area`/`areaUnit`; agent sinh map được prompt để các số **khớp** xuống theo tầng (lục địa ~ tổng; vùng ~ lục địa; location ~ vùng), quy đổi đơn vị hợp lý khi khác nhau.
- Áp dụng cho **world mới** (world cũ không migrate).

## Vị trí tương đối

- Toạ độ **lồng chuẩn hoá [0,1]**: continent `center` (khung world), region `center` (khung continent), location `pos` (khung region).
- `directionBetween(a,b)` → hướng 8 phương (E/SE/S/SW/W/NW/N/NE) cho agent.
- `buildAdjacencyMatrix()` dựng ma trận kề từ danh sách cạnh.

## Cạnh lân cận (mảng đối xứng)

| Cấp | Mảng | Trạng thái |
|---|---|---|
| Continent | `neighborContinents[]` | mới |
| Region | `neighborRegions[]` | kích hoạt (trước unused) |
| Location | `connectedLocations[]` | đã có, nối 2 chiều |

## Sinh bản đồ (`mapAgent.generateWorldMap`)

1. `ensureMapExists` **await** (đồng bộ) trước snapshot.
2. LLM sinh continent/region + `seedLocations` (undiscovered) theo `map.prompt.md` (area ước lượng theo `areaUnit`, prompt yêu cầu khớp tổng).
3. `clampPoint` kẹp [0,1]; wire cạnh đối xứng.
4. `validateMapInvariants` (log-only) — toạ độ ∈ [0,1], cạnh đối xứng.

## Location: tạo & trạng thái

- Mọi location qua `addLocation()` → mặc định `status:'known'`.
- `undiscovered` = **đã tồn tại, player chưa biết** (seed locations sinh sẵn 2–4/region).
- `revealLocation()` chuyển `undiscovered → known` khi player tới.
- 3 đường tạo: spawn (playthroughs.ts), `discoverLocation` tool, travel fallback.

## Di chuyển 3 tầng (`runTravelPhase`)

| Tầng | `travelTo` | Hành vi |
|---|---|---|
| Trong region | locationId | set current; reveal nếu undiscovered; nối 2 chiều |
| Qua region | regionId | tạo/tái dùng location cửa ngõ; nối 2 chiều; set current |
| Qua continent | regionId (continent khác) | như trên, dựa neighborRegions/neighborContinents |

## Invariants

`validateMapInvariants`: toạ độ ∈ [0,1]; cạnh đối xứng. (Area là ước lượng, không ép tổng — việc khớp tổng do prompt agent đảm bảo.) Áp dụng cho **world mới** (world cũ không migrate).