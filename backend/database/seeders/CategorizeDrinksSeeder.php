<?php

namespace Database\Seeders;

use App\Models\Category;
use App\Models\Product;
use App\Support\CatalogCache;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class CategorizeDrinksSeeder extends Seeder
{
    public function run(): void
    {
        DB::transaction(function () {
            $toppings = Category::where('name', 'Topping bán riêng')->first();
            if ($toppings && ! Category::where('name', 'Topping')->exists()) {
                $toppings->update(['name' => 'Topping']);
            }
            $oldCategories = Category::whereIn('name', [
                'Đồ uống size M', 'Đồ uống size L', 'Đá xay', 'Cà phê', 'Trà sữa',
                'Trà xanh', 'Sô cô la', 'Sữa tươi và latte', 'Hồng trà', 'Trà trái cây và nước giải khát',
            ])->pluck('id');

            $categories = [];
            $products = Product::whereIn('category_id', $oldCategories)
                ->whereHas('variants', fn ($variants) => $variants->whereNotNull('source_name'))
                ->get();

            foreach ($products as $product) {
                $name = Str::lower($product->name);
                $label = match (true) {
                    Str::contains($name, ['cà phê', 'americano', 'bạc xỉu']) => 'Coffee',
                    Str::startsWith($name, ['trà sữa zen', 'trà sữa ô long']) => 'Milk Tea',
                    Str::startsWith($name, ['sữa tươi', 'rau má', 'trà xanh', 'hồng trà', 'choco']) => 'Special Drink',
                    default => 'Healthy Drink',
                };
                $category = $categories[$label] ??= Category::firstOrCreate(['name' => $label]);
                $product->forceFill(['category_id' => $category->id])->saveQuietly();
                $product->variants()->whereIn('category_id', $oldCategories)
                    ->update(['category_id' => $category->id]);
            }

            Category::whereIn('id', $oldCategories)->whereDoesntHave('products')->delete();
        });

        CatalogCache::flush();
    }
}
