# Map & Geography

## Mô hình đa tầng (Multiverse)

- **MapNode** (`models/MapNode.ts`): 1 collection đệ quy (parentId + level + tierType). `tierType ∈ {multiverse, world, planet, super-continent, region, location}`; `level` tuyệt đối (0=multiverse … 4=location), `super-continent` cùng cấp planet (level 2) — `tierLevel()`.
- **Quy mô** (`World.mapScale`): `multiverse` (5 tầng) / `world` (4) / `planet` (3) / `super-continent` (siêu lục địa, 3 tầng: super-continent → region → location). Khoá tầng trên; số tầng biến thiên. `MAP_SCALE_TIERS` (backend `models/World.ts`) là nguồn chuẩn, mirror ở frontend `services/mapApi.ts`.
- **Chỉ số**: `mandatory` (khoá theo tier, agent không tạo) + `dynamicStats` (agent chỉ sinh phần này; customizer sửa được). `defaultMandatory()`/`defaultAreaUnit()` trong `mapAgent.ts`.
- **Diện tích**: thang đơn vị theo tầng (location km² → region nghìn km² → planet triệu km²); top tier (multiverse/world/super-continent) **unbounded** (không `area`/`totalArea`). Con ≤ cha. `totalArea` chỉ có nghĩa ở quy mô planet (multiverse/world/super-continent để trống).
- **Sinh map**: `mapDraftAgent.generateMapDraft()` → draft JSON cho customizer (không persist); `mapAgent.upsertMapNodes()` → tạo 1 node + con cháu trong 1 lần (không ép sâu).
- **Di chuyển**: `services/story/movementGraph.ts` — Dijkstra trọng số (km) trên `connectedNodeIds`; `reachableWithin(start, movement, graph)`; **portal edge** (`portalEdgeIds`) chỉ đi được khi mode = teleport/portal/custom (dùng cho di chuyển giữa các world — cần sự kiện đặc biệt); `toKm(range, unit)`. `Character.movement` (mode/range/unit/costPerKm/conditions).
- **Snapshot**: `worldSnapshot` điền `mapTree` (toàn node) + `movement.reachable[]` (kèm costKm, direction, path).
- **Playthrough**: `currentNodeId` (node bất kỳ tầng) + `travelStatus {fromNodeId,toNodeId,mode}`; node `status='traveling'` = đang trên đường.

## Spawn & khoá chỉnh sửa

- **Spawn đa tầng**: `POST /worlds/:worldId/playthroughs` — tạo node `location` "Starting Point" (parent = node top hoặc `spawnNodeId`), set `currentNodeId`.
- **Khoá chỉnh sửa**: khi world có ≥1 playthrough → `PUT /worlds/:id` và mọi CRUD map (`/map/:worldId/generate`, node create/update/delete) trả **409** (không sửa world/map khi đang có lượt chơi).
- **Play**: `PlaythroughPage` hiển thị thẻ "Vị trí hiện tại" (node hiện tại + tier + area) và badge "Đang di chuyển" (khi `travelStatus` set) — dùng i18n `t.playthrough.*`.
- **Customizer**: `MapCustomizePage` + `MultiverseMapEditor` — thêm/sửa/xoá node đệ quy + AI draft; sau khi tạo world đa tầng, wizard chuyển thẳng tới `/worlds/:id/map/customize`.

## Vị trí tương đối & cạnh lân cận

- Toạ độ **lồng chuẩn hoá [0,1]**: mỗi node `pos` trong khung cha.
- `directionBetween(a,b)` → hướng 8 phương (E/SE/S/SW/W/NW/N/NE) cho agent.
- Cạnh đối xứng: `neighbors[]` (cùng tầng) + `connectedNodeIds[]` (cha–con / di chuyển).

## Di chuyển (`runTravelPhase`)

- **Đi tới**: choice có `travelTo` (node id) → set `travelStatus {fromNodeId,toNodeId,mode}`, node `from` = `traveling`.
- **Đến**: chương kế → `currentNodeId = toNodeId`, `travelStatus = null`, node = `visited`.
- Reachability kiểm bằng `reachableWithin` (Dijkstra km); ngoài tầm → bỏ qua (cần sự kiện đặc biệt/teleport).