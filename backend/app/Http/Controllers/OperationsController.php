<?php

namespace App\Http\Controllers;

use App\Models\IngredientImport;
use App\Models\Order;
use App\Support\Membership;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class OperationsController extends Controller
{
    public function audit(Request $r)
    {
        $r->validate(['date' => 'nullable|date_format:Y-m-d', 'actor' => 'nullable|string|max:100', 'action' => 'nullable|string|max:100']);

        return DB::table('staff_log')->when($r->date, fn ($q, $v) => $q->whereDate('created_at', $v))->when($r->actor, fn ($q, $v) => $q->where('actor', 'like', '%'.$v.'%'))->when($r->action, fn ($q, $v) => $q->where('action', $v))->orderByDesc('id')->paginate(25);
    }

    public function finance(Request $r)
    {
        $r->validate(['month' => 'required|date_format:Y-m']);
        $start = Carbon::parse($r->month.'-01')->startOfDay();
        $end = $start->copy()->endOfMonth();
        $revenue = (int) Order::where('status', 'completed')->whereBetween('completed_at', [$start, $end])->sum('total');
        $imports = (int) IngredientImport::whereBetween('imported_at', [$start, $end])->sum('total');
        $q = DB::table('expenses')->whereBetween('spent_on', [$start->toDateString(), $end->toDateString()]);
        $byCategory = (clone $q)->selectRaw('category, sum(amount) as amount')->groupBy('category')->get();
        $cost = (int) $byCategory->sum('amount');
        $profit = $revenue - $cost;
        $entries = $q->orderByDesc('spent_on')->orderByDesc('id')->paginate(25);

        return compact('revenue', 'imports', 'byCategory', 'cost', 'profit', 'entries');
    }

    public function expense(Request $r, ?int $id = null)
    {
        $data = $r->validate(['spent_on' => 'required|date_format:Y-m-d', 'amount' => 'required|integer|min:1|max:999999999999', 'category' => 'required|string|max:60', 'note' => 'nullable|string|max:200']);
        $data['author'] = $r->user()->name;
        if ($id) {
            abort_unless(DB::table('expenses')->where('id', $id)->exists(), 404);
            DB::table('expenses')->where('id', $id)->update($data);
        } else {
            $id = DB::table('expenses')->insertGetId($data);
        }

        return ['id' => $id];
    }

    public function removeExpense(int $id)
    {
        abort_unless(DB::table('expenses')->where('id', $id)->delete(), 404);

        return response()->noContent();
    }

    public function content()
    {
        return response()->json(json_decode(DB::table('shop_content')->where('id', 1)->value('body') ?? '{}'));
    }

    public function publish(Request $r)
    {
        $data = $r->validate(['title' => 'nullable|string|max:36', 'caption' => 'nullable|string|max:100', 'image' => ['nullable', 'string', 'max:255', 'regex:~^/storage/images/[a-zA-Z0-9_-]+\.(jpg|jpeg|webp|png)$~i'], 'product_id' => 'nullable|integer|exists:products,id', 'address' => 'nullable|string|max:160', 'latitude' => 'nullable|required_with:longitude|numeric|between:-85,85', 'longitude' => 'nullable|required_with:latitude|numeric|between:-180,180', 'phone' => 'nullable|string|max:30', 'hours' => 'nullable|string|max:80', 'email' => 'nullable|email|max:160', 'intro' => 'nullable|string|max:250', 'seller' => 'nullable|string|max:200', 'tax_id' => 'nullable|string|max:32', 'delivery_policy' => 'nullable|string|max:6000', 'refund_policy' => 'nullable|string|max:6000', 'privacy_policy' => 'nullable|string|max:6000', 'events_intro' => 'nullable|string|max:1000']);
        $data['product_id'] = $r->integer('product_id') ?: null;
        DB::table('shop_content')->updateOrInsert(['id' => 1], ['body' => json_encode(array_replace((array) $this->content()->getData(), $data), JSON_THROW_ON_ERROR)]);

        return $this->content();
    }

    public function membership(Request $r)
    {
        $id = $r->user()->id;

        return Membership::summary($id) + ['history' => Order::where('user_id', $id)->where(fn ($q) => $q->where('points_earned', '>', 0)->orWhere('points_used', '>', 0))->latest('id')->paginate(20, ['id', 'code', 'points_earned', 'points_used', 'status', 'created_at'])];
    }

    public function notices(Request $r)
    {
        $q = DB::table('shop_notices')->where('user_id', $r->user()->id);

        return ['unread' => (clone $q)->whereNull('read_at')->count(), 'entries' => $q->orderByDesc('id')->paginate(20)];
    }

    public function read(Request $r, ?int $id = null)
    {
        DB::table('shop_notices')->where('user_id', $r->user()->id)->whereNull('read_at')->when($id !== null, fn ($q) => $q->where('id', $id))->update(['read_at' => now()]);

        return response()->noContent();
    }

    public function kitchen()
    {
        return Order::with('items:id,order_id,name,size,quantity,sugar,ice,toppings')->whereIn('status', ['pending', 'preparing'])->where(fn ($q) => $q->where('payment_method', 'cod')->orWhere('payment_status', 'paid'))->oldest('id')->get(['id', 'code', 'status', 'created_at', 'ready_at', 'scheduled_at', 'fulfillment', 'note', 'total', 'payment_method']);
    }
}
