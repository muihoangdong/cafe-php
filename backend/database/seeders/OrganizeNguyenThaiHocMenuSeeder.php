<?php

namespace Database\Seeders;

use App\Models\Category;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Support\CatalogCache;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use RuntimeException;

class OrganizeNguyenThaiHocMenuSeeder extends Seeder
{
    public const CATEGORY_NAMES = [
        'Món Nước (Size L)' => 'Đồ uống size L',
        'Món Nước (Size M)' => 'Đồ uống size M',
        'Trùm Deal' => 'Combo',
        'Hot New' => 'Bánh mới',
        'Topping Riêng' => 'Topping bán riêng',
        'Bakery' => 'Bánh và món ăn nhẹ',
    ];

    private const DEMO = [
        'Trà trái cây' => ['Trà đào cam sả', 'Trà vải hoa hồng'],
        'Trà sữa' => ['Trà sữa ô long', 'Hồng trà sữa'],
        'Matcha' => ['Matcha latte', 'Matcha dâu tươi'],
        'Cà phê' => ['Cà phê sữa đá', 'Cold brew cam vàng'],
    ];

    public function run(): void
    {
        $source = json_decode(file_get_contents(__DIR__.'/menus/zentea-nguyen-thai-hoc.json'), true, 512, JSON_THROW_ON_ERROR);
        $counts = DB::transaction(function () use ($source) {
            $archive = Category::firstOrCreate(['name' => 'Lưu trữ thực đơn cũ']);
            DB::table('categories')->where('id', $archive->id)->update(['archived' => true]);
            $retired = $this->retireDemo($archive);
            $pairs = [];

            foreach ($source['groups'] as $group) {
                $label = self::CATEGORY_NAMES[$group['name']];
                $categoryNames = $group['name'] === 'Topping Riêng' ? [$group['name'], $label, 'Topping'] : [$group['name'], $label];
                $category = Category::whereIn('name', $categoryNames)->first();
                if ($category && $category->name !== $label && $category->name !== 'Topping') {
                    $category->update(['name' => $label]);
                }
                foreach ($group['items'] as [$name]) {
                    $variant = ProductVariant::where('source_name', $name)->first();
                    if (! $variant) {
                        $product = Product::where('category_id', $category?->id)->where('name', $name)->firstOrFail();
                        $variant = $product->variants()->where('size', $group['size'])->firstOrFail();
                        preg_match('/\bsize [ML] \((\d+)ml\)$/iu', $name, $match);
                        $variant->forceFill([
                            'source_name' => $name,
                            'category_id' => $category->id,
                            'image' => $product->image,
                            'description' => $product->description,
                            'volume_ml' => isset($match[1]) ? (int) $match[1] : null,
                        ])->saveQuietly();
                    }
                    if (! in_array($variant->size, ['M', 'L'], true)) {
                        continue;
                    }
                    $base = preg_replace('/\s+size [ML] \(\d+ml\)$/iu', '', $name);
                    $key = Str::lower(Str::squish($base));
                    if ($key === Str::lower('Sữa Tươi - Đường Đen - Trân Châu Tươi Hoàng Kim')) {
                        $key = Str::lower('Sữa Tươi - Đường Đen - Trân Châu Hoàng Kim');
                    }
                    if ($key === Str::lower('Trà Xanh Đá Viên')) {
                        $key = Str::lower('Trà Xanh Latte');
                    }

                    if (isset($pairs[$key][$variant->size])) {
                        throw new RuntimeException('Trùng món cùng size: '.$name);
                    }
                    $pairs[$key][$variant->size] = [$variant, $base];
                }
            }

            $merged = 0;
            foreach ($pairs as $sizes) {
                if (! isset($sizes['M'], $sizes['L'])) {
                    continue;
                }
                [$medium, $name] = $sizes['M'];
                [$large] = $sizes['L'];
                if ($medium->product_id === $large->product_id) {
                    continue;
                }

                $canonical = $medium->product()->lockForUpdate()->firstOrFail();
                $duplicate = $large->product()->lockForUpdate()->firstOrFail();
                if ($canonical->variants()->where('size', 'L')->exists() || $duplicate->variants()->count() !== 1) {
                    throw new RuntimeException('Cần kiểm tra lại biến thể của '.$name);
                }
                // Giữ ID của biến thể để giỏ, báo cáo, combo và đơn đã tạo tiếp tục tham chiếu đúng.
                $large->forceFill(['product_id' => $canonical->id])->saveQuietly();
                $canonical->forceFill(['name' => $name])->saveQuietly();
                $duplicate->forceFill(['category_id' => $archive->id, 'active' => false, 'merged_into_id' => $canonical->id])->saveQuietly();
                $merged++;
            }

            CatalogCache::flush();

            return [$merged, $retired];
        });

        $this->command?->info("Đã gộp {$counts[0]} cặp M/L. Đã lưu trữ {$counts[1]} món mẫu.");
    }

    private function retireDemo(Category $archive): int
    {
        $count = 0;
        foreach (self::DEMO as $categoryName => $products) {
            $category = Category::where('name', $categoryName)->first();
            if (! $category) {
                continue;
            }
            $count += Product::where('category_id', $category->id)->whereIn('name', $products)
                ->update(['active' => false, 'category_id' => $archive->id]);

            if (! $category->products()->exists()) {
                $category->delete();
            }
        }

        return $count;
    }
}
