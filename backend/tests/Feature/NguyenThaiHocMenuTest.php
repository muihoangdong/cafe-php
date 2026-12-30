<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Product;
use Database\Seeders\NguyenThaiHocLocalImagesSeeder;
use Database\Seeders\NguyenThaiHocMenuMediaSeeder;
use Database\Seeders\NguyenThaiHocMenuSeeder;
use Database\Seeders\OrganizeNguyenThaiHocMenuSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class NguyenThaiHocMenuTest extends TestCase
{
    use RefreshDatabase;

    public function test_complete_menu_can_be_imported_repeatedly_without_changing_existing_prices(): void
    {
        $this->seed(NguyenThaiHocMenuSeeder::class);
        $this->assertDatabaseCount('categories', 6);
        $this->assertDatabaseCount('products', 96);
        $this->assertDatabaseCount('product_variants', 96);

        $this->assertSame(25, Category::where('name', 'Món Nước (Size L)')->withCount('products')->firstOrFail()->products_count);
        $tea = Product::where('name', 'Trà Sữa ZEN Size L (700ml)')->firstOrFail();
        $this->assertDatabaseHas('product_variants', ['product_id' => $tea->id, 'price' => 49000, 'size' => 'L']);
        $tea->variants()->firstOrFail()->update(['price' => 50000]);

        $this->seed(NguyenThaiHocMenuSeeder::class);
        $this->assertDatabaseCount('products', 96);
        $this->assertDatabaseHas('product_variants', ['product_id' => $tea->id, 'price' => 50000, 'size' => 'L']);
        $this->getJson('/api/discovery')->assertJsonCount(96);
    }

    public function test_localizing_images_preserves_edited_product_details(): void
    {
        $this->seed(NguyenThaiHocMenuSeeder::class);
        $product = Product::where('name', 'Trà Sữa ZEN Size L (700ml)')->firstOrFail();
        $categoryId = $product->category_id;
        $product->update(['description' => 'Mô tả đã chỉnh sửa', 'image' => 'https://example.test/ancienne.jpg']);
        $product->variants()->firstOrFail()->update(['price' => 50000]);

        $this->seed(NguyenThaiHocLocalImagesSeeder::class);

        $product->refresh();
        $image = NguyenThaiHocMenuMediaSeeder::media()[$product->name]['image'];
        $this->assertStringStartsWith('/product-images/nguyen-thai-hoc/', $image);
        $this->assertSame($image, $product->image);
        $this->assertSame('Mô tả đã chỉnh sửa', $product->description);
        $this->assertSame($categoryId, $product->category_id);
        $this->assertSame(50000, $product->variants()->firstOrFail()->price);
    }

    public function test_size_merge_preserves_variant_identity_price_image_and_both_filters(): void
    {
        $this->seed(NguyenThaiHocMenuSeeder::class);
        $medium = Product::where('name', 'Trà Sữa ZEN Size M (500ml)')->firstOrFail();
        $large = Product::where('name', 'Trà Sữa ZEN Size L (700ml)')->firstOrFail();
        $mediumId = $medium->variants()->firstOrFail()->id;
        $largeId = $large->variants()->firstOrFail()->id;
        $category = Category::create(['name' => 'Cà phê']);
        $retired = Product::create(['category_id' => $category->id, 'name' => 'Cà phê sữa đá', 'description' => 'Món mẫu']);

        $this->seed(OrganizeNguyenThaiHocMenuSeeder::class);
        $this->seed(NguyenThaiHocMenuSeeder::class);
        $this->seed(OrganizeNguyenThaiHocMenuSeeder::class);

        $this->getJson('/api/discovery')->assertJsonCount(71);
        $this->getJson('/api/categories')->assertJsonCount(6);
        $this->assertDatabaseMissing('categories', ['id' => $category->id]);
        $this->getJson('/api/products/'.$retired->id)->assertNotFound();
        $this->getJson('/api/products/'.$large->id)->assertJsonPath('id', $medium->id);
        $this->assertDatabaseHas('product_variants', [
            'id' => $mediumId, 'product_id' => $medium->id, 'volume_ml' => 500, 'price' => 37000, 'image' => $medium->image,
        ]);
        $this->assertDatabaseHas('product_variants', [
            'id' => $largeId, 'product_id' => $medium->id, 'volume_ml' => 700, 'price' => 49000, 'image' => $large->image,
        ]);
        foreach (['Đồ uống size M', 'Đồ uống size L'] as $label) {
            $id = Category::where('name', $label)->firstOrFail()->id;
            $this->getJson('/api/products?category='.$id.'&search=Trà+Sữa+ZEN')
                ->assertJsonPath('total', 1)->assertJsonPath('data.0.id', $medium->id);
        }
    }
}
