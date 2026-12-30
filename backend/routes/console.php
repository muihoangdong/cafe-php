<?php

use App\Models\User;
use App\Support\ShopSales;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rules\Password;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Artisan::command('zentea:create-admin {email}', function () {
    $data = ['email' => $this->argument('email'), 'password' => $this->secret('Mật khẩu Admin mới')];
    $validator = Validator::make($data, [
        'email' => ['required', 'email', 'max:255', 'unique:users'],
        'password' => ['required', 'max:72', Password::min(12)->letters()->numbers()],
    ]);
    if ($validator->fails()) {
        $this->error($validator->errors()->first());

        return 1;
    }
    $user = new User(['name' => 'ZenTea Admin'] + $data);
    $user->forceFill(['role' => User::ROLE_ADMIN])->save();
    $this->info('Đã tạo tài khoản Admin.');

    return 0;
})->purpose('Tạo tài khoản Admin mới từ máy chủ');

Artisan::command('zentea:launch-check', function () {
    $content = (array) json_decode(DB::table('shop_content')->value('body') ?? '{}');
    $appUrl = parse_url(config('app.url'));
    $webUrl = parse_url(config('app.frontend_url'));
    $required = [
        'Môi trường production, tắt debug' => app()->isProduction() && ! config('app.debug'),
        'Tên miền HTTPS dùng chung cho ứng dụng và cửa hàng' => ($appUrl['scheme'] ?? '') === 'https'
            && ($webUrl['scheme'] ?? '') === 'https' && ! empty($appUrl['host'])
            && ($appUrl['host'] ?? null) === ($webUrl['host'] ?? null),
        'Khóa ứng dụng' => filled(config('app.key')),
        'SMTP và địa chỉ gửi' => config('mail.default') === 'smtp' && filled(config('mail.mailers.smtp.host'))
            && filter_var(config('mail.from.address'), FILTER_VALIDATE_EMAIL),
        'Gửi thư xác nhận và dùng hàng đợi' => config('sales.order_emails') && config('queue.default') !== 'sync',
        'Tài khoản Admin đang hoạt động' => User::where('role', User::ROLE_ADMIN)->where('is_blocked', false)->exists(),
        'Tài khoản Admin mẫu đã được thay mật khẩu hoặc khóa' => ! User::where('email', 'admin@zentea.local')
            ->where('is_blocked', false)->get()->contains(fn (User $user) => Hash::check('Zentea@123', $user->password)),
    ];
    foreach (['seller' => 'Tên đơn vị bán', 'address' => 'Địa chỉ nhận tại quán', 'phone' => 'Hotline',
        'delivery_policy' => 'Chính sách giao và nhận', 'refund_policy' => 'Chính sách hủy và hoàn tiền',
        'privacy_policy' => 'Thông báo bảo vệ dữ liệu'] as $key => $label) {
        $required[$label] = filled($content[$key] ?? null);
    }
    $this->table(['Hạng mục', 'Cấu hình'], collect($required)->map(fn ($value, $label) => [$label, $value ? 'Đạt' : 'Cần bổ sung'])->values()->all());
    $zones = ShopSales::settings()->delivery_zones;
    $this->line($zones ? 'Vùng giao đã cấu hình '.count($zones) : 'Danh sách vùng trống. Chỉ nhận tại quán.');

    return in_array(false, array_map('boolval', $required), true) ? 1 : 0;
})->purpose('Kiểm tra cấu hình ZenTea trước khi mở bán');
