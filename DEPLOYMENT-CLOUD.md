# Triển khai ZenTea trên Vercel, Render và Aiven

Mã nguồn nằm trong một repository Git với hai thư mục triển khai độc lập. Vercel dùng `frontend/` và Render dùng `backend/`. Cấu hình này giữ các đường dẫn `/api`, `/broadcasting/auth` và `/storage` cùng tên miền storefront. Trình duyệt kết nối WebSocket trực tiếp tới Render.

## 1. Đưa mã nguồn lên GitHub

Repository hiện có remote `origin`. Kiểm tra đó là repo bạn muốn dùng. Rà soát thay đổi và danh sách file trước khi commit:

```powershell
git remote -v
git status --short
git add -- frontend backend render.yaml DEPLOYMENT-CLOUD.md .gitignore
git diff --cached --name-only
git diff --cached --check
git commit -m "Prepare ZenTea deployment on Vercel, Render and Aiven"
git push -u origin main
```

Giữ `.env`, file dump, khóa OAuth, khóa webhook và thông tin kết nối cơ sở dữ liệu ngoài Git. Ảnh thực đơn nằm trong `frontend/public/product-images/` và được triển khai cùng frontend. Kiểm tra branch hiện tại trước khi push nếu bạn dùng branch khác.

## 2. Tạo PostgreSQL trên Aiven

1. Tạo dịch vụ **Aiven for PostgreSQL** tại vùng gần Render. Trong trang dịch vụ, mở **Overview → Connection information**.
2. Lấy **Host**, **Port**, **Database**, **User**, **Password**. Tải **CA certificate** và lưu riêng tên `aiven-ca.pem`. Điền thông tin này vào Render theo bảng ở bước tiếp theo.
3. Nếu cần giữ thực đơn đã chỉnh và các đơn hiện có, xuất bản sao PostgreSQL hiện tại và khôi phục vào Aiven khi database đích còn trống. Dùng `pg_dump -Fc --no-owner --no-privileges` và `pg_restore --no-owner --no-privileges` với thông tin kết nối lưu ngoài file mã nguồn. Giữ `APP_KEY` cũ nếu chuyển dữ liệu phụ thuộc vào khóa ứng dụng. Rà soát và khóa các tài khoản demo trước khi mở website. File ảnh tải lên và CV nằm trong `backend/storage/app` nên cần chuyển riêng sang ổ đĩa Render, giữ đúng thư mục `public` và `private`. [Kết nối PostgreSQL trên Aiven](https://aiven.io/docs/products/postgresql/howto/list-code-samples), [CA và TLS](https://aiven.io/docs/platform/concepts/tls-ssl-certificates)

### Chuyển nguyên dữ liệu từ Docker cục bộ

1. Đặt lịch chuyển. Tạm dừng các thao tác ghi trên website và đợi các đơn hoặc thanh toán đang xử lý hoàn tất trước bản dump cuối cùng. Giữ PostgreSQL nguồn và bản sao gốc để đối chiếu hoặc quay lại. Dùng thư mục sao lưu riêng ngoài repo trên máy được phép giữ dữ liệu khách hàng.
2. Từ thư mục repo, tạo dump nhị phân trong container rồi dùng Docker Compose copy ra máy. Cách này giữ đúng định dạng nhị phân trên cả Windows PowerShell:

```powershell
$backupDir = Join-Path $env:LOCALAPPDATA 'ZenTea-Migration'
New-Item -ItemType Directory -Force -Path $backupDir
$dump = Join-Path $backupDir 'zentea.dump'
docker compose exec -T postgres pg_dump -U zentea -d zentea -Fc --no-owner --no-privileges -f /tmp/zentea-migration.dump
if ($LASTEXITCODE -ne 0) { throw 'Không tạo được bản dump PostgreSQL' }
docker compose cp postgres:/tmp/zentea-migration.dump "$dump"
if ($LASTEXITCODE -ne 0) { throw 'Không sao chép được bản dump' }
docker compose exec -T postgres pg_restore --list /tmp/zentea-migration.dump
```

   Kiểm tra từng lệnh thành công trước khi tiếp tục. Lưu thêm `backend/storage/app/public` và `backend/storage/app/private` vào thư mục sao lưu riêng, giữ cấu trúc thư mục.
3. Tạo database Aiven **trống**, với phiên bản PostgreSQL 16 trở lên. Cài PostgreSQL client trên máy, lấy thông tin trong Aiven, dùng CA đã tải và nhập mật khẩu khi được hỏi. Nếu dùng database đã có bảng, hãy tạo database đích khác trước khi restore.

```powershell
$env:PGSSLMODE = 'verify-full'
$env:PGSSLROOTCERT = 'C:/duong-dan-rieng/aiven-ca.pem'
pg_restore --exit-on-error --single-transaction --no-owner --no-privileges --host '<AIVEN_HOST>' --port '<AIVEN_PORT>' --username '<AIVEN_USER>' --dbname '<AIVEN_DATABASE>' --password "$dump"
if ($LASTEXITCODE -ne 0) { throw 'Khôi phục thất bại. Giữ nguyên PostgreSQL nguồn và kiểm tra lỗi.' }
```

4. Kiểm tra số dòng bảng `products`, `product_variants`, `categories`, `users`, `orders` và `order_items` ở cả hai database. Mở thử một số món có nhiều size, một đơn cũ có sản phẩm đã gỡ và một ảnh tải lên. Bản restore đã chứa thực đơn hiện có, nên **bỏ qua mọi lệnh seed**. Do migration dùng bảng `migrations` được khôi phục từ dump, Render chỉ chạy những migration còn thiếu.
5. Chuyển file tải lên sang volume Render trong `/var/www/html/storage/app/public` và `/var/www/html/storage/app/private`, giữ quyền đọc của ứng dụng và thử tải một file mẫu. Dữ liệu đơn, tài khoản và CV cần được gửi qua kênh riêng. Kiểm tra site cloud trước khi mở đặt đơn trên đó. Sau thời điểm chuyển, chỉ nhận đơn tại một hệ thống để tránh phát sinh hai bộ dữ liệu.

## 3. Triển khai backend trên Render

1. Trong Render chọn **New → Blueprint**, liên kết repo GitHub và dùng `render.yaml` ở gốc. Cấu hình tạo Web Service Docker tên `zentea-api` tại Singapore, gói **Free**. Laravel, queue worker và Reverb chạy cùng một dịch vụ. Ảnh và CV mới được lưu trong PostgreSQL vì filesystem của Render Free mất dữ liệu khi dịch vụ khởi động lại. Gói này có thể ngủ khi không có truy cập. Cấu hình cloud tạm dừng nhận đơn để dùng cho kiểm thử. [Render Free](https://render.com/docs/free), [WebSockets trên Render](https://render.com/docs/websocket)
2. Điền biến sau. Lấy `APP_KEY` mới bằng `docker compose exec -T app php artisan key:generate --show` trên máy nếu bắt đầu với database mới. Lưu giá trị thẳng vào Render.

| Biến Render | Giá trị |
| --- | --- |
| `APP_URL`, `FRONTEND_URL` | Cùng URL HTTPS chính thức của Vercel, ví dụ `https://zentea.vercel.app`. Nếu chưa có, điền tên dự kiến rồi cập nhật sau khi tạo project. |
| `APP_KEY` | Khóa Laravel của môi trường này |
| `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD` | Thông tin trong Aiven |
| `REVERB_ALLOWED_ORIGINS` | Host frontend, ví dụ `zentea.vercel.app`, bỏ `https://`. Nếu dùng thêm domain, phân cách bằng dấu phẩy. |

3. Trong dịch vụ Render, vào **Environment → Secret Files → Add Secret File**. Đặt tên `aiven-ca.pem` và dán nội dung CA tải từ Aiven. Blueprint sử dụng `DB_SSLMODE=verify-full` và đường dẫn `/etc/secrets/aiven-ca.pem`. Nếu lần deploy đầu đã chạy trước khi thêm CA, deploy lại sau khi lưu file. Container chạy migration trước khi khởi động Laravel và Reverb. Với bản sao dữ liệu, khôi phục vào Aiven trước khi kết nối dịch vụ Render. [Biến môi trường và secret files trên Render](https://render.com/docs/configure-environment-variables)
4. Mở `https://<backend>.onrender.com/up` để kiểm tra dịch vụ, rồi kiểm tra `/api/categories` xem backend đã đọc được database chưa. Nếu dùng database trống, mở **Shell** trên Render, chạy các seeder thực đơn theo thứ tự bên dưới rồi tạo admin. Nếu đã khôi phục database từ bản sao, bỏ qua phần seed và giữ dữ liệu đã nhập.

```sh
php artisan db:seed --class=NguyenThaiHocMenuSeeder --force
php artisan db:seed --class=OrganizeNguyenThaiHocMenuSeeder --force
php artisan db:seed --class=CategorizeDrinksSeeder --force
php artisan db:seed --class=PrintedMenuAdditionsSeeder --force
php artisan zentea:create-admin admin@example.com
```

## 4. Triển khai frontend trên Vercel

1. Chọn **Add New → Project**, import cùng repo. Đặt **Root Directory** là `frontend`, **Framework Preset** là Vite. Cấu hình dùng `npm run build`, đầu ra `dist`.
2. Nếu URL Render khác `https://zentea-api.onrender.com`, thay host trong cả ba rewrite ở `frontend/vercel.json` và push lại. Các rewrite giữ cookie đăng nhập trên cùng tên miền storefront. Khi khách truy cập thẳng `/login`, `/menu` hoặc `/orders/123`, Vercel trả về ứng dụng Vite. [Vercel Rewrites](https://vercel.com/docs/routing/rewrites)
3. Trong **Settings → Environment Variables** của Vercel, điền biến môi trường Production dưới đây rồi redeploy. Chỉ `REVERB_APP_KEY` là mã công khai để frontend kết nối. Mọi thông tin database, khóa Google và khóa webhook nằm trên Render.

| Biến Vercel | Giá trị |
| --- | --- |
| `VITE_REVERB_HOST` | Host Render, ví dụ `zentea-api.onrender.com` |
| `VITE_REVERB_PORT` | `443` |
| `VITE_REVERB_SCHEME` | `https` |
| `VITE_REVERB_APP_KEY` | Giá trị `REVERB_APP_KEY` do Render tạo |

4. Cập nhật `APP_URL`, `FRONTEND_URL` và `REVERB_ALLOWED_ORIGINS` trên Render theo domain Vercel thực tế. Kiểm tra trên chính domain sẽ dùng để bán hàng.

## 5. Lấy thông tin Google OAuth

1. Trong **Google Cloud Console**, chọn hoặc tạo project. Vào **Google Auth Platform → Branding**, điền tên ứng dụng ZenTea và email hỗ trợ. Trong **Audience**, chọn **External** cho cửa hàng công khai. Khi còn **Testing**, thêm email của bạn vào **Test users**. Chọn quyền tối thiểu về đăng nhập gồm `openid`, `email` và `profile`.
2. Vào **Clients → Create client → Web application**. Thêm **Authorized redirect URI** đúng từng ký tự, ví dụ:

   ```
   https://zentea.vercel.app/api/auth/google/callback
   ```

   Nếu dùng domain riêng, dùng domain đó. Để thử local trên một OAuth client riêng, có thể đăng ký `http://localhost:5173/api/auth/google/callback`.
3. Lấy **Client ID** và **Client secret**. Trên Render lưu `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` rồi deploy lại. Nút **Tiếp tục với Google** xuất hiện khi đủ cả ba biến. Thử với Gmail thử nghiệm chưa có trong ZenTea. Email đã đăng ký bằng mật khẩu lần đầu vẫn dùng phương thức cũ. Khi sẵn sàng, chuyển Audience sang Production và làm theo các yêu cầu xác minh mà Google hiển thị. [Google OAuth cho web server](https://developers.google.com/identity/protocols/oauth2/web-server), [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect)

## 6. Cấu hình SePay và kiểm tra cập nhật realtime

1. Trong SePay, kết nối tài khoản nhận tiền tại **Tài khoản ngân hàng**. Chọn tài khoản có hỗ trợ webhook tiền vào. Ghi **mã ngân hàng hoặc BIN**, **số tài khoản** và **tên chủ tài khoản**.
2. Vào **Webhooks → Thêm webhook**. Chọn sự kiện **Có tiền vào** và đúng tài khoản nhận. Định dạng **JSON**, phương thức **API Key**, bật gửi lại khi máy chủ trả lỗi. URL webhook dùng domain backend Render:

   ```
   https://zentea-api.onrender.com/api/payments/sepay/webhook
   ```

3. Lưu các biến sau trên Render rồi deploy lại:

| Biến Render | Giá trị |
| --- | --- |
| `SEPAY_BANK` | Mã ngân hàng hoặc BIN SePay hỗ trợ |
| `SEPAY_ACCOUNT` | Số tài khoản nhận tiền, giữ nguyên số 0 đầu nếu có |
| `SEPAY_ACCOUNT_NAME` | Tên chủ tài khoản |
| `SEPAY_WEBHOOK_KEY` | Khóa xác thực API Key của webhook ở bước 2, chỉ lưu phần khóa |

4. Đặt một đơn kiểm thử từ storefront, chọn **Chuyển khoản ngân hàng · VietQR**, giữ trang đơn mở. Dùng Test Mode của SePay với tài khoản và webhook kiểm thử tương ứng hoặc thực hiện giao dịch kiểm tra do cửa hàng kiểm soát. Webhook phải mang mã đơn `ZT...`, đúng số tiền và đúng số tài khoản. Xác nhận trạng thái chuyển thành **Đã thanh toán** mà không cần tải lại trang khi Reverb kết nối. Kiểm tra nhật ký SePay và Render nếu trạng thái chưa đổi. [Webhook SePay](https://docs.sepay.vn/tich-hop-webhooks.html), [VietQR động](https://docs.sepay.vn/tao-qr-code-vietqr-dong.html)

## 7. Kiểm tra trước khi mở bán

- Thử đặt tại quán, COD, giao trong vùng, đăng nhập thường, Google, và chuyển khoản. Bật SMTP riêng nếu dùng khôi phục mật khẩu qua email, xác minh thông tin gửi rồi mới bật `SALES_ORDER_EMAILS`.
- Kiểm tra WebSocket đến `wss://<backend>.onrender.com/app/...` và yêu cầu `/broadcasting/auth` trên frontend. Webhook xác nhận tiền trong database độc lập với kết nối WebSocket, còn màn hình đơn có cơ chế tải lại định kỳ khi mất realtime.
- Kiểm tra ảnh tải lên và CV ứng tuyển sau một lần redeploy. Bật sao lưu Aiven và sao lưu ổ đĩa Render theo quy trình vận hành. Đối chiếu dữ liệu demo, đặc biệt là tài khoản admin, trước khi công khai.
