<?php

namespace Tests\Feature;

use App\Events\ShopEvent;
use App\Models\Category;
use App\Models\Ingredient;
use App\Models\Product;
use App\Models\User;
use App\Notifications\OrderReceived;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class SalesTest extends TestCase
{
    use RefreshDatabase;

    public function test_combo_pickup_cost_snapshot_and_cancel_are_consistent(): void
    {
        Event::fake([ShopEvent::class]);
        config(['services.gemini.key' => null]);
        $this->freezeSecond();
        $user = User::factory()->create();
        $admin = User::factory()->create(['role' => User::ROLE_ADMIN]);
        $category = Category::create(['name' => 'Trà']);
        $product = Product::create(['category_id' => $category->id, 'name' => 'Trà đào', 'description' => 'Trà tươi']);
        $m = $product->variants()->create(['size' => 'M', 'price' => 40000]);
        $l = $product->variants()->create(['size' => 'L', 'price' => 60000]);
        $ingredient = Ingredient::create(['name' => 'Trà', 'unit' => 'g']);

        Sanctum::actingAs($admin);
        $this->putJson('/api/admin/settings', ['opens' => '00:00', 'closes' => '00:00', 'fee' => 15000, 'accepting' => true])->assertOk();
        foreach ([$m, $l] as $variant) {
            $this->putJson('/api/admin/recipes/'.$variant->id, ['parts' => [['ingredient_id' => $ingredient->id, 'quantity' => 2.5, 'price' => 2000]]])->assertOk()->assertJsonPath('cost', 5000);
        }
        $window = ['starts_at' => now()->subHour()->toISOString(), 'ends_at' => now()->addHour()->toISOString()];
        $this->postJson('/api/admin/deals', ['name' => 'Combo', 'first_id' => $m->id, 'second_id' => $l->id, 'percent' => 20] + $window)->assertOk();
        $this->postJson('/api/admin/deals', ['name' => 'Flash', 'first_id' => $m->id, 'percent' => 22] + $window)->assertOk();

        Sanctum::actingAs($user);
        $this->getJson('/api/admin/insights?month='.now()->format('Y-m'))->assertForbidden();
        $payload = ['idempotency_key' => (string) Str::uuid(), 'recipient' => 'Khách', 'phone' => '0901234567', 'payment_method' => 'cod', 'fulfillment' => 'pickup', 'scheduled_at' => now()->addHour()->toISOString(), 'items' => [['variant_id' => $m->id, 'quantity' => 1], ['variant_id' => $l->id, 'quantity' => 1]]];
        $this->postJson('/api/orders', $payload + ['expected_total' => 80001])->assertUnprocessable();
        $id = $this->postJson('/api/orders', $payload + ['expected_total' => 80000])->assertCreated()->assertJsonPath('deal_name', 'Combo')->assertJsonPath('shipping_fee', 0)->assertJsonMissingPath('items.0.unit_cost')->json('id');
        Sanctum::actingAs($admin);
        $this->patchJson('/api/admin/orders/'.$id.'/status', ['status' => 'preparing'])->assertOk();
        Sanctum::actingAs($user);
        $this->postJson('/api/orders/'.$id.'/cancel')->assertUnprocessable();
        $payload['idempotency_key'] = (string) Str::uuid();
        $cancel = $this->postJson('/api/orders', $payload)->assertCreated()->json('id');
        $this->postJson('/api/orders/'.$cancel.'/cancel')->assertOk()->assertJsonPath('status', 'cancelled');
        Sanctum::actingAs($admin);
        $this->patchJson('/api/admin/orders/'.$id.'/status', ['status' => 'completed'])->assertOk();
        $this->putJson('/api/admin/recipes/'.$m->id, ['parts' => [['ingredient_id' => $ingredient->id, 'quantity' => 2, 'price' => 9000]]])->assertOk();
        $month = now()->format('Y-m');
        $report = $this->getJson('/api/admin/insights?month='.$month)->assertOk();
        $this->assertEquals(80000, $report->json('products.0.sales'));
        $this->assertEquals(10000, $report->json('products.0.cost'));
        $this->postJson('/api/admin/insights', ['month' => $month, 'question' => 'Món nào bán chạy?'])->assertOk()->assertJsonPath('ai', false);

        Storage::fake('public');
        Sanctum::actingAs($user);
        $image = UploadedFile::fake()->createWithContent('drink.png', base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jZ5sAAAAASUVORK5CYII='));
        $review = $this->post('/api/products/'.$product->id.'/reviews', ['rating' => '5', 'comment' => 'Trà ngon', 'image' => $image], ['Accept' => 'application/json'])->assertCreated();
        Storage::disk('public')->assertExists(substr($review->json('image'), strlen('/storage/')));
        $this->getJson('/api/products/'.$product->id)->assertJsonCount(0, 'reviews');
        Sanctum::actingAs($admin);
        $this->patchJson('/api/admin/reviews/'.$review->json('id'), ['status' => 'approved'])->assertOk();
        $this->getJson('/api/products/'.$product->id)->assertJsonPath('reviews.0.image', $review->json('image'));
    }

    public function test_addresses_and_feedback_belong_to_their_owner(): void
    {
        $owner = User::factory()->create();
        $stranger = User::factory()->create();
        Sanctum::actingAs($owner);
        $body = ['label' => 'Nhà', 'recipient' => 'Khách', 'phone' => '0901234567', 'address' => '123 Nguyễn Huệ'];
        $id = $this->postJson('/api/addresses', $body)->assertOk()->json('id');
        $this->getJson('/api/addresses')->assertJsonPath('0.id', $id)->assertJsonPath('0.is_default', 1);
        $ticket = $this->postJson('/api/feedback', ['subject' => 'Giao hàng', 'message' => 'Nội dung phản hồi'])->assertOk()->json('id');
        Sanctum::actingAs($stranger);
        $this->deleteJson('/api/addresses/'.$id)->assertNotFound();
        $this->getJson('/api/feedback')->assertJsonPath('total', 0);
        $this->patchJson('/api/admin/feedback/'.$ticket, ['reply' => 'Cảm ơn'])->assertForbidden();
        Sanctum::actingAs(User::factory()->create(['role' => User::ROLE_ADMIN]));
        $this->patchJson('/api/admin/feedback/'.$ticket, ['reply' => 'Cảm ơn'])->assertNoContent();
        Sanctum::actingAs($owner);
        $this->getJson('/api/feedback')->assertJsonPath('data.0.reply', 'Cảm ơn');
    }

    public function test_live_sales_require_a_supported_zone_and_confirmed_cod(): void
    {
        Event::fake([ShopEvent::class]);
        Notification::fake();
        config(['sales.demo_payments' => false, 'sales.restrict_delivery' => true, 'sales.order_emails' => true]);
        $user = User::factory()->create();
        $admin = User::factory()->create(['role' => User::ROLE_ADMIN]);
        $category = Category::create(['name' => 'Trà']);
        $product = Product::create(['category_id' => $category->id, 'name' => 'Trà đào', 'description' => 'Trà tươi']);
        $variant = $product->variants()->create(['size' => 'M', 'price' => 40000]);
        Sanctum::actingAs($admin);
        $this->putJson('/api/admin/settings', ['opens' => '00:00', 'closes' => '00:00', 'fee' => 15000, 'accepting' => true, 'delivery_zones' => ['Phường A']])->assertOk();
        Sanctum::actingAs($user);
        $payload = ['idempotency_key' => (string) Str::uuid(), 'payment_method' => 'cod', 'recipient' => 'Khách', 'phone' => '0901234567', 'address' => '123 Nguyễn Huệ', 'items' => [['variant_id' => $variant->id, 'quantity' => 1]]];
        $this->postJson('/api/orders', $payload)->assertUnprocessable();
        $this->postJson('/api/orders', $payload + ['delivery_zone' => 'Phường B'])->assertUnprocessable();
        $this->postJson('/api/orders', array_replace($payload, ['payment_method' => 'momo', 'delivery_zone' => 'Phường A']))->assertUnprocessable();
        $id = $this->postJson('/api/orders', $payload + ['delivery_zone' => 'Phường A'])->assertCreated()->assertJsonPath('total', 55000)->json('id');
        $this->postJson('/api/orders/'.$id.'/mock-payment', ['result' => 'success'])->assertNotFound();
        Notification::assertSentTo($user, OrderReceived::class);
        $pickup = $this->postJson('/api/orders', array_replace($payload, ['idempotency_key' => (string) Str::uuid(), 'fulfillment' => 'pickup']))->assertCreated()->assertJsonPath('shipping_fee', 0)->json('id');
        $this->getJson('/api/admin/cod?day='.now()->toDateString())->assertForbidden();
        Sanctum::actingAs($admin);
        $url = '/api/admin/orders/'.$pickup.'/status';
        $this->patchJson($url, ['status' => 'preparing'])->assertOk();
        $this->patchJson($url, ['status' => 'completed'])->assertUnprocessable();
        $this->patchJson($url, ['status' => 'completed', 'cod_collected' => true])->assertOk()->assertJsonPath('payment_status', 'paid');
        $day = now()->toDateString();
        $delivery = '/api/admin/orders/'.$id.'/status';
        $this->patchJson($delivery, ['status' => 'preparing'])->assertOk();
        $this->patchJson('/api/admin/orders/'.$id.'/ready')->assertOk();
        $this->patchJson($delivery, ['status' => 'delivering'])->assertOk();
        $this->patchJson($delivery, ['status' => 'completed'])->assertUnprocessable();
        $this->patchJson($delivery, ['status' => 'completed', 'cod_collected' => true])->assertOk()->assertJsonPath('payment_status', 'paid');
        $this->patchJson($delivery, ['status' => 'completed', 'cod_collected' => true])->assertOk();

        $report = $this->getJson('/api/admin/cod?day='.$day)->assertOk()
            ->assertJsonPath('total', 95000)->assertJsonPath('entries.total', 2);
        $this->assertEqualsCanonicalizing([$id, $pickup], array_column($report->json('entries.data'), 'id'));

        Sanctum::actingAs($user);
        $this->getJson('/api/orders/'.$id)->assertOk()->assertJsonPath('shipping_fee', 15000)->assertJsonPath('delivery_zone', 'Phường A')
            ->assertJsonStructure(['timeline' => ['pending', 'preparing', 'ready', 'delivering', 'completed']]);
        $this->getJson('/api/orders/'.$pickup)->assertOk()->assertJsonPath('fulfillment', 'pickup')->assertJsonPath('shipping_fee', 0);
        $this->postJson('/api/orders/'.$id.'/cancel')->assertUnprocessable();

        config(['app.frontend_url' => 'https://orders.example.test']);
        Notification::assertSentTo($user, OrderReceived::class, function (OrderReceived $notification) use ($user, $id) {
            return $notification->orderId === $id
                && $notification->toMail($user)->actionUrl === 'https://orders.example.test/orders/'.$id;
        });
    }
}
