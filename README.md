# Klaswell

**Klaswell** là công cụ giảng dạy trực tuyến tương tác giúp giáo viên và học sinh làm việc trực tiếp trên tài liệu **PDF nhiều trang** hoặc **ảnh PNG / JPEG** kèm âm thanh bài nghe.

## Tính năng hiện có

1. **Hỗ trợ PDF nhiều trang & Chế độ xem song song 2 trang (`2 Pages`)**:
   - Tải trực tiếp file `.pdf` nhiều trang (xử lý cục bộ bằng `pdf.js`), ảnh `.png` / `.jpg`, thêm trang hoặc xóa trang trống.
   - Chế độ **2 Pages** cho phép mở song song 2 trang đối chiếu và thao tác trực tiếp trên cả hai khung.
2. **Đa dạng Engine công cụ theo dạng bài**:
   - **Draw Lines (`Line`)**: Kéo đường thẳng có chấm neo hai đầu để nối hình/từ, hỗ trợ sửa đầu mút hoặc xóa riêng từng dây.
   - **Write & Fill (`Text`, `Letter`, `Highlight`, `Line`)**: Điền từ/câu tự do, điền chữ cái in hoa căn giữa vào ô vuông nhỏ, bút dạ quang đánh dấu đoạn văn và gạch từ đã dùng.
   - **Tick & Circle (`Tick`, `Circle`, `Cross`)**: Đóng dấu vector `✓` / `✗` hoặc khoanh bầu dục `◯` quanh đáp án/từ khóa.
   - **Colour & Write (`Colour`, `Text`, `Eraser`)**: Tô màu bán trong suốt (10 màu) giữ rõ đường viền gốc và tẩy riêng lớp màu học sinh.
   - **Chế độ Học sinh (`Full màn hình`)**: Ẩn toàn bộ phần thiết lập của giáo viên để học sinh tập trung làm bài.
3. **Phím tắt & Tùy biến giao diện (`Settings`)**:
   - Chuyển bảng màu thành cột dọc, thu gọn thanh công cụ chính thành 1 dòng.
   - `Ctrl + Scroll Up / Down` để phóng to/thu nhỏ theo con trỏ; nhấn giữ `Space` để bật nhanh `Move`; nhấn giữ `Shift` để khóa nét `Line`, `Highlight`, `Colour` thẳng tuyệt đối theo chiều ngang/dọc.
4. **Xuất bài làm**:
   - Xuất trang hiện tại ra ảnh `.png` hoặc xuất toàn bộ bài làm nhiều trang thành một file `.pdf`.

## Chạy ứng dụng cục bộ

Yêu cầu: **Node.js 18+** và **npm**.

```bash
npm install
npm run dev
```

Mở trình duyệt tại `http://localhost:5173`.

## Các lệnh khác

- `npm run build`: Kiểm tra kiểu TypeScript và đóng gói bản production vào `dist/`.
- `npm test`: Chạy bộ kiểm thử đơn vị (Vitest).
