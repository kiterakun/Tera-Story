# WorldSnapshot

`backend/src/services/story/worldSnapshot.ts` — `buildWorldSnapshot(playthroughId, playerChoice, language, recentChapterLimit?)`.

## Mục đích
Một nguồn sự thật **tất định** (không qua LLM), build 1 lần cho mỗi chương, dùng chung Context agent + Writer Pass 1 + Writer Pass 2. Cache trên `ChapterGenerationState.contextOutput` (cố định cho cả chương → nhất quán).

## LOD theo bán kính

| Mức | Nội dung | Chi tiết |
|---|---|---|
| **L0** | location hiện tại + `reachableLocations` (connectedLocations 1 bước) | đầy đủ: id, type, desc, status, areaPercent, areaKm2, pos, connectedIds, stats |
| **L1** | `nearbyLocations` (cùng region, known/visited, loại current) | vừa: id, name, type, status, area |
| **L2** | `map.continents` (toàn bộ continent + region skeleton) | nhẹ: id, name, terrain, climate, areaPercent, areaKm2, center, neighborIds |
| **L3** | `map.adjacentRegions` (neighborRegions của region hiện tại) | id, name, terrain, danger, areaKm2 |

## Cấu trúc (`IWorldSnapshot` trong `types/agent.types.ts`)

```
world: { name, genre, description, totalAreaKm2 }
map: { continents[], currentContinent, currentRegion, adjacentRegions[] }
geography: { currentLocation, reachableLocations[], nearbyLocations[], undiscoveredCount }
characters: ICharacterRef[]        // kèm status
items: IEntityRef[]                // kèm status
specialItems: IEntityRef[]
organizations: IOrganizationRef[]
relationships: IRelationshipRef[]
matureConsequences: IConsequenceSeedRef[]
activeCombat: ICombatRef | null
templates: { resource, locationResource, specialItemCategories }
arc: { currentArcId, chapterCount, recentChapters, bridgeChapter, previousArcSummaries }
premise?, directorSettings?, playerChoice, language, currentRegionId
```

## Ghi chú
- `recentChapterLimit` chỉ dùng cho test; mặc định đọc **toàn arc**.
- `undiscoveredCount` chỉ là số đếm (không lộ tên/chi tiết) → chống lộ location chưa biết.
- `areaKm2` tính từ `totalAreaKm2` + areaPercent (xem `mapGeometry.ts`).
- Nếu chưa có `currentLocationId` → fallback lấy continent/region đầu tiên.