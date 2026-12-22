<!--
Sync Impact Report:
- Version change: template (unversioned) → 1.0.0
- Modified principles: Replaced template placeholders [PRINCIPLE_1..5] with 8 MedBook principles (I–VIII) from context/boi-canh-chung/10-nguyen-tac-va-rang-buoc.md
  - I. Không phá hợp đồng đang chạy
  - II. Không thêm dependency runtime
  - III. Kiến trúc phân lớp, không nhảy tầng
  - IV. SQL thuần, tham số hóa, không ORM
  - V. Đổi trạng thái đồng thời phải an toàn
  - VI. Không quy tắc nghiệp vụ nào thiếu mã và nguồn quyết định
  - VII. Tài liệu trước, code sau
  - VIII. Kiểm thử từ tiêu chí chấp nhận, không từ code
- Added sections:
  - Ràng buộc kỹ thuật bổ sung
  - Quy trình áp dụng và tiêu chí hoàn thành
- Removed sections: None
- Follow-up TODOs: None
-->
# MedBook Constitution

## Core Principles

### I. Không phá hợp đồng đang chạy

16 endpoint hiện có PHẢI giữ nguyên request, response và mã lỗi; mọi thay đổi chỉ ĐƯỢC PHÉP thêm endpoint mới, KHÔNG ĐƯỢC sửa hợp đồng của endpoint cũ. Bộ 14 test tích hợp hiện có (`tests/api.test.js`) PHẢI luôn xanh; bất kỳ phần việc nào không giữ được cả 14 test này xanh đều bị coi là chưa hoàn thành, bất kể phần mới đã đúng đến đâu.

*Lý do:* Hệ thống là bản demo phục vụ giảng dạy và không có môi trường thử nghiệm tách biệt; làm hỏng luồng đang chạy sẽ làm gián đoạn buổi học. (Nguồn: `K-10`, `HT-API-01…16`)

### II. Không thêm dependency runtime

Ứng dụng runtime CHỈ ĐƯỢC dùng `express` và `pg`. Việc thêm bất kỳ thư viện runtime nào ngoài `express` và `pg` — kể cả vì lý do tiện lợi — là thay đổi quyết định kiến trúc, KHÔNG ĐƯỢC tự ý thực hiện ở phạm vi phần việc nhỏ mà PHẢI được ghi lại, giải thích lý do và phê duyệt rõ ràng trước khi áp dụng.

*Lý do:* Dự án cam kết khởi chạy bằng một lệnh `docker compose up`, không có bước build và không duy trì ma trận tương thích thư viện. (Nguồn: `K-08`, `K-09`)

### III. Kiến trúc phân lớp, không nhảy tầng

Mã nguồn PHẢI tuân thủ luồng phân lớp `route → service → repository`:
- **Route** CHỈ nhận HTTP request, trả HTTP response và gọi xuống service; route KHÔNG ĐƯỢC viết SQL hay chứa luật nghiệp vụ.
- **Service** chứa luật nghiệp vụ và điều phối giao dịch; service KHÔNG ĐƯỢC chạm vào đối tượng HTTP request/response và KHÔNG ĐƯỢC gọi service khác (chỉ gọi xuống repository) để tránh vòng phụ thuộc.
- **Repository** CHỈ chứa câu lệnh SQL tham số hóa; repository KHÔNG ĐƯỢC quyết định mã HTTP hay chứa luật nghiệp vụ.

*Lý do:* Bốn endpoint hiện có gọi thẳng repository từ route là sai lệch đã biết, không phải mẫu thiết kế để nhân rộng. (Nguồn: `K-06`, `HT-GAP-20`)

### IV. SQL thuần, tham số hóa, không ORM

Mọi câu lệnh SQL PHẢI viết bằng SQL thuần có tham số hóa (`$1, $2, …`). Hành vi nối chuỗi giá trị từ người dùng hoặc dữ liệu động vào câu SQL bị từ chối ngay khi rà soát, không có ngoại lệ. KHÔNG ĐƯỢC đưa ORM hay query builder vào dự án.

*Lý do:* Giữ mã nguồn đơn giản, minh bạch cho mục đích giảng dạy và tránh lớp trừu tượng che giấu lỗi tiêm SQL. (Nguồn: `K-01`)

### V. Đổi trạng thái đồng thời phải an toàn

Mọi thao tác đổi `slots.status` PHẢI nằm trong một transaction và dùng khóa dòng (`FOR UPDATE` hoặc tương đương) trước khi đọc và ghi. Mọi phép chuyển trạng thái đơn lẻ khác PHẢI dùng câu lệnh cập nhật có điều kiện (chỉ cập nhật khi đúng trạng thái nguồn và trả về dòng đã đổi), KHÔNG ĐƯỢC dùng mẫu đọc-rồi-ghi tách rời. Các ràng buộc nghiệp vụ sống còn PHẢI có `UNIQUE INDEX` tại cơ sở dữ liệu làm lớp phòng thủ cuối, không chỉ dựa vào kiểm tra ở tầng service.

*Lý do:* Thao tác sửa slot hiện tại kiểm tra rồi ghi ở hai câu lệnh riêng ngoài transaction tạo ra lỗ hổng tranh chấp đồng thời; phần việc mới không được lặp lại lỗi này. (Nguồn: `K-04`, `HT-GAP-10`)

### VI. Không quy tắc nghiệp vụ nào thiếu mã và nguồn quyết định

Mọi quy tắc nghiệp vụ PHẢI có mã ổn định, nguồn quyết định rõ ràng (ai quyết định, khi nào, dựa trên cơ sở nào) và một thành phần chịu trách nhiệm duy nhất. Mã quy tắc chỉ cấp một lần; khi loại bỏ PHẢI đánh dấu bỏ, KHÔNG ĐƯỢC xóa mã. Khi thiếu thông tin để chốt quy tắc, PHẢI dừng lại, gắn nhãn `[CẦN XÁC NHẬN]` và nêu rõ: thiếu thông tin gì, vì sao quan trọng và ai cần trả lời — KHÔNG ĐƯỢC tự đặt ra quy tắc rồi trình bày như đã chốt.

*Lý do:* Đặc tả mơ hồ rất dễ dẫn đến suy đoán ngầm (ví dụ thứ tự ưu tiên chọn bệnh nhân), tạo ra quy tắc không có người chịu trách nhiệm. (Nguồn: `NT-02`, `NT-03`)

### VII. Tài liệu trước, code sau

Khi phát hiện tài liệu yêu cầu hoặc thiết kế bị sai hoặc thiếu trong lúc viết code, PHẢI dừng lại, cập nhật tài liệu và đưa qua đúng cổng xác nhận trước khi sửa code theo tài liệu đã cập nhật. KHÔNG ĐƯỢC tự ý sửa code cho "đúng ý" rồi để tài liệu lệch lại phía sau.

*Lý do:* Lệch pha giữa tài liệu và code là nguyên nhân đứt gãy thông tin khiến thời gian rà soát tăng gấp đôi. (Nguồn: `NT-05`)

### VIII. Kiểm thử từ tiêu chí chấp nhận, không từ code

Mỗi tiêu chí chấp nhận PHẢI có ít nhất một ca kiểm thử trỏ trực tiếp về tiêu chí đó; ca kiểm thử PHẢI được viết để chứng minh tiêu chí nghiệp vụ, KHÔNG ĐƯỢC viết bằng cách đọc code đã cài đặt rồi mô tả lại hành vi của code. Mọi luồng chạm tới ràng buộc duy nhất ở cơ sở dữ liệu PHẢI có kiểm thử đồng thời (gửi nhiều yêu cầu cùng lúc).

*Lý do:* Trong hệ thống hiện có, 3/16 quy tắc chưa có kiểm thử bảo vệ và 9/16 quy tắc chỉ được bảo vệ một phần; chỉ dựa vào việc test cũ vẫn xanh là không đủ. (Nguồn: `NT-08`, `09-truy-vet.md`)

## Ràng buộc kỹ thuật bổ sung

- **Ngăn xếp cố định:** Node.js 20, Express 4, PostgreSQL 16, giao diện frontend HTML/CSS/JavaScript thuần (ES module, không framework, không bước build).
- **Xác thực và kiểm tra quyền sở hữu:** Hệ thống có hai chế độ (ADR-008): `AUTH_MODE=secure` là xác thực thật (mật khẩu băm, mã 2 bước, phiên thu hồi được) và PHẢI là chế độ khi chạy bằng Docker; `AUTH_MODE=demo` giữ header giả lập cho hợp đồng và test cũ, KHÔNG ĐƯỢC dùng với dữ liệu thật. Trong cả hai chế độ, mọi kiểm tra quyền sở hữu dữ liệu (ví dụ: bản ghi có thuộc về người đang gọi hay không) PHẢI được thực hiện ở tầng service, KHÔNG ĐƯỢC dựa vào vai trò hay tin cậy header ở tầng ngoài.
- **Thông báo lỗi an toàn:** Thông báo lỗi trả về cho người dùng PHẢI viết bằng tiếng Việt, ngắn gọn, rõ ràng, và KHÔNG ĐƯỢC làm lộ câu lệnh SQL, tên bảng, cấu trúc cơ sở dữ liệu hay dấu vết kỹ thuật (stack trace).
- **Khởi tạo và seed dữ liệu idempotent:** Script khởi tạo schema và nạp dữ liệu mẫu PHẢI chạy lại được nhiều lần liên tiếp mà không phát sinh lỗi, và KHÔNG BAO GIỜ được ghi đè dữ liệu do người dùng hoặc các phiên chạy trước đã tạo ra.

## Quy trình áp dụng và tiêu chí hoàn thành

- Thư mục `context/boi-canh-chung/` là nguồn sự thật tham chiếu về hệ thống đang chạy và PHẢI được đọc trước khi thiết kế bất kỳ thay đổi nào chạm vào luồng đặt lịch, hủy lịch hoặc trạng thái slot.
- Một phần việc chỉ được coi là hoàn thành khi đáp ứng đủ:
  1. Không thêm dependency runtime ngoài `express` và `pg`.
  2. Toàn bộ 14 test tích hợp cũ (`tests/api.test.js`) đều xanh.
  3. Mọi quy tắc nghiệp vụ được giao đều có mã, vị trí hiện thực đúng phân lớp và ca kiểm thử suy từ tiêu chí chấp nhận (bao gồm kiểm thử đồng thời nếu chạm `UNIQUE INDEX`).
  4. Mọi kiểm tra quyền sở hữu ở tầng service đều có kiểm thử xác minh.
  5. Mọi giả định phát sinh trong quá trình thực hiện đều đã được xác nhận hoặc ghi thành mục `[CẦN XÁC NHẬN]` rõ ràng — không để ngầm định.

## Governance

- Constitution này có hiệu lực cao hơn các tài liệu tham khảo khác trong repository khi xảy ra mâu thuẫn về các ràng buộc bất biến; các tài liệu khác vẫn là nguồn đúng cho chi tiết nghiệp vụ và thiết kế không nêu tại đây.
- Mọi bản đặc tả (`spec.md`), kế hoạch kỹ thuật (`plan.md`), danh sách tác vụ (`tasks.md`) và pull request/code review PHẢI đối chiếu tuân thủ 8 nguyên tắc và các ràng buộc kỹ thuật trong Constitution này.
- Mọi ngoại lệ hoặc vi phạm một nguyên tắc PHẢI được giải thích rõ lý do, nêu rõ phương án đơn giản hơn đã bị loại bỏ vì sao và được phê duyệt tường minh; KHÔNG ĐƯỢC vi phạm âm thầm.
- Sửa đổi Constitution tuân theo Semantic Versioning (`MAJOR.MINOR.PATCH`):
  - `MAJOR`: Xóa bỏ, nới lỏng không tương thích ngược hoặc định nghĩa lại nguyên tắc cốt lõi.
  - `MINOR`: Bổ sung nguyên tắc/mục mới hoặc mở rộng đáng kể hướng dẫn hiện có.
  - `PATCH`: Làm rõ câu chữ, sửa lỗi chính tả hoặc tinh chỉnh phi ngữ nghĩa.
- Mọi sửa đổi Constitution PHẢI cập nhật `Version`, `Last Amended` theo định dạng `YYYY-MM-DD` và ghi nhận tóm tắt thay đổi.

**Version**: 2.0.0 | **Ratified**: 2026-11-25 | **Last Amended**: 2026-12-22

**2.0.0**: định nghĩa lại ràng buộc xác thực theo yêu cầu của chủ dự án (ADR-008).
