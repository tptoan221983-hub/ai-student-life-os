# AI Student Life OS

App quản lý việc học cho sinh viên: đọc đề cương và giáo trình, xếp thành buổi học theo giờ rảnh, chỉ rõ học trang nào, làm bài nào, và dời lịch khi bận.

Dùng ngay: https://tptoan221983-hub.github.io/ai-student-life-os/

## Hai cách chạy

| | Trên GitHub Pages | Trong Claude |
| --- | --- | --- |
| Cần gì | Chỉ cần trình duyệt | Tài khoản Claude trả phí |
| Dữ liệu | Nằm trong trình duyệt đang dùng, không đồng bộ | Kho riêng theo tài khoản, đồng bộ giữa các thiết bị |
| Tệp gốc | Trong trình duyệt | Kho tệp của trang |
| AI | Cần khóa Claude API riêng, trả tiền theo lượng dùng | Dùng hạn mức của gói Claude |
| Google Calendar, Drive, Gmail | Không có. Xuất lịch bằng tệp `.ics` | Có |
| Nghe bài giảng, nói thay gõ | Không có | Có, tùy trình duyệt |
| Mất mạng | Vẫn mở được | Không |

Thời khóa biểu, kế hoạch học, dời lịch, GPA, flashcard, deadline, chi tiêu, thống kê chạy giống nhau ở cả hai nơi và không cần AI.

## Giữ dữ liệu an toàn

Ở bản GitHub Pages, xóa dữ liệu duyệt web là mất hết. Vào **Tùy chỉnh**, bấm **Xuất toàn bộ** để giữ một bản, và giữ lại các tệp PDF gốc vì bản sao lưu không gồm tệp gốc.

Chuyển từ bản trong Claude sang bản này: xuất ở đó, rồi bấm **Khôi phục từ tệp** ở màn hình đầu của bản này.

Trên iPhone, mở trang bằng Safari, bấm nút Chia sẻ rồi chọn **Thêm vào MH chính**. Safari có thể tự xóa dữ liệu của trang web 7 ngày không mở; app trên màn hình chính thì không. Trên Android, mở bằng Chrome, bấm menu rồi chọn **Thêm vào màn hình chính**.

## Khóa Claude API

Tạo khóa ở https://platform.claude.com, đặt mức chi tối đa, rồi dán vào **Tùy chỉnh**, mục **AI**. Khóa nằm trong trình duyệt đó, không vào bản sao lưu, và chỉ gửi tới `api.anthropic.com`. Đừng nhập khóa trên máy dùng chung, và đừng ghi khóa vào mã nguồn: kho này công khai.

## Cấu trúc

| Thư mục | Nội dung |
| --- | --- |
| `app/` | Toàn bộ trang web. Module ES viết tay, không có bước dựng |
| `app/js/logic/` | Phần tính toán: xếp lịch, GPA, ôn ngắt quãng, nhắc hẹn, tìm kiếm, đọc bảng điểm và tệp .ics, chuyên cần, lộ trình tốt nghiệp, Anki, lọc thư, chấm bài nhóm. Không phụ thuộc trình duyệt hay AI |
| `app/js/store.js` | Lớp kho duy nhất, mọi trang và agent đều đọc ghi qua đây. Mỗi lần sửa một phần thì đọc bản mới nhất trong kho rồi mới ghi, nên hai thiết bị không đè thay đổi của nhau |
| `app/js/device.js` | Kho trên thiết bị (IndexedDB) cho bản chạy ngoài Claude |
| `app/js/key.js` | Gọi Claude API bằng khóa của người dùng |
| `app/js/pwa.js`, `app/sw.js` | Cài lên màn hình chính, mở khi mất mạng, báo bản mới |
| `app/js/agents.js` | Tám agent và mọi lời gọi Claude |
| `app/js/chat.js` | Lưu và cuộn các cuộc trò chuyện với Tutor và trợ lý |
| `app/js/connect.js` | Đọc Google Drive và Gmail qua kết nối của tài khoản Claude |
| `app/js/pages/check.js`, `app/check/` | Trang tự kiểm tra (Tùy chỉnh, Tự kiểm tra) và tài liệu ví dụ của nó |
| `app/js/voice.js` | Nghe bài giảng và nói thay gõ |
| `app/js/share.js` | Học nhóm: xuất đề, bộ thẻ thành tệp HTML, nhận kết quả |
| `app/js/pages/` | Các trang giao diện |
| `app/vendor/` | Thư viện ngoài và giấy phép (`LICENSES.txt`) |
| `app/vendor/wasm/` | Bộ giải mã ảnh JBIG2 và JPEG 2000 cho PDF quét |
| `sql/schema.sql` | 57 bảng PostgreSQL, Row Level Security, vai trò cho API và agent |
| `test/` | Kiểm thử đơn vị, kiểm thử trên trình duyệt và tài liệu mẫu |

## Chạy thử trên máy

```bash
npm start
```

Mở http://127.0.0.1:8765. Cần Python 3.

## Sửa mã

Sau mỗi lần sửa trong `app/`, chạy `npm run sw` rồi mới đẩy lên. Lệnh này cập nhật danh sách tệp và mã phiên bản trong `app/sw.js`. Quên bước này thì người đã mở trang vẫn thấy bản cũ. `npm test` báo lỗi nếu quên.

## Kiểm thử

```bash
npm install
npm test          # tính toán, lớp kho, danh sách tệp ngoại tuyến
npm run test:sql  # schema.sql trên PostgreSQL nhúng
```

Kiểm thử trên trình duyệt cần Python và Chromium. Câu trả lời của AI ở đây là câu soạn sẵn (`test/ai.js`), không phải Claude thật.

```bash
pip install playwright && playwright install chromium
python3 test/own.py     # bản chạy ngoài Claude: lưu, mất mạng, khóa API, sao lưu
python3 test/e2e.py     # luồng chính trong Claude, tạo tệp sao lưu dùng cho bước sau
python3 test/e2e2.py    # phần còn lại của bản đầu
python3 test/e2e3.py    # 11 chức năng mở rộng; thêm tên phần để chạy riêng, ví dụ: e2e3.py ics gmail
python3 test/e2e4.py    # hai thiết bị, mất mạng, hộp thoại, hoàn tác, đồng hồ, tệp hỏng, qua nửa đêm
```

Kiểm thử trên nhân của Safari (WebKitGTK), chạy trên Linux:

```bash
sudo apt install webkit2gtk-driver xvfb && pip install selenium
python3 test/safari.py  # luồng chính và chiều cao mọi hộp thoại
```

Đặt biến `CHROME` nếu muốn dùng trình duyệt có sẵn trên máy.

## Chuyển sang máy chủ riêng

1. Chạy `sql/schema.sql` trên PostgreSQL 15 trở lên có pgvector và btree_gist.
2. Trong `app/js/store.js`, thay `openDevice` bằng một bộ nối tới API của bạn. Bộ nối cần năm hàm `watch`, `get`, `set`, `del`, `all` và các hàm tệp như trong `app/js/device.js`. Nên gộp đọc và ghi vào một giao dịch, vì hai thiết bị có thể sửa cùng một mục cùng lúc.
3. Trong `app/js/key.js`, đổi địa chỉ sang API của bạn. Khóa Claude phải nằm ở máy chủ.
4. Trong `app/js/connect.js`, thay hàm `call` bằng lời gọi Google qua API của bạn. Khóa truy cập nằm ở bảng `connected_accounts`, đã mã hóa.
5. Mỗi giao dịch của API phải chạy bằng vai trò `slos_app` và đặt `app.user_id` ở đầu giao dịch.

App lưu dữ liệu dạng tài liệu gộp theo tuần hoặc theo tháng, còn `schema.sql` tách thành từng dòng.
API cần tách các tài liệu đó khi ghi.
