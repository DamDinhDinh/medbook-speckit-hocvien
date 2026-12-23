# Kịch bản bảo vệ

## Chuẩn bị (trước giờ lên khoảng 5 phút)
Trong thư mục `medbook`:

```powershell
docker compose up -d --build
```

```powershell
node harness/demo-002.js
```

- Đề xuất chỉ sống **15 phút**, nên chạy script demo sát giờ.
- Script chỉ chạy một lần trên một database. Muốn chạy lại: `docker compose down -v` (xóa dữ liệu demo) rồi làm lại hai lệnh trên.
- Đừng đổi 2 lịch mẫu có sẵn của An và Linh: khởi động lại app sẽ ghi đè chúng (lỗi seed có từ trước).

## Đăng nhập khi chạy Docker
Mật khẩu 8 tài khoản mẫu là giá trị `SEED_PASSWORD` trong `docker-compose.yml`. Sau mật khẩu, bấm **Mở hộp thư demo** để lấy mã 6 số.

## Demo 5 phút
1. **Đăng ký** một email mới (mật khẩu không được chứa tên email) → lấy mã → vào thẳng trang bệnh nhân.
2. Đăng xuất → thử **Quên mật khẩu** với email đó.
3. `huy@medbook.local`: thấy đề xuất, chỉ dòng **"Thay cho lịch …"** → Chấp nhận → xem Lịch sử đổi lịch.
4. `nhi@medbook.local`: đã có đề xuất đúng giờ Huy vừa nhả (dây chuyền).
5. `mai.staff@medbook.local`: Đổi giờ hộ bệnh nhân → tab **Bảo mật** xem phiên và nhật ký toàn hệ thống.

Nếu vừa đăng ký hay quên mật khẩu, phải chờ 60 giây mới xin được mã mới.

## Câu hỏi dễ gặp

**Tính năng này dựa vào yêu cầu nào?** Đề là *Dynamic Appointment Rescheduling & Waiting List*. Day 2 ghi đổi lịch là Out of Scope; giờ làm tiếp, kế thừa WL-BR-01…14.

**Harness engineering là gì, khác viết prompt thế nào?** Prompt là lời dặn; harness là cổng máy kiểm. AI làm sai luật thì cổng đỏ, không phụ thuộc AI có nghe lời hay không.

**Sao không làm bảng và engine riêng?** Sẽ lặp lại xếp hạng, TTL, sweeper, giữ chỗ. Thêm một cột `source_appointment_id` là dùng lại được hết (xem `plan.md`).

**Chấp nhận và hủy lịch cùng lúc thì sao?** Khóa dòng theo thứ tự cố định, lúc chấp nhận kiểm lại lịch gốc, có unique index chặn cuối. Test HARD-03, HARD-04, HARD-21.

**Lỡ deadlock?** PostgreSQL hủy một transaction, app trả 409 "vui lòng thử lại", không 500.

**Chuỗi dây chuyền lặp vô hạn không?** Không, mỗi lần hoán đổi lịch chỉ đi sớm hơn.

**120 phút, 2 lần lấy đâu ra?** Là giả định của nhóm, ghi rõ `[CẦN XÁC NHẬN]` trong spec, đổi bằng biến môi trường.

**AI làm sai ở đâu?** (1) Lần đầu làm đỏ 4 test cũ. (2) Thiếu chặn đăng ký khám sớm khi lịch sát giờ. (3) Mã số quá lớn gây lỗi 500. Cả ba do harness/test bắt.

**Thêm tính năng mới thì làm gì?** Theo `harness/PLAYBOOK.md`: spec trước, G5 đỏ, viết test, code, harness PASS.

**Hạn chế?** Test đồng thời lặp 5–10 vòng nên không chứng minh tuyệt đối; giao diện chưa có test tự động; kiểm phân lớp và SQL của harness là so mẫu văn bản.

## Nên tự đọc trước khi lên
`specs/002-smart-reschedule/spec.md`, hàm `reschedule` trong `src/services/rescheduleService.js`, đoạn hoán đổi trong `src/services/offerService.js`, và `harness/run.js`.


## Câu hỏi về bảo mật
**Sao mật khẩu không dùng SHA-256?** SHA-256 tính quá nhanh nên dễ dò. Mật khẩu dùng scrypt + salt; SHA-256 dùng cho mã 6 số (HMAC) và token.

**Mã 6 số chỉ có một triệu khả năng?** Mỗi mã sai tối đa 5 lần, tổng 10 lần sai mỗi giờ, sống 5 phút.

**Mã gửi đi đâu?** Hộp thư giả lập. Chưa gửi email thật vì luật dự án cấm thêm thư viện. Bật hộp thư này thì ai gọi được app cũng đọc được mã, nên chỉ dùng để demo và cổng chỉ mở trên máy mình.

**Dự án cấm xác thực thật cơ mà?** Đúng, nên nhóm sửa luật công khai: Constitution 2.0.0 và ADR-008, không lách. Chế độ demo cũ vẫn còn cho test cũ.

**Còn thiếu gì?** HTTPS, CAPTCHA, gửi email thật.
