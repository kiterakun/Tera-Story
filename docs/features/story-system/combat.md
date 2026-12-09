# Combat (encounter chiến đấu theo lượt)

Combat là encounter **turn-based** do AI điều phối, tách khỏi luồng sinh prose. Model dùng chính **Writer Agent** (`registry.getWriterModel()`).

## Thành phần

| Thành phần | File | Vai trò |
|---|---|---|
| Model | `backend/src/models/CombatEncounter.ts` | Lưu combatants, rounds, status, availableActions, `xpAwarded` (idempotent) |
| Tool khởi tạo | `backend/src/tools/initiateCombat.ts` | Writer Pass 2 gọi khi chương bắt đầu trận đánh; idempotent theo chương |
| Service | `backend/src/services/combatService.ts` | `resolveCombatAction`: gọi AI phân giải 1 hiệp, áp damage, sync HP, XP, append narrative, SSE |
| Context builder | `backend/src/services/story/combatContext.ts` | Dựng context giàu (WorldSnapshot + chương hiện tại + combat state) |
| Snapshot cache | `backend/src/services/story/snapshotCache.ts` | Cache WorldSnapshot ngắn hạn (TTL 5 phút) theo `playthroughId+chapterId`; invalidate khi combat kết thúc |
| Route | `backend/src/routes/combat.ts` | `GET …/combat`, `POST /combat/:id/action` |
| Frontend | `frontend/src/components/CombatPanel.tsx` | Hiển thị encounter, nút action, thanh HP; đồng bộ qua SSE `combat:resolved` |

## Thời điểm xuất hiện

Theo `workflow.md`: `context → writing (Pass 1 prose) → tools (Pass 2 initiateCombat) → …`. Combat **không chèn giữa prose**; nó xuất hiện ở **cuối chương** (sau khi prose viết xong, kết tại endingHook ngay trước khi trận đánh bùng nổ).

## HP lúc khởi tạo — AI khai, backend phân giải (`initiateCombat`)

Writer Pass 2 **khai** `currentHp/maxHp` cho protagonist (`protagonistHp`) và từng kẻ địch, dựa trên sheet trong khối EXISTING CHARACTERS. Backend đối chiếu với DB và phân giải 3 trường hợp (qua `resolveHealthStat` trong `utils/entityStats.ts` — ưu tiên stat máu dạng `pool`, rồi `number`/`progress`; **không còn fallback "pool đầu tiên"**):

| Trường hợp | Encounter lấy số từ | Ghi sheet cuối combat |
|---|---|---|
| Nhân vật có từ trước chương, có stat máu | **Sheet thắng** (hiện tại + trần `maxV`/template `max`); AI khai lệch → sửa + `warnings` | `updateStat(key, currentHp, maxV=encounter.max)` — ghi cả trần |
| Nhân vật tạo **trong đúng chương này** (`createdInChapterId`) | Tin số AI khai (đã sanity: làm tròn, `max ≥ 1`, `current ∈ [0,max]`) | Như trên nếu sheet có stat máu |
| Không có stat máu trên sheet | Tin số AI **diễn hoá** theo vai trò/sức mạnh | **Không ghi HP** (không tự thêm chỉ số mới); địch thua vẫn set `status='dead'` |

Protagonist sau phân giải `currentHp ≤ 0` → từ chối khởi tạo; địch `currentHp ≤ 0` → thêm vào danh sách lỗi từ chối cả call. Sau `initiateCombat`, prompt cấm `updateStats` HP trên sheet cho tới khi trận kết thúc (encounter là nguồn sự thật sống).

## Context của AI combat (`buildCombatContext`)

Tái dùng `buildWorldSnapshot` (nguồn tất định dùng chung Context/Writer) + nội dung chương hiện tại, gồm các block:

- **WORLD**: name/genre/description + premise + director (tone/pacing/style)
- **STORY BACKGROUND**: tóm tắt arc cũ + bridge (chương hiện tại KHÔNG lặp ở đây — đã có block CURRENT CHAPTER)
- **CURRENT CHAPTER**: prose chương hiện tại (cap 6000 ký tự, giữ **phần cuối** dẫn vào trận đánh)
- **GEOGRAPHY**: `buildMapGeographyBlock(mapTree, movement)` — vị trí hiện tại + lân cận + reachable
- **PROTAGONIST** và **COMBATANTS**: hồ sơ đầy đủ (description/personality/background/goals/appearance/dynamicStats; **bỏ mọi key máu** — pool lẫn `number`, qua matcher dùng chung `isHealthKey` — vì HP chuẩn đã ở COMBAT STATE, tránh mâu thuẫn giữa chừng)
- **ITEMS**, **SPECIAL ITEMS / ABILITIES** (dùng được trong combat)
- **RELATIONSHIPS**, **ORGANIZATIONS**, **MATURE CONSEQUENCES**
- **COMBAT STATE**: scene, round, HP 2 phe, 3 hiệp gần nhất, player action

System prompt yêu cầu: bám context (địa lý/tính cách/ability), không bịa entity mới, damage tỉ lệ sức mạnh, HP ∈ [0, maxHp], `newAvailableActions` và `choicesForNextChapter` grounded (tham chiếu nhân vật/địa điểm/consequence thật).

## Kết thúc & nối tiếp truyện

- Trạng thái kết thúc được **suy ra từ HP thực tế** sau khi áp damage/heal (mọi địch ≤0 → victory; mọi phe player ≤0 → defeat; chỉ `fled` lấy từ lời khai của LLM). Khai kết thúc sớm khi địch còn đứng sẽ bị bỏ và trận tiếp tục. Damage/heal âm bị kẹp về 0.
- Mỗi hiệp: narrative append vào **chương chứa combat** (`encounter.chapterId`, `$concat` atomic) — không append vào chương mới nhất.
- Khi kết thúc: `choicesForNextChapter` chỉ được ghi nếu chương đó chưa có choices (không ghi đè choices của tools phase) — nếu trận kết thúc do HP suy diễn mà LLM không kèm choices, service tự sinh choices hậu-trận tất định theo kết quả (không bao giờ để chương trống lựa chọn); HP của combatant **có stat máu trên sheet** sync vào `dynamicStats` **kèm trần** (`currentHp` + `maxV=encounter.maxHp` cho pool; lỗi sync được log, không nuốt im lặng), combatant không có stat máu thì không ghi HP; địch bại tử (HP ≤ 0) đồng thời sync `status:'dead'` trên sheet (protagonist không bao giờ bị sync thành dead); victory → XP (1 lần) + daily quest `win_combat` + check achievements; emit SSE `combat:resolved`.
- Chống desync: `defeated` luôn theo HP hiện tại (heal lên >0 là hồi sinh — hết soft-lock); target damage trong narrative không khớp combatant nào → cả hiệp bị từ chối (chưa lưu gì) thay vì âm thầm bỏ qua; damage/heal mỗi lần bị chặn ở maxHp của mục tiêu; `newAvailableActions` chỉ thay thế khi có đúng 3–4 action sạch. `initiateCombat` chỉ tạo một encounter active cho toàn lượt và validate enemy (tồn tại, còn sống, không trùng, không phải protagonist).
- Chương kế build WorldSnapshot mới → Context Agent thấy state đã cập nhật → truyện tiếp nối dựa trên kết quả combat.

## An toàn

- Optimistic concurrency (`findOneAndUpdate` điều kiện `status:'active'` + số round) chống double-submit.
- `xpAwarded` idempotent; append chapter atomic.

## Hiệu năng (snapshot cache)

`buildWorldSnapshot` đọc DB nhiều + toàn arc, nên `snapshotCache.ts` cache snapshot theo `playthroughId+chapterId` với TTL 5 phút (tối đa 200 entry, evict oldest). **Cache này chỉ route combat dùng** — pipeline sinh chương chính không dùng (nó persist snapshot trong generation state, xem workflow.md). Combat theo nhịp người chơi và world state gần như đóng băng khi encounter active (HP nằm trên encounter, không trên snapshot) → TTL ngắn an toàn. Khi combat kết thúc, cache được `invalidateSnapshot` để giải phóng bộ nhớ. Nội dung chương hiện tại vẫn đọc mới mỗi hiệp (rẻ, 1 query) vì nó lớn dần theo narrative append.