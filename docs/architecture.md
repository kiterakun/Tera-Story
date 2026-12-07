# Kiến trúc tổng quan

Tera-Story là nền tảng truyện tương tác AI. Monorepo gồm 2 package:

- `backend/` — Express + MongoDB/Mongoose + TypeScript REST API. AI agent qua Vercel AI SDK.
- `frontend/` — React SPA (Vite + TailwindCSS v4 + Zustand + d3 SVG maps).

## Phân cấp địa lý (4 tầng)

```
World  (totalArea, areaUnit)
 └─ Continent  (area + areaUnit riêng, center[0,1], neighborContinents[])
     └─ Region  (area + areaUnit riêng, center[0,1], neighborRegions[])
         └─ Location  (area + areaUnit riêng, pos[0,1], connectedLocations[], status)
```

- Diện tích lưu dạng **%**, km² **tự tính** (xem `backend/src/services/story/mapGeometry.ts`).
- Toạ độ **lồng chuẩn hoá [0,1]** mỗi cấp trong khung cấp cha.
- Cạnh lân cận là **mảng đối xứng** ở mỗi cấp → dựng được ma trận kề/đồ thị.
- `Location.status`: `undiscovered` (tồn tại, player chưa biết) → `known` → `visited` → `cleared`.

## Luồng sinh chương (Story System)

```
prepareChapterGeneration
  → buildWorldSnapshot (tất định, persist vào generation state để resume dùng lại đúng bản này)
  → context phase   (Context agent: diễn giải → outline/scene/activeChars)
  → writing phase   (Writer Pass 1: prose, có GEOGRAPHY + status)
  → tools phase     (Writer Pass 2: game state + generateChoices, có LOCATION GRAPH)
  → post_effects    (XP/quests/echoes)
  → travel          (travelTo: locationId | regionId → di chuyển 3 tầng + reveal)
  → complete
```

Chi tiết: [Story System](features/story-system/README.md).

## Nguyên tắc xuyên suốt

- **Một nguồn sự thật**: `WorldSnapshot` build 1 lần/chương, dùng chung mọi agent.
- **LOD theo bán kính**: L0 (trực tiếp) → L1 (cùng vùng) → L2 (khung bản đồ) → L3 (vùng xa).
- **Không bịa**: mọi ID (travelTo/connectedTo) lấy từ graph thật; status item hiển thị rõ.
- **Scale**: cửa sổ chương do context window kiểm soát (full prose, không digest).
- **Theme**: 4 themes × 37 tokens; không hardcode màu.