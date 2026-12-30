<?php

namespace App\Http\Controllers;

use App\Events\ShopEvent;
use App\Models\Order;
use App\Models\ProductVariant;
use App\Models\Topping;
use App\Models\User;
use App\Models\Voucher;
use App\Notifications\OrderReceived;
use App\Support\CatalogCache;
use App\Support\DrinkOptions;
use App\Support\Membership;
use App\Support\ShopSales;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class OrderController extends Controller
{
    public function index(Request $r)
    {
        return $r->user()->orders()->with('items')->latest()->paginate(20);
    }

    public function show(Request $r, Order $order)
    {
        abort_unless($order->user_id === $r->user()->id || $r->user()->role === User::ROLE_ADMIN, 403);

        return $order->load('items');
    }

    public function store(Request $r)
    {
        $data = $r->validate(['delivery_zone' => 'nullable|string|max:120', 'expected_total' => 'sometimes|integer|min:0', 'fulfillment' => 'sometimes|in:delivery,pickup', 'scheduled_at' => 'nullable|date', 'points_used' => 'sometimes|integer|min:0|max:100000000', 'idempotency_key' => 'required|uuid', 'recipient' => 'required|string|max:100', 'phone' => 'required|regex:/^[0-9+ ()-]{9,20}$/', 'address' => 'exclude_if:fulfillment,pickup|required|string|min:5|max:500', 'note' => 'nullable|string|max:1000', 'payment_method' => 'required|in:cod,momo,vnpay,zalopay,bank_transfer', 'voucher_code' => 'nullable|string|max:40', 'items' => 'required|array|min:1|max:100', 'items.*.variant_id' => 'required|integer|exists:product_variants,id', 'items.*.quantity' => 'required|integer|min:1|max:99'] + DrinkOptions::rules(), DrinkOptions::messages());
        $data['items'] = array_map([DrinkOptions::class, 'normalize'], $data['items']);
        $data['voucher_code'] = filled($data['voucher_code'] ?? null) ? mb_strtoupper(trim($data['voucher_code'])) : null;
        $hash = hash('sha256', json_encode($data));
        $order = DB::transaction(function () use ($r, $data, $hash) {
            User::whereKey($r->user()->id)->lockForUpdate()->firstOrFail();
            $existing = Order::where('user_id', $r->user()->id)->where('idempotency_key', $data['idempotency_key'])->first();
            if ($existing) {
                abort_unless($existing->request_hash === $hash, 409, 'Mã yêu cầu đã được sử dụng với giỏ hàng khác.');

                return $existing;
            }
            if ($data['payment_method'] === 'bank_transfer') {
                $data['bank_payment'] = ShopSales::bankPayment();
                abort_unless($data['bank_payment'], 422, 'Chuyển khoản ngân hàng chưa khả dụng.');
            } else {
                abort_if($data['payment_method'] !== 'cod' && ! ShopSales::demoPayments(), 422, 'Cửa hàng nhận thanh toán khi giao hoặc tại quán.');
            }
            $fee = ShopSales::delivery($data);
            $ids = collect($data['items'])->pluck('variant_id')->unique()->sort()->values();
            $variants = ProductVariant::with('product')->whereIn('id', $ids)->orderBy('id')->lockForUpdate()->get()->keyBy('id');
            $toppings = Topping::whereIn('id', collect($data['items'])->pluck('topping_ids')->flatten()->unique())->get()->keyBy('id');
            foreach ($variants as $v) {
                abort_unless($v->product->active, 422, 'Sản phẩm '.$v->product->name.' đã ngừng bán.');
            }
            $items = [];
            $subtotal = 0;
            foreach ($data['items'] as $item) {
                $v = $variants[$item['variant_id']];
                abort_if($v->size === 'Phần' && ($item['topping_ids'] || $item['sugar'] !== '100' || $item['ice'] !== '100'), 422, 'Món '.$v->product->name.' bán theo phần và không có tùy chọn đường, đá hoặc topping.');
                $chosen = collect($item['topping_ids'])->map(function ($id) use ($toppings) {
                    $t = $toppings[$id];
                    abort_unless($t->active, 422, 'Topping '.$t->name.' đã hết.');

                    return ['id' => $t->id, 'name' => $t->name, 'price' => $t->price];
                })->values()->all();
                $price = $v->price + array_sum(array_column($chosen, 'price'));
                $items[] = ['product_variant_id' => $v->id, 'product_id' => $v->product_id, 'name' => $v->product->name, 'size' => $v->size, 'price' => $price, 'quantity' => $item['quantity'], 'sugar' => $item['sugar'], 'ice' => $item['ice'], 'toppings' => $chosen];
                $subtotal += $price * $item['quantity'];
            }
            [$promotion,$deal] = ShopSales::best($items, $variants);
            $discount = $promotion;
            if ($data['voucher_code']) {
                $voucher = Voucher::where('code', $data['voucher_code'])->lockForUpdate()->first();
                abort_unless($voucher, 422, 'Mã giảm giá không tồn tại.');
                $problem = $voucher->problem($subtotal - $promotion, $r->user()->id);
                abort_if($problem, 422, $problem);
                $discount += $voucher->discountFor($subtotal - $promotion);
                $voucher->increment('used_count');
            }
            $points = (int) ($data['points_used'] ?? 0);
            if ($points) {
                abort_if($points > Membership::summary($r->user()->id)['balance'] || $points * Membership::VALUE > $subtotal - $discount, 422, 'Số điểm vượt quá số dư hoặc giá trị đơn hàng.');
                $discount += $points * Membership::VALUE;
            }
            $net = $subtotal - $discount;
            if (isset($data['expected_total']) && (int) $data['expected_total'] !== $net + $fee) {
                throw ValidationException::withMessages(['expected_total' => 'Giá, phí hoặc ưu đãi đã thay đổi. Vui lòng kiểm tra lại giỏ hàng.']);
            }
            ShopSales::allocate($items, $variants, $deal, $promotion, $net);
            $order = Order::create(collect($data)->except(['items', 'expected_total'])->all() + ['shipping_fee' => $fee, 'deal_discount' => $promotion, 'deal_name' => $deal?->name, 'timeline' => ['pending' => now()->toISOString()], 'user_id' => $r->user()->id, 'code' => 'ZT'.strtoupper(Str::random(10)), 'request_hash' => $hash, 'subtotal' => $subtotal, 'discount' => $discount, 'total' => $net + $fee]);
            if ($order->total === 0) {
                $order->update(['payment_status' => 'paid']);
            }
            $order->items()->createMany($items);
            $order->refresh()->load('items');
            $r->user()->forceFill(['cart' => '[]'])->save();
            $this->notifyOrder($order);
            if (config('sales.order_emails')) {
                $r->user()->notify(new OrderReceived($order->id, $order->code, $order->total, $order->fulfillment === 'pickup'));
            }
            event(new ShopEvent('NewOrderPlaced', ['order' => $order], ['admin.orders', 'user.'.$order->user_id]));

            return $order;
        });

        return response()->json($order->load('items'), 201);
    }

    private function notifyOrder(Order $order, ?string $stage = null): void
    {
        $label = ['pending' => 'Đã nhận đơn', 'preparing' => 'Đang pha chế', 'ready' => 'Đã pha xong', 'delivering' => 'Đang giao', 'completed' => 'Đã hoàn thành', 'cancelled' => 'Đã hủy', 'paid' => 'Đã thanh toán', 'failed' => 'Thanh toán thất bại'][$stage ?? $order->status];
        if ($order->points_earned) {
            $label .= ' · +'.$order->points_earned.' điểm';
        }
        if ($order->status === 'cancelled' && $order->points_used) {
            $label .= ' · Hoàn '.$order->points_used.' điểm';
        }
        DB::table('shop_notices')->insert(['user_id' => $order->user_id, 'order_id' => $order->id, 'message' => '#'.$order->code.' · '.$label, 'created_at' => now()]);
        event(new ShopEvent('KitchenUpdated', ['fresh' => ($stage === 'paid' || (! $stage && $order->status === 'pending' && ($order->payment_method === 'cod' || $order->payment_status === 'paid')))], ['kitchen']));
    }

    public function ready(Order $order)
    {
        return DB::transaction(function () use ($order) {
            $order = Order::lockForUpdate()->findOrFail($order->id);
            abort_unless($order->status === 'preparing', 422, 'Đơn không ở bước pha chế.');
            if (! $order->ready_at) {
                $order->update(['ready_at' => now(), 'timeline' => array_merge($order->timeline ?? ['pending' => $order->created_at->toISOString()], ['ready' => now()->toISOString()])]);
                $this->notifyOrder($order, 'ready');
                event(new ShopEvent('OrderStatusUpdated', ['order' => $order->load('items')], ['admin.orders', 'user.'.$order->user_id]));
            }

            return ['id' => $order->id];
        });
    }

    public function cancel(Request $r, Order $order)
    {
        abort_unless($order->user_id === $r->user()->id, 403);

        return DB::transaction(function () use ($r, $order) {
            $locked = Order::lockForUpdate()->findOrFail($order->id);
            abort_unless($locked->status === 'pending', 422, 'Chỉ được hủy khi đơn chưa pha chế.');
            $r->merge(['status' => 'cancelled']);

            return $this->status($r, $locked);
        });
    }

    public function status(Request $r, Order $order)
    {
        $data = $r->validate(['cod_collected' => 'sometimes|boolean', 'status' => 'required|in:pending,preparing,delivering,completed,cancelled']);
        $updated = DB::transaction(function () use ($order, $data) {
            $order = Order::whereKey($order->id)->lockForUpdate()->firstOrFail();
            if ($order->status === $data['status']) {
                return $order;
            }
            $allowed = ['pending' => ['preparing', 'cancelled'], 'preparing' => ['delivering', 'cancelled'], 'delivering' => ['completed', 'cancelled'], 'completed' => [], 'cancelled' => []];
            if ($order->fulfillment === 'pickup') {
                $allowed['preparing'] = ['completed', 'cancelled'];
            }
            abort_unless(in_array($data['status'], $allowed[$order->status]), 422, 'Chuyển trạng thái không hợp lệ.');
            abort_if($data['status'] === 'preparing' && $order->payment_method !== 'cod' && $order->payment_status !== 'paid', 422, 'Đơn hàng chưa thanh toán.');
            if ($data['status'] === 'cancelled') {
                abort_if($order->payment_method === 'bank_transfer' && $order->payment_status === 'paid' && $order->total > 0, 422, 'Đơn đã nhận tiền chuyển khoản. Vui lòng liên hệ cửa hàng để xử lý hoàn tiền.');
                if ($order->payment_status === 'paid') {
                    $order->payment_status = 'refunded';
                }
                if ($order->voucher_code) {
                    Voucher::where('code', $order->voucher_code)->where('used_count', '>', 0)->decrement('used_count');
                }
                // Trả lượt dùng mã giảm giá bằng query builder không phát sự kiện model, mà chatbot đọc danh sách mã từ cache: làm mới ở đây.
                CatalogCache::flush();
            }
            $order->status = $data['status'];
            $order->timeline = array_merge($order->timeline ?? ['pending' => $order->created_at->toISOString()], [$order->status => now()->toISOString()]);
            if ($order->status === 'completed') {
                if ($order->payment_method === 'cod' && $order->total > 0) {
                    abort_if(! ShopSales::demoPayments() && empty($data['cod_collected']), 422, 'Xác nhận đã thu tiền trước khi hoàn tất đơn COD.');
                    if (! empty($data['cod_collected'])) {
                        $order->cod_collected_at = now();
                    }
                }
                $order->completed_at = now();
                $order->points_earned = intdiv($order->total - $order->shipping_fee, 10000);
                $order->payment_status = 'paid';
            }
            $order->save();
            $this->notifyOrder($order);
            $order->load('items');
            event(new ShopEvent('OrderStatusUpdated', ['order' => $order], ['admin.orders', 'user.'.$order->user_id]));
            if (in_array($order->status, ['completed', 'cancelled'])) {
                event(new ShopEvent('StatisticsUpdated', [], ['admin.stats']));
            }

            return $order;
        });

        return $updated;
    }

    public function sepay(Request $request)
    {
        $key = (string) config('services.sepay.webhook_key');
        abort_unless(filled($key) && hash_equals('Apikey '.$key, (string) $request->header('Authorization')), 403);
        $data = $request->validate([
            'id' => 'required|integer|min:1',
            'transferType' => 'required|in:in,out',
            'transferAmount' => 'required|integer|min:1',
            'accountNumber' => 'required|string|regex:/^\d{4,30}$/D',
            'content' => 'nullable|string|max:2000',
            'code' => 'nullable|string|max:100',
        ]);
        if ($data['transferType'] === 'in') {
            $reference = ($data['code'] ?? '').' '.($data['content'] ?? '');
            preg_match_all('/(?<![A-Z0-9])ZT[A-Z0-9]{10}(?![A-Z0-9])/i', $reference, $matches);
            $codes = array_unique(array_map('strtoupper', $matches[0]));
            if (count($codes) === 1) {
                DB::transaction(function () use ($codes, $data) {
                    $order = Order::where('code', reset($codes))->where('payment_method', 'bank_transfer')->lockForUpdate()->first();
                    if (! $order || ($order->bank_payment['account'] ?? null) !== $data['accountNumber']) {
                        return;
                    }
                    $amount = (int) $data['transferAmount'];
                    $result = match (true) {
                        $order->status !== 'pending' || $order->payment_status !== 'unpaid' => 'not_payable',
                        $order->total !== $amount => 'amount_mismatch',
                        default => 'paid',
                    };
                    if (! DB::table('bank_receipts')->insertOrIgnore([
                        'id' => $data['id'], 'order_id' => $order->id, 'amount' => $amount,
                        'result' => $result, 'created_at' => now(),
                    ])) {
                        return;
                    }
                    if ($result !== 'paid') {
                        Log::warning('Bank transfer requires reconciliation', ['order_id' => $order->id, 'receipt_id' => $data['id'], 'result' => $result]);

                        return;
                    }
                    $order->update(['payment_status' => 'paid']);
                    $this->notifyOrder($order, 'paid');
                    event(new ShopEvent('OrderStatusUpdated', ['order' => $order->load('items')], ['admin.orders', 'user.'.$order->user_id]));
                });
            } else {
                Log::warning('Bank transfer has no unique order code', ['receipt_id' => $data['id']]);
            }
        }

        return response()->json(['success' => true], 201);
    }

    public function pay(Request $r, Order $order)
    {
        abort_unless(ShopSales::demoPayments(), 404);
        abort_unless($order->user_id === $r->user()->id, 403);
        $data = $r->validate(['result' => 'required|in:success,failed']);

        return DB::transaction(function () use ($order, $data) {
            $order = Order::whereKey($order->id)->lockForUpdate()->firstOrFail();
            abort_unless($order->status === 'pending' && in_array($order->payment_method, ['momo', 'vnpay', 'zalopay'], true), 422, 'Đơn không hỗ trợ thanh toán mô phỏng.');
            if ($order->payment_status === 'paid') {
                return $order;
            }
            $order->update(['payment_status' => $data['result'] === 'success' ? 'paid' : 'failed']);
            $this->notifyOrder($order, $order->payment_status);
            event(new ShopEvent('OrderStatusUpdated', ['order' => $order->load('items')], ['admin.orders', 'user.'.$order->user_id]));

            return $order;
        });
    }
}
