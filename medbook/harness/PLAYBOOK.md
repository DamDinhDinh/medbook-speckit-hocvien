# Harness Engineering cho MedBook

Harness = bộ khung bao quanh AI để kết quả đúng luật dự án **mà không phải tin lời AI**.

| Thành phần | File | Vai trò |
| --- | --- | --- |
| Ngữ cảnh | `AGENTS.md`, `context/` | AI biết phải đọc gì, luật gì |
| Luật | `.specify/memory/constitution.md` | 8 nguyên tắc |
| Đặc tả | `specs/<feature>/` | Nguồn sự thật của hành vi |
| Cổng kiểm tra | `harness/run.js` (G1–G7) | Máy kiểm luật |
| Khóa hồi quy | `harness/frozen-tests.lock.json` | AI không được "sửa test cho xanh" |
| Cấu hình | `harness/config.json`, `src/config/reschedulePolicy.js` | Đổi mà không đụng logic |

## Cổng
G1 dependency · G2 phân lớp · G3 SQL · G4 test cũ · G5 truy vết AC/BR · G6 lint · G7 test.
G2, G3, G5 là kiểm tra bằng mẫu văn bản: bắt được lỗi phổ biến, **không thay được review của người**.

## Chạy
```bash
docker run -d --name medbook-test-db -e POSTGRES_USER=medbook -e POSTGRES_PASSWORD=medbook -e POSTGRES_DB=medbook -p 55439:5432 postgres:16-alpine
export DATABASE_URL=postgres://medbook:medbook@localhost:55439/medbook   # PowerShell: $env:DATABASE_URL="..."
npm run harness
```

## Đổi một tham số nghiệp vụ
Đặt biến môi trường (`RESCHEDULE_MIN_NOTICE_MINUTES`, `RESCHEDULE_MAX_PER_APPOINTMENT`, `OFFER_TTL_MINUTES`, `OFFER_MIN_LEAD_MINUTES`) và cập nhật bảng luật trong spec. Không sửa code.

## Đổi hoặc thêm luật
1. Sửa `spec.md`: thêm `XX-BR-nn` và AC Given–When–Then (mã cũ không xóa, chỉ đánh dấu bỏ).
2. Chạy `node harness/run.js --static` → G5 đỏ, liệt kê đúng mã chưa có test.
3. Viết test từ AC (đỏ) → sửa code (xanh).
4. `npm run harness` toàn PASS.

## Thêm feature mới
1. Tạo `specs/00N-ten/` (spec, plan, data-model, contracts, tasks).
2. Thêm vào `harness/config.json` mục `specs`; đưa test của feature trước vào `frozenTests`.
3. Con người duyệt rồi mới chạy `node harness/run.js --freeze`.
4. Giai đoạn 1: test theo AC xanh hết. Giai đoạn 2: mới viết case khó (đồng thời, biên, dữ liệu bẩn). Lỗi tìm được thì sửa spec trước, code sau.

## Prompt mẫu giao cho AI
> Đọc AGENTS.md. Thêm luật "<mô tả>" vào specs/002-smart-reschedule. Sửa spec trước, chờ tôi duyệt, rồi viết test từ AC, rồi code. Không sửa test cũ. Kết thúc khi `npm run harness` toàn PASS.
