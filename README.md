# AI Student Life OS

App quản lý việc học cho sinh viên: đọc đề cương và giáo trình, xếp thành buổi học theo giờ rảnh, chỉ rõ học trang nào, làm bài nào, và dời lịch khi bận. App đọc câu hỏi thành tiếng để sinh viên trả lời miệng rồi chấm, và xếp lịch tập thể dục theo số đo và giờ rảnh. Trợ lý nghe hoặc đọc yêu cầu rồi làm ngay trong app.

Dùng ngay: https://tptoan221983-hub.github.io/ai-student-life-os/

## Hai cách chạy

| | Trên GitHub Pages | Trong Claude |
| --- | --- | --- |
| Cần gì | Chỉ cần trình duyệt | Tài khoản Claude trả phí |
| Dữ liệu | Nằm trong trình duyệt đang dùng, không đồng bộ | Kho riêng theo tài khoản, đồng bộ giữa các thiết bị |
| Tệp gốc | Trong trình duyệt | Kho tệp của trang |
| AI | Cần khóa Claude API riêng, trả tiền theo lượng dùng | Dùng hạn mức của gói Claude |
| Google Calendar, Drive, Gmail | Không có. Xuất lịch bằng tệp `.ics` | Có |
| AI đọc thành tiếng | Bằng giọng có sẵn trong máy | Giọng của Claude, hoặc giọng có sẵn trong máy |
| Nói thay gõ | Chrome, Edge, Safari. Trình duyệt gửi lời nói tới máy chủ của hãng để đổi ra chữ | Chrome, Edge, app Claude trên máy tính |
| Nhắc bên ngoài app | Thông báo của trình duyệt, khi trang còn mở | Thông báo qua app Claude trên máy tính, hoặc gửi lịch sang Google Calendar |
| Mất mạng | Vẫn mở được | Không |

Thời khóa biểu, kế hoạch học, dời lịch, GPA, flashcard, deadline, lịch tập thể dục, chi tiêu, thống kê chạy giống nhau ở cả hai nơi và không cần AI.

## Trợ lý

Nói hoặc gõ điều cần làm, trợ lý làm luôn trong app. Nút micro nằm ở góc phải các trang, trên điện thoại là mục **Trợ lý** ở thanh dưới. Nói xong ngừng khoảng hai giây thì app tự gửi. Muốn gõ thì bấm **Hỏi AI** ở thanh trên.

- **Làm được:** thêm, sửa, xong, xóa việc; đặt nhắc; thêm và dời lịch; báo bận; ghi ngày thi; xếp, dời, bỏ buổi học; lập lại lịch; thêm môn và chủ đề; ghi điểm và mục tiêu; bật đồng hồ; tạo đề, thẻ nhớ, bài giảng; bắt đầu vấn đáp; ghi chi tiêu, giấc ngủ, số đo, buổi tập, nhật ký; mở trang và đổi cài đặt. Bấm **Ví dụ** để xem câu mẫu.
- **Nhiều việc một lúc:** nói trong một câu, app làm lần lượt và báo từng việc.
- **Luôn hỏi trước:** xóa, đổi hạn nộp đã có, đổi lịch thi, sửa lịch trên trường, rút môn, và áp dụng lịch tự học mới. App hiện bản so sánh và chờ bấm nút, hoặc chờ câu "đồng ý" hay "thôi". Xóa cả một môn thì phải gõ XÓA.
- **Hoàn tác:** mỗi việc vừa làm có nút Hoàn tác, hoặc nói "hoàn tác". Chỉ hoàn tác được trong lần mở app đó.
- **Không báo khống:** câu "Đã..." do app viết sau khi kho lưu xong. Việc chưa làm được thì app ghi lý do.
- **Không có AI vẫn dùng được:** câu quen thuộc app tự hiểu, không tốn lượt Claude. Câu khác tốn một lượt.
- **Riêng tư:** câu gửi cho Claude đi kèm lịch, việc, tiến độ và điểm. Thu chi, giấc ngủ, số đo cơ thể và nhật ký đã lưu không gửi đi.

Lời nhắc chỉ hiện khi app đang mở. Muốn điện thoại tự nhắc thì gửi lịch sang Google Calendar.

## Nhập ngày giờ và lịch thi

- Ô ngày viết ngày/tháng/năm, ô giờ viết kiểu 24 giờ, không phụ thuộc ngôn ngữ của trình duyệt. Gõ `15/01/2027`, `15/1`, `15012027`, `13:30`, `7h30` hay `7 giờ tối` đều được. Rời ô thì app viết lại cho đủ và ghi thứ trong tuần. Bấm biểu tượng ở cuối ô để chọn bằng chuột.
- Đọc không chắc thì app báo ngay tại ô và không lưu. App không đoán.
- Trên điện thoại, ô ngày giờ mở bảng chọn của máy.
- Form môn học có hai khung **Thi giữa kỳ** và **Thi cuối kỳ**: ngày, giờ, phòng và số phút. Chưa biết giờ thì để trống, lịch ghi là chưa có giờ và không báo trùng giờ.
- Lịch thi giữa kỳ sửa ở form môn học hay ở trang Lịch thi đều là một. Xóa ngày thi giữa kỳ là gỡ lịch, có nút Hoàn tác.
- Học kỳ ghi dài hơn một năm thì app báo có thể nhập nhầm ngày và chờ sinh viên sửa.

## Kế hoạch học được xếp thế nào

- App lấy giờ rảnh, trần giờ mỗi ngày, số tín chỉ, độ khó, nền tảng, mục tiêu điểm, ngày thi và hạn nộp để chia chủ đề thành từng buổi.
- Bài mới được rải đều tới trước kỳ thi. Khi còn dưới bốn tuần hoặc thiếu giờ, app chuyển sang học sớm nhất có thể.
- Mỗi môn có phần ôn trước ngày thi. Nhiều môn thi sát nhau thì phần ôn bắt đầu sớm hơn.
- Kỳ thi trong học kỳ (giữa kỳ) là một chặng riêng: app xếp học xong phạm vi thi, ôn từng chương, làm một đề mô phỏng, rồi mới sang phần sau. Phạm vi do sinh viên khai theo chương. Chưa khai thì app tạm tính nửa đầu các chương và ghi rõ là tạm tính.
- Từ ngày thi trở đi, app không xếp buổi học nào cho môn đó. Bài chưa nộp của môn đã thi vẫn được xếp giờ làm.
- Bài nộp lúc 20:00 thì buổi làm bài kết thúc trước 20:00. Việc đã quá hạn chỉ được xếp giờ làm bù khi sinh viên đồng ý.
- Khi việc đã xong, hạn bị đổi, môn đã thi hoặc có việc mới, app hiện mục **Kế hoạch cần cập nhật** và chờ sinh viên bấm. App không tự đổi hạn nộp hay ngày thi.
- Buổi bỏ lỡ được chuyển vào kế hoạch mới đúng một lần, buổi sinh viên tự xếp thì giữ nguyên.
- Rút môn thì lớp, việc, thẻ nhớ và lời nhắc của môn được ẩn, không bị xóa. Đổi lại trạng thái là hiện lại.
- Xem học kỳ cũ hay thêm học kỳ khác không đổi học kỳ đang học. Hết học kỳ, app mời chuyển và chờ sinh viên bấm.

## Điểm được tính thế nào

- Trang **Điểm và GPA** mở ra là một bảng gồm mọi học kỳ. Gõ thẳng tên môn, số tín chỉ và điểm hệ 10 vào ô, app tự lưu. Điểm hệ 4 tự quy đổi theo quy chế đang chọn.
- Ô màu hồng là tổng tín chỉ và điểm toàn khóa hệ 10, hệ 4. Ô màu xanh dương là trung bình từng kỳ.
- Trên máy tính: Tab sang ô, Enter xuống dòng, Ctrl+Z hoàn tác, và dán được cả khối chép từ Excel hoặc Google Sheets.
- Môn chưa có điểm không bị tính là 0. App ghi rõ đang tạm tính trên bao nhiêu tín chỉ và còn thiếu môn nào.
- Môn học lại chỉ tính một lần ở toàn khóa, theo quy tắc của quy chế: lần điểm cao nhất hoặc lần học cuối.
- Môn thể chất và quốc phòng tự được đánh dấu không tính vào GPA. Đổi lại ở nút ba chấm của dòng.
- **Nhập bảng điểm** đọc ảnh, PDF, Excel hoặc bảng dán vào, rồi hiện từng dòng để soát trước khi lưu. Bảng chỉ đánh số kỳ 1, 2, 3 thì app hỏi Kỳ 1 là học kỳ nào. Điểm hệ 4 trong tệp khác quy chế đang chọn thì app nói rõ và tính theo quy chế.

### Có nên học cải thiện

Mục **Cải thiện** trong trang Điểm và GPA trả lời có nên học cải thiện không và môn nào trước.

- Mốc so sánh là mục tiêu tốt nghiệp. Chưa đặt thì app lấy mức xếp loại kế tiếp và ghi rõ.
- App tính trung bình cần đạt ở số tín chỉ còn lại. Cần không quá 0,3 so với GPA hiện tại thì chưa khuyên học lại.
- Môn được gợi ý trước là môn có điểm hệ 4 thấp nhất, vì mỗi tín chỉ học lại tăng GPA nhiều nhất. App chỉ chọn vừa đủ số môn cần.
- Môn rớt phải học lại nên được nêu riêng. Môn đang học lại được tính là sẽ đạt mức đã chọn.
- Đánh dấu môn và chọn mức điểm để xem GPA toàn khóa mới.
- Tín chỉ từng rớt vượt ngưỡng của quy chế (5%, hoặc 10% theo Thông tư 56/2026) thì app báo hạng Giỏi, Xuất sắc bị hạ một mức dù GPA đủ. App không biết môn nào bắt buộc nên câu báo nói rõ điều kiện đó.
- Phần học trước khi dùng app chỉ có GPA chung thì app nói rõ là chưa xét được.
- Quy định của Bách khoa ghi kèm nguồn. Trường khác thì app nhắc xem quy chế của trường.

## Vấn đáp

Mục **Vấn đáp** đọc câu hỏi thành tiếng. Sinh viên bấm micro trả lời bằng miệng, hoặc gõ, rồi AI chấm từng câu.

- **Hỏi về:** một môn (phần đã học, cả môn, một chương hay một chủ đề), thẻ nhớ, hoặc chủ đề tự ghi. Hỏi bằng tiếng Việt hoặc tiếng Anh, 3, 5 hoặc 10 câu, ba mức khó.
- **Hỏi thêm:** thiếu ý thì AI hỏi thêm một lần. Vẫn thiếu thì cho xem đáp án.
- **Lệnh nói:** "đọc lại", "gợi ý", "bỏ qua", "không biết", "dừng". Máy nghe nhầm thì bấm **Nghe nhầm? Sửa lại**.
- **Luyện nói tiếng Anh:** nhận xét bằng tiếng Việt, kèm câu tiếng Anh đã sửa cho đúng.
- **Kết quả:** mỗi câu ghi ý đã nói, ý còn thiếu, đáp án và trang tài liệu. Câu AI tự soạn được ghi rõ. Từ đó tạo thẻ nhớ, xếp buổi ôn hoặc hỏi lại các câu chưa đúng. App cập nhật mức hiểu của chủ đề và lịch ôn của thẻ nhớ đến hạn.
- **Không có AI** thì hỏi bằng thẻ nhớ, nghe đáp án rồi tự chấm.
- **Không có giọng đọc hoặc micro** thì câu hỏi hiện bằng chữ và sinh viên gõ câu trả lời. Trên điện thoại, nút micro của bàn phím dùng được ở mọi trình duyệt.
- App chỉ lưu chữ, không lưu âm thanh.

## Lịch tập thể dục

Mục **Thể dục** nhận số đo và điều kiện tập, rồi xếp bài cho từng ngày. Phần này tính bằng quy tắc cố định, không dùng AI.

- **Cần nhập:** giới tính khi sinh, năm sinh, chiều cao, cân nặng, và vòng bụng nếu có. Sau đó là mục tiêu (giảm mỡ, tăng cơ, khỏe và dẻo dai), trình độ, ngày và giờ tập, số phút mỗi buổi (20 đến 120), dụng cụ, kiểu tim mạch, tình trạng sức khỏe và khớp đang đau.
- **App trả về:** mỗi buổi có khởi động, bài sức mạnh, bài bụng, tim mạch và giãn cơ, kèm số hiệp, số lần, mức tạ và giờ nghỉ. Kho có 80 bài. Mỗi bài có hình cử động, cách làm và lỗi hay gặp.
- **Tập theo hướng dẫn:** app đếm hiệp, đếm giờ giữ và giờ nghỉ, ghi số lần làm được. Khóa màn hình thì đồng hồ vẫn đúng nhưng không có tiếng báo.
- **Tăng giảm theo kết quả:** buổi sau thêm số lần, số giây, mức tạ hoặc đổi sang bài khó hơn. Hai buổi liền quá sức thì app giảm bớt. Nghỉ từ 14 ngày trở lên thì buổi quay lại nhẹ hơn.
- **Nối với lịch học:** buổi tập hiện ở Thời khóa biểu, Hôm nay, lời nhắc, tệp `.ics` và Google Calendar. Kế hoạch học tránh giờ tập. Trùng giờ thì app đề nghị dời và chờ sinh viên bấm.
- **Số đo cơ thể** không được gửi cho AI. Trợ lý chỉ biết giờ tập, tên bài và số buổi đã tập.

Giới hạn an toàn:

- Có đau ngực, từng ngất hoặc bác sĩ từng dặn hạn chế vận động thì app không xếp bài. Có bệnh tim, huyết áp, bệnh mạn tính, đau xương khớp nặng lên khi vận động, đang mang thai hoặc mới sinh thì app chỉ xếp đi bộ nhẹ và giãn cơ, tối đa 30 phút. Sinh viên ghi nhận bác sĩ đã đồng ý thì app xếp đủ bài.
- Không có bài bật nhảy hay chạy khi BMI từ 27,5, trong bốn tuần đầu của người mới tập, khi đau gối, cổ chân hoặc lưng, và từ 50 tuổi.
- Thiếu cân mà chọn giảm mỡ thì app chuyển sang hướng khỏe và dẻo dai, và nói rõ. Dưới 18 tuổi thì app không xếp loại BMI theo bảng của người lớn.
- Bài bụng làm cơ bụng chắc, không làm mất mỡ riêng ở bụng. App không tính calo và không đưa thực đơn.
- Đây là hướng dẫn chung cho người khỏe mạnh, không thay lời khuyên của bác sĩ.

Căn cứ: [WHO 2020](https://www.ncbi.nlm.nih.gov/books/NBK566048/), [ACSM 2026 về tập sức mạnh](https://acsm.org/resistance-training-guidelines-update-2026/), [ACSM về giảm cân](https://acsm.org/wp-content/uploads/EIM_Obesity_Flyer_English.pdf), [tổng hợp 13 nghiên cứu về giảm mỡ từng vùng](https://doi.org/10.5114/HM.2022.110373), [CDC về mức vận động](https://www.cdc.gov/physical-activity-basics/measuring/), [CDC về cân nặng](https://www.cdc.gov/healthy-weight-growth/physical-activity/index.html), [Bộ Y tế, Quyết định 2892/QĐ-BYT](https://hoatieu.vn/phap-luat/quyet-dinh-2892-qd-byt-2022-tai-lieu-chuyen-mon-huong-dan-chan-doan-dieu-tri-benh-beo-phi-217088), [NICE NG246](https://www.nice.org.uk/guidance/ng246/chapter/Identifying-and-assessing-overweight-obesity-and-central-adiposity).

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
| `app/js/logic/` | Phần tính toán: xếp lịch, đọc ngày giờ gõ kiểu Việt Nam, so kế hoạch với tình trạng thật, GPA, ôn ngắt quãng, nhắc hẹn, tìm kiếm, đọc bảng điểm và tệp .ics, chuyên cần, học cải thiện, lộ trình tốt nghiệp, Anki, lọc thư, chấm bài nhóm, dọn câu trả lời của AI, xếp bài thể dục (`fit.js`), 80 bài tập (`moves.js`), dáng người của từng bài (`pose.js`), diễn biến buổi tập (`play.js`), diễn biến buổi vấn đáp (`oral.js`). Không phụ thuộc trình duyệt hay AI |
| `app/js/store.js` | Lớp kho duy nhất, mọi trang và agent đều đọc ghi qua đây. Mỗi lần sửa một phần thì đọc bản mới nhất trong kho rồi mới ghi, nên hai thiết bị không đè thay đổi của nhau |
| `app/js/device.js` | Kho trên thiết bị (IndexedDB) cho bản chạy ngoài Claude |
| `app/js/key.js` | Gọi Claude API bằng khóa của người dùng |
| `app/js/pwa.js`, `app/sw.js` | Cài lên màn hình chính, mở khi mất mạng, báo bản mới |
| `app/js/agents.js` | Chín agent và mọi lời gọi Claude |
| `app/js/act.js`, `app/js/logic/command.js` | Trợ lý: danh mục 57 lệnh, kiểm tra từng trường, tìm mục theo tên hoặc mã, chạy, hỏi lại và hoàn tác. Claude chỉ viết lệnh, app kiểm rồi mới chạy |
| `app/js/pages/assistant.js` | Khung trợ lý: nói, gõ, kết quả, điều đang chờ trả lời, việc chạy nền |
| `app/js/chat.js` | Lưu và cuộn các cuộc trò chuyện với Tutor và trợ lý |
| `app/js/connect.js` | Đọc Google Drive và Gmail qua kết nối của tài khoản Claude |
| `app/js/pages/check.js`, `app/check/` | Trang tự kiểm tra (Tùy chỉnh, Tự kiểm tra) và tài liệu ví dụ của nó |
| `app/js/voice.js`, `app/js/sound.js` | Đọc thành tiếng và nói thay gõ: chọn giọng của Claude hay của máy, nhận giọng nói của trình duyệt |
| `app/js/oral.js` | Buổi vấn đáp đang chạy: đọc câu hỏi, nghe trả lời, chấm, nhớ buổi dở, lưu kết quả |
| `app/js/workout.js`, `app/js/figure.js` | Màn tập theo hướng dẫn: đồng hồ, tiếng báo, giữ sáng màn hình, nhớ buổi dở. Hình cử động của từng bài |
| `app/js/fitform.js`, `app/js/fitex.js` | Hộp thoại nhập thông số, số đo, ghi buổi tập, chi tiết bài, đổi bài |
| `app/js/share.js` | Học nhóm: xuất đề, bộ thẻ thành tệp HTML, nhận kết quả |
| `app/js/pages/` | Các trang giao diện |
| `app/vendor/` | Thư viện ngoài và giấy phép (`LICENSES.txt`) |
| `app/vendor/wasm/` | Bộ giải mã ảnh JBIG2 và JPEG 2000 cho PDF quét |
| `sql/schema.sql` | 65 bảng PostgreSQL, Row Level Security, vai trò cho API và agent |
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
npm test          # tính toán, xếp lịch học, xếp bài thể dục, vấn đáp, lệnh của trợ lý, lớp kho, câu trả lời AI khó, thẻ giao diện đóng đủ, danh sách tệp ngoại tuyến
npm run test:sql  # schema.sql trên PostgreSQL nhúng
```

Kiểm thử trên trình duyệt cần Python và Chromium. Câu trả lời của AI ở đây là câu soạn sẵn (`test/ai.js`), không phải Claude thật.

```bash
pip install playwright && playwright install chromium
python3 test/own.py     # bản chạy ngoài Claude: lưu, mất mạng, thông báo, khóa API, giọng đọc và micro của trình duyệt, sao lưu
python3 test/e2e.py     # luồng chính trong Claude, tạo tệp sao lưu dùng cho bước sau
python3 test/e2e2.py    # phần còn lại của bản đầu
python3 test/e2e3.py    # 11 chức năng mở rộng; thêm tên phần để chạy riêng, ví dụ: e2e3.py ics gmail
python3 test/e2e4.py    # hai thiết bị, mất mạng, hộp thoại, hoàn tác, đồng hồ, tệp hỏng, qua nửa đêm
python3 test/e2e5.py    # kế hoạch khớp với thực tế: việc xong, đổi hạn, thi xong, buổi tự xếp, tổng kết tuần
python3 test/e2e6.py    # lịch sử học, khôi phục, trang hỏng, câu trả lời AI khó, tiền Việt, báo bận khi không có AI
python3 test/e2e7.py    # ngày thi, thi giữa kỳ, rút môn, đổi học kỳ, thẻ nhớ của môn đã thi
python3 test/e2e8.py    # bảng điểm gõ thẳng vào ô: số liệu mẫu, dán khối, hoàn tác, thêm kỳ, điện thoại, nhập tệp Excel
python3 test/e2e9.py    # có nên học cải thiện: nhận xét, chọn môn, đổi mức điểm, mục tiêu, môn đang học lại
python3 test/e2e10.py   # gõ ngày giờ kiểu Việt Nam, bảng chọn, lịch thi giữa kỳ trong form môn học, tốc độ mở app
python3 test/e2e11.py   # thể dục: nhập thông số, sàng lọc, tập theo hướng dẫn, dời buổi, số đo, kho bài, dữ liệu hỏng, điện thoại
python3 test/e2e12.py   # vấn đáp: giọng đọc, micro, chấm, hỏi thêm, AI lỗi, lưu hỏng, tiếng Anh, điện thoại
python3 test/e2e13.py   # trợ lý: mọi lệnh và hoàn tác, việc phải hỏi trước, lệnh sai, nói và nghe, việc chạy nền, không có AI, điện thoại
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
