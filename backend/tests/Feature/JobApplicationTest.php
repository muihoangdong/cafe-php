<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class JobApplicationTest extends TestCase
{
    use RefreshDatabase;

    public function test_application_cv_and_decision_are_visible_only_to_owner_and_admin(): void
    {
        Storage::fake('local');
        $user = User::factory()->create();
        $admin = User::factory()->create(['role' => User::ROLE_ADMIN]);
        $post = DB::table('cafe_posts')->insertGetId([
            'kind' => 'careers', 'title' => 'Pha chế', 'summary' => 'ZenTea', 'body' => 'Thông tin vị trí',
        ]);
        $payload = [
            'name' => 'Ứng viên',
            'email' => $user->email,
            'phone' => '0901234567',
            'introduction' => 'Tôi có kinh nghiệm pha chế.',
        ];
        Sanctum::actingAs($user);
        $url = '/api/careers/'.$post.'/apply';
        $this->postJson($url, $payload)->assertNotFound();
        DB::table('cafe_posts')->where('id', $post)->update(['published_at' => now()]);
        $this->post($url, $payload + [
            'cv' => UploadedFile::fake()->createWithContent('not-pdf.pdf', '<html>not a CV</html>'),
        ], ['Accept' => 'application/json'])->assertUnprocessable();
        $id = $this->post($url, $payload + [
            'cv' => UploadedFile::fake()->createWithContent('resume.pdf', "%PDF-1.4\n%%EOF"),
        ], ['Accept' => 'application/json'])->assertCreated()->json('id');
        $this->postJson($url, $payload)->assertUnprocessable();
        $path = DB::table('job_applications')->where('id', $id)->value('cv_path');
        Storage::disk('local')->assertExists($path);
        Storage::disk('public')->assertMissing($path);
        $this->getJson('/api/applications')->assertJsonPath('data.0.status', 'pending')->assertJsonMissingPath('data.0.cv_path');
        $download = '/api/applications/'.$id.'/cv';
        $this->get($download)->assertDownload('CV-ZenTea-'.$id.'.pdf');
        $this->getJson('/api/admin/applications')->assertForbidden();

        Sanctum::actingAs(User::factory()->create());
        $this->getJson('/api/applications')->assertJsonPath('total', 0);
        $this->get($download)->assertNotFound();

        Sanctum::actingAs($admin);
        $this->get($download)->assertDownload('CV-ZenTea-'.$id.'.pdf');
        $this->getJson('/api/admin/applications?status=pending')->assertJsonPath('data.0.id', $id);
        $this->patchJson('/api/admin/applications/'.$id, ['status' => 'approved', 'reply' => 'Mời bạn trao đổi tại quán.'])->assertNoContent();
        $this->patchJson('/api/admin/applications/'.$id, ['status' => 'rejected', 'reply' => 'Không phù hợp.'])->assertUnprocessable();
        $this->deleteJson('/api/admin/cafe/careers/'.$post)->assertNoContent();

        Sanctum::actingAs($user);
        $this->getJson('/api/applications')->assertJsonPath('data.0.position', 'Pha chế')->assertJsonPath('data.0.status', 'approved')->assertJsonPath('data.0.reply', 'Mời bạn trao đổi tại quán.');
    }
}
