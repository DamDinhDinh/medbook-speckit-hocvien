# Test report — 002-smart-reschedule (2026-12-22)

Môi trường: Windows 11, Node 20.18, PostgreSQL 16 (container tạm).

| Bước | Kết quả |
| --- | --- |
| Baseline trước khi code | 167/167 (`npm test` cũ không chạy được trên Windows; thêm `harness/run-tests.js`) |
| Test cũ sau khi code, lần đầu | 163/167: 4 test cũ bắt được thay đổi phá hợp đồng → sửa code mới, không sửa test |
| Giai đoạn 1 (theo AC) | 26/26 |
| Giai đoạn 2 (case khó), lần đầu | 19/21: HARD-09, HARD-18 đỏ ([log](evidence/stage2-first-run.txt)) |
| Sau khi sửa spec + code | **214/214**, G1–G7 PASS |

## Lỗi do case khó tìm ra
1. HARD-09: vẫn nhận đăng ký khám sớm khi lịch còn 100 phút (đề xuất không bao giờ tới).
2. HARD-18: `slotId=99999999999` làm server trả 500.

## Giới hạn
- Test đồng thời chạy lặp 5–10 vòng: tăng khả năng bắt lỗi, không chứng minh tuyệt đối.
- Giao diện mới được thử tay (nhận đề xuất, hoán đổi, đổi giờ), chưa có test tự động; nút "Đổi giờ" của nhân viên chưa bấm thử.
- Chỉ endpoint mới được kiểm với mã số quá lớn; endpoint cũ chưa kiểm.
