<?php

namespace Database\Seeders;

use App\Models\Category;
use App\Models\Product;
use App\Support\CatalogCache;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class PrintedMenuAdditionsSeeder extends Seeder
{
    public function run(): void
    {
        $menu = [
            'Milk Tea' => [
                ['Trà Sữa ZEN Trân Châu Tươi', ['M' => 48, 'L' => 60]],
                ['Trà Sữa Ô Long Kem Mật Thốt Nốt', ['M' => 57, 'L' => 71]],
                ['Trà Sữa Ô Long Bồng Kem Mật Thốt Nốt', ['M' => 54, 'L' => 68]],
            ],
            'Healthy Drink' => [
                ['Trà Sữa Kem Mật Thốt Nốt', ['M' => 48, 'L' => 60]],
                ['Trà Sữa Bồng Kem Mật Thốt Nốt', ['M' => 45, 'L' => 57]],
                ['Trà Táo Thảo Mộc', ['Phần' => 52]],
            ],
            'Special Drink' => [
                ['Rau Má Đậu Xanh', ['M' => 35, 'L' => 47]],
                ['Trà Xanh Đá Xay', ['Phần' => 65]],
                ['Choco Đá Xay Bồng Kem Mật Thốt Nốt', ['Phần' => 59]],
            ],
            'Topping' => [
                ['Long Châu Phô Mai', ['Phần' => 13]],
                ['Bồng Kem', ['Phần' => 14]],
                ['Hạnh Nhân', ['Phần' => 12]],
                ['Nho Khô', ['Phần' => 11]],
                ['Trân Châu Tươi Nhỏ', ['Phần' => 13]],
                ['Bồng Kem Mật Thốt Nốt', ['Phần' => 14]],
                ['Đậu Xanh', ['Phần' => 12]],
            ],
        ];

        $media = [
            'Trà Sữa ZEN Trân Châu Tươi' => ['zen-tran-chau-studio', 'Trà sữa ZEN với trân châu tươi dai mềm.'],
            'Trà Sữa Ô Long Kem Mật Thốt Nốt' => ['oolong-kem-thot-not-studio', 'Trà sữa ô long phủ kem mật thốt nốt.'],
            'Trà Sữa Ô Long Bồng Kem Mật Thốt Nốt' => ['oolong-bong-kem-thot-not-studio', 'Trà sữa ô long phủ bồng kem vị mật thốt nốt.'],
            'Trà Sữa Kem Mật Thốt Nốt' => ['sua-kem-thot-not-studio', 'Trà sữa phủ kem mật thốt nốt.'],
            'Trà Sữa Bồng Kem Mật Thốt Nốt' => ['sua-bong-kem-thot-not-studio', 'Trà sữa phủ bồng kem vị mật thốt nốt.'],
            'Trà Táo Thảo Mộc' => ['tra-tao-studio', 'Trà táo kết hợp với thảo mộc.'],
            'Rau Má Đậu Xanh' => ['rau-ma-dau-xanh-studio', 'Thức uống rau má kết hợp với đậu xanh.'],
            'Trà Xanh Đá Xay' => ['tra-xanh-da-xay', 'Trà xanh xay cùng đá, dùng lạnh.'],
            'Choco Đá Xay Bồng Kem Mật Thốt Nốt' => ['choco-da-xay-bong-kem', 'Sô cô la đá xay phủ bồng kem mật thốt nốt.'],
            'Long Châu Phô Mai' => ['long-chau', 'Viên phô mai tròn dùng làm topping.'],
            'Bồng Kem' => ['bong-kem', 'Kem đánh bông dùng để phủ lên đồ uống.'],
            'Hạnh Nhân' => ['hanh-nhan', 'Hạnh nhân lát dùng làm topping.'],
            'Nho Khô' => ['nho-kho', 'Nho khô dùng làm topping, có vị ngọt nhẹ.'],
            'Trân Châu Tươi Nhỏ' => ['tran-chau-nho', 'Trân châu tươi cỡ nhỏ, dai mềm.'],
            'Bồng Kem Mật Thốt Nốt' => ['bong-kem-thot-not', 'Kem đánh bông vị mật thốt nốt dùng để phủ đồ uống.'],
            'Đậu Xanh' => [null, 'Đậu xanh dùng làm topping, có vị bùi.'],
        ];

        DB::transaction(function () use ($menu, $media) {
            foreach ($menu as $label => $items) {
                $category = Category::where('name', $label)->firstOrFail();
                foreach ($items as [$name, $sizes]) {
                    [$photo, $description] = $media[$name];
                    $greenBeans = $label === 'Topping' && $name === 'Đậu Xanh';
                    $image = $greenBeans
                        ? '/product-images/grab-trang-dai/c08f05ab.webp'
                        : ($photo ? "/product-images/printed-menu/{$photo}.png" : null);
                    $product = Product::firstOrCreate(
                        ['category_id' => $category->id, 'name' => $name],
                        ['description' => $description, 'image' => $image],
                    );
                    if (! $product->wasRecentlyCreated) {
                        if ($product->description === $name) {
                            $product->description = $description;
                        }
                        $oldCrop = $photo && str_ends_with($photo, '-studio')
                            ? str_replace('-studio.png', '.png', $image)
                            : null;
                        if ($greenBeans && $product->image === '/product-images/printed-menu/dau-xanh.png') {
                            $product->fill(['image' => $image, 'active' => true]);
                        } elseif ($image && (! $product->image || $product->image === $oldCrop)) {
                            $product->image = $image;
                        }
                        if ($product->isDirty()) {
                            $product->save();
                        }

                        continue;
                    }
                    foreach ($sizes as $size => $price) {
                        $product->variants()->create(['size' => $size, 'price' => $price * 1000]);
                    }
                }
            }

            // Các ảnh topping cắt từ menu chỉ rộng 52–77 px.
            $toppingCrops = array_map(
                fn ($item) => '/product-images/printed-menu/'.$media[$item[0]][0].'.png',
                array_filter($menu['Topping'], fn ($item) => $media[$item[0]][0] !== null),
            );
            Product::whereHas('category', fn ($category) => $category->where('name', 'Topping'))
                ->where('active', true)
                ->whereIn('image', $toppingCrops)
                ->update(['active' => false]);

            $specialsWithBlurryPhotos = [
                'Trà Xanh Đá Xay',
                'Choco Đá Xay Bồng Kem Mật Thốt Nốt',
            ];
            Product::whereHas('category', fn ($category) => $category->where('name', 'Special Drink'))
                ->where('active', true)
                ->whereIn('name', $specialsWithBlurryPhotos)
                ->update(['active' => false]);
        });

        CatalogCache::flush();
    }
}
