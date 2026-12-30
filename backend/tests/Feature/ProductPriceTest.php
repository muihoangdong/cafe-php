<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ProductPriceTest extends TestCase
{
    use RefreshDatabase;

    public function test_price_date_changes_only_for_the_edited_size(): void
    {
        Sanctum::actingAs(User::factory()->create(['role' => User::ROLE_ADMIN]));
        $data = [
            'category_id' => Category::create(['name' => 'Trà'])->id,
            'name' => 'Trà đào', 'description' => 'Trà đào cam sả',
            'variants' => [['size' => 'S', 'price' => 30000], ['size' => 'M', 'price' => 36000]],
        ];
        $this->freezeSecond();
        $first = now()->toISOString();
        $id = $this->postJson('/api/admin/products', $data)->assertCreated()
            ->assertJsonPath('variants.0.price_updated_at', $first)->json('id');

        $this->travel(1)->day();
        $data['name'] = 'Trà đào cam sả';
        $data['variants'][0]['price_updated_at'] = now()->toISOString();
        $this->putJson('/api/admin/products/'.$id, $data)->assertOk()
            ->assertJsonPath('variants.0.price_updated_at', $first);

        $data['variants'][1]['price'] = 38000;
        $this->putJson('/api/admin/products/'.$id, $data)->assertOk();
        $dates = collect($this->getJson('/api/admin/products')->assertOk()->json('data.0.variants'))
            ->pluck('price_updated_at', 'size');
        $this->assertSame($first, $dates['S']);
        $this->assertSame(now()->toISOString(), $dates['M']);
    }

    public function test_history_records_only_real_changes_per_size_with_authenticated_author(): void
    {
        $admin = User::factory()->create(['role' => User::ROLE_ADMIN, 'name' => 'Minh']);
        $other = User::factory()->create(['role' => User::ROLE_ADMIN, 'name' => 'Lan']);
        Sanctum::actingAs($admin);
        $data = [
            'category_id' => Category::create(['name' => 'Trà'])->id,
            'name' => 'Trà sen', 'description' => 'Trà sen vàng',
            'variants' => [['size' => 'S', 'price' => 30000], ['size' => 'M', 'price' => 36000]],
        ];
        $url = '/api/admin/products/'.$this->postJson('/api/admin/products', $data)->assertCreated()->json('id');
        $history = $url.'/price-history';
        $this->getJson($history)->assertOk()->assertJsonPath('total', 0);
        $data['name'] = 'Trà sen vàng';
        $data['variants'][0]['price'] = '30000';
        $data['variants'][] = ['size' => 'L', 'price' => 41000];
        $this->putJson($url, $data)->assertOk();
        $this->assertDatabaseCount('product_price_changes', 0);

        $this->freezeSecond();
        $first = now()->toISOString();
        $data['changed_by'] = $other->id;
        $data['variants'][1] = ['size' => 'M', 'price' => 38000, 'old_price' => 1, 'changed_by_name' => 'Lan'];
        $this->putJson($url, $data)->assertOk();
        $admin->update(['name' => 'Tên mới']);
        Sanctum::actingAs($other);
        $this->travel(1)->day();
        $data['variants'][0]['price'] = 32000;
        $data['variants'][1]['price'] = 35000;
        $this->putJson($url, $data)->assertOk();
        $this->putJson($url, $data)->assertOk();

        $this->getJson($history)->assertOk()->assertJsonPath('total', 3)->assertJson([
            'data' => [
                ['size' => 'M', 'old_price' => 38000, 'new_price' => 35000, 'changed_by' => $other->id, 'changed_by_name' => 'Lan', 'changed_at' => now()->toISOString()],
                ['size' => 'S', 'old_price' => 30000, 'new_price' => 32000, 'changed_by_name' => 'Lan'],
                ['size' => 'M', 'old_price' => 36000, 'new_price' => 38000, 'changed_by' => $admin->id, 'changed_by_name' => 'Minh', 'changed_at' => $first],
            ],
        ]);
        $otherId = $this->postJson('/api/admin/products', array_merge($data, ['name' => 'Trà khác']))->assertCreated()->json('id');
        $this->getJson('/api/admin/products/'.$otherId.'/price-history')->assertOk()->assertJsonPath('total', 0);
        $this->deleteJson($url)->assertNoContent();
        $this->getJson($history)->assertOk()->assertJsonPath('total', 3);
    }

    public function test_only_admin_can_read_product_price_changes(): void
    {
        $product = Product::create(['category_id' => Category::create(['name' => 'Trà'])->id, 'name' => 'Trà xanh', 'description' => 'Trà xanh']);
        $url = '/api/admin/products/'.$product->id.'/price-history';
        $this->getJson($url)->assertUnauthorized();
        Sanctum::actingAs(User::factory()->create());
        $this->getJson($url)->assertForbidden();
        $this->getJson('/api/products/'.$product->id)->assertOk()->assertJsonMissingPath('price_changes');
    }
}
