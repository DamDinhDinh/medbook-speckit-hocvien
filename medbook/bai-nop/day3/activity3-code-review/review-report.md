# Review Report — T01 + T05: Nền dữ liệu & Chọn ứng viên

**Feature**: `001-waiting-list` | **Ngày**: 2026-12-02 | **Vai trò**: Senior Full-Stack Software Engineer (review)
**Phạm vi review**: commit `262f7e0` (`migrate.js`, `seed.js`, `waitingListRepository.js`) và `a7da538` (`tests/waitingListRepository.unit.test.js`, `tests/waitlistMigration.unit.test.js`)
**Căn cứ**: `activity1-development/development-context.md` (gồm §10b), `coding-log.md`, `activity2-unit-test/unit-test-report.md`, `specs/001-waiting-list/data-model.md` §2, §4, Constitution, `.eslintrc.json`

## 1. Trạng thái ban đầu

- `npm test`: 41/41 pass (14 test cũ + 27 unit test mới). `npm run lint`: sạch.
- Unit test chỉ mock DB. Không test nào chạy SQL thật.

## 2. Các issue phát hiện

| ID | Mức độ | Vị trí | Vấn đề | Tác động | Đề xuất |
| --- | --- | --- | --- | --- | --- |
| C-1 | Major | `src/repositories/waitingListRepository.js:8`, `:18` | `leadMinutes` không được kiểm tra. Đã chạy thử trên DB: `undefined`/`null` làm `now() + $2 * interval` thành `NULL`, nên điều kiện lead time luôn sai và hàm trả `null` im lặng. Số âm (`-1000`) lùi mốc về quá khứ. | Caller (T02/T06) truyền thiếu config: hệ thống không bao giờ điều phối và không báo lỗi. Truyền số âm: đề xuất slot đã qua giờ, vi phạm AC-03.4/WL-BR-03. | Ném `TypeError` khi `leadMinutes` không phải số nguyên `>= 0`. Đây là lỗi hợp đồng hàm, không phải luật nghiệp vụ, nên không trái Constitution III. |
| T-1 | Major | `tests/waitingListRepository.unit.test.js` UT-11…UT-17; `tests/waitlistMigration.unit.test.js` | Test chỉ khớp regex trên chuỗi SQL/DDL. Không có test nào chạy SQL thật. Script kiểm chứng của coding-log §5 nằm ngoài repo. AC-03.1, AC-03.4, AC-02.2, WL-BR-10, múi giờ và 2 partial unique index chưa được kiểm chứng tự động. | SQL sai logic nhưng đúng chuỗi vẫn xanh. QA không có bằng chứng hành vi. | Thêm `tests/waitlist.test.js` chạy với PostgreSQL thật. Đổi `npm test` sang `--test-concurrency=1`, vì file này và `api.test.js` cùng `TRUNCATE` một DB (R-3, câu hỏi 9.5). |
| T-2 | Minor | UT-01, UT-02; `unit-test-report.md` §3 | UT-01 gắn nhãn AC-03.1, UT-02 gắn nhãn AC-03.4. Thực tế hai test chỉ kiểm hàm trả `rows[0]` hoặc `null`. | Truy vết AC → test báo phủ cao hơn thực tế. | Bỏ nhãn AC. Gắn nhãn AC vào test tích hợp. |
| T-3 | Minor | UT-11…UT-17, UT-M3…UT-M7 | Test regex trên SQL dễ gãy khi đổi cách viết SQL. Sau khi có T-1 thì bị trùng chức năng. | Đỏ giả khi refactor. | Xóa, chỉ giữ UT-14 (chặn R-2: `order by priority` theo chữ cái). |
| C-2 | Minor (hỏi PO) | Truy vấn T05, lọc `w.status = 'waiting'` | Bệnh nhân có 2 entry khác bác sĩ. Một entry đang `offered`, entry kia `waiting` vẫn được chọn cho slot không trùng giờ. Bệnh nhân này có thể giữ nhiều offer `pending` cùng lúc. Spec không cấm. | Có thể giữ chỗ nhiều slot cùng lúc. | Không sửa code. Ghi vào rủi ro và hỏi PO. |

**Đã kiểm, không có vấn đề:**
- SQL đều tham số hóa, kể cả `timezone`.
- `(date + time) at time zone 'Asia/Ho_Chi_Minh'`: chạy thử, 08:00 giờ VN ra 01:00 UTC, đúng.
- Xếp hạng dùng `case`, không sắp xếp `varchar` theo chữ cái.
- Migration không sửa 6 bảng cũ và idempotent.
- Hàm không kiểm `slots.status`: đúng theo quyết định 9.4 (thuộc T06).

## 3. Human Decision

| Issue | Quyết định |
| --- | --- |
| C-1 | **Chấp nhận** |
| T-1 | **Chấp nhận** (gồm đổi script `test` sang `--test-concurrency=1`) |
| T-2 | **Từ chối**. Giữ nguyên tên test và báo cáo unit test. |
| T-3 | **Từ chối**. Giữ nguyên test regex. Sau khi sửa, mutation test (mục 5) cho thấy UT-14 là lớp duy nhất bắt được việc bỏ tie-break `id asc`. Quyết định giữ lại vì vậy có cơ sở. |
| C-2 | Chỉ ghi nhận vào rủi ro, không sửa code |

## 4. Các issue đã xử lý

| ID | Thay đổi |
| --- | --- |
| C-1 | `src/repositories/waitingListRepository.js`: thêm guard đầu hàm, ném `TypeError` nếu `leadMinutes` không phải số nguyên `>= 0`. Thêm UT-19 vào `tests/waitingListRepository.unit.test.js` (`undefined`, `null`, `-1`, `1.5`, `"30"`, `NaN`) và kiểm không chạm DB. Hàm chưa có caller (T06 chưa làm) nên không phá code hiện có. |
| T-1 | Thêm `tests/waitlist.test.js`, gồm 19 test (IT-01…IT-19) chạy PostgreSQL thật, dữ liệu tự dựng trên ngày tương lai hoặc tương đối với `now()`. `package.json`: `"test": "node --test --test-concurrency=1 tests/*.test.js"`. |

**Bao phủ của `tests/waitlist.test.js`:**

| Test | Rule / AC |
| --- | --- |
| IT-01 | T01: migrate chạy lại không lỗi |
| IT-02, IT-03 | WL-BR-11 / AC-02.5: `one_pending_offer_per_slot` chặn offer `pending` thứ 2; offer không còn `pending` thì không chặn |
| IT-04 | AC-01.1: `one_active_waiting_entry_per_patient_target`, kể cả trường hợp `doctor_id` null |
| IT-05 | `CHECK` priority / status / khoảng ngày |
| IT-06, IT-07 | AC-03.1 / WL-BR-02: `urgent > high > normal`, tie-break `created_at`, `id` |
| IT-08 | FR-004: chỉ entry `waiting` |
| IT-09 | WL-BR-04: khớp chuyên khoa và bác sĩ; R-8: không ưu tiên entry chỉ định bác sĩ |
| IT-10 | FR-004: khoảng ngày nullable; không lọc `preferred_type`; DTO `{ id, patientId, preferredType }` |
| IT-11 | AC-03.4 / WL-BR-03: slot đã qua giờ, slot còn `< leadMinutes`, slot hợp lệ |
| IT-12 | R-1: quy đổi múi giờ theo tham số `timezone` |
| IT-13, IT-14 | AC-02.2 / FR-004: loại `declined`/`expired` đúng slot theo bệnh nhân; slot khác vẫn xét; `revoked` không chặn |
| IT-15, IT-16 | WL-BR-10 / AC-02.4: lịch `booked`/`confirmed` trùng giờ thì loại; lịch liền kề, khác ngày, hoặc `cancelled` thì không |
| IT-17 | WL-BR-10: offer `pending` còn hạn trùng giờ thì loại; offer đã quá hạn thì không |
| IT-18 | T06: chạy trong transaction qua `client` |
| IT-19 | Slot không tồn tại trả `null` |

## 5. Kết quả chạy lại Unit Tests

- `npm test`: **61/61 pass**, 0 fail. Gồm 14 test cũ, 28 unit test (27 cũ + UT-19) và 19 test tích hợp. Chạy với PostgreSQL 16 thật (`medbook-db-1`, cổng `55432`).
- `npm run lint`: sạch.
- **Regression:** 14 test của `api.test.js` vẫn xanh khi chạy tuần tự chung DB. Không đổi endpoint hay DDL cũ.
- **Mutation check:** sửa tạm SQL rồi chạy `tests/waitlist.test.js`, sau đó khôi phục file:

| Đột biến | Kết quả |
| --- | --- |
| Bỏ `at time zone $3` | 14 fail, bị bắt |
| `order by w.priority desc` (sắp xếp chuỗi) | 2 fail, bị bắt |
| Bỏ `'expired'` khỏi loại trừ | 1 fail, bị bắt |
| Bỏ điều kiện giao khoảng của lịch | 2 fail, bị bắt |
| Bỏ `o.expires_at > now()` | 1 fail, bị bắt |
| Bỏ lọc bác sĩ | 1 fail, bị bắt |
| Bỏ tie-break `w.id asc` | **0 fail, không bắt được.** PostgreSQL tình cờ trả bản ghi theo thứ tự `id` dù thiếu `order by id`. Lớp chặn hiện tại là UT-14 (regex). |

## 6. Các issue chưa xử lý

| ID | Lý do |
| --- | --- |
| T-2 | Human từ chối. `unit-test-report.md` §3 vẫn ghi UT-01/UT-02 phủ AC-03.1/AC-03.4. Bằng chứng thật của các AC này nằm ở IT-06, IT-07, IT-11. |
| T-3 | Human từ chối. Test regex được giữ. |
| C-2 | Chờ PO quyết định (bệnh nhân giữ nhiều offer `pending`). |

## 7. Rủi ro còn lại

1. **Tie-break `id`** chỉ được UT-14 (regex) bảo vệ. Test tích hợp không phân biệt được trường hợp thiếu `id asc` (mục 5).
2. **C-2:** bệnh nhân có thể giữ nhiều offer `pending` qua nhiều entry. Cần PO xác nhận trước T06.
3. **Test đồng thời** (`Promise.all` chèn trùng vào unique index, Constitution VIII) chưa có. Đã giao cho T15. IT-02, IT-04 chỉ chèn tuần tự.
4. **Phụ thuộc giờ chạy:** IT-11, IT-12 dựng slot tương đối với `now()`. Slot `+90` phút gần nửa đêm vẫn đúng ngày nhờ tính bằng timestamp. `end_time` có thể quay vòng qua `00:xx`, nhưng hai test này không kiểm giao khoảng.
5. **`--test-concurrency=1`** làm `npm test` chạy chậm hơn một chút. Mọi test file chạm DB sau này phải tiếp tục chạy tuần tự.
6. **Ngoài phạm vi** (theo `development-context.md` §10): đọc `APP_TIMEZONE`/`OFFER_MIN_LEAD_MINUTES` (T02). T06 phải tự kiểm `slots.status` và offer `pending` của slot (9.4), và xử lý lỗi `23505` từ `one_pending_offer_per_slot`.

## 8. Human Review (bản nháp để Human điều chỉnh)

- **Issue AI phát hiện có giá trị nhất:** T-1. Toàn bộ logic nghiệp vụ nằm trong SQL nhưng chưa có test nào chạy SQL thật. Sau khi sửa, 6/7 đột biến SQL bị test bắt. Đứng thứ hai là C-1: lỗi im lặng khiến điều phối không bao giờ chạy.
- **Đề xuất không phù hợp:** T-3. Đề xuất xóa test regex sau khi có test tích hợp. Mutation check cho thấy UT-14 là lớp duy nhất bắt được việc bỏ tie-break `id asc`, nên quyết định giữ của Human là đúng. T-2 bị từ chối vì chỉ là chỉnh nhãn/tài liệu, không ảnh hưởng hành vi.
- **Quyết định Human đã đưa ra:** chấp nhận C-1, T-1 (kèm đổi script `npm test`). Từ chối T-2, T-3. Đẩy C-2 sang PO.
- **Sẵn sàng bàn giao QA:** **Có**, với điều kiện: QA biết test đồng thời thuộc T15, câu hỏi C-2 còn mở, và task T01 + T05 không có UI/API để QA kiểm trực tiếp. Phạm vi QA là chạy `npm test` trên DB sạch và đối chiếu bảng bao phủ ở mục 4.
