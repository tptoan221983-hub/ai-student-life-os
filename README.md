# AI Student Life OS

Mã nguồn của app đang chạy trên claude.ai, kèm thiết kế PostgreSQL cho bản nhiều người dùng.

## Cấu trúc

| Thư mục | Nội dung |
| --- | --- |
| `app/` | Toàn bộ trang web. Module ES viết tay, không có bước dựng |
| `app/js/logic/` | Phần tính toán: xếp lịch, GPA, ôn ngắt quãng, nhắc hẹn, tìm kiếm, đọc bảng điểm và tệp .ics, chuyên cần, lộ trình tốt nghiệp, Anki, lọc thư, chấm bài nhóm. Không phụ thuộc trình duyệt hay AI |
| `app/js/store.js` | Lớp kho duy nhất, mọi trang và agent đều đọc ghi qua đây. Mỗi lần sửa một phần thì đọc bản mới nhất trong kho rồi mới ghi, nên hai thiết bị không đè thay đổi của nhau |
| `app/js/agents.js` | Tám agent và mọi lời gọi Claude |
| `app/js/chat.js` | Lưu và cuộn các cuộc trò chuyện với Tutor và trợ lý |
| `app/js/connect.js` | Đọc Google Drive và Gmail qua kết nối của tài khoản Claude |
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

Mở http://127.0.0.1:8765. Ngoài claude.ai, dữ liệu chỉ lưu trong trình duyệt đang mở và các tính năng AI không chạy.
App hiện dòng cảnh báo về điều này.

## Kiểm thử

```bash
npm install
npm test          # tính toán và lớp kho
npm run test:sql  # schema.sql trên PostgreSQL nhúng
```

Kiểm thử trên trình duyệt cần Python và Chromium. Câu trả lời của AI ở đây là câu soạn sẵn (`test/ai.js`), không phải Claude thật.

```bash
pip install playwright && playwright install chromium
python3 test/e2e.py     # luồng chính, tạo tệp sao lưu dùng cho bước sau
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
2. Trong `app/js/store.js`, thay `realBackend` bằng một bộ nối tới API của bạn. Bộ nối chỉ cần năm hàm: `watch`, `get`, `set`, `del`, `all`. Kho của claude.ai không có giao dịch, nên hai thiết bị sửa cùng một mục trong cùng khoảnh khắc thì bản ghi sau thắng; máy chủ riêng nên gộp đọc và ghi vào một giao dịch.
3. Trong `app/js/agents.js`, thay hàm `ask` để gọi API của bạn. Khóa Claude phải nằm ở máy chủ.
4. Trong `app/js/store.js`, thay `saveFile`, `fileBlob` và `dropFile` bằng kho tệp của bạn.
5. Trong `app/js/connect.js`, thay hàm `call` bằng lời gọi Google qua API của bạn. Khóa truy cập nằm ở bảng `connected_accounts`, đã mã hóa.
6. Trong `app/js/voice.js`, thay `use("tts")` và `use("dictation")` bằng dịch vụ giọng nói bạn chọn.
7. Mỗi giao dịch của API phải chạy bằng vai trò `slos_app` và đặt `app.user_id` ở đầu giao dịch.

App lưu dữ liệu dạng tài liệu gộp theo tuần hoặc theo tháng, còn `schema.sql` tách thành từng dòng.
API cần tách các tài liệu đó khi ghi. Bảng đối chiếu nằm trong tài liệu kiến trúc.
