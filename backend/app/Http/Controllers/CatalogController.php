<?php

namespace App\Http\Controllers;

use App\Events\ShopEvent;
use App\Models\Category;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\Review;
use App\Models\Topping;
use App\Models\Voucher;
use App\Services\ChatAssistant;
use App\Support\CatalogCache;
use Illuminate\Http\Request;

class CatalogController extends Controller
{
    public function discovery()
    {
        return CatalogCache::remember('discovery:v2', function () {
            $popular = OrderItem::whereHas('order', fn ($q) => $q->where('status', 'completed'))
                ->select('product_id')->groupBy('product_id')->orderByRaw('SUM(quantity) desc')
                ->orderBy('product_id')->limit(3)->pluck('product_id');

            return Product::with(['category', 'variants'])
                ->where('active', true)
                ->withCount(['reviews' => fn ($q) => $q->where('status', 'approved')])
                ->withAvg(['reviews' => fn ($q) => $q->where('status', 'approved')], 'rating')
                ->latest('id')->get()->each(function (Product $product) use ($popular) {
                    $product->best_seller = $popular->contains($product->id);
                })->toArray();
        }, 300);
    }

    public function recommendations(Request $request, ChatAssistant $assistant)
    {
        return collect($assistant->profile($request->user())['favorites'] ?? [])->pluck('id');
    }

    public function offers(Request $request)
    {
        $user = $request->user('sanctum');

        return Voucher::where('active', true)
            ->when($user, fn ($q) => $q->whereNotIn('code', $user->orders()
                ->where('status', '!=', 'cancelled')->whereNotNull('voucher_code')->select('voucher_code')))
            ->get()->filter(fn ($voucher) => ! $voucher->problem(PHP_INT_MAX))
            ->map->only(['code', 'description', 'min_order', 'max_discount', 'type', 'value', 'expires_at'])
            ->values();
    }

    public function categories()
    {
        $order = [
            'Milk Tea' => 0,
            'Healthy Drink' => 1,
            'Coffee' => 2,
            'Special Drink' => 3,
            'Topping' => 4,
            'Bánh mới' => 6,
            'Bánh và món ăn nhẹ' => 7,
            'Combo' => 8,
        ];

        return CatalogCache::remember('categories:v2', fn () => Category::where('archived', false)
            ->orderBy('id')->get()
            ->sortBy(fn (Category $category) => $order[$category->name] ?? 5)
            ->values()
            ->each(fn (Category $category) => $category->products_count = Product::where('active', true)->inCatalogCategory($category->id)->count())
            ->toArray());
    }

    public function products(Request $r)
    {
        $filters = ['search' => trim((string) $r->search), 'category' => (int) $r->category, 'featured' => $r->boolean('featured'), 'min_price' => $r->filled('min_price') ? (int) $r->min_price : null, 'max_price' => $r->filled('max_price') ? (int) $r->max_price : null, 'page' => max(1, (int) $r->page)];
        $query = fn () => Product::with(['category', 'variants'])->where('active', true)
            ->when($filters['search'], fn ($q, $v) => $q->whereRaw('LOWER(name) LIKE ?', ['%'.mb_strtolower($v).'%']))
            ->when($filters['category'], fn ($q, $v) => $q->inCatalogCategory($v))
            ->when($filters['featured'], fn ($q) => $q->where('featured', true))
            ->when($filters['min_price'] !== null || $filters['max_price'] !== null, fn ($q) => $q->whereHas('variants', fn ($v) => $v
                ->when($filters['category'], fn ($v, $category) => $v->where(fn ($v) => $v->where('category_id', $category)
                    ->orWhere(fn ($v) => $v->whereNull('category_id')->where('products.category_id', $category))))
                ->when($filters['min_price'] !== null, fn ($v) => $v->where('price', '>=', $filters['min_price']))
                ->when($filters['max_price'] !== null, fn ($v) => $v->where('price', '<=', $filters['max_price']))))
            ->orderByDesc('id')->paginate(12, ['*'], 'page', $filters['page'])->toArray();
        // Từ khóa tìm kiếm rất đa dạng, cache lại chỉ làm đầy Redis nên truy vấn trực tiếp.
        if ($filters['search'] !== '') {
            return $query();
        }

        return CatalogCache::remember('products:'.md5(json_encode($filters)), $query);
    }

    public function product(int $product)
    {
        $data = CatalogCache::remember('product:'.$product, function () use ($product) {
            $requested = Product::find($product);
            $current = Product::where('active', true)->with(['category', 'variants'])->find($requested?->merged_into_id ?? $product);
            if (! $current) {
                return null;
            }
            $ids = $current->mergedSources()->pluck('id')->push($current->id);
            $current->setRelation('reviews', Review::whereIn('product_id', $ids)->where('status', 'approved')->with('user:id,name')->latest()->get());

            return $current->toArray();
        });
        abort_unless($data, 404);

        return $data;
    }

    public function review(Request $r, Product $product)
    {
        $data = $r->validate(['image' => 'nullable|image|mimes:jpg,jpeg,png,webp|max:4096', 'rating' => 'required|integer|min:1|max:5', 'comment' => 'required|string|min:3|max:2000']);
        $productIds = $product->mergedSources()->pluck('id')->push($product->id);
        abort_unless(Order::where('user_id', $r->user()->id)->where('status', 'completed')->whereHas('items', fn ($q) => $q->whereIn('product_id', $productIds))->exists(), 403, 'Bạn cần hoàn tất đơn mua sản phẩm này để đánh giá.');
        abort_if(Review::where('user_id', $r->user()->id)->whereIn('product_id', $productIds)->exists(), 422, 'Bạn đã đánh giá sản phẩm này.');
        if ($r->hasFile('image')) {
            $data['image'] = '/storage/'.\App\Support\Uploads::store($r->file('image'), 'reviews', 'public');
        }
        $review = Review::create($data + ['user_id' => $r->user()->id, 'product_id' => $product->id]);
        event(new ShopEvent('NewReviewSubmitted', ['id' => $review->id], ['admin.reviews']));

        return response()->json($review, 201);
    }

    public function toppings()
    {
        return CatalogCache::remember('toppings', fn () => Topping::where('active', true)->orderBy('price')->orderBy('id')->get(['id', 'name', 'price'])->toArray());
    }

    /** Kiểm tra mã giảm giá với tạm tính do server tính lại từ giỏ. */
    public function voucher(Request $r)
    {
        $data = $r->validate(['code' => 'required|string|max:40', 'subtotal' => 'required|integer|min:0|max:1000000000']);
        $voucher = Voucher::where('code', mb_strtoupper(trim($data['code'])))->first();
        abort_unless($voucher, 422, 'Mã giảm giá không tồn tại.');
        $problem = $voucher->problem($data['subtotal'], $r->user()->id);
        abort_if($problem, 422, $problem);

        return ['code' => $voucher->code, 'description' => $voucher->description, 'discount' => $voucher->discountFor($data['subtotal'])];
    }
}
