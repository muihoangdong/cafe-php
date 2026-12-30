<?php

namespace Database\Seeders;

use App\Models\Product;
use App\Models\ProductVariant;
use App\Support\CatalogCache;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class NguyenThaiHocMenuMediaSeeder extends Seeder
{
    public static function media(): array
    {
        return json_decode(file_get_contents(__DIR__.'/menus/zentea-nguyen-thai-hoc-media.json'), true, 512, JSON_THROW_ON_ERROR);
    }

    protected function productAttributes(array $media): array
    {
        return ['description' => $media['description'], 'image' => $media['image']];
    }

    public function run(): void
    {
        $media = self::media();
        $source = json_decode(file_get_contents(__DIR__.'/menus/zentea-nguyen-thai-hoc.json'), true, 512, JSON_THROW_ON_ERROR);
        $names = collect($source['groups'])->flatMap(fn ($group) => array_column($group['items'], 0))->all();
        if (count($names) !== count($media) || array_diff($names, array_keys($media))) {
            throw new RuntimeException('Danh sách ảnh và thực đơn chưa khớp.');
        }

        $updated = DB::transaction(function () use ($media) {
            $products = Product::whereIn('name', array_keys($media))->orderBy('id')->lockForUpdate()->get()->groupBy('name');
            $variants = ProductVariant::whereIn('source_name', array_keys($media))->orderBy('id')->lockForUpdate()->get()->keyBy('source_name');
            $updated = 0;
            foreach ($media as $name => $attributes) {
                if ($variant = $variants->get($name)) {
                    $fields = $this->productAttributes($attributes);
                    $variant->forceFill($fields);
                    $product = $variant->product;
                    $dirty = $variant->isDirty();
                    if ($dirty) {
                        $variant->saveQuietly();
                    }
                    if ($variant->category_id === $product->category_id) {
                        $product->fill($fields);
                        $dirty = $dirty || $product->isDirty();
                        $product->saveQuietly();
                    }
                    $updated += (int) $dirty;

                    continue;
                }
                $matches = $products->get($name);
                if ($matches?->count() !== 1) {
                    throw new RuntimeException('Không xác định được đúng một món cho '.$name);
                }
                $product = $matches->first();
                $product->fill($this->productAttributes($attributes));
                if ($product->isDirty()) {
                    $product->saveQuietly();
                    $updated++;
                }
            }
            if ($updated) {
                CatalogCache::flush();
            }

            return $updated;
        });
        $this->command?->info('Đã đối chiếu '.count($media).' món, cập nhật '.$updated.' món.');
    }
}
