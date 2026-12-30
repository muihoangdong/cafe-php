<?php

namespace Database\Seeders;

use App\Models\Category;
use App\Models\Product;
use App\Models\ProductVariant;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class NguyenThaiHocMenuSeeder extends Seeder
{
    public function run(): void
    {
        $path = __DIR__.'/menus/zentea-nguyen-thai-hoc.json';
        $source = json_decode(file_get_contents($path), true, 512, JSON_THROW_ON_ERROR);
        $media = NguyenThaiHocMenuMediaSeeder::media();
        $counts = DB::transaction(function () use ($source, $media) {
            $key = fn (string $value) => Str::lower(Str::squish($value));
            $products = Product::all(['id', 'name'])->keyBy(fn (Product $product) => $key($product->name));
            $categories = Category::all()->keyBy(fn (Category $category) => $key($category->name));
            $imported = ProductVariant::whereNotNull('source_name')->pluck('source_name')->mapWithKeys(fn ($name) => [$key($name) => true]);
            $created = 0;
            $skipped = 0;
            foreach ($source['groups'] as $group) {
                $name = $key($group['name']);
                $renamed = $categories->get($key(OrganizeNguyenThaiHocMenuSeeder::CATEGORY_NAMES[$group['name']]));
                if ($renamed) {
                    $categories->put($name, $renamed);
                }
            }
            foreach (array_reverse($source['groups']) as $group) {
                $category = $categories->get($key($group['name']));
                foreach (array_reverse($group['items']) as [$name, $price]) {
                    if ($products->has($key($name)) || $imported->has($key($name))) {
                        $skipped++;

                        continue;
                    }
                    $category ??= Category::firstOrCreate(['name' => $group['name']]);
                    $product = Product::create([
                        'name' => $name,
                        'category_id' => $category->id,
                        'description' => $media[$name]['description'],
                        'image' => $media[$name]['image'],
                    ]);
                    $product->variants()->create(['size' => $group['size'], 'price' => $price]);
                    $products->put($key($name), $product);
                    $created++;
                }
            }

            return [$created, $skipped];
        });

        $this->command?->info("Đã thêm {$counts[0]} mục. Bỏ qua {$counts[1]} mục đã có.");
    }
}
