# Kiến trúc tổng quan

Tera-Story là nền tảng truyện tương tác AI. Monorepo gồm 2 package:

- `backend/` — Express + MongoDB/Mongoose + TypeScript REST API. AI agent qua Vercel AI SDK.
- `frontend/` — React SPA (Vite + TailwindCSS v4 + Zustand). Bản đồ hiển thị dạng **cây text** (editor cấp world + journal trong lúc chơi), không dùng thư viện vẽ bản đồ.

## Phân cấp địa lý (MapNode đa tầng)

Một collection đệ quy `MapNode` (`backend/src/models/MapNode.ts`): `parentId` + `level` tuyệt đối + `tierType ∈ {multiverse, world, planet, super-continent, region, location}`. Quy mô của world do `World.mapScale` (bắt buộc) khoá tầng trên cùng; skeleton cấp world dừng ở `region`, `location` chỉ thuộc một lượt chơi (`playthroughId`). Node cấp world mặc định `status:'undiscovered'`.

- Diện tích **ước lượng** lưu thẳng trên node kèm `areaUnit` cho node đó (thang đơn vị theo tầng); top tier `multiverse`/`world` không có diện tích (unbounded).
- Toạ độ **lồng chuẩn hoá [0,1]** mỗi node trong khung của cha.
- `neighbors[]` đối xứng cùng tầng + `connectedNodeIds[]` (cạnh di chuyển, gồm cha↔con) + `portalEdgeIds[]` (cạnh cần phương tiện đặc biệt) → đồ thị Dijkstra tier-aware trong `movementGraph.ts`.
- `status`: `undiscovered` (tồn tại, player chưa biết) → `known` → `visited` → `cleared` (+ `traveling` khi đang trên đường).

## Luồng sinh chương (Story System)

```
prepareChapterGeneration
  → buildWorldSnapshot (tất định, persist vào generation state để resume dùng lại đúng bản này)
  → context phase   (Context agent: diễn giải → outline/scene/activeChars)
  → writing phase   (Writer Pass 1: prose, có GEOGRAPHY + status)
  → tools phase     (Writer Pass 2: game state + generateChoices, có LOCATION GRAPH)
  → post_effects    (XP/quests/echoes)
  → travel          (travelTo: tra trong choices của chương trước → travelStatus; đến nơi ở cuối chương kế)
  → complete
```

Chi tiết: [Story System](features/story-system/README.md).

## Nguyên tắc xuyên suốt

- **Một nguồn sự thật**: `WorldSnapshot` build 1 lần/chương (persist trong generation state để resume dùng lại đúng bản), dùng chung mọi agent; bản đồ trong snapshot chỉ gồm node world-level + node của lượt hiện tại.
- **Một góc nhìn bản đồ**: context + writer cùng dùng `mapTreeRender.buildMapGeographyBlock()` in toàn bộ cây đã lọc scope (focus set kèm mô tả/mandatory/stats) — không còn LOD theo bán kính.
- **Không bịa**: mọi ID (`travelTo`, parent khi tạo node) lấy từ graph thật trong snapshot; status item hiển thị rõ.
- **Scale**: cửa sổ chương do context window kiểm soát (đọc toàn arc đã completed; chặn ở 70% contextWindow của context model, bắt buộc summarize tay hoặc đổi model lớn hơn).
- **Theme**: 5 themes × 57 color tokens + font/radius/mode (`voyage`/`ink`/`sky`/`ember`/`astra`); sinh từ `catalog.json` → `themes.css`; không hardcode màu.