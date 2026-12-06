# Map & Geography

## Mô hình đa tầng (Multiverse)

- **MapNode** (`models/MapNode.ts`): 1 collection đệ quy (parentId + level + tierType). `tierType ∈ {multiverse, world, planet, super-continent, region, location}`; `level` tuyệt đối (0=multiverse … 4=location), `super-continent` cùng cấp planet (level 2) — `tierLevel()`.
- **Quy mô** (`World.mapScale`): `multiverse` (5 tầng) / `world` (4) / `planet` (3) / `super-continent` (siêu lục địa, 3 tầng: super-continent → region → location). Khoá tầng trên; số tầng biến thiên. `MAP_SCALE_TIERS` (backend `models/World.ts`) là nguồn chuẩn, mirror ở frontend `services/mapApi.ts`.
- **Chỉ số**: `mandatory` (khoá theo tier, agent không tạo) + `dynamicStats` (agent chỉ sinh phần này; customizer sửa được). `defaultMandatory()`/`defaultAreaUnit()` trong `mapAgent.ts`. **Bỏ `locationResourceTemplates` khỏi luồng tạo world** (dead code `initializeNodeDynamicStats`/`DEFAULT_LOCATION_STATS` đã gỡ) — `upsertMapNodes` **tự sinh dynamicStats chuyên nghiệp, có ý nghĩa, theo tier** (prompt rule 14 + mô tả tool yêu cầu 3-6 chỉ số cụ thể, grounded, tránh chỉ số rỗng/sáo rỗng). World cũ còn `locationResourceTemplates` (seed/memory inspector) vẫn tương thích.
- **Sửa world** (`PUT /worlds/:id`): modal Edit trên `WorldDetailPage` sửa name/description/genre/area + **resource/location(không còn)/special-item/organization templates**; `specialItemTemplates` đồng bộ qua collection riêng (deleteMany + insertMany). Khoá 409 khi world có playthrough.
- **Diện tích**: thang đơn vị theo tầng (location km² → region triệu km² → super-continent/planet tỷ km²); `super-continent` **có area** (cùng cấp planet). Top tier (multiverse/world) **unbounded** (không `area`/`totalArea`). Con ≤ cha. `totalArea` chỉ có nghĩa ở quy mô planet/super-continent (multiverse/world để trống).
- **Sinh map**: `mapDraftAgent.generateMapDraft()` → draft JSON cho customizer (không persist); `mapAgent.upsertMapNodes()` → tạo 1 node + con cháu trong 1 lần (không ép sâu).
- **AI tạo world** (`supportAgent.enrichWorld` + `support-world.prompt.md`): AI **gợi ý `mapScale`** (multiverse/world/planet/super-continent) — frontend merge vào draft (`WorldCreatePage`), user override được. Với `multiverse`/`world` AI **không xuất `totalArea`** (area vô hạn); `planet`/`super-continent` thì có `totalArea`+`areaUnit`. Khi scale là multiverse/world, `totalArea` cũ bị xoá.
- **Area vô hạn**: `multiverse`/`world` → top tier unbounded. Context (`contextAgent` worldInfo + `mapTreeRender.buildMapGeographyBlock`) nói rõ `Area: infinite`; `WorldDetailPage` hiện "Vô hạn" thay vì số; form tạo + customizer ẩn ô diện tích.
- **Rào cản tạo node** (`upsertMapNodes`, áp cho customizer + tools + spawn): (1) không tạo node **vượt trần** world (`level < topLevel` → 400); (2) `parentId=null` chỉ cho **topTier**; (3) node mới phải **đúng 1 bậc dưới cha** (`level === parent.level + 1`, cấm nhảy tier); (4) cha phải tồn tại, **cùng world**, chưa archive. Spawn dùng node **sâu nhất** làm cha.
- **Di chuyển**: `services/story/movementGraph.ts` — Dijkstra trọng số (km) trên `connectedNodeIds`; `reachableWithin(start, movement, graph)`; **khoảng cách tier-aware**: cha→con = trong khung cha (rẻ), hai nhánh planet trở lên = **không gian vũ trụ** (`SPACE_KM`, chỉ range 0/teleport vượt được); **portal edge** (`portalEdgeIds`) chỉ đi khi mode = teleport/portal/custom (di chuyển giữa các world — sự kiện đặc biệt); `toKm(range, unit)`. `Character.movement` (mode/range/unit/costPerKm/conditions).
- **Range tính thế nào**: `range` là **trường tĩnh** trên `Character.movement` (không suy ra từ stat/level). `toKm(range, unit)` đổi ra km (`m`/1000, `thiên lý`×500, `dặm`×1.609, `AU`×1.496e8, `năm ánh sáng`×9.46e12, `custom`=km); **`range=0` hoặc unit `vũ trụ` → `Infinity`**. Dijkstra cộng dồn `weightKm×costPerKm`, **prune khi tổng > maxCost**. Mặc định `DEFAULT_MOVEMENT = foot/10km`; hiện **chưa có tool/route/UI set movement** (lỗ hổng — customizer character sheet chưa cho chỉnh).
- **Snapshot**: `worldSnapshot` điền `mapTree` (toàn node) + `movement.reachable[]` (kèm costKm, direction, path).
- **Render cây dùng chung** (`services/story/mapTreeRender.ts`): `buildMapGeographyBlock()` được cả 3 agent dùng (context + writer P1 + writer P2) → cùng 1 góc nhìn bản đồ. In **toàn bộ cây** (mọi nhánh/tầng, thụt lề theo độ sâu, `*` = node hiện tại); hiện `dynamicStats`/`mandatory` cho **focus set** = node hiện tại + mọi tổ tiên + mọi node cùng `level`; kèm current/ancestor chain/nearby/movement reach. Writer P2 (`LOCATION GRAPH`) liệt kê mọi node id; P1 giới hạn 12 reachable + câu nhắc scale.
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