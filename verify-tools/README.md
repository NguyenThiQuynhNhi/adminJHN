# verify-tools — kiểm tra Admin Monetisation bằng jsdom

Bộ kiểm tra cho môi trường không có Chrome. jsdom nạp **mã thật của trang** trong DOM giả lập để phát hiện lỗi cú pháp, lỗi runtime và kiểm tra một số hành vi. Nó không xác nhận layout, màu sắc, căn lề, responsive hoặc khác biệt riêng của Chrome.

## Cài đặt một lần

Tạo thư mục `jsd` ở thư mục gốc repo:

```bash
mkdir jsd && cd jsd
npm init -y
npm i jsdom
```

Lưu/copy hai file `load-pages.js` và `behavior-admin-A1-A4.js` vào thư mục `jsd`.

## Chạy

Terminal 1 — tại thư mục gốc repo:

```bash
python3 -m http.server 8765
```

Terminal 2 — tại thư mục `jsd`:

```bash
node load-pages.js "monetisation ads/04-ad-pricing-management.html" "monetisation ads/05-booking-approvals.html"
node behavior-admin-A1-A4.js
```

Hai lệnh trên chạy độc lập. Không truyền tên `behavior-admin-A1-A4.js` làm tham số cho `load-pages.js`.

## Diễn giải

- `load-pages.js`: nạp từng trang, báo `ok` hoặc `ERR`, đồng thời rà chuỗi `CPM`, `1,000 impressions`, `estimated impressions`.
- `behavior-admin-A1-A4.js`: chạy các assertion hồi quy cho WP-A1 đến A8, gồm A5 thuế/net/gross, A6 Rotation Fairness, A7 prior-month searches và A8 booking timeout/publish guard.
- Assertion `Demand band refresh` có thể báo FAIL giả nếu recommendation đang ở tab không hiển thị. Chuyển sang tab Advertising và xác nhận lại.
- Test jsdom không thay thế kiểm tra bằng Chrome thật.
- Với mỗi WP mới, tạo file test riêng, giữ nguyên test A1-A4 để chạy hồi quy. Chỉ gắn nhãn PASS khi assertion thực sự chạy thành công; các kiểm tra trực quan vẫn cần nghiệm thu trình duyệt.

**Quy tắc seed:** Tăng schemaVersion mỗi khi đổi dữ liệu seed, nếu không trình duyệt đã dùng bản cũ sẽ không thấy thay đổi.

## Lưu ý localStorage

Bản code mới dùng `schemaVersion` trong seed. Dữ liệu lưu từ build cũ không có version tương thích sẽ được thay bằng seed mới khi trang khởi tạo. Test phải mở trang trong origin sạch hoặc tự thiết lập dữ liệu cũ **trước khi** script ứng dụng khởi tạo; không chỉ ghi localStorage sau khi trang đã chạy.
