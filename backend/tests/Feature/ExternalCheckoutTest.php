<?php

namespace Tests\Feature;

use App\Events\ShopEvent;
use App\Models\Category;
use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ExternalCheckoutTest extends TestCase
{
    use RefreshDatabase;

    public function test_google_sign_in_uses_state_and_does_not_claim_an_existing_email(): void
    {
        Event::fake([ShopEvent::class]);
        config(['services.google' => [
            'client_id' => 'google-client', 'client_secret' => 'google-secret',
            'redirect_uri' => 'https://shop.test/api/auth/google/callback',
        ]]);
        $profile = ['sub' => 'google-123', 'email' => 'google@example.test', 'email_verified' => true, 'name' => 'Khách Google'];
        Http::fake([
            'https://oauth2.googleapis.com/token' => Http::response(['access_token' => 'provider-token']),
            'https://openidconnect.googleapis.com/v1/userinfo' => function () use (&$profile) {
                return Http::response($profile);
            },
        ]);

        $start = $this->get('/api/auth/google/start')->assertRedirect();
        $verifier = $start->getCookie('zentea_google', false)->getValue();
        parse_str(parse_url($start->headers->get('Location'), PHP_URL_QUERY), $query);
        $callback = '/api/auth/google/callback?code=provider-code&state=';
        $this->withUnencryptedCookie('zentea_google', $verifier)->get($callback.'wrong')
            ->assertRedirect('/login?google=error');
        Http::assertNothingSent();
        $this->get($callback.$query['state'])->assertRedirect('/login?google=success')
            ->assertCookie('zentea_refresh', null, false);
        $this->assertDatabaseHas('users', ['google_subject' => 'google-123', 'role' => User::ROLE_USER]);

        User::factory()->create(['email' => 'admin@example.test', 'role' => User::ROLE_ADMIN]);
        $profile = array_replace($profile, ['sub' => 'google-other', 'email' => 'admin@example.test']);
        $this->get($callback.$query['state'])->assertRedirect('/login?google=existing');
        $this->assertDatabaseMissing('users', ['google_subject' => 'google-other']);
    }

    public function test_sepay_validates_and_matches_a_bank_transfer_once(): void
    {
        Event::fake([ShopEvent::class]);
        config(['services.sepay' => ['bank' => 'VCB', 'account' => '0123456789', 'name' => 'ZenTea', 'webhook_key' => 'test-webhook']]);
        $user = User::factory()->create();
        Sanctum::actingAs($user);
        $category = Category::create(['name' => 'Trà']);
        $product = Product::create(['name' => 'Trà đào', 'description' => 'Trà tươi', 'category_id' => $category->id]);
        $variant = $product->variants()->create(['size' => 'M', 'price' => 40000]);
        $order = $this->postJson('/api/orders', [
            'idempotency_key' => (string) Str::uuid(), 'recipient' => 'Khách', 'phone' => '0901234567',
            'fulfillment' => 'pickup', 'payment_method' => 'bank_transfer',
            'items' => [['variant_id' => $variant->id, 'quantity' => 1]],
        ])->assertCreated()->assertJsonPath('bank_payment.account', '0123456789')->json();

        $path = '/api/payments/sepay/webhook';
        $headers = ['Authorization' => 'Apikey test-webhook'];
        $receipt = [
            'id' => 4501, 'transferType' => 'in', 'transferAmount' => 40000,
            'accountNumber' => '0123456789', 'content' => 'Thanh toan '.$order['code'],
        ];
        $this->postJson($path, $receipt)->assertForbidden();
        $this->postJson($path, array_replace($receipt, ['accountNumber' => '99999999']), $headers)->assertCreated();
        $this->postJson($path, array_replace($receipt, ['id' => 4500, 'transferAmount' => 30000]), $headers)->assertCreated();
        $this->getJson('/api/orders/'.$order['id'])->assertJsonPath('payment_status', 'unpaid');
        $this->postJson($path, $receipt, $headers)->assertCreated();
        $this->postJson($path, $receipt, $headers)->assertCreated();
        $this->getJson('/api/orders/'.$order['id'])->assertJsonPath('payment_status', 'paid');
        $this->assertDatabaseCount('bank_receipts', 2);
        Event::assertDispatchedTimes(ShopEvent::class, 4);
    }
}
