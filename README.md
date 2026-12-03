# REEL — Tủ phim & nhật ký xem cá nhân

Phát triển tiếp **repo St4 hiện có**: từ bài giao diện REEL thành ứng dụng JavaScript
quản lý phim muốn xem và cảm nhận sau mỗi lần xem. Không cần tài khoản; dữ liệu
lưu trong trình duyệt. Đây là dự án frontend, không phải bằng chứng Java Backend.

[Demo công khai](https://nguyenhonggiang2407.github.io/St4/) ·
[CI đã đạt](https://github.com/nguyenhonggiang2407/St4/actions/runs/47051821391) ·
[Source](https://github.com/nguyenhonggiang2407/St4) ·
[Kiểm thử](docs/VALIDATION.md) · [Kiến trúc](docs/ARCHITECTURE.md) ·
[Nguồn ảnh/font](docs/MEDIA.md) · [Bản giao diện cũ](legacy/README.md)

![REEL live: trang đầu với tủ phim rỗng](docs/screenshots/reel/live-welcome-desktop.png)

Ảnh chụp Chromium từ URL Pages công khai ngày 03/12/2026; nguồn khung hình Spring
được ghi trong [MEDIA.md](docs/MEDIA.md). Xem thêm ảnh mobile và nhật ký trong
[báo cáo kiểm thử](docs/VALIDATION.md).

Đã xác minh commit ứng dụng `22375f9`: **25 kiểm thử native + 13 ca trình duyệt**
đạt trong CI; **5 ca chạy lại trên live** đạt. Toàn bộ 27 file public khớp SHA-256
bản build từ Git, audit dependency không có advisory tại lần kiểm tra 03/12/2026.

## Chức năng

- Thêm, sửa, xóa và hoàn tác phim; trạng thái muốn xem, đang xem, đã xem.
- Tìm tên/thể loại/ghi chú, hỗ trợ tiếng Việt không dấu; lọc và sắp xếp tủ phim.
- Nhiều lần xem cho mỗi phim: ngày, điểm và cảm nhận riêng; sửa/xóa/hoàn tác.
  Điểm phim và điểm mỗi lần xem là hai giá trị độc lập.
- Xuất JSON đầy đủ; kiểm tra schema và xác nhận trước khi khôi phục.
  CSV là bảng tổng hợp, xử lý ô có thể bị spreadsheet hiểu thành công thức.
- Cảnh báo lỗi lưu/quota, bản lưu hỏng và xung đột hai tab; vẫn cho xuất
  bản sửa trong bộ nhớ để phục hồi.
- Giao diện desktop/mobile, bàn phím và ứng dụng ngoại tuyến sau lần tải đầy đủ
  qua HTTPS/localhost. Cài PWA phụ thuộc hỗ trợ của trình duyệt.
- Tùy chọn thêm bốn phim mở Blender có nguồn và giấy phép; tủ ban đầu rỗng.
  Phim tự nhập dùng bìa chữ, không tự tải poster từ dịch vụ ngoài.

Không phát video, không có điểm IMDb/đánh giá cộng đồng, không đồng bộ đám mây.
Đánh dấu đã xem không tự tạo nhật ký; thống kê chỉ tính dữ liệu người dùng nhập.

## Chạy trên máy

Cần **Node.js 24+**, npm và Git. Không cần database, API key hoặc `.env`.

```sh
git clone https://github.com/nguyenhonggiang2407/St4.git
cd St4
npm ci
npm run dev
```

Mở `http://127.0.0.1:4177/`. Bản dev chưa có cache ngoại tuyến hoàn chỉnh.
Để thử bản build và PWA:

```sh
npm run check
npm test
npm run assets:check
npm run build
npm run preview
```

Dừng dev trước khi chạy preview vì cùng dùng cổng 4177. Kiểm thử thao tác thật:

```sh
npx playwright install chromium
npm run test:browser
```

CI dùng `npx playwright install --with-deps chromium` trên Ubuntu và chỉ xuất bản
artifact qua kiểm thử. Kết quả, ảnh chạy thật và URL live được ghi trong
[VALIDATION.md](docs/VALIDATION.md); file cấu hình chưa chứng minh trạng thái live.

## Dữ liệu và giới hạn

`localStorage` khóa `reel:v1`, schema 1; tối đa 500 phim, 100 lần xem/phim và
4 MiB cho JSON. Xóa dữ liệu site, đổi browser hoặc thiết bị không tự mang theo
tủ phim: **hãy xuất JSON trước**. CSV không thay thế bản sao đầy đủ.
Trình duyệt private hoặc thiếu dung lượng có thể không lưu được, dù giao diện
vẫn giữ bản sửa trong phiên. Không nhập dữ liệu nhạy cảm trên thiết bị dùng chung.

## Lịch sử, giấy phép và hướng phát triển

Giữ Git history, tác giả và snapshot byte-exact của giao diện gốc cùng nhánh
tìm kiếm cũ; [manifest](legacy/source-manifest.json) được kiểm tra tự động.
Bản cũ không nằm trong build mới. Mã mới có MIT với phạm vi rõ; hạ tầng tái sử dụng
từ YangAtlas giữ notice MIT riêng. Ảnh phim giữ CC BY 3.0/4.0, font giữ SIL OFL.
Xem [THIRD_PARTY_NOTICES](THIRD_PARTY_NOTICES.md); không áp giấy phép mới hồi tố
cho bản gốc hoặc tài nguyên chưa xác minh.

Hướng tiếp theo: kiểm thử Firefox/WebKit và cài trên điện thoại thật; nâng schema
có migration trước khi thêm tag/danh sách; cân nhắc đồng bộ tùy chọn sau khi có
thiết kế tài khoản, quyền truy cập và xung đột. Các mục này chưa triển khai.
