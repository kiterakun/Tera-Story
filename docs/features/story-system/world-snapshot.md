# WorldSnapshot

`backend/src/services/story/worldSnapshot.ts` — `buildWorldSnapshot({ playthroughId, playerChoice, language, recentChapterLimit?, arcId?, chapterIndex? })`. `arcId`/`chapterIndex` do orchestrator truyền (arc của chính generation + chỉ số chương thật) để context/writer dùng đúng pha mở đầu; không truyền thì suy từ arc active + số chương completed.

## Mục đích
Một nguồn sự thật **tất định** (không qua LLM), build 1 lần cho mỗi chương, dùng chung Context agent + Writer Pass 1 + Writer Pass 2. Snapshot được **persist vào `ChapterGenerationState.snapshot`** khi build; khi resume, orchestrator dùng lại đúng bản đã persist (không build lại) để outline/context cũ không bị trộn với state sau khi tools phase đã chạy một phần.

## Phạm vi bản đồ (map scope)
Snapshot chỉ chứa node **cấp world** (`playthroughId: null`, kể cả document thiếu field) cộng node của **chính lượt chơi hiện tại** — xem `visibleMapNodeFilter` trong `models/MapNode.ts`. Node của lượt chơi khác trong cùng world không bao giờ xuất hiện trong snapshot hay movement graph.

## Cấu trúc (`IWorldSnapshot` trong `types/agent.types.ts`)

```
world: { name, genre, description, totalArea?, areaUnit?, mapScale }
mapTree: {
  scale,
  nodes: IMapNodeRef[],          // toàn bộ cây đã lọc scope: id, name, tierType, level,
                                  // description, status, area/areaUnit, pos, parentId,
                                  // neighborIds, connectedNodeIds, portalEdgeIds,
                                  // mandatory, dynamicStats (IStatRef[])
  currentNodeId,                  // node hiện tại của lượt chơi
}
movement: { mode, range, unit, costPerKm?, conditions?, reachable: IReachableNode[] }   // Dijkstra từ currentNodeId; nhân vật nào có movement cũng kèm trong characters[] (ICharacterRef.movement)
travelStatus: { fromNodeId, toNodeId, mode } | null             // đang di chuyển (đến ở cuối chương)
characters: ICharacterRef[]        // kèm status, background/personality/goals/appearance, dynamicStats có cấu trúc
items: IEntityRef[]                // kèm status
specialItems: IEntityRef[]
organizations: IOrganizationRef[]  // kèm goals/structure/dynamicStats/memberCount
relationships: IRelationshipRef[]
matureConsequences: IConsequenceSeedRef[]   // đã chín trong cửa sổ 10 chương (hết hạn thì rời prompt)
pendingEchoes: { id, description, type, targetChapterIndex, triggerChapterIndex }[]  // tối đa 10, sắp đến hạn trước
activeCombat: ICombatRef | null
templates: { resource, locationResource, specialItemCategories }
arc: { currentArcId, chapterCount, nextChapterIndex, recentChapters, bridgeChapter, previousArcSummaries }
premise?, directorSettings?, playerChoice, language, usage?
```

## Ghi chú
- `recentChapterLimit` chỉ dùng cho test; mặc định đọc **toàn arc** — nhưng chỉ chương **`status:'completed'`**: placeholder của chương hiện tại và chương failed không nhiễm vào ngữ cảnh (nhờ vậy bridge chapter của arc mới hoạt động). `chapterCount` (maturity của consequence seed) cũng chỉ đếm chương completed.
- Render cho agent dùng chung `mapTreeRender.buildMapGeographyBlock()`: in toàn bộ cây; node focus (hiện tại + tổ tiên + cùng level) kèm `description`, `mandatory`, `dynamicStats`; node khác mặc định (`known`) không gắn nhãn status, node `undiscovered`/portal có marker riêng. Danh sách reachable bị cắt theo từng pass (Context 16, Writer P1 12, P2 không giới hạn) — việc cắt không có dấu hiệu "còn nữa" trong prompt.
- `dynamicStats` là **stat có cấu trúc** (`IStatRef`: giữ `t`/`maxV`/`children`); render dạng `Sinh lực=40/100`, object lồng nhau `{...}` qua `formatDynamicStats` (`utils/entityStats.ts`).
- `area` là diện tích ước lượng lưu thẳng trên mỗi node kèm `areaUnit` riêng; top tier `multiverse`/`world` không có area (unbounded).
- `pendingEchoes`: echo tới hạn (`targetChapterIndex ≤ chapterCount`) được tự chuyển `planted → approaching` khi build snapshot.
- Fallback vị trí: nếu `currentNodeId` sai/thiếu/không thuộc cây đã lọc → lấy node không có parent (hoặc node level nhỏ nhất).
