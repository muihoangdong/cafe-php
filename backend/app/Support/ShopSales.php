<?php

namespace App\Support;

use App\Models\ProductVariant;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class ShopSales
{
    public static function settings()
    {
        $settings = DB::table('store_settings')->first() ?? (object) ['opens' => '00:00', 'closes' => '00:00', 'accepting' => true, 'fee' => 0];
        $settings->delivery_zones = json_decode($settings->delivery_zones ?? '[]', true);
        $settings->restrict_delivery = app()->isProduction() || config('sales.restrict_delivery');
        $settings->demo_payments = self::demoPayments();
        $settings->bank_transfer = self::bankPayment() !== null;
        $settings->accepting = $settings->accepting && config('sales.checkout_enabled', true);

        return $settings;
    }

    public static function demoPayments(): bool
    {
        return ! app()->isProduction() && config('sales.demo_payments');
    }

    public static function bankPayment(): ?array
    {
        $details = [
            'bank' => (string) config('services.sepay.bank'),
            'account' => (string) config('services.sepay.account'),
            'name' => (string) config('services.sepay.name'),
        ];

        return filled(config('services.sepay.webhook_key')) &&
            filled($details['bank']) && filled($details['name']) &&
            preg_match('/^\d{4,30}$/D', $details['account'])
            ? $details : null;
    }

    public static function delivery(array &$data): int
    {
        $s = self::settings();
        abort_unless($s->accepting, 422, 'Cửa hàng đang tạm ngừng nhận đơn.');
        $time = now();
        if (! empty($data['scheduled_at'])) {
            $time = Carbon::parse($data['scheduled_at'])->setTimezone(config('app.timezone'));
            abort_if($time->lt(now()->addMinutes(15)) || $time->gt(now()->addDays(7)), 422, 'Hãy đặt trước từ 15 phút đến 7 ngày.');
            $data['scheduled_at'] = $time->toDateTimeString();
        }
        $h = $time->format('H:i');
        $open = $s->opens < $s->closes ? ($h >= $s->opens && $h < $s->closes) : ($h >= $s->opens || $h < $s->closes);
        abort_unless($open, 422, 'Vui lòng chọn giờ trong khoảng '.$s->opens.' – '.$s->closes.'.');
        if (($data['fulfillment'] ?? 'delivery') === 'pickup') {
            $body = json_decode(DB::table('shop_content')->value('body') ?? '{}');
            abort_if(app()->isProduction() && blank($body->address ?? null), 422, 'Cửa hàng chưa cấu hình địa chỉ nhận tại quán.');
            $data['delivery_zone'] = null;
            $data['address'] = 'Nhận tại quán · '.($body->address ?? 'TP. Hồ Chí Minh');

            return 0;
        }

        $zone = $data['delivery_zone'] ?? null;
        abort_if(($s->restrict_delivery || $zone !== null) && ! in_array($zone, $s->delivery_zones, true), 422, 'Vui lòng chọn một khu vực cửa hàng hỗ trợ giao hàng.');

        return (int) $s->fee;
    }

    public static function deals(bool $admin = false)
    {
        $active = ProductVariant::whereHas('product', fn ($q) => $q->where('active', true))->select('id');

        return DB::table('deals')->when(! $admin, fn ($q) => $q->where('starts_at', '<=', now())->where('ends_at', '>', now())->whereIn('first_id', $active)->where(fn ($q) => $q->whereNull('second_id')->orWhereIn('second_id', $active)))->orderByDesc('id')->get()->map(function ($d) {
            foreach (['starts_at', 'ends_at'] as $key) {
                $d->$key = Carbon::parse($d->$key)->toISOString();
            }

            return $d;
        });
    }

    public static function best($items, $variants)
    {
        $counts = collect($items)->groupBy('product_variant_id')->map->sum('quantity');
        $amount = 0;
        $best = null;
        foreach (self::deals() as $d) {
            $a = $d->first_id;
            $b = $d->second_id;
            $n = $counts[$a] ?? 0;
            if ($b) {
                $n = min($n, $counts[$b] ?? 0);
            }
            if (! $n) {
                continue;
            }
            $discount = (int) floor(($variants[$a]->price + ($b ? $variants[$b]->price : 0)) * $n * $d->percent / 100);
            if ($discount > $amount) {
                $best = $d;
                $amount = $discount;
            }
        }

        return [$amount, $best];
    }

    // Chia giảm giá theo đúng món, sau đó phân bổ voucher và điểm trên giá trị còn lại.
    public static function allocate(array &$items, $variants, $deal, $promotion, $net)
    {
        $costs = DB::table('drink_recipes')->whereIn('variant_id', $variants->keys())->pluck('cost', 'variant_id');
        $qty = collect($items)->groupBy('product_variant_id')->map->sum('quantity');
        $remain = [];
        if ($deal) {
            $a = $deal->first_id;
            $b = $deal->second_id;
            $n = $b ? min($qty[$a], $qty[$b]) : $qty[$a];
            $remain[$a] = $n;
            if ($b) {
                $remain[$b] = $n;
            }
        }
        $base = 0;
        $rolling = 0;
        $taken = 0;
        foreach ($items as &$item) {
            $id = $item['product_variant_id'];
            $count = min($remain[$id] ?? 0, $item['quantity']);
            $remain[$id] = ($remain[$id] ?? 0) - $count;
            $rolling += $count * $variants[$id]->price * ($deal->percent ?? 0);
            $discount = min($promotion, (int) floor($rolling / 100));
            $item['unit_cost'] = $costs[$id] ?? null;
            $item['net_amount'] = $item['price'] * $item['quantity'] - ($discount - $taken);
            $base += $item['net_amount'];
            $taken = $discount;
        }
        unset($item);
        $sum = 0;
        $previous = 0;
        foreach ($items as &$item) {
            $sum += $item['net_amount'];
            $target = $base ? (int) round($net * ($sum / $base)) : 0;
            $item['net_amount'] = $target - $previous;
            $previous = $target;
        }
    }
}
