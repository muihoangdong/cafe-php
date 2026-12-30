<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class CafeTest extends TestCase
{
    use RefreshDatabase;

    public function test_only_published_content_is_visible_and_only_admin_can_edit_it(): void
    {
        $body = ['title' => 'Buổi thử trà', 'summary' => 'Tin mới tại quán', 'body' => 'Nội dung bài viết.', 'published' => false];
        Sanctum::actingAs(User::factory()->create());
        $this->postJson('/api/admin/cafe/news', $body)->assertForbidden();

        Sanctum::actingAs(User::factory()->create(['role' => User::ROLE_ADMIN]));
        $id = $this->postJson('/api/admin/cafe/news', $body)->assertOk()->json('id');
        $this->getJson('/api/cafe/news')->assertJsonPath('total', 0);
        $this->getJson('/api/cafe/news/'.$id)->assertNotFound();
        $body['published'] = true;
        $this->putJson('/api/admin/cafe/news/'.$id, $body)->assertOk();
        $this->getJson('/api/cafe/news/'.$id)->assertOk()->assertJsonPath('body', $body['body']);
        $this->getJson('/api/cafe/careers/'.$id)->assertNotFound();
        $job = $this->postJson('/api/admin/cafe/careers', array_replace($body, ['title' => 'Pha chế', 'location' => 'ZenTea', 'employment' => 'Bán thời gian']))->assertOk()->json('id');
        $this->getJson('/api/cafe/careers/'.$job)->assertJsonPath('employment', 'Bán thời gian');
        $this->deleteJson('/api/admin/cafe/news/'.$id)->assertNoContent();
        $this->getJson('/api/cafe/news/'.$id)->assertNotFound();
    }

    public function test_event_request_is_private_and_decided_once_by_admin(): void
    {
        $owner = User::factory()->create();
        Sanctum::actingAs($owner);
        $body = ['title' => 'Workshop trà', 'contact_name' => 'Khách', 'phone' => '0901234567', 'starts_at' => now()->addDay()->toISOString(), 'guests' => 12, 'duration_minutes' => 90, 'description' => 'Cần một bàn lớn.'];
        $this->postJson('/api/events', array_replace($body, ['starts_at' => now()->subDay()->toISOString()]))->assertUnprocessable();
        $id = $this->postJson('/api/events', $body)->assertCreated()->json('id');
        $this->getJson('/api/events')->assertJsonPath('data.0.status', 'pending');
        $this->patchJson('/api/admin/events/'.$id, ['status' => 'approved', 'reply' => 'Đã duyệt.'])->assertForbidden();

        Sanctum::actingAs(User::factory()->create());
        $this->getJson('/api/events')->assertJsonPath('total', 0);

        Sanctum::actingAs(User::factory()->create(['role' => User::ROLE_ADMIN]));
        $this->getJson('/api/admin/events?status=pending')->assertJsonPath('data.0.id', $id);
        $this->patchJson('/api/admin/events/'.$id, ['status' => 'approved', 'reply' => 'Quán đã xác nhận yêu cầu.'])->assertNoContent();
        $this->patchJson('/api/admin/events/'.$id, ['status' => 'rejected', 'reply' => 'Yêu cầu bị từ chối.'])->assertUnprocessable();

        Sanctum::actingAs($owner);
        $this->getJson('/api/events')->assertJsonPath('data.0.status', 'approved')->assertJsonPath('data.0.reply', 'Quán đã xác nhận yêu cầu.');
    }

    public function test_store_map_requires_a_valid_pair_of_coordinates(): void
    {
        Sanctum::actingAs(User::factory()->create(['role' => User::ROLE_ADMIN]));
        $this->putJson('/api/admin/content', ['latitude' => 10.8])->assertUnprocessable();
        $this->putJson('/api/admin/content', ['latitude' => 10.8, 'longitude' => 181])->assertUnprocessable();
        $this->putJson('/api/admin/content', ['latitude' => 10.8, 'longitude' => 106.7, 'address' => 'Địa chỉ thử'])->assertOk();
        $this->getJson('/api/content')->assertJsonPath('latitude', 10.8)->assertJsonPath('longitude', 106.7);
        $this->putJson('/api/admin/content', ['title' => 'ZenTea'])->assertOk()->assertJsonPath('latitude', 10.8);
        $this->putJson('/api/admin/content', ['latitude' => null, 'longitude' => null])->assertOk()->assertJsonPath('latitude', null);
    }
}
