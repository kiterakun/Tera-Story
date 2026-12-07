# Tera-Story Documentation

Tài liệu kiến trúc & tính năng của Tera-Story. **Codebase và docs phải luôn khớp nhau** — mỗi khi thay đổi code, cập nhật docs tương ứng (và ngược lại). Xem `AGENTS.md` ở root và các package để biết quy tắc bắt buộc.

## Mục lục

- [Kiến trúc tổng quan](architecture.md)
- [Backend](backend/README.md)
- [Frontend](frontend/README.md)
- [Tính năng: Story System](features/story-system/README.md) — **trọng tâm** (agent, tool, workflow, context, WorldSnapshot, Map/Geography)
  - [Context của từng Agent](features/story-system/agent-context.md) — bảng so sánh
  - [WorldSnapshot](features/story-system/world-snapshot.md)
  - [Map & Geography](features/story-system/map-geography.md)
  - [Workflow sinh chương](features/story-system/workflow.md)
  - [Tools](features/story-system/tools.md)
  - [Combat](features/story-system/combat.md)

## Quy tắc duy trì

1. Thay đổi code ⇒ cập nhật docs (file tương ứng) trong **cùng commit**.
2. Thêm feature mới ⇒ thêm/thêm mục trong docs + cập nhật bảng context nếu ảnh hưởng agent.
3. Không để docs lệch codebase. Nếu phát hiện lệch, sửa ngay.
4. `AGENTS.md` chỉ chứa thông tin quan trọng + tham chiếu tới `docs/`. Chi tiết nằm ở `docs/`.