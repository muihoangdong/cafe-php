<?php

namespace App\Http\Controllers;

use App\Models\Ingredient;
use App\Models\Order;
use App\Models\ProductVariant;
use App\Models\User;
use App\Services\ChatAssistant;
use App\Support\ShopSales;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class SalesController extends Controller
{
    public function settings()
    {
        return ['settings' => ShopSales::settings(), 'deals' => ShopSales::deals()];
    }

    public function configure(Request $r)
    {
        $data = $r->validate(['delivery_zones' => 'sometimes|array|max:100', 'delivery_zones.*' => 'required|string|distinct|max:120', 'opens' => 'required|date_format:H:i', 'closes' => 'required|date_format:H:i', 'fee' => 'required|integer|min:0|max:10000000', 'accepting' => 'required|boolean']);
        if (isset($data['delivery_zones'])) {
            $data['delivery_zones'] = json_encode(array_values($data['delivery_zones']), JSON_THROW_ON_ERROR);
        }
        DB::table('store_settings')->updateOrInsert(['id' => 1], $data);

        return $this->settings();
    }

    public function cod(Request $r)
    {
        $day = $r->validate(['day' => 'required|date_format:Y-m-d'])['day'];
        $start = Carbon::parse($day)->startOfDay();
        $orders = Order::where('payment_method', 'cod')->whereBetween('cod_collected_at', [$start, $start->copy()->endOfDay()]);

        return [
            'total' => (int) (clone $orders)->sum('total'),
            'entries' => $orders->latest('cod_collected_at')->paginate(20, ['id', 'code', 'total', 'fulfillment', 'cod_collected_at']),
        ];
    }

    public function addresses(Request $r)
    {
        return DB::table('addresses')->where('user_id', $r->user()->id)->orderByDesc('is_default')->orderBy('id')->get();
    }

    public function address(Request $r, ?int $id = null)
    {
        $uid = $r->user()->id;

        return DB::transaction(function () use ($uid, $r, $id) {
            User::lockForUpdate()->findOrFail($uid);
            $list = DB::table('addresses')->where('user_id', $uid);
            $old = $id ? (clone $list)->where('id', $id)->first() : null;
            abort_if($id && ! $old, 404);
            if ($r->isMethod('delete')) {
                (clone $list)->where('id', $id)->delete();
                if ($old->is_default && ($next = (clone $list)->min('id'))) {
                    $list->where('id', $next)->update(['is_default' => true]);
                }

                return response()->noContent();
            }
            $data = $r->validate(['label' => 'required|string|max:50', 'recipient' => 'required|string|max:100', 'address' => 'required|string|min:5|max:500', 'phone' => 'required|regex:/^[0-9+ ()-]{9,20}$/', 'is_default' => 'boolean']);
            $data['is_default'] = $r->boolean('is_default') || $old?->is_default || ! $list->exists();
            if ($data['is_default']) {
                (clone $list)->update(['is_default' => false]);
            }
            if ($id) {
                $list->where('id', $id)->update($data);
            } else {
                $id = $list->insertGetId($data + ['user_id' => $uid]);
            }

            return ['id' => $id];
        });
    }

    public function feedback(Request $r)
    {
        return DB::table('customer_feedback')->where('user_id', $r->user()->id)->orderByDesc('updated_at')->paginate(20);
    }

    public function send(Request $r)
    {
        $data = $r->validate(['subject' => 'required|string|max:120', 'message' => 'required|string|max:2000']);

        return ['id' => DB::table('customer_feedback')->insertGetId($data + ['user_id' => $r->user()->id, 'created_at' => now(), 'updated_at' => now()])];
    }

    public function inbox()
    {
        return DB::table('customer_feedback as f')->join('users as u', 'u.id', 'f.user_id')->select('f.*', 'u.name')->orderByRaw('CASE WHEN reply IS NULL THEN 0 ELSE 1 END')->orderByDesc('f.id')->paginate(20);
    }

    public function reply(Request $r, int $id)
    {
        $data = $r->validate(['reply' => 'required|string|max:2000']);
        abort_unless(DB::table('customer_feedback')->where('id', $id)->update($data + ['updated_at' => now()]), 404);

        return response()->noContent();
    }

    public function deals()
    {
        return ShopSales::deals(true);
    }

    public function deal(Request $r, ?int $id = null)
    {
        $data = $r->validate(['name' => 'required|string|max:80', 'first_id' => 'required|integer|exists:product_variants,id', 'second_id' => 'nullable|integer|exists:product_variants,id', 'percent' => 'required|integer|min:1|max:100', 'starts_at' => 'required|date', 'ends_at' => 'required|date|after:starts_at']);
        abort_if($r->integer('first_id') === $r->integer('second_id'), 422, 'Combo cần hai lựa chọn khác nhau.');
        $data['second_id'] = $r->integer('second_id') ?: null;
        foreach (['starts_at', 'ends_at'] as $key) {
            $data[$key] = Carbon::parse($data[$key])->setTimezone(config('app.timezone'))->toDateTimeString();
        }
        if ($id) {
            abort_unless(DB::table('deals')->where('id', $id)->update($data), 404);
        } else {
            $id = DB::table('deals')->insertGetId($data);
        }

        return compact('id');
    }

    public function removeDeal(int $id)
    {
        abort_unless(DB::table('deals')->where('id', $id)->delete(), 404);

        return response()->noContent();
    }

    public function recipes()
    {
        $prices = DB::table('ingredient_import_items as i')->join('ingredient_imports as b', 'b.id', 'i.ingredient_import_id')->orderBy('b.imported_at')->orderBy('i.id')->pluck('unit_price', 'ingredient_id');

        return ['ingredients' => Ingredient::orderBy('name')->get()->map(fn ($i) => ['id' => $i->id, 'name' => $i->name, 'unit' => $i->unit, 'price' => $prices[$i->id] ?? 0]), 'recipes' => DB::table('drink_recipes')->get()->map(function ($row) {
            $row->parts = json_decode($row->parts);

            return $row;
        })];
    }

    public function recipe(Request $r, ProductVariant $variant)
    {
        $data = $r->validate(['parts' => 'required|array|min:1|max:100', 'parts.*.ingredient_id' => 'required|integer|distinct|exists:ingredients,id', 'parts.*.quantity' => 'required|numeric|min:0.000001|max:100000', 'parts.*.price' => 'required|numeric|min:0|max:100000000']);
        $parts = collect($data['parts'])->map(fn ($p) => ['ingredient_id' => (int) $p['ingredient_id'], 'quantity' => (float) $p['quantity'], 'price' => (float) $p['price']]);
        $cost = (int) round($parts->sum(fn ($p) => $p['quantity'] * $p['price']));
        abort_if($cost > 100000000, 422, 'Giá vốn mỗi ly quá lớn.');
        DB::table('drink_recipes')->updateOrInsert(['variant_id' => $variant->id], ['cost' => $cost, 'parts' => $parts->toJson()]);

        return compact('cost');
    }

    public function report(Request $r)
    {
        $r->validate(['month' => 'required|date_format:Y-m']);
        $start = Carbon::parse($r->month.'-01')->startOfDay();
        $end = $start->copy()->endOfMonth();
        $done = Order::where('status', 'completed');
        $prev = (int) (clone $done)->whereBetween('completed_at', [$start->copy()->subMonth(), $start->copy()->subSecond()])->sum('total');
        $orders = (clone $done)->whereBetween('completed_at', [$start, $end])->get(['id', 'total', 'user_id', 'completed_at', 'shipping_fee']);
        $customers = $orders->pluck('user_id')->unique();
        $returning = (clone $done)->where('completed_at', '<', $start)->whereIn('user_id', $customers)->distinct()->count('user_id');
        $hours = $orders->countBy(fn ($o) => Carbon::parse($o->completed_at)->format('H'))->sortDesc();
        $products = DB::table('order_items as i')->join('orders as o', 'o.id', 'i.order_id')->where('o.status', 'completed')->whereBetween('o.completed_at', [$start, $end])->selectRaw('i.product_id, MAX(i.name) as name, SUM(i.quantity) as qty, SUM(i.net_amount) as sales, SUM(i.quantity*i.unit_cost) as cost, SUM(CASE WHEN i.unit_cost IS NULL OR i.net_amount IS NULL THEN i.quantity ELSE 0 END) as missing')->groupBy('i.product_id')->orderByDesc('qty')->get();

        return ['month' => $r->month, 'previous' => $prev, 'revenue' => $orders->sum('total'), 'fees' => $orders->sum('shipping_fee'), 'orders' => $orders->count(), 'new' => $customers->count() - $returning, 'returning' => $returning, 'hours' => $hours, 'products' => $products];
    }

    public function analyze(Request $r, ChatAssistant $ai)
    {
        $stats = $this->report($r);
        $stats['products'] = $stats['products']->take(15)->values();
        $question = $r->validate(['question' => 'required|string|max:400'])['question'];
        $reply = $ai->business($stats, $question);
        $top = $stats['products']->first();
        $summary = 'Tháng '.$stats['month'].' có '.$stats['orders'].' đơn hoàn thành, doanh thu '.number_format($stats['revenue'], 0, ',', '.').' đ. '.($top ? 'Món bán nhiều nhất là '.$top->name.' ('.$top->qty.' ly). Giờ nhiều đơn nhất là '.$stats['hours']->keys()->first().'h. Hãy thử giới thiệu combo với món này vào giờ thấp điểm.' : 'Chưa có dữ liệu bán hàng để phân tích.');

        return ['answer' => $reply ?: $summary, 'ai' => (bool) $reply];
    }
}
