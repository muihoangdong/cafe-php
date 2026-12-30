# Mở bán ZenTea

## Chuẩn bị máy chủ

- Trỏ tên miền đến máy chủ Docker và mở cổng 80, 443 cho Caddy cấp TLS. PostgreSQL, Redis, PHP và Reverb nằm trong mạng nội bộ Docker.
- Sao chép `.env.production.example` thành `.env.production`. Điền tên miền, mật khẩu PostgreSQL, khóa Laravel, thông tin Reverb và SMTP riêng. Dùng cùng tên miền HTTPS cho `APP_URL` và `FRONTEND_URL`. Giữ file cấu hình ngoài Git và hạn chế quyền đọc.
- Chạy lệnh bên dưới trên máy chủ Linux. Với hệ thống đang có đơn và tài khoản, nhập bản sao dữ liệu PostgreSQL và thư mục ảnh lên trước khi chạy migration. Xử lý tài khoản demo trước khi công khai. Khi chuyển cơ sở dữ liệu, giữ khóa Laravel hiện có nếu cần giải mã dữ liệu cũ.

```sh
docker compose --env-file .env.production -f compose.production.yaml up -d postgres redis
docker compose --env-file .env.production -f compose.production.yaml run --rm app composer install --no-dev --no-interaction --prefer-dist --optimize-autoloader
docker compose --env-file .env.production -f compose.production.yaml run --rm app php artisan migrate --force
docker compose --env-file .env.production -f compose.production.yaml run --rm app php artisan storage:link
docker compose --env-file .env.production -f compose.production.yaml run --rm app php artisan zentea:create-admin ADMIN_EMAIL
docker compose --env-file .env.production -f compose.production.yaml up -d --build
```

Tạo Admin qua lệnh trên khi bắt đầu với cơ sở dữ liệu mới. Sau khi điền thông tin quán, chạy `docker compose --env-file .env.production -f compose.production.yaml exec app php artisan zentea:launch-check` để rà soát cấu hình. Thử HTTPS và gửi thư đến hộp thư kiểm thử để xác minh DNS, TLS và SMTP. Cấu hình mẫu dùng SMTP để gửi thư xác nhận sau khi tạo đơn và dùng chung SMTP cho thư đặt lại mật khẩu. Xác minh địa chỉ gửi và thử nhận cả hai loại thư. Sau khi đổi cấu hình hoặc mã backend, khởi động lại app, queue và reverb. Trỏ bộ giám sát vào `/up` và theo dõi log của app, queue, reverb và Caddy. Dùng `php artisan queue:failed` để kiểm tra tác vụ thư lỗi.

## Cấu hình quán trước khi mở bán

1. Trong **Quản trị → Nội dung**, điền thông tin và địa chỉ thật của quán, hotline, thông tin đơn vị bán và nội dung đã duyệt cho giao nhận, hủy đơn và bảo vệ dữ liệu.
2. Trong **Quản trị → Cài đặt**, nhập danh sách vùng giao, mỗi dòng một vùng kèm tỉnh hoặc thành phố. Điền giờ hoạt động và phí giao hàng. Để danh sách trống nếu quán chỉ nhận tại chỗ. Quán đối chiếu địa chỉ chi tiết với vùng khách đã chọn khi nhận đơn.
3. Kiểm tra thủ tục bán hàng và hóa đơn áp dụng với đơn vị vận hành. Bản in từ đơn ZenTea là phiếu bán hàng.
4. Chạy thử đặt nhận tại quán, đặt giao trong vùng, từ chối ngoài vùng, hủy đơn có voucher hoặc điểm, tải lại sau khi mất mạng và xác nhận thu COD. Đối chiếu tiền thực thu tại **Đơn hàng → Đối soát COD** theo giờ Việt Nam. Đơn cũ không có mốc xác nhận thu sẽ không xuất hiện trong báo cáo này.

## Đăng nhập Google và thanh toán chuyển khoản

- Trong Google Cloud, tạo OAuth client loại Web application. Đăng ký redirect URI HTTPS chính xác, ví dụ `https://tea.example.com/api/auth/google/callback`. Điền `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` và `GOOGLE_REDIRECT_URI`. Lần đăng nhập Google đầu tiên tạo tài khoản khách. Nếu email đã có trong ZenTea, khách phải dùng mật khẩu hiện tại.
- Kết nối tài khoản nhận tiền với SePay. Điền `SEPAY_BANK` (mã ngân hàng hoặc BIN), `SEPAY_ACCOUNT`, `SEPAY_ACCOUNT_NAME` và `SEPAY_WEBHOOK_KEY`. Tạo webhook nhận tiền dạng JSON, xác thực API Key bằng cùng khóa, trỏ tới `https://tea.example.com/api/payments/sepay/webhook`. Bật gửi lại nếu máy chủ trả lỗi.
- Thử đăng nhập Google và thanh toán trong môi trường kiểm thử trước khi mở bán. Kiểm tra giao dịch đúng mã đơn, số tiền và tài khoản làm trạng thái chuyển sang đã thanh toán khi trang đơn đang mở. Kiểm tra giao dịch lệch tiền và giao dịch lặp. Xem nhật ký ứng dụng và bảng `bank_receipts` để đối soát khoản chuyển lệch hoặc chuyển vào đơn đã hủy. Quy trình hoàn tiền chuyển khoản cần xử lý với ngân hàng.

## Sao lưu và khôi phục

Lên lịch chạy `bash docker/backup-production.sh /duong-dan/backup-rieng` mỗi ngày và chuyển bản sao đến nơi lưu trữ riêng có mã hóa. Bản sao chứa cơ sở dữ liệu, ảnh tải lên và CV ứng tuyển. Sao lưu cấu hình và khóa ứng dụng riêng bằng kho bí mật.

Thử khôi phục trên môi trường riêng. Chạy `sha256sum -c SHA256SUMS`, tạo cơ sở dữ liệu kiểm thử trống rồi nhập `database.dump` bằng `pg_restore --no-owner`. Giải nén `uploads.tar.gz` vào `storage/app/public`. Nếu có applications.tar.gz, giải nén vào storage/app/private và kiểm tra quyền truy cập CV. Chạy migration, kiểm tra đăng nhập, đơn cũ và ảnh, rồi mới dùng quy trình này khi cần phục hồi máy chủ thật.

Trong **Quản trị → Nội dung**, thêm vĩ độ và kinh độ của quán để bật ghim và tuyến trên trang Tìm đường. Nút Google Maps dùng địa chỉ hoặc tọa độ. Bản đồ và định tuyến mặc định dùng dịch vụ công khai với hạn mức của nhà cung cấp.
