# Rà soát biên tập tiếng Việt và sự thật sản phẩm — Privacy, Terms, About (S4)

**Phạm vi:** Đọc đối chiếu `messages/vi.json` với `messages/en.json`, ba route Privacy/Terms/About và renderer dùng các chuỗi này; kiểm tra các tuyên bố sản phẩm dựa trên mã nguồn, ADR 0006/0008 và kế hoạch S4. Chỉ đọc; không chạy kiểm thử/build/ứng dụng và không sửa repository. Đây là rà soát ngôn ngữ bằng AI, không thay cho biên tập viên, rà soát bảo mật hay người có chuyên môn pháp lý; không đưa ra kết luận tuân thủ hoặc suy đoán về khu vực pháp lý/chủ thể kiểm soát.

## Phát hiện

### Minor — Câu về tiến độ khách có thể tạo kỳ vọng rằng dữ liệu luôn còn trong trình duyệt

- **Vị trí:** `messages/vi.json:98` — `policies.about.sections.learning.paragraph1`; câu tương ứng ở `messages/en.json:98` cũng nói tiến độ khách “remains available in the browser”.
- **Vấn đề:** “tiến độ khách vẫn nằm trong trình duyệt” có thể được hiểu là tiến độ sẽ luôn còn đó cho đến khi chuyển tài khoản. Nguồn dùng `localStorage`; thao tác đọc/ghi có thể không khả dụng hoặc dữ liệu có thể bị xóa khỏi trình duyệt. Chuỗi Privacy đã dùng cách nói dè dặt hơn (“có thể được lưu”), nhưng About không giữ mức độ dè dặt đó.
- **Ảnh hưởng người học:** Người học có thể dựa vào tiến độ khách để chuyển thiết bị sau này mà không tải bản sao; nếu dữ liệu trình duyệt bị xóa/không đọc được thì tiến độ đó không có trên tài khoản.
- **Khuyến nghị:** Sửa đồng bộ EN/VI theo hướng nêu nơi lưu và giới hạn khả dụng, chẳng hạn: “Khi đăng nhập, bạn có thể truy cập tiến độ của mình trên các thiết bị; tiến độ khách được lưu trong bộ nhớ trình duyệt và có thể chuyển vào tài khoản khi dữ liệu đó còn sẵn. Dữ liệu này có thể mất nếu bộ nhớ trình duyệt bị xóa.” Có thể rút gọn câu cuối nếu trang About cần ngắn hơn, nhưng không nên hứa rằng tiến độ khách luôn còn đó.

### Minor — “Phiên bản nội dung đang dùng” chưa nói rõ kết quả gắn với phiên bản của lần làm đó

- **Vị trí:** `messages/vi.json:67` — `policies.terms.sections.learning.paragraph1`.
- **Vấn đề:** “theo phiên bản nội dung đang dùng” có thể được hiểu là phiên bản hiện tại khi người đọc xem kết quả. Nguồn lưu kết quả theo phiên bản nội dung cụ thể gắn với lần đánh giá; sách có thể được cập nhật sau đó. Bản EN “the content version used” gần sát hơn nhưng cũng có thể được làm rõ là phiên bản dùng trong lần làm.
- **Ảnh hưởng người học:** Người đọc có thể hiểu nhầm kết quả cũ được chấm lại theo nội dung mới nhất hoặc không biết kết quả gắn với phiên bản nào.
- **Khuyến nghị:** Dùng cách nói quy chiếu rõ đến lần làm, ví dụ: “Kết quả đánh giá phản ánh kết quả của lần làm đó theo phiên bản nội dung được dùng trong chính lần làm ấy; kết quả không bảo đảm công việc, kỳ thi hay kết quả nghề nghiệp cụ thể.” Cập nhật EN tương ứng để nói rõ version used for that attempt.

### Minor — Hai câu về đồng ý hiển thị tên chưa diễn đạt nhất quán trạng thái đồng ý đang có hiệu lực

- **Vị trí:** `messages/vi.json:47` — `policies.privacy.sections.certificates.paragraph1`; `messages/vi.json:75` — `policies.terms.sections.certificates.paragraph1`.
- **Vấn đề:** “bạn đã đồng ý hiển thị công khai” có thể đọc như một sự đồng ý đã từng cấp; trong khi tên chỉ được hiển thị khi lựa chọn đồng ý hiện còn hiệu lực. Ở Terms, chủ thể của “có thể được rút lại” là “việc hiển thị”, và cụm “đối với các bản hiển thị mới” khiến hệ quả sau khi rút đồng ý khó nắm bắt. EN cũng dùng cách diễn đạt “can be withdrawn for future ... views”, nên nên làm rõ đồng thời để giữ parity.
- **Ảnh hưởng người học:** Người học có thể không hiểu rằng họ rút lại sự đồng ý, và sau đó các trang/bản tải mới do nền tảng tạo sẽ không còn tên.
- **Khuyến nghị:** Ở Privacy, đổi thành “Tên của bạn chỉ xuất hiện khi bạn đang cho phép hiển thị công khai tên.” Ở Terms, tách thành câu trực tiếp: “Việc hiển thị công khai tên bạn chọn là tùy chọn. Bạn có thể rút lại sự đồng ý này; sau khi rút lại, các trang xác minh và bản tải mới do nền tảng tạo sẽ không hiển thị tên.” Đồng bộ EN theo cùng quan hệ giữa trạng thái đồng ý và kết quả của việc rút lại.

### Minor — Privacy nêu các loại dữ liệu nhưng bỏ sót tính năng tải bản xuất tài khoản

- **Vị trí:** `messages/vi.json:39` — `policies.privacy.sections.account.paragraph1` (đối chiếu cùng đoạn `messages/en.json:39`).
- **Vấn đề:** Người dùng đã đăng nhập có thể tải bản xuất tài khoản từ hồ sơ. Route hiện trả về tên, email, ngôn ngữ ưu tiên và các bài học đã hoàn thành cùng mã băm/mốc thời gian; phần Privacy hiện liệt kê dữ liệu tài khoản nhưng không nói có thể tải bản xuất hay giới hạn của nó.
- **Ảnh hưởng người học:** Người học có thể không biết có cách tải dữ liệu hồ sơ/tiến độ tài khoản; họ cũng không biết bản xuất tài khoản không bao gồm tiến độ khách, các lần đánh giá hay chứng chỉ.
- **Khuyến nghị:** Nếu Privacy tiếp tục mô tả các thao tác dữ liệu người học có thể dùng, thêm câu ngắn ở đây và cập nhật EN, ví dụ: “Bạn có thể tải bản xuất tài khoản gồm thông tin hồ sơ và các bài học đã hoàn thành; bản xuất tài khoản hiện không gồm tiến độ khách, các lần đánh giá hoặc chứng chỉ.” Giữ phạm vi đúng với route xuất hiện tại; không gọi đây là bản sao của toàn bộ dữ liệu.

## Khu vực đã kiểm tra, không có phát hiện

- Ba route `src/app/[locale]/privacy/page.tsx`, `terms/page.tsx`, `about/page.tsx` truyền đúng loại trang cho `PolicyPage`; renderer lấy nội dung theo locale, dùng tiêu đề/giới thiệu cho metadata và tạo liên kết đổi locale cùng loại trang. Không thấy route nào vô tình hiển thị chuỗi EN cho VI.
- Cấu trúc Privacy, Terms và About có các mục EN/VI tương ứng; tiêu đề, giới thiệu và nhãn bản xem trước cục bộ không đưa ra tuyên bố rằng bản xem trước đã sẵn sàng phát hành.
- Privacy về tài khoản nêu tên/email/ngôn ngữ email/trạng thái tài khoản và bản ghi xác thực phù hợp với hồ sơ/identity hiện có. Mô tả tiến độ đăng nhập gắn tài khoản, việc nhập tiến độ khách không xóa bản sao trình duyệt, cookie phiên và các email tài khoản phù hợp với luồng nguồn đã kiểm tra.
- Privacy về chứng chỉ nhìn chung khớp DTO xác minh công khai: trang chỉ đưa ra các chi tiết chứng chỉ giới hạn; tên phụ thuộc lựa chọn đồng ý hiện tại; email, mã tài khoản và lịch sử đánh giá không nằm trong DTO. Việc rút đồng ý không thu hồi chứng chỉ và không thể lấy lại bản đã tải/chia sẻ cũng phù hợp nguồn.
- Mô tả xóa tài khoản nêu thời hạn hủy 30 ngày, thao tác purge do người vận hành chạy ở triển khai cục bộ và các nội dung triển khai sản xuất/bản sao dự phòng/vị trí dữ liệu/khu vực pháp lý còn chưa xác định. Điều này phù hợp ADR 0006/0008 và tránh khẳng định lịch purge sản xuất hoặc kết luận pháp lý.
- Điều khoản về kết quả đánh giá, disclaimer chứng chỉ nền tảng, nội dung có thể thay đổi và ghi nhận theo phiên bản sách, cùng About về nội dung tiếng Anh khi thiếu bản dịch nhìn chung khớp hành vi/plan S4 đã kiểm tra. Disclaimer không tự nhận chứng chỉ được công nhận hay giấy phép hành nghề.
