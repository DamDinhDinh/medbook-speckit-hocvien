# Luật làm việc cho AI agent và thành viên nhóm (đọc trước khi sửa bất cứ gì)

## Thứ tự đọc
1. `.specify/memory/constitution.md` — 8 nguyên tắc, cao hơn mọi tài liệu khác.
2. `context/boi-canh-chung/` — hệ thống gốc.
3. `specs/<feature>/spec.md` rồi `plan.md`.
4. `harness/PLAYBOOK.md` — quy trình thêm / đổi tính năng.

## Luật cứng (harness kiểm bằng máy)
- Runtime chỉ `express`, `pg`.
- `route → service → repository`; service không gọi service; repository không quyết định HTTP.
- SQL tham số hóa; đổi `slots.status` trong transaction có `FOR UPDATE`.
- Không sửa test của feature đã xong (`harness/frozen-tests.lock.json`). Test cũ đỏ nghĩa là code mới sai.
- Mỗi `AC-*` và `*-BR-*` phải có test trỏ về.
- Thiếu thông tin thì ghi `[CẦN XÁC NHẬN]`, không tự đặt luật như đã chốt.

## Thứ tự khóa trong transaction
patient → offer → appointment → slot (id tăng dần) → waiting entry.

## Định nghĩa "xong"
`npm run harness` in toàn `PASS` (cần `DATABASE_URL` trỏ tới DB **bỏ đi được**, vì test xóa sạch dữ liệu).
